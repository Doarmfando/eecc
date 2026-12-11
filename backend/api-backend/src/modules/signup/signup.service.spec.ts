import { HttpException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';

import type { PrismaService } from '../../common/prisma/prisma.service';
import type { AppConfig } from '../../config/app-config';
import { verifyPassword } from '../auth/password-hash';
import type { MailMessage, MailService } from '../mail/mail.service';
import { SIGNUP_LIMITS, SignupService } from './signup.service';

const ORG = '22222222-2222-4222-8222-222222222222';
const OTRA_ORG = '44444444-4444-4444-8444-444444444444';
const IP = '203.0.113.7';
const CLAVE = 'una-contraseña-larga-de-prueba';

interface Solicitud {
  id: string;
  emailNormalized: string;
  emailCanonical: string;
  displayName: string;
  passwordHash: string;
  codeHash: string;
  codeExpiresAt: Date;
  failedAttempts: number;
  sendCount: number;
  windowStartedAt: Date;
  lastSentAt: Date;
  clientKey: string;
  verifiedAt: Date | null;
}

interface Usuario {
  id: string;
  emailNormalized: string;
  passwordHash?: string | null;
}

interface Entorno {
  service: SignupService;
  solicitudes: Map<string, Solicitud>;
  usuarios: Usuario[];
  membresias: Record<string, unknown>[];
  auditoria: Record<string, unknown>[];
  correos: MailMessage[];
  buscarOrganizacion: jest.Mock;
  bloqueos: jest.Mock;
}

type Filtro = Record<string, unknown>;

function cumpleFecha(valor: Date | null, condicion: unknown): boolean {
  const { gt } = condicion as { gt: Date };
  return valor !== null && valor > gt;
}

function cumpleCorreo(email: string, condicion: unknown): boolean {
  if (typeof condicion === 'string') {
    return email === condicion;
  }
  const { startsWith, endsWith } = condicion as { startsWith: string; endsWith: string };
  return email.startsWith(startsWith) && email.endsWith(endsWith);
}

function aplicar(solicitud: Solicitud, data: Filtro): void {
  for (const [clave, valor] of Object.entries(data)) {
    if (valor && typeof valor === 'object' && 'increment' in valor) {
      (solicitud as unknown as Record<string, number>)[clave] =
        ((solicitud as unknown as Record<string, number>)[clave] ?? 0) +
        (valor as { increment: number }).increment;
    } else {
      (solicitud as unknown as Record<string, unknown>)[clave] = valor;
    }
  }
}

function construir(
  opciones: {
    abierto?: string;
    entrega?: boolean;
    planActivo?: boolean;
    organizacion?: { id: string } | null;
    organizacionConfigurada?: string;
    usuarios?: Usuario[];
  } = {},
): Entorno {
  const solicitudes = new Map<string, Solicitud>();
  const usuarios: Usuario[] = [...(opciones.usuarios ?? [])];
  const membresias: Record<string, unknown>[] = [];
  const auditoria: Record<string, unknown>[] = [];
  const correos: MailMessage[] = [];
  const buscarOrganizacion = jest
    .fn()
    .mockResolvedValue(opciones.organizacion === undefined ? { id: ORG } : opciones.organizacion);
  const bloqueos = jest.fn().mockResolvedValue(1);
  const plan = {
    monthlyPageQuota: 3,
    isActive: opciones.planActivo ?? true,
  };

  const porId = (id: string): Solicitud => {
    const encontrada = [...solicitudes.values()].find((s) => s.id === id);
    if (!encontrada) throw new Error(`sin solicitud ${id}`);
    return encontrada;
  };

  const cliente = {
    $executeRaw: bloqueos,
    signupRequest: {
      count: jest.fn(({ where }: { where: Filtro }) =>
        Promise.resolve(
          [...solicitudes.values()].filter(
            (s) =>
              s.clientKey === where.clientKey &&
              (where.lastSentAt === undefined || cumpleFecha(s.lastSentAt, where.lastSentAt)) &&
              (where.verifiedAt === undefined || cumpleFecha(s.verifiedAt, where.verifiedAt)),
          ).length,
        ),
      ),
      findUnique: jest.fn(({ where }: { where: { emailNormalized: string } }) =>
        Promise.resolve(solicitudes.get(where.emailNormalized) ?? null),
      ),
      create: jest.fn(({ data }: { data: Omit<Solicitud, 'verifiedAt'> }) => {
        const fila: Solicitud = { ...data, verifiedAt: null };
        solicitudes.set(data.emailNormalized, fila);
        return Promise.resolve(fila);
      }),
      update: jest.fn(({ where, data }: { where: { id: string }; data: Filtro }) => {
        const fila = porId(where.id);
        aplicar(fila, data);
        return Promise.resolve(fila);
      }),
    },
    user: {
      findMany: jest.fn(({ where }: { where: { OR: { emailNormalized: unknown }[] } }) =>
        Promise.resolve(
          usuarios.filter((u) =>
            where.OR.some((condicion) =>
              cumpleCorreo(u.emailNormalized, condicion.emailNormalized),
            ),
          ),
        ),
      ),
      create: jest.fn(({ data }: { data: Omit<Usuario, 'id'> }) => {
        const usuario = { id: `usuario-${String(usuarios.length + 1)}`, ...data };
        usuarios.push(usuario);
        return Promise.resolve(usuario);
      }),
    },
    organization: { findFirst: buscarOrganizacion },
    organizationMembership: {
      create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
        membresias.push(data);
        return Promise.resolve(data);
      }),
    },
    auditEvent: {
      create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
        auditoria.push(data);
        return Promise.resolve(data);
      }),
    },
    membershipPlan: { findUnique: jest.fn().mockResolvedValue(plan) },
  };

  const prisma = {
    ...cliente,
    $transaction: jest.fn((handler: (tx: unknown) => Promise<unknown>) => handler(cliente)),
  } as unknown as PrismaService;

  const mail = {
    canDeliver: () => opciones.entrega ?? true,
    send: jest.fn((mensaje: MailMessage) => {
      correos.push(mensaje);
      return Promise.resolve();
    }),
  } as unknown as MailService;

  const valores: Record<string, string> = {
    SIGNUP_ENABLED: opciones.abierto ?? 'true',
    SIGNUP_ORGANIZATION_ID: opciones.organizacionConfigurada ?? '',
    FINGERPRINT_SECRET: 'f'.repeat(48),
  };
  const config = {
    get: (clave: string) => valores[clave],
  } as unknown as ConfigService<AppConfig, true>;

  return {
    service: new SignupService(prisma, mail, config),
    solicitudes,
    usuarios,
    membresias,
    auditoria,
    correos,
    buscarOrganizacion,
    bloqueos,
  };
}

