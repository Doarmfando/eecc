import { describe, expect, it } from 'vitest';

import { ApiError } from '@/lib/api-error';

import { describirEspera, mensajeDeLogin, mensajeDeRegistro } from './auth-messages';

describe('describirEspera', () => {
  it.each([
    [1, '1 segundo'],
    [45, '45 segundos'],
    [60, '1 minuto'],
    [61, '2 minutos'],
    [3600, '1 hora'],
    [7200, '2 horas'],
  ])('%i s → %s', (segundos, texto) => {
    expect(describirEspera(segundos)).toBe(texto);
  });
});

describe('mensajeDeRegistro', () => {
  it('dice cuántos intentos quedan', () => {
    expect(
      mensajeDeRegistro(
        new ApiError('SIGNUP_CODE_INVALID', 400, 'r', undefined, { attemptsLeft: 1 }),
      ),
    ).toBe('Ese código no es correcto. Te queda 1 intento.');
    expect(mensajeDeRegistro(new ApiError('SIGNUP_CODE_INVALID', 400))).toBe(
      'Ese código no es correcto.',
    );
  });

  it('dice cuánto esperar antes de pedir otro código', () => {
    expect(
      mensajeDeRegistro(
        new ApiError('SIGNUP_RATE_LIMITED', 429, 'r', undefined, { retryAfterSeconds: 120 }),
      ),
    ).toBe('Pediste demasiados códigos. Espera 2 minutos antes de pedir otro.');
    expect(mensajeDeRegistro(new ApiError('SIGNUP_RATE_LIMITED', 429))).toMatch(/un momento/);
  });

  it.each([
    ['SIGNUP_CODE_EXPIRED', /Pide uno nuevo/],
    ['SIGNUP_EMAIL_TAKEN', /Inicia sesión/],
    ['EMAIL_SEND_FAILED', /No pudimos enviar el correo/],
    ['SIGNUP_UNAVAILABLE', /no está disponible/],
    ['EMAIL_NOT_CONFIGURED', /no está disponible/],
    ['VALIDATION_FAILED', /al menos 12 caracteres/],
    ['NETWORK_ERROR', /servidor/],
    ['OTRO_CODIGO', /No se pudo completar el registro/],
  ])('%s', (codigo, esperado) => {
    expect(mensajeDeRegistro(new ApiError(codigo, 400))).toMatch(esperado);
  });

  it('un error que no viene de la API también se explica', () => {
    expect(mensajeDeRegistro(new Error('x'))).toMatch(/No se pudo completar el registro/);
    expect(mensajeDeLogin(new Error('x'))).toMatch(/No se pudo iniciar sesión/);
    expect(mensajeDeLogin(new ApiError('INVALID_CREDENTIALS', 401))).toMatch(/no son correctos/);
    expect(mensajeDeLogin(new ApiError('RARO', 500))).toMatch(/No se pudo iniciar sesión/);
  });
});
