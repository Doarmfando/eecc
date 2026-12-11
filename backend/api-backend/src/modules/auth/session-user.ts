import type { ConfigService } from '@nestjs/config';

import { addDaysToIsoDate, startOfBusinessDay } from '../../common/time/business-date';
import { parseEmailDomains, type AppConfig } from '../../config/app-config';
import { PLAN } from '../access/access-catalog';
import type { AuthenticatedUser } from './auth.service';
import type { SessionUserDto } from './dto/auth.dto';

/**
 * Lo que recibe el navegador de una sesión: al entrar, al consultarla y al
 * terminar el registro (ADR-0024), siempre con la misma forma.
 */
export function toSessionUserDto(
  user: AuthenticatedUser,
  config: ConfigService<AppConfig, true>,
): SessionUserDto {
  return {
    userId: user.userId,
    email: user.email,
    displayName: user.displayName,
    organizationId: user.organizationId,
    organizationName: user.organizationName,
    role: user.role,
    roleName: user.roleName,
    roleRank: user.roleRank,
    permissions: user.permissions,
    plan: {
      ...user.plan,
      accessEndsAt:
        user.plan.code === PLAN.PERSONAL && user.plan.expiresOn
          ? startOfBusinessDay(
              addDaysToIsoDate(user.plan.expiresOn, 1),
              config.get('BUSINESS_TIMEZONE', { infer: true }),
            ).toISOString()
          : null,
    },
    // El mismo cupo para cualquiera, sin importar su membresía (ADR-0007).
    retainedStatementsPerUser: config.get('RETAINED_STATEMENTS_PER_USER', { infer: true }),
    freeWatermarkMaxPages: config.get('FREE_WATERMARK_MAX_PAGES', { infer: true }),
    supportPhone: config.get('SUPPORT_PHONE', { infer: true }).trim() || null,
    allowedEmailDomains: parseEmailDomains(config.get('ALLOWED_EMAIL_DOMAINS', { infer: true })),
  };
}