function codigoDe(correo: MailMessage | undefined): string {
  const codigo = /^(\d{6}) /.exec(correo?.subject ?? '')?.[1];
  if (!codigo) throw new Error('el correo no trae código');
  return codigo;
}

/** Otro código de 6 dígitos que no es el enviado. */
function otroCodigo(codigo: string): string {
  return codigo === '000000' ? '111111' : '000000';
}

async function rechazo(promesa: Promise<unknown>): Promise<{ status: number; body: unknown }> {
  try {
    await promesa;
  } catch (error) {
    if (error instanceof HttpException) {
      return { status: error.getStatus(), body: error.getResponse() };
    }
    throw error;
  }
  throw new Error('se esperaba un rechazo');
}

const DATOS = { email: ' Ana.Perez@Gmail.com ', displayName: '  Ana Pérez ', password: CLAVE };

describe('SignupService: opciones del registro', () => {
  it('abierto, con las páginas de la prueba del catálogo', async () => {
    await expect(construir().service.options()).resolves.toEqual({
      enabled: true,
      freePages: 3,
    });
  });

  it('cerrado si se apagó con SIGNUP_ENABLED', async () => {
    const { service } = construir({ abierto: 'false' });
    expect(service.isEnabled()).toBe(false);
    await expect(service.options()).resolves.toMatchObject({ enabled: false });
  });

  it('cerrado si no hay con qué enviar el código', async () => {
    await expect(construir({ entrega: false }).service.options()).resolves.toMatchObject({
      enabled: false,
    });
  });

  it('cerrado si el plan Gratuito está inactivo en el catálogo', async () => {
    await expect(construir({ planActivo: false }).service.options()).resolves.toMatchObject({
      enabled: false,
    });
  });
});

