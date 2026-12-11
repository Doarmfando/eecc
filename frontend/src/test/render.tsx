import { QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';

import { createQueryClient } from '@/app/query-client';
import { SessionContext, type SessionValue } from '@/app/session-context';
import { NotificationRegion } from '@/components/notifications/notification-region';
import { NotificationsProvider } from '@/components/notifications/notifications-provider';
import { AccessDialogProvider } from '@/features/auth/access-dialog';
import {
  puedeAdministrarPlanes,
  puedeGestionarCuentas,
  tieneFuncion,
} from '@/features/access/access';
import type { SessionUser } from '@/lib/session-client';

export const TEST_BASE_URL = 'http://127.0.0.1:3000';

export const TEST_USER: SessionUser = {
  userId: '11111111-1111-4111-8111-111111111111',
  email: 'persona@empresa.pe',
  displayName: 'Persona de prueba',
  organizationId: '22222222-2222-4222-8222-222222222222',
  organizationName: 'Organización de prueba',
  role: 'ADMIN',
  roleName: 'Administrador',
  roleRank: 50,
  permissions: ['STATEMENTS_CONVERT', 'USERS_MANAGE'],
  plan: {
    code: 'ATLAS',
    name: 'Atlas',
    maxPagesPerDocument: 1000,
    monthlyPageQuota: null,
    trialOneTime: false,
    trialAvailable: true,
    features: ['FINANCIAL_CALENDAR', 'FINANCIAL_CENTER', 'HISTORY'],
  },
  retainedStatementsPerUser: 3,
  supportPhone: '+51 999 888 777',
  allowedEmailDomains: ['hotmail.com', 'empresa.pe', 'eecc.local'],
};

/** Una persona con la membresía Básica: solo convierte, 3 documentos, 10 páginas al mes. */
export const BASIC_USER: SessionUser = {
  ...TEST_USER,
  role: 'MEMBER',
  roleName: 'Usuario',
  roleRank: 10,
  permissions: ['STATEMENTS_CONVERT'],
  plan: {
    code: 'BASICA',
    name: 'Básica',
    maxPagesPerDocument: 1000,
    monthlyPageQuota: 10,
    trialOneTime: false,
    trialAvailable: true,
    features: [],
  },
};

/**
 * Una persona con el plan Gratuito: 3 páginas de prueba, una sola vez, y lo que
 * pase de ahí con marca de agua hasta 5 páginas (ADR-0023).
 */
export const FREE_USER: SessionUser = {
  ...BASIC_USER,
  plan: {
    code: 'GRATUITO',
    name: 'Gratuito',
    maxPagesPerDocument: 1000,
    monthlyPageQuota: 3,
    trialOneTime: true,
    trialAvailable: false,
    features: [],
  },
  freeWatermarkMaxPages: 5,
};

/** Envuelve con los mismos proveedores que la aplicación real. */
export function renderWithProviders(
  ui: ReactElement,
  {
    usuario = TEST_USER,
    cerrar = () => Promise.resolve(),
    aviso = null,
    ruta = '/',
  }: {
    usuario?: SessionUser | null;
    cerrar?: SessionValue['cerrar'];
    aviso?: string | null;
    /** Ruta inicial, para las páginas que leen parámetros o estado de la navegación. */
    ruta?: string | { pathname: string; state?: unknown };
  } = {},
): RenderResult {
  const value: SessionValue = {
    baseUrl: TEST_BASE_URL,
    estado: usuario ? 'autenticado' : 'anonimo',
    usuario,
    establecer: () => undefined,
    cerrar,
    aviso,
    puedeAdministrar: puedeGestionarCuentas(usuario),
    puedeAdministrarPlanes: puedeAdministrarPlanes(usuario),
    tieneFuncion: (funcion) => tieneFuncion(usuario, funcion),
  };

  function Wrapper({ children }: { children: ReactNode }): ReactNode {
    return (
      <QueryClientProvider client={createQueryClient()}>
        <SessionContext value={value}>
          <NotificationsProvider>
            <AccessDialogProvider>
              <MemoryRouter initialEntries={[ruta]}>{children}</MemoryRouter>
            </AccessDialogProvider>
            <NotificationRegion />
          </NotificationsProvider>
        </SessionContext>
      </QueryClientProvider>
    );
  }

  return render(ui, { wrapper: Wrapper });
}
