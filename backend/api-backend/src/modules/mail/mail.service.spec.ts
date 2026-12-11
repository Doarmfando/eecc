import { HttpException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';

import type { AppConfig } from '../../config/app-config';
import { MailService } from './mail.service';

const MENSAJE = { to: 'ana@gmail.com', subject: 'Asunto', text: 'Texto', html: '<p>Texto</p>' };

function construir(valores: Partial<Record<keyof AppConfig, string>>): MailService {
  const config = {
    get: (clave: keyof AppConfig) => valores[clave] ?? '',
  } as unknown as ConfigService<AppConfig, true>;
  return new MailService(config);
}

async function codigoDeRechazo(promesa: Promise<unknown>): Promise<unknown> {
  try {
    await promesa;
  } catch (error) {
    if (error instanceof HttpException) return error.getResponse();
    throw error;
  }
  throw new Error('se esperaba un rechazo');
}

describe('MailService', () => {
  const fetchOriginal = global.fetch;
  afterEach(() => {
    global.fetch = fetchOriginal;
    jest.restoreAllMocks();
  });

  it('con clave y remitente envía por Resend, con la clave como Bearer', async () => {
    const fetchSimulado = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    global.fetch = fetchSimulado;
    const service = construir({
      NODE_ENV: 'production',
      RESEND_API_KEY: 're_clave',
      EMAIL_FROM: 'ATLAS <no-responder@atlasgo.pro>',
    });

    expect(service.isConfigured()).toBe(true);
    expect(service.canDeliver()).toBe(true);
    await service.send(MENSAJE);

    expect(fetchSimulado).toHaveBeenCalledWith(
      'https://api.resend.com/emails',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ authorization: 'Bearer re_clave' }) as unknown,
      }),
    );
    const [, init] = fetchSimulado.mock.calls[0] as [string, { body: string }];
    expect(JSON.parse(init.body)).toEqual({
      from: 'ATLAS <no-responder@atlasgo.pro>',
      to: ['ana@gmail.com'],
      subject: 'Asunto',
      text: 'Texto',
      html: '<p>Texto</p>',
    });
  });

  it('en producción, el remitente de prueba de Resend no cuenta: el registro queda cerrado', async () => {
    const fetchSimulado = jest.fn();
    global.fetch = fetchSimulado;
    for (const remitente of ['onboarding@resend.dev', 'ATLAS <onboarding@resend.dev>']) {
      const service = construir({
        NODE_ENV: 'production',
        RESEND_API_KEY: 're_clave',
        EMAIL_FROM: remitente,
      });

      expect(service.isConfigured()).toBe(false);
      expect(service.canDeliver()).toBe(false);
      await expect(codigoDeRechazo(service.send(MENSAJE))).resolves.toEqual({
        code: 'EMAIL_NOT_CONFIGURED',
      });
    }
    expect(fetchSimulado).not.toHaveBeenCalled();
  });

  it('fuera de producción, el remitente de prueba de Resend sí envía', async () => {
    const fetchSimulado = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    global.fetch = fetchSimulado;
    const service = construir({
      NODE_ENV: 'development',
      RESEND_API_KEY: 're_clave',
      EMAIL_FROM: 'ATLAS <onboarding@resend.dev>',
    });

    expect(service.isConfigured()).toBe(true);
    await service.send(MENSAJE);
    expect(fetchSimulado).toHaveBeenCalledTimes(1);
  });

  it('si el proveedor lo rechaza, EMAIL_SEND_FAILED', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 422 });
    const service = construir({ RESEND_API_KEY: 're_clave', EMAIL_FROM: 'a@b.pe' });

    await expect(codigoDeRechazo(service.send(MENSAJE))).resolves.toEqual({
      code: 'EMAIL_SEND_FAILED',
    });
  });

  it('si no hay red, EMAIL_SEND_FAILED', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('sin red'));
    const service = construir({ RESEND_API_KEY: 're_clave', EMAIL_FROM: 'a@b.pe' });

    await expect(codigoDeRechazo(service.send(MENSAJE))).resolves.toEqual({
      code: 'EMAIL_SEND_FAILED',
    });
  });

  it('en producción sin clave no hay envío posible', async () => {
    const service = construir({ NODE_ENV: 'production' });

    expect(service.canDeliver()).toBe(false);
    await expect(codigoDeRechazo(service.send(MENSAJE))).resolves.toEqual({
      code: 'EMAIL_NOT_CONFIGURED',
    });
  });

  it('fuera de producción sin clave lo escribe en la consola y no llama a nadie', async () => {
    const fetchSimulado = jest.fn();
    global.fetch = fetchSimulado;
    const service = construir({ NODE_ENV: 'development' });

    expect(service.isConfigured()).toBe(false);
    expect(service.canDeliver()).toBe(true);
    await service.send(MENSAJE);
    expect(fetchSimulado).not.toHaveBeenCalled();
  });
});