describe('SignupService: pedir el código y crear la cuenta', () => {
  it('crea la cuenta Gratuita, de rol Usuario y sin vencimiento, al verificar el código', async () => {
    const entorno = construir();

    const enviado = await entorno.service.request(DATOS, IP);
    expect(enviado).toEqual({
      expiresInSeconds: SIGNUP_LIMITS.codeTtlSeconds,
      resendAfterSeconds: SIGNUP_LIMITS.resendAfterSeconds,
    });
    expect(entorno.correos).toHaveLength(1);
    expect(entorno.correos[0]?.to).toBe('ana.perez@gmail.com');
    // Ni el código ni la contraseña se guardan en claro.
    const solicitud = entorno.solicitudes.get('ana.perez@gmail.com');
    const codigo = codigoDe(entorno.correos[0]);
    expect(solicitud?.codeHash).not.toContain(codigo);
    expect(solicitud?.passwordHash).not.toContain(CLAVE);
    expect(solicitud?.emailCanonical).toBe('anaperez@gmail.com');
    expect(solicitud?.displayName).toBe('Ana Pérez');

    const userId = await entorno.service.verify('ana.perez@gmail.com', codigo, 'req-1');

    expect(entorno.usuarios).toEqual([
      expect.objectContaining({ id: userId, emailNormalized: 'ana.perez@gmail.com' }),
    ]);
    await expect(verifyPassword(CLAVE, entorno.usuarios[0]?.passwordHash ?? '')).resolves.toBe(
      true,
    );
    expect(entorno.membresias).toEqual([
      expect.objectContaining({
        organizationId: ORG,
        userId,
        roleCode: 'MEMBER',
        planCode: 'GRATUITO',
        planExpiresOn: null,
      }),
    ]);
    expect(entorno.auditoria).toEqual([
      expect.objectContaining({
        action: 'member.created',
        actorUserId: userId,
        requestId: 'req-1',
        metadata: expect.objectContaining({ planCode: 'GRATUITO', source: 'signup' }) as unknown,
      }),
    ]);
    expect(entorno.solicitudes.get('ana.perez@gmail.com')?.verifiedAt).toBeInstanceOf(Date);
    // Todo lo del mismo buzón pasa por el mismo bloqueo.
    expect(entorno.bloqueos).toHaveBeenCalled();
  });

  it('el código es de un solo uso', async () => {
    const entorno = construir();
    await entorno.service.request(DATOS, IP);
    const codigo = codigoDe(entorno.correos[0]);
    await entorno.service.verify(DATOS.email, codigo);

    await expect(rechazo(entorno.service.verify(DATOS.email, codigo))).resolves.toEqual({
      status: 400,
      body: { code: 'SIGNUP_CODE_EXPIRED' },
    });
    expect(entorno.usuarios).toHaveLength(1);
  });

  it('un código equivocado dice cuántos intentos quedan y el último lo hace caducar', async () => {
    const entorno = construir();
    await entorno.service.request(DATOS, IP);
    const codigo = codigoDe(entorno.correos[0]);
    const malo = otroCodigo(codigo);

    await expect(rechazo(entorno.service.verify(DATOS.email, malo))).resolves.toEqual({
      status: 400,
      body: {
        code: 'SIGNUP_CODE_INVALID',
        meta: { attemptsLeft: SIGNUP_LIMITS.attemptsPerCode - 1 },
      },
    });
    for (let intento = 2; intento < SIGNUP_LIMITS.attemptsPerCode; intento += 1) {
      await rechazo(entorno.service.verify(DATOS.email, malo));
    }
    await expect(rechazo(entorno.service.verify(DATOS.email, malo))).resolves.toMatchObject({
      body: { code: 'SIGNUP_CODE_EXPIRED' },
    });
    // Ni siquiera el código bueno sirve ya: hay que pedir otro.
    await expect(rechazo(entorno.service.verify(DATOS.email, codigo))).resolves.toMatchObject({
      body: { code: 'SIGNUP_CODE_EXPIRED' },
    });
    expect(entorno.usuarios).toHaveLength(0);
  });

  it('un código vencido no crea la cuenta', async () => {
    const entorno = construir();
    await entorno.service.request(DATOS, IP);
    const solicitud = entorno.solicitudes.get('ana.perez@gmail.com');
    if (solicitud) solicitud.codeExpiresAt = new Date(Date.now() - 1000);

    await expect(
      rechazo(entorno.service.verify(DATOS.email, codigoDe(entorno.correos[0]))),
    ).resolves.toMatchObject({ body: { code: 'SIGNUP_CODE_EXPIRED' } });
    expect(entorno.usuarios).toHaveLength(0);
  });

  it('sin solicitud previa, el código no vale', async () => {
    await expect(
      rechazo(construir().service.verify('nadie@gmail.com', '123456')),
    ).resolves.toMatchObject({ body: { code: 'SIGNUP_CODE_EXPIRED' } });
  });

  it('pedir otro código reemplaza el anterior y los datos', async () => {
    const entorno = construir();
    await entorno.service.request(DATOS, IP);
    const primero = codigoDe(entorno.correos[0]);
    const solicitud = entorno.solicitudes.get('ana.perez@gmail.com');
    if (solicitud) solicitud.lastSentAt = new Date(Date.now() - 61_000);

    await entorno.service.request({ ...DATOS, displayName: 'Ana P.' }, IP);
    const segundo = codigoDe(entorno.correos[1]);

    expect(entorno.solicitudes.get('ana.perez@gmail.com')).toMatchObject({
      sendCount: 2,
      displayName: 'Ana P.',
      failedAttempts: 0,
    });
    if (primero !== segundo) {
      await expect(rechazo(entorno.service.verify(DATOS.email, primero))).resolves.toMatchObject({
        body: { code: 'SIGNUP_CODE_INVALID' },
      });
    }
    await entorno.service.verify(DATOS.email, segundo);
    expect(entorno.usuarios[0]).toMatchObject({ displayName: 'Ana P.' });
  });
});

