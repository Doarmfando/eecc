import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { PageLot } from '@/lib/page-balance';
import { BASIC_USER, renderWithProviders } from '@/test/render';

import { ExpiringLotsNotice } from './expiring-lots-notice';

function lote(extra: Partial<PageLot>): PageLot {
  return {
    id: 'lote-1',
    source: 'PURCHASE',
    planCode: null,
    productCode: 'RECARGA',
    productName: 'ATLAS Recargas',
    quantity: 40,
    consumed: 0,
    held: 0,
    available: 40,
    startsAt: '2026-09-11T05:00:00.000Z',
    expiresAt: '2026-12-10T05:00:00.000Z',
    pricePaidCents: 600,
    currency: 'PEN',
    paymentReference: null,
    note: null,
    registeredByName: null,
    createdAt: null,
    ...extra,
  };
}

const AHORA = new Date('2026-12-08T15:00:00.000Z');

describe('ExpiringLotsNotice', () => {
  it('lista cada lote por vencer con cuántas páginas le quedan y cuándo', () => {
    renderWithProviders(
      <ExpiringLotsNotice
        ahora={AHORA}
        lotes={[
          lote({
            id: 'periodo',
            source: 'MEMBERSHIP_PERIOD',
            productName: null,
            available: 1,
            expiresAt: '2026-12-09T05:00:00.000Z',
          }),
          lote({}),
        ]}
      />,
      { usuario: BASIC_USER },
    );

    const aviso = screen.getByRole('status');
    expect(aviso).toHaveTextContent('Tienes páginas por vencer');
    expect(aviso).toHaveTextContent(/1 página de .+ vence hoy/);
    expect(aviso).toHaveTextContent(/40 páginas de ATLAS Recargas vencen mañana/);
    expect(screen.getByRole('link', { name: 'Convertir un documento' })).toHaveAttribute(
      'href',
      '/',
    );
  });

  it('no muestra nada si ningún lote vence dentro del plazo', () => {
    renderWithProviders(
      <ExpiringLotsNotice
        ahora={AHORA}
        lotes={[lote({ expiresAt: '2027-02-01T05:00:00.000Z' })]}
      />,
      { usuario: BASIC_USER },
    );
    expect(screen.queryByText('Tienes páginas por vencer')).not.toBeInTheDocument();
  });
});
