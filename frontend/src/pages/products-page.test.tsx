import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SessionUser } from '@/lib/session-client';
import { BASIC_USER, renderWithProviders } from '@/test/render';

import { ProductsPage } from './products-page';

function plan(code: string, extra: Record<string, unknown>): Record<string, unknown> {
  return {
    code,
    name: code === 'GRATUITO' ? 'ATLAS Gratuito' : 'ATLAS Personal',
    description: '',
    maxPagesPerDocument: 1000,
    monthlyPageQuota: 3,
    trialOneTime: false,
    features: [],
    isDefault: false,
    priceCents: 0,
    currency: 'PEN',
    ...extra,
  };
}

const GRATUITO = plan('GRATUITO', { monthlyPageQuota: 3, trialOneTime: true, isDefault: true });
const PERSONAL = plan('PERSONAL', { monthlyPageQuota: 50, priceCents: 1990 });

function producto(code: string, extra: Record<string, unknown>): Record<string, unknown> {
  return {
    code,
    name: code,
    description: '',
    pricing: 'PACKAGE',
    pageQuantity: null,
    minimumPages: null,
    priceCents: 0,
    currency: 'PEN',
    validityDays: 90,
    ...extra,
  };
}

const PRODUCTOS = [
  producto('RECARGA', {
    name: 'ATLAS Recargas',
    pricing: 'PER_PAGE',
    minimumPages: 20,
    priceCents: 15,
  }),
  producto('PROFESIONAL_500', {
    name: 'ATLAS Profesional 500',
    pageQuantity: 500,
    priceCents: 2990,
  }),
  producto('PROFESIONAL_2000', {
    name: 'ATLAS Profesional 2000',
    pageQuantity: 2000,
    priceCents: 5990,
  }),
];

function stubCatalogo(planes: unknown[]): void {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockImplementation((url: string) => {
      const cuerpo = url.includes('/v1/plans')
        ? planes
        : url.includes('/v1/commercial-products')
          ? PRODUCTOS
          : {};
      return Promise.resolve(new Response(JSON.stringify(cuerpo), { status: 200 }));
    }),
  );
}

const USUARIO_GRATUITO: SessionUser = {
  ...BASIC_USER,
  plan: { ...(BASIC_USER.plan as NonNullable<SessionUser['plan']>), code: 'GRATUITO' },
};

afterEach(() => vi.unstubAllGlobals());

describe('Planes y precios', () => {
  it('presenta los cuatro productos con su mensaje y los precios del catálogo', async () => {
    stubCatalogo([GRATUITO]);
    renderWithProviders(<ProductsPage />, { usuario: USUARIO_GRATUITO });

    const gratuito = await screen.findByRole('article', { name: 'ATLAS Gratuito' });
    expect(gratuito).toHaveTextContent('Conoce lo que ATLAS puede hacer por ti.');
    expect(gratuito).toHaveTextContent('3 páginas, una sola vez');
    expect(gratuito).toHaveTextContent('Tu membresía');
    expect(within(gratuito).getByText('Centro Financiero')).toBeInTheDocument();
    expect(gratuito).toHaveTextContent('Convierte PDF a Excel');
    expect(gratuito).toHaveTextContent('Descarga tu archivo');

    // Personal sigue retirado del catálogo: se presenta, pero sin precio.
    const personal = screen.getByRole('article', { name: 'ATLAS Personal' });
    expect(personal).toHaveTextContent('Entiende tu dinero. Controla tus finanzas.');
    expect(personal).toHaveTextContent('Próximamente');
    expect(personal).toHaveTextContent('Todavía no se ofrece.');

    const recargas = screen.getByRole('article', { name: 'ATLAS Recargas' });
    expect(recargas).toHaveTextContent('Paga únicamente por la capacidad adicional que necesitas.');
    expect(recargas).toHaveTextContent(/0\.15 por página, desde 20/);
    expect(recargas).toHaveTextContent('Vencen a los 90 días');

    const profesional = screen.getByRole('article', { name: 'ATLAS Profesional' });
    expect(profesional).toHaveTextContent('Procesa más documentos en menos tiempo.');
    expect(profesional).toHaveTextContent(/500 páginas por S\/\s?29\.90/);
    expect(profesional).toHaveTextContent(/2,000 páginas por S\/\s?59\.90/);
    expect(profesional).toHaveTextContent('Procesa grandes volúmenes');
    expect(profesional).toHaveTextContent('Vigencia de 90 días');
    expect(profesional).toHaveTextContent('Pago único');
    expect(profesional).toHaveTextContent('Sin necesidad de suscripción');
    expect(profesional).toHaveTextContent('No habilita las vistas de Personal');

    // Sin página de saldo aparte.
    expect(screen.queryByRole('link', { name: /saldo/i })).not.toBeInTheDocument();
  });

  it('sin teléfono de soporte, los precios se coordinan con el administrador', async () => {
    stubCatalogo([GRATUITO]);
    renderWithProviders(<ProductsPage />, {
      usuario: { ...USUARIO_GRATUITO, supportPhone: null },
    });

    expect(
      await screen.findByText(
        /coordinar precios de recargas y suscripciones, pregunta a tu administrador/,
      ),
    ).toBeInTheDocument();
  });

  it('da el número de contacto para coordinar precios, con enlace a WhatsApp', async () => {
    stubCatalogo([GRATUITO, PERSONAL]);
    renderWithProviders(<ProductsPage />, {
      usuario: { ...USUARIO_GRATUITO, supportPhone: '944 532 822' },
    });

    const numero = await screen.findByRole('link', { name: '944 532 822' });
    expect(numero).toHaveAttribute('href', 'https://wa.me/51944532822');
    expect(numero.closest('p')).toHaveTextContent(
      /Para coordinar precios de recargas y suscripciones, escríbenos al 944 532 822/,
    );
  });

  it('con Personal a la venta, muestra su precio mensual y sus páginas', async () => {
    stubCatalogo([GRATUITO, PERSONAL]);
    renderWithProviders(<ProductsPage />, { usuario: USUARIO_GRATUITO });

    const personal = await screen.findByRole('article', { name: 'ATLAS Personal' });
    expect(personal).toHaveTextContent(/S\/\s?19\.90/);
    expect(personal).toHaveTextContent('al mes · 50 páginas por mes');
    expect(personal).not.toHaveTextContent('Próximamente');
    expect(personal).toHaveTextContent('Más completo');
    expect(personal).toHaveTextContent('Todo lo del Gratuito');
    expect(personal).toHaveTextContent('Herramientas de gestión personal');
    // Planes de 2026-12-07: la tarjeta ya no anuncia reemplazar ni eliminar del historial.
    expect(personal).not.toHaveTextContent(/Reemplazar y eliminar/);
  });
});