describe('SignupService: correos que ya tienen cuenta', () => {
  it('responde igual, pero manda un aviso en vez de un código', async () => {
    const entorno = construir({ usuarios: [{ id: 'u1', emailNormalized: 'ana.perez@gmail.com' }] });

    const enviado = await entorno.service.request(DATOS, IP);

    expect(enviado.expiresInSeconds).toBe(SIGNUP_LIMITS.codeTtlSeconds);
    expect(entorno.correos[0]?.subject).toMatch(/Ya tienes una cuenta/);
    expect(entorno.correos[0]?.text).not.toMatch(/\d{6}/);
  });

  it('un alias del mismo buzón (+etiqueta, puntos, googlemail) cuenta como la misma persona', async () => {
    const entorno = construir({ usuarios: [{ id: 'u1', emailNormalized: 'ana.perez@gmail.com' }] });

    await entorno.service.request({ ...DATOS, email: 'anaperez+promo@googlemail.com' }, IP);

    expect(entorno.correos[0]?.subject).toMatch(/Ya tienes una cuenta/);
  });

  it('si la cuenta aparece entre la solicitud y la verificación, no se duplica', async () => {
    const entorno = construir();
    await entorno.service.request(DATOS, IP);
    entorno.usuarios.push({ id: 'u-carrera', emailNormalized: 'anaperez+x@gmail.com' });

    await expect(
      rechazo(entorno.service.verify(DATOS.email, codigoDe(entorno.correos[0]))),
    ).resolves.toEqual({ status: 409, body: { code: 'SIGNUP_EMAIL_TAKEN' } });
    expect(entorno.membresias).toHaveLength(0);
  });
});

