import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, UserStatus } from '@prisma/client';
import { createHash, createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';

import { PrismaService } from '../../common/prisma/prisma.service';
import type { AppConfig } from '../../config/app-config';
import { PLAN, SYSTEM_ROLE } from '../access/access-catalog';
import { hashPassword, normalizeEmail } from '../auth/password-hash';
import { MailService } from '../mail/mail.service';
import { canonicalCandidates, canonicalEmail } from './email-canonical';
import { correoDeCodigo, correoDeCuentaExistente } from './signup-emails';

/** Lo que el registro promete antes de pedir datos: si está abierto y qué regala. */
export interface SignupOptions {
  enabled: boolean;
  /** Páginas de la prueba del plan Gratuito; nulo si el catálogo no lo define. */
  freePages: number | null;
}

export interface SignupCodeSent {
  expiresInSeconds: number;
  resendAfterSeconds: number;
}

/** Límites del registro (ADR-0024). Constantes y no variables: cambiarlos es una decisión. */
export const SIGNUP_LIMITS = {
  codeDigits: 6,
  codeTtlSeconds: 15 * 60,
  /** Espera mínima entre dos códigos al mismo correo. */
  resendAfterSeconds: 60,
  /** Códigos a un mismo correo por hora: evita usar el registro para llenar un buzón ajeno. */
  codesPerEmailPerHour: 5,
  /** Códigos equivocados antes de que el vigente caduque. */
  attemptsPerCode: 5,
  /** Solicitudes desde una misma conexión por hora. */
  requestsPerClientPerHour: 10,
  /** Cuentas creadas desde una misma conexión por día: una oficina comparte IP. */
  accountsPerClientPerDay: 5,
} as const;

const HORA_MS = 60 * 60 * 1000;
const DIA_MS = 24 * HORA_MS;

interface DatosDeRegistro {
  email: string;
  displayName: string;
  password: string;
}

type ResultadoDeVerificacion =
  | { tipo: 'creada'; userId: string }
  | { tipo: 'vencido' }
  | { tipo: 'incorrecto'; restantes: number }
  | { tipo: 'existente' };

/**
 * Registro abierto con código por correo (ADR-0024).
 *
 * La cuenta solo nace al verificar el código: hasta entonces hay una solicitud
 * (`signup_requests`) con la contraseña ya derivada. Así nadie aparta el correo
 * de otra persona sin tener su buzón, y un correo que ya tiene cuenta recibe un
 * aviso en vez de un código, con la misma respuesta de la API: el registro no
 * sirve para averiguar qué correos están dados de alta.
 *
 * Toda cuenta nueva entra como Usuario con el plan Gratuito, sin vencimiento: la
 * prueba es única y después solo convierte con marca de agua (ADR-0023). Lo de
 * pago lo activa un administrador, como hasta ahora.
 */
@Injectable()
export class SignupService {
  private readonly logger = new Logger(SignupService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  /** Abierto si no se cerró a mano y hay forma de entregar el código. */
  isEnabled(): boolean {
    return this.config.get('SIGNUP_ENABLED', { infer: true }) === 'true' && this.mail.canDeliver();
  }

  async options(): Promise<SignupOptions> {
    const enabled = this.isEnabled();
    const gratuito = await this.prisma.membershipPlan.findUnique({
      where: { code: PLAN.GRATUITO },
      select: { monthlyPageQuota: true, isActive: true },
    });
    return {
      enabled: enabled && gratuito?.isActive === true,
      freePages: gratuito?.monthlyPageQuota ?? null,
    };
  }

  /**
   * Guarda (o renueva) la solicitud y envía el código. Repetirlo con el mismo
   * correo reemplaza el código y los datos: así se corrige una contraseña o se
   * pide otro código sin crear nada nuevo.
   */
  async request(datos: DatosDeRegistro, clientIp: string): Promise<SignupCodeSent> {
    this.exigirAbierto();
    const email = normalizeEmail(datos.email);
    const canonico = canonicalEmail(email);
    const clientKey = this.claveDeConexion(clientIp);
    const ahora = new Date();

    // La derivación cuesta: se hace antes de la transacción para no alargar el bloqueo.
    const passwordHash = await hashPassword(datos.password);
    const codigo = generarCodigo();

    const { existente } = await this.prisma.$transaction(async (tx) => {
      await bloquear(tx, canonico);

      const recientes = await tx.signupRequest.count({
        where: { clientKey, lastSentAt: { gt: new Date(ahora.getTime() - HORA_MS) } },
      });
      if (recientes >= SIGNUP_LIMITS.requestsPerClientPerHour) {
        throw limite(HORA_MS / 1000);
      }
      const cuentasHoy = await tx.signupRequest.count({
        where: { clientKey, verifiedAt: { gt: new Date(ahora.getTime() - DIA_MS) } },
      });
      if (cuentasHoy >= SIGNUP_LIMITS.accountsPerClientPerDay) {
        throw limite(DIA_MS / 1000);
      }

      const previa = await tx.signupRequest.findUnique({ where: { emailNormalized: email } });
      const ventanaVigente =
        previa !== null && previa.windowStartedAt.getTime() > ahora.getTime() - HORA_MS;
      if (previa) {
        const espera =
          previa.lastSentAt.getTime() + SIGNUP_LIMITS.resendAfterSeconds * 1000 - ahora.getTime();
        if (espera > 0) {
          throw limite(Math.ceil(espera / 1000));
        }
        if (ventanaVigente && previa.sendCount >= SIGNUP_LIMITS.codesPerEmailPerHour) {
          throw limite(
            Math.ceil((previa.windowStartedAt.getTime() + HORA_MS - ahora.getTime()) / 1000),
          );
        }
      }

      const existente = await this.cuentaDelMismoBuzon(tx, email);
      const comun = {
        emailCanonical: canonico,
        displayName: datos.displayName.trim(),
        passwordHash,
        codeExpiresAt: new Date(ahora.getTime() + SIGNUP_LIMITS.codeTtlSeconds * 1000),
        failedAttempts: 0,
        lastSentAt: ahora,
        clientKey,
      };
      // El código solo vale si se envió: a un correo que ya tiene cuenta no se le
      // manda, así que su hash queda sin código que lo cumpla.
      if (previa) {
        await tx.signupRequest.update({
          where: { id: previa.id },
          data: {
            ...comun,
            codeHash: hashDeCodigo(previa.id, existente ? generarCodigo() : codigo),
            sendCount: ventanaVigente ? { increment: 1 } : 1,
            ...(ventanaVigente ? {} : { windowStartedAt: ahora }),
          },
        });
      } else {
        const id = randomUUID();
        await tx.signupRequest.create({
          data: {
            id,
            emailNormalized: email,
            ...comun,
            codeHash: hashDeCodigo(id, existente ? generarCodigo() : codigo),
            sendCount: 1,
            windowStartedAt: ahora,
          },
        });
      }
      return { existente };
    });

    await this.mail.send(
      existente
        ? correoDeCuentaExistente(email)
        : correoDeCodigo(email, codigo, SIGNUP_LIMITS.codeTtlSeconds / 60),
    );
    this.logger.log(
      `código de registro enviado ${dominioDe(email)}${existente ? ' (cuenta existente)' : ''}`,
    );

    return {
      expiresInSeconds: SIGNUP_LIMITS.codeTtlSeconds,
      resendAfterSeconds: SIGNUP_LIMITS.resendAfterSeconds,
    };
  }

  /**
   * Comprueba el código y, si es el vigente, crea la cuenta con el plan Gratuito.
   * Devuelve el id de la cuenta para abrirle la sesión.
   *
   * Un código equivocado se anota fuera de la transacción que crea la cuenta: si
   * se anotara dentro, el rechazo la desharía y los intentos nunca subirían.
   */
  async verify(emailBruto: string, codigo: string, requestId?: string): Promise<string> {
    this.exigirAbierto();
    const email = normalizeEmail(emailBruto);
    const canonico = canonicalEmail(email);

    const resultado = await this.prisma.$transaction(
      async (tx): Promise<ResultadoDeVerificacion> => {
        await bloquear(tx, canonico);
        const ahora = new Date();
        const solicitud = await tx.signupRequest.findUnique({ where: { emailNormalized: email } });
        if (!solicitud || solicitud.codeExpiresAt <= ahora) {
          return { tipo: 'vencido' };
        }
        if (!coincide(solicitud.codeHash, hashDeCodigo(solicitud.id, codigo))) {
          const intentos = solicitud.failedAttempts + 1;
          const agotado = intentos >= SIGNUP_LIMITS.attemptsPerCode;
          await tx.signupRequest.update({
            where: { id: solicitud.id },
            data: { failedAttempts: intentos, ...(agotado ? { codeExpiresAt: ahora } : {}) },
          });
          return agotado
            ? { tipo: 'vencido' }
            : { tipo: 'incorrecto', restantes: SIGNUP_LIMITS.attemptsPerCode - intentos };
        }

        // El código es de un solo uso, salga como salga lo que sigue.
        await tx.signupRequest.update({
          where: { id: solicitud.id },
          data: { codeExpiresAt: ahora, failedAttempts: 0 },
        });
        if (await this.cuentaDelMismoBuzon(tx, email)) {
          return { tipo: 'existente' };
        }

        const organizationId = await this.organizacionDeDestino(tx);
        const user = await tx.user.create({
          data: {
            emailNormalized: email,
            displayName: solicitud.displayName,
            passwordHash: solicitud.passwordHash,
            passwordSetAt: ahora,
            status: UserStatus.ACTIVE,
          },
        });
        await tx.organizationMembership.create({
          data: {
            organizationId,
            userId: user.id,
            roleCode: SYSTEM_ROLE.MEMBER,
            planCode: PLAN.GRATUITO,
            // Sin vencimiento: la prueba es única y después convierte con marca (ADR-0023).
            planExpiresOn: null,
          },
        });
        await tx.auditEvent.create({
          data: {
            organizationId,
            actorUserId: user.id,
            // La misma acción que un alta de un administrador: el panel comercial
            // cuenta las altas en Gratuito por ella.
            action: 'member.created',
            entityType: 'user',
            entityId: user.id,
            ...(requestId !== undefined ? { requestId } : {}),
            metadata: {
              role: SYSTEM_ROLE.MEMBER,
              planCode: PLAN.GRATUITO,
              planExpiresOn: null,
              source: 'signup',
            },
          },
        });
        await tx.signupRequest.update({
          where: { id: solicitud.id },
          data: { verifiedAt: ahora },
        });
        return { tipo: 'creada', userId: user.id };
      },
    );

    switch (resultado.tipo) {
      case 'creada':
        this.logger.log(`cuenta creada por registro user=${resultado.userId}`);
        return resultado.userId;
      case 'vencido':
        throw new BadRequestException({ code: 'SIGNUP_CODE_EXPIRED' });
      case 'incorrecto':
        throw new BadRequestException({
          code: 'SIGNUP_CODE_INVALID',
          meta: { attemptsLeft: resultado.restantes },
        });
      case 'existente':
        // Quien llega aquí demostró que el buzón es suyo: se le puede decir.
        throw new ConflictException({ code: 'SIGNUP_EMAIL_TAKEN' });
    }
  }

  private exigirAbierto(): void {
    if (!this.isEnabled()) {
      throw new ServiceUnavailableException({ code: 'SIGNUP_UNAVAILABLE' });
    }
  }

  /**
   * Si ya hay una cuenta con este correo o con un alias del mismo buzón. Se piden
   * a la base los pocos candidatos posibles y se comparan aquí, con la misma
   * función que normaliza la solicitud.
   */
  private async cuentaDelMismoBuzon(tx: Prisma.TransactionClient, email: string): Promise<boolean> {
    const canonico = canonicalEmail(email);
    const { prefix, domains } = canonicalCandidates(email);
    const candidatos = await tx.user.findMany({
      where: {
        OR: [
          { emailNormalized: email },
          ...domains.map((dominio) => ({
            emailNormalized: { startsWith: prefix, endsWith: `@${dominio}` },
          })),
        ],
      },
      select: { emailNormalized: true },
    });
    return candidatos.some(
      (candidato) =>
        candidato.emailNormalized === email ||
        canonicalEmail(candidato.emailNormalized) === canonico,
    );
  }

  private async organizacionDeDestino(tx: Prisma.TransactionClient): Promise<string> {
    const configurada = this.config.get('SIGNUP_ORGANIZATION_ID', { infer: true }).trim();
    const organizacion = await tx.organization.findFirst({
      where: { status: 'ACTIVE', ...(configurada ? { id: configurada } : {}) },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    const plan = await tx.membershipPlan.findUnique({
      where: { code: PLAN.GRATUITO },
      select: { isActive: true },
    });
    if (!organizacion || plan?.isActive !== true) {
      // Mal configurado: no es culpa de quien se registra, y el código ya se gastó.
      this.logger.error('registro sin organización activa o sin plan Gratuito activo');
      throw new ServiceUnavailableException({ code: 'SIGNUP_UNAVAILABLE' });
    }
    return organizacion.id;
  }

  /** HMAC de la IP con el secreto del servidor: sirve para contar, no para saber quién es. */
  private claveDeConexion(ip: string): string {
    return createHmac('sha256', this.config.get('FINGERPRINT_SECRET', { infer: true }))
      .update(`signup:${ip}`)
      .digest('hex');
  }
}

/** Serializa lo que toca a un mismo buzón: dos pestañas no crean dos cuentas. */
async function bloquear(tx: Prisma.TransactionClient, canonico: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`eecc:signup:${canonico}`}, 0))`;
}

function generarCodigo(): string {
  return String(randomInt(0, 10 ** SIGNUP_LIMITS.codeDigits)).padStart(
    SIGNUP_LIMITS.codeDigits,
    '0',
  );
}

export function hashDeCodigo(solicitudId: string, codigo: string): string {
  return createHash('sha256').update(`${solicitudId}:${codigo}`).digest('hex');
}

function coincide(guardado: string, calculado: string): boolean {
  const a = Buffer.from(guardado, 'hex');
  const b = Buffer.from(calculado, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

function limite(segundos: number): HttpException {
  return new HttpException(
    { code: 'SIGNUP_RATE_LIMITED', meta: { retryAfterSeconds: Math.max(1, Math.ceil(segundos)) } },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}

function dominioDe(email: string): string {
  return `dominio=${email.slice(email.lastIndexOf('@'))}`;
}
