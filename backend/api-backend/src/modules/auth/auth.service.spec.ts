import type { ConfigService } from '@nestjs/config';
import { HttpException } from '@nestjs/common';

import type { PrismaService } from '../../common/prisma/prisma.service';
import type { AppConfig } from '../../config/app-config';
import { AuthService } from './auth.service';

const MEMBRESIA = {
  organizationId: 'org-1',
  organization: { id: 'org-1', displayName: 'Organización' },
  planExpiresOn: null,
  trialUsedAt: null,
  monthlyPageQuotaOverride: null,
  role: {
    code: 'MEMBER',
    name: 'Usuario',
    rank: 10,
    permissions: [{ permissionCode: 'STATEMENTS_CONVERT' }],
  },
  plan: {
    code: 'GRATUITO',
    name: 'Gratuito',
    maxPagesPerDocument: 1000,
    monthlyPageQuota: 3,
    trialOneTime: true,
    features: [],
  },
};

function construir(usuario: unknown): {
  service: AuthService;
  crearSesion: jest.Mock;
  auditar: jest.Mock;
} {
  const crearSesion = jest.fn().mockResolvedValue({});
  const auditar = jest.fn().mockResolvedValue({});
  const tx = {
    session: { create: crearSesion },
    user: { update: jest.fn().mockResolvedValue({}) },
    auditEvent: { create: auditar },
  };
  const prisma = {
    user: { findUnique: jest.fn().mockResolvedValue(usuario) },
    $transaction: jest.fn((handler: (cliente: unknown) => Promise<unknown>) => handler(tx)),
  } as unknown as PrismaService;
  const valores: Record<string, unknown> = {
    SESSION_TTL_HOURS: 12,
    BUSINESS_TIMEZONE: 'America/Lima',
  };
  const config = { get: (clave: string) => valores[clave] } as unknown as ConfigService<
    AppConfig,
    true
  >;
  return { service: new AuthService(prisma, config), crearSesion, auditar };
}

describe('AuthService.openSession: la sesión que deja el registro', () => {
  it('abre la sesión de una cuenta activa con membresía, igual que al entrar', async () => {
    const { service, crearSesion, auditar } = construir({
      id: 'u1',
      emailNormalized: 'ana@gmail.com',
      displayName: 'Ana',
      status: 'ACTIVE',
      memberships: [MEMBRESIA],
    });

    const resultado = await service.openSession('u1', 'req-1');

    expect(resultado.token).toEqual(expect.any(String));
    expect(resultado.user).toMatchObject({
      userId: 'u1',
      organizationId: 'org-1',
      role: 'MEMBER',
      plan: { code: 'GRATUITO', trialAvailable: true, expired: false },
    });
    expect(crearSesion).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: 'u1', organizationId: 'org-1' }) as unknown,
    });
    expect(auditar).toHaveBeenCalledWith({
      data: expect.objectContaining({ action: 'session.started', requestId: 'req-1' }) as unknown,
    });
  });

  it.each([
    ['sin cuenta', null],
    ['desactivada', { id: 'u1', status: 'DISABLED', memberships: [MEMBRESIA] }],
    ['sin membresía activa', { id: 'u1', status: 'ACTIVE', memberships: [] }],
  ])('%s: no abre sesión', async (_caso, usuario) => {
    const { service, crearSesion } = construir(usuario);

    const error = await service.openSession('u1').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getResponse()).toEqual({ code: 'NO_ACTIVE_MEMBERSHIP' });
    expect(crearSesion).not.toHaveBeenCalled();
  });
});
