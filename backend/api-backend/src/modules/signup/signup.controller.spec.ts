import type { ConfigService } from '@nestjs/config';
import type { Response } from 'express';

import type { RequestWithContext } from '../../common/http/request-context';
import type { AppConfig } from '../../config/app-config';
import type { AuthService, AuthenticatedUser } from '../auth/auth.service';
import { SignupController } from './signup.controller';
import type { SignupService } from './signup.service';

const USUARIO = {
  userId: 'u1',
  email: 'ana@gmail.com',
  displayName: 'Ana',
  organizationId: 'org',
  organizationName: 'Org',
  role: 'MEMBER',
  roleName: 'Usuario',
  roleRank: 10,
  permissions: ['STATEMENTS_CONVERT'],
  plan: {
    code: 'GRATUITO',
    name: 'Gratuito',
    maxPagesPerDocument: 1000,
    monthlyPageQuota: 3,
    trialOneTime: true,
    trialAvailable: true,
    features: [],
    expiresOn: null,
    expired: false,
  },
} as AuthenticatedUser;

function construir(nodeEnv = 'production'): {
  controller: SignupController;
  signup: { request: jest.Mock; verify: jest.Mock; options: jest.Mock };
  auth: { openSession: jest.Mock };
} {
  const signup = {
    options: jest.fn().mockResolvedValue({ enabled: true, freePages: 3 }),
    request: jest.fn().mockResolvedValue({ expiresInSeconds: 900, resendAfterSeconds: 60 }),
    verify: jest.fn().mockResolvedValue('u1'),
  };
  const auth = {
    openSession: jest
      .fn()
      .mockResolvedValue({ token: 'token', expiresAt: new Date(), user: USUARIO }),
    sessionMaxAgeMs: (): number => 1000,
  };
  const valores: Record<string, unknown> = {
    NODE_ENV: nodeEnv,
    BUSINESS_TIMEZONE: 'America/Lima',
    RETAINED_STATEMENTS_PER_USER: 3,
    FREE_WATERMARK_MAX_PAGES: 5,
    SUPPORT_PHONE: '',
    ALLOWED_EMAIL_DOMAINS: '',
  };
  const config = { get: (clave: string) => valores[clave] } as unknown as ConfigService<
    AppConfig,
    true
  >;
  return {
    controller: new SignupController(
      signup as unknown as SignupService,
      auth as unknown as AuthService,
      config,
    ),
    signup,
    auth,
  };
}

describe('SignupController', () => {
  it('publica si el registro está abierto', async () => {
    await expect(construir().controller.options()).resolves.toEqual({
      enabled: true,
      freePages: 3,
    });
  });

  it('pide el código con la IP de la petición', async () => {
    const { controller, signup } = construir();
    const body = { email: 'ana@gmail.com', displayName: 'Ana', password: 'x'.repeat(12) };

    await controller.request(body, { ip: '203.0.113.7' } as RequestWithContext);

    expect(signup.request).toHaveBeenCalledWith(body, '203.0.113.7');
  });

  it('al verificar abre la sesión y deja la cookie segura en producción', async () => {
    const { controller, signup, auth } = construir();
    const cookie = jest.fn();

    const sesion = await controller.verify(
      { email: 'ana@gmail.com', code: '123456' },
      { requestId: 'req-1' } as RequestWithContext,
      { cookie } as unknown as Response,
    );

    expect(signup.verify).toHaveBeenCalledWith('ana@gmail.com', '123456', 'req-1');
    expect(auth.openSession).toHaveBeenCalledWith('u1', 'req-1');
    expect(cookie).toHaveBeenCalledWith(
      'eecc_session',
      'token',
      expect.objectContaining({ httpOnly: true, secure: true }),
    );
    expect(sesion).toMatchObject({
      userId: 'u1',
      plan: { code: 'GRATUITO', accessEndsAt: null },
      freeWatermarkMaxPages: 5,
      supportPhone: null,
      allowedEmailDomains: [],
    });
  });
});