describe('SignupService: límites', () => {
  it('espera entre dos códigos al mismo correo', async () => {
    const entorno = construir();
    await entorno.service.request(DATOS, IP);

    const { status, body } = await rechazo(entorno.service.request(DATOS, IP));

    expect(status).toBe(429);
    expect(body).toMatchObject({ code: 'SIGNUP_RATE_LIMITED' });
    const espera = (body as { meta: { retryAfterSeconds: number } }).meta.retryAfterSeconds;
    expect(espera).toBeGreaterThan(0);
    expect(espera).toBeLessThanOrEqual(SIGNUP_LIMITS.resendAfterSeconds);
    expect(entorno.correos).toHaveLength(1);
  });

  it('no más de 5 códigos por hora al mismo correo; la ventana se renueva después', async () => {
    const entorno = construir();
    const atrasar = (): void => {
      const s = entorno.solicitudes.get('ana.perez@gmail.com');
      if (s) s.lastSentAt = new Date(Date.now() - 61_000);
    };
    for (let envio = 0; envio < SIGNUP_LIMITS.codesPerEmailPerHour; envio += 1) {
      await entorno.service.request(DATOS, `10.0.0.${String(envio)}`);
      atrasar();
    }

    await expect(rechazo(entorno.service.request(DATOS, '10.0.1.1'))).resolves.toMatchObject({
      status: 429,
    });

    const s = entorno.solicitudes.get('ana.perez@gmail.com');
    if (s) s.windowStartedAt = new Date(Date.now() - 61 * 60_000);
    await entorno.service.request(DATOS, '10.0.1.2');
    expect(entorno.solicitudes.get('ana.perez@gmail.com')?.sendCount).toBe(1);
  });

  it('no más de 10 solicitudes por hora desde la misma conexión', async () => {
    const entorno = construir();
    for (let n = 0; n < SIGNUP_LIMITS.requestsPerClientPerHour; n += 1) {
      await entorno.service.request({ ...DATOS, email: `persona${String(n)}@hotmail.com` }, IP);
    }

    await expect(
      rechazo(entorno.service.request({ ...DATOS, email: 'otra@hotmail.com' }, IP)),
    ).resolves.toMatchObject({ status: 429, body: { code: 'SIGNUP_RATE_LIMITED' } });
    // Desde otra conexión sí.
    await entorno.service.request({ ...DATOS, email: 'otra@hotmail.com' }, '198.51.100.1');
  });

  it('no más de 5 cuentas al día desde la misma conexión', async () => {
    const entorno = construir();
    for (let n = 0; n < SIGNUP_LIMITS.accountsPerClientPerDay; n += 1) {
      const email = `cuenta${String(n)}@outlook.com`;
      await entorno.service.request({ ...DATOS, email }, IP);
      await entorno.service.verify(email, codigoDe(entorno.correos.at(-1)));
    }

    await expect(
      rechazo(entorno.service.request({ ...DATOS, email: 'sexta@outlook.com' }, IP)),
    ).resolves.toMatchObject({ status: 429 });
    expect(entorno.usuarios).toHaveLength(SIGNUP_LIMITS.accountsPerClientPerDay);
  });

  it('la conexión se guarda como HMAC, nunca la IP', async () => {
    const entorno = construir();
    await entorno.service.request(DATOS, IP);

    const clave = entorno.solicitudes.get('ana.perez@gmail.com')?.clientKey ?? '';
    expect(clave).toMatch(/^[0-9a-f]{64}$/);
    expect(clave).not.toContain(IP);
  });
});

describe('SignupService: registro cerrado o mal configurado', () => {
  it('cerrado: no envía nada', async () => {
    const entorno = construir({ abierto: 'false' });

    await expect(rechazo(entorno.service.request(DATOS, IP))).resolves.toEqual({
      status: 503,
      body: { code: 'SIGNUP_UNAVAILABLE' },
    });
    await expect(rechazo(entorno.service.verify(DATOS.email, '123456'))).resolves.toMatchObject({
      status: 503,
    });
    expect(entorno.correos).toHaveLength(0);
  });

  it('sin organización activa no crea la cuenta', async () => {
    const entorno = construir({ organizacion: null });
    await entorno.service.request(DATOS, IP);

    await expect(
      rechazo(entorno.service.verify(DATOS.email, codigoDe(entorno.correos[0]))),
    ).resolves.toEqual({ status: 503, body: { code: 'SIGNUP_UNAVAILABLE' } });
    expect(entorno.usuarios).toHaveLength(0);
  });

  it('con SIGNUP_ORGANIZATION_ID entra en esa organización', async () => {
    const entorno = construir({
      organizacion: { id: OTRA_ORG },
      organizacionConfigurada: OTRA_ORG,
    });
    await entorno.service.request(DATOS, IP);
    await entorno.service.verify(DATOS.email, codigoDe(entorno.correos[0]));

    expect(entorno.buscarOrganizacion).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'ACTIVE', id: OTRA_ORG } }),
    );
    expect(entorno.membresias[0]).toMatchObject({ organizationId: OTRA_ORG });
  });
});
