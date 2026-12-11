import { plainToInstance } from 'class-transformer';

import { isValidTimeZone } from '../common/time/business-date';
import { parseSuperAdminBootstrap } from '../modules/access/super-admins';
import {
  IsEnum,
  IsIn,
  IsInt,
  IsString,
  IsUrl,
  Matches,
  Max,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

export enum NodeEnvironment {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

/**
 * Configuración validada al arrancar. Ningún valor por defecto contiene secretos:
 * las claves deben llegar por variables de entorno.
 */
export class AppConfig {
  @IsEnum(NodeEnvironment)
  NODE_ENV: NodeEnvironment = NodeEnvironment.Development;

  @IsInt()
  @Min(1)
  @Max(65535)
  PORT = 3000;

  @IsString()
  @MinLength(1)
  DATABASE_URL!: string;

  @IsUrl({ require_tld: false, protocols: ['http', 'https'] })
  WORKER_BASE_URL = 'http://127.0.0.1:8000';

  @IsInt()
  @Min(1000)
  @Max(600000)
  WORKER_TIMEOUT_MS = 120000;

  @IsInt()
  @Min(1024)
  @Max(536870912)
  MAX_UPLOAD_BYTES = 52428800;

  /** Clave HMAC del fingerprint por organización. Vive en el gestor de secretos. */
  @IsString()
  @MinLength(32)
  FINGERPRINT_SECRET!: string;

  @IsString()
  @MinLength(1)
  STORAGE_ROOT = 'storage';

  @IsString()
  @MinLength(1)
  PROFILE_VERSION = 'statements-2026.10.26';

  /** Orígenes autorizados del navegador, separados por coma. Vacío desactiva CORS. */
  @IsString()
  CORS_ORIGINS = '';

  /**
   * Cuenta inicial que se crea **solo si la base no tiene ningún usuario**.
   *
   * Sirve para un despliegue nuevo en un PaaS, donde la base solo es accesible
   * desde dentro y no habría forma de sembrarla. Vacías, no se hace nada.
   */
  @IsString()
  BOOTSTRAP_ADMIN_EMAIL = '';

  @IsString()
  BOOTSTRAP_ADMIN_PASSWORD = '';

  /**
   * Superadministradores que el arranque asegura: `correo:contraseña` separados
   * por coma. Crea los que falten con esa contraseña inicial y promueve los que
   * existan sin tocar la suya; repetirlo no cambia nada (ADR-0016).
   *
   * Existe por la misma razón que `BOOTSTRAP_ADMIN_*`: en un PaaS la base solo es
   * accesible desde dentro. Retírala en cuanto las personas entren y cambien su
   * contraseña. Vacía: no hace nada.
   */
  @IsString()
  BOOTSTRAP_SUPER_ADMINS = '';

  /**
   * Dominios de correo admitidos al crear una cuenta o cambiarle el correo,
   * separados por coma. Vacío admite cualquiera.
   *
   * No afecta al inicio de sesión: una cuenta que ya existe sigue pudiendo entrar,
   * para que ajustar la lista no deje fuera a nadie de golpe.
   */
  @IsString()
  ALLOWED_EMAIL_DOMAINS = 'hotmail.com,empresa.pe,eecc.local';

  /**
   * Documentos que conserva cada persona (y cada credencial de servicio, como su
   * propio grupo). Al superarlo, los más antiguos se borran enteros: fila y
   * archivos. El mismo cupo para cualquiera, sin importar su membresía
   * (ADR-0007; ADR-0016 lo había vuelto por-plan y se revirtió).
   */
  @IsInt()
  @Min(1)
  @Max(100)
  RETAINED_STATEMENTS_PER_USER = 3;

  /**
   * Páginas que un plan Gratuito convierte con marca de agua cuando el archivo
   * pasa lo que le queda de sus páginas gratis (ADR-0023). Un archivo más largo
   * se rechaza, para que nadie convierta documentos grandes sin pagar.
   */
  @IsInt()
  @Min(1)
  @Max(100)
  FREE_WATERMARK_MAX_PAGES = 5;

  /**
   * Teléfono de soporte que muestran los avisos de error, para que quien llame
   * pueda dictar el código y la referencia. Vacío: los avisos dicen que se avise
   * a un administrador. Se publica sin sesión en `GET /v1/support`.
   */
  @IsString()
  @Matches(/^[+\d\s()-]{0,32}$/, {
    message: 'SUPPORT_PHONE solo admite dígitos, espacios, +, - y paréntesis',
  })
  SUPPORT_PHONE = '';

  /**
   * Zona horaria en la que se cuentan los días de vigencia de una membresía: un
   * plan que vence «el 20» vale todo el 20 en esta zona, corra el servidor donde
   * corra (ADR-0017).
   */
  @IsString()
  @MinLength(1)
  BUSINESS_TIMEZONE = 'America/Lima';

  /** Base opcional para estimar el costo variable de páginas registradas, en soles. */
  @IsString()
  @Matches(/^(?:\d{1,6}(?:\.\d{1,8})?)?$/)
  COMMERCIAL_ESTIMATED_COST_PEN_PER_PAGE = '';

  /**
   * Carpeta con el frontend ya compilado. Vacío significa no servirlo.
   *
   * Servir la página desde la propia API la deja en el mismo origen que `/v1`, que
   * es lo que permite que la cookie de sesión sea `SameSite=Lax`: en dominios
   * distintos el navegador no la enviaría y nadie podría entrar.
   */
  @IsString()
  STATIC_ROOT = '';

  /**
   * Horas que dura una sesión de navegador. Corta a propósito: son documentos
   * financieros y un equipo compartido no debería quedar abierto de un día para otro.
   */
  @IsInt()
  @Min(1)
  @Max(720)
  SESSION_TTL_HOURS = 12;

  /**
   * Registro abierto (ADR-0024): `false` lo cierra al instante, por ejemplo ante
   * un abuso, sin tocar el código. Aunque valga `true`, en producción solo
   * funciona si hay con qué enviar el código por correo (`RESEND_API_KEY`).
   */
  @IsIn(['true', 'false'])
  SIGNUP_ENABLED = 'true';

  /**
   * Organización a la que entran las cuentas que se registran solas. Vacía: la
   * organización activa más antigua, que es la única en un despliegue normal.
   */
  @IsString()
  @Matches(/^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?$/i, {
    message: 'SIGNUP_ORGANIZATION_ID debe ser un UUID o quedar vacía',
  })
  SIGNUP_ORGANIZATION_ID = '';

  /**
   * Clave del servicio de correo (Resend) con la que se envía el código del
   * registro. Vacía: en producción el registro queda apagado; fuera de ella el
   * código se escribe en la consola de la API para poder probarlo.
   */
  @IsString()
  RESEND_API_KEY = '';

  /** Remitente de esos correos, p. ej. `ATLAS <no-responder@atlasgo.pro>`. */
  @IsString()
  EMAIL_FROM = '';
}

/** Lista explícita: nunca se responde con comodín a un origen desconocido. */
export function parseCorsOrigins(value: string): string[] {
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

/** `" @Empresa.PE , hotmail.com"` → `["empresa.pe", "hotmail.com"]`. */
export function parseEmailDomains(value: string): string[] {
  return value
    .split(',')
    .map((dominio) => dominio.trim().toLowerCase().replace(/^@/, ''))
    .filter((dominio) => dominio.length > 0);
}

/**
 * Coincidencia exacta con lo que va tras la última arroba: `empresa.pe` no admite
 * `otra.empresa.pe` ni `empresa.pe.falso.com`. Una lista vacía lo admite todo.
 */
export function isEmailDomainAllowed(email: string, dominios: readonly string[]): boolean {
  if (dominios.length === 0) {
    return true;
  }
  const dominio = email.trim().toLowerCase().split('@').pop() ?? '';
  return dominios.includes(dominio);
}

const NUMERIC_KEYS = new Set<keyof AppConfig>([
  'PORT',
  'WORKER_TIMEOUT_MS',
  'MAX_UPLOAD_BYTES',
  'SESSION_TTL_HOURS',
  'RETAINED_STATEMENTS_PER_USER',
  'FREE_WATERMARK_MAX_PAGES',
]);

export function validateConfig(raw: Record<string, unknown>): AppConfig {
  const coerced: Record<string, unknown> = { ...raw };
  for (const key of NUMERIC_KEYS) {
    const value = coerced[key];
    if (typeof value === 'string' && value.trim() !== '') {
      coerced[key] = Number(value);
    }
  }

  const config = plainToInstance(AppConfig, coerced, { excludeExtraneousValues: false });
  const errors = validateSync(config, { skipMissingProperties: false, whitelist: false });
  const fields = errors.map((error) => error.property);
  if (!fields.includes('BUSINESS_TIMEZONE') && !isValidTimeZone(config.BUSINESS_TIMEZONE)) {
    fields.push('BUSINESS_TIMEZONE');
  }
  if (!fields.includes('BOOTSTRAP_SUPER_ADMINS')) {
    try {
      parseSuperAdminBootstrap(config.BOOTSTRAP_SUPER_ADMINS);
    } catch {
      // Solo el nombre: el valor lleva contraseñas.
      fields.push('BOOTSTRAP_SUPER_ADMINS');
    }
  }
  if (fields.length > 0) {
    throw new Error(`Configuración inválida en: ${fields.join(', ')}`);
  }
  return config;
}
