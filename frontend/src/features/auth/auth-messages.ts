import { ApiError } from '@/lib/api-error';

/**
 * Mensajes del acceso por código. Ni «usuario inexistente» ni «contraseña
 * incorrecta» se distinguen a propósito: decirlo confirmaría qué correos están
 * dados de alta.
 */
const MENSAJES_DE_LOGIN: Record<string, string> = {
  INVALID_CREDENTIALS: 'El correo o la contraseña no son correctos.',
  ACCOUNT_LOCKED:
    'La cuenta está bloqueada unos minutos por varios intentos fallidos. Vuelve a intentarlo después.',
  ACCOUNT_DISABLED: 'Esta cuenta está desactivada. Habla con quien administra tu organización.',
  NO_ACTIVE_MEMBERSHIP:
    'Tu cuenta no pertenece a ninguna organización activa. Habla con quien la administra.',
  NETWORK_ERROR: 'No se pudo contactar con el servidor. Revisa tu conexión y vuelve a intentarlo.',
};

export function mensajeDeLogin(error: unknown): string {
  if (error instanceof ApiError) {
    return MENSAJES_DE_LOGIN[error.code] ?? 'No se pudo iniciar sesión. Inténtalo de nuevo.';
  }
  return 'No se pudo iniciar sesión. Inténtalo de nuevo.';
}

/** «45 segundos», «2 minutos», «1 hora». */
export function describirEspera(segundos: number): string {
  if (segundos < 60) {
    return `${String(segundos)} ${segundos === 1 ? 'segundo' : 'segundos'}`;
  }
  const minutos = Math.ceil(segundos / 60);
  if (minutos < 60) {
    return `${String(minutos)} ${minutos === 1 ? 'minuto' : 'minutos'}`;
  }
  const horas = Math.ceil(minutos / 60);
  return `${String(horas)} ${horas === 1 ? 'hora' : 'horas'}`;
}

/** Errores del registro (ADR-0024), dichos como qué pasó y qué hacer. */
export function mensajeDeRegistro(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'No se pudo completar el registro. Inténtalo de nuevo.';
  }
  switch (error.code) {
    case 'SIGNUP_CODE_INVALID': {
      const quedan = error.meta?.attemptsLeft;
      return quedan === undefined
        ? 'Ese código no es correcto.'
        : `Ese código no es correcto. Te ${quedan === 1 ? 'queda 1 intento' : `quedan ${String(quedan)} intentos`}.`;
    }
    case 'SIGNUP_CODE_EXPIRED':
      return 'Ese código venció o ya no sirve. Pide uno nuevo.';
    case 'SIGNUP_RATE_LIMITED': {
      const espera = error.meta?.retryAfterSeconds;
      return espera === undefined
        ? 'Pediste demasiados códigos. Espera un momento antes de pedir otro.'
        : `Pediste demasiados códigos. Espera ${describirEspera(espera)} antes de pedir otro.`;
    }
    case 'SIGNUP_EMAIL_TAKEN':
      return 'Ya existe una cuenta con este correo. Inicia sesión con ella.';
    case 'EMAIL_SEND_FAILED':
      return 'No pudimos enviar el correo. Inténtalo de nuevo en unos minutos.';
    case 'SIGNUP_UNAVAILABLE':
    case 'EMAIL_NOT_CONFIGURED':
      return 'El registro no está disponible en este momento.';
    case 'VALIDATION_FAILED':
      return 'Revisa los datos: el correo debe ser válido y la contraseña tener al menos 12 caracteres.';
    case 'NETWORK_ERROR':
      return 'No se pudo contactar con el servidor. Revisa tu conexión y vuelve a intentarlo.';
    default:
      return 'No se pudo completar el registro. Inténtalo de nuevo.';
  }
}
