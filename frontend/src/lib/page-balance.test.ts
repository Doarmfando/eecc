import { describe, expect, it } from 'vitest';

import {
  DIAS_DE_AVISO_DE_VENCIMIENTO,
  describirDiasRestantes,
  describirPaginas,
  diaEnLima,
  lotesPorVencer,
  proximoVencimiento,
  type PageLot,
} from './page-balance';

/** Medianoche de Lima del 10 de diciembre: el último día de vigencia es el 9. */
const FIN = '2026-12-10T05:00:00.000Z';

function lote(extra: Partial<PageLot> = {}): PageLot {
  return {
    id: 'lote-1',
    source: 'PURCHASE',
    planCode: null,
    productCode: 'PROFESIONAL_500',
    productName: 'ATLAS Profesional 500',
    quantity: 500,
    consumed: 380,
    held: 0,
    available: 120,
    startsAt: '2026-09-11T05:00:00.000Z',
    expiresAt: FIN,
    pricePaidCents: null,
    currency: null,
    paymentReference: null,
    note: null,
    registeredByName: null,
    createdAt: null,
    ...extra,
  };
}

describe('diaEnLima', () => {
  it('usa el día de Lima, no el de UTC', () => {
    // 04:30 UTC del 2 de diciembre son las 23:30 del 1 en Lima.
    expect(diaEnLima(new Date('2026-12-02T04:30:00.000Z'))).toBe('2026-12-01');
    expect(diaEnLima(new Date('2026-12-02T05:00:00.000Z'))).toBe('2026-12-02');
  });
});

describe('lotesPorVencer', () => {
  it('avisa justo en el límite del plazo y no un día antes', () => {
    expect(DIAS_DE_AVISO_DE_VENCIMIENTO).toBe(7);
    const enElLimite = lotesPorVencer([lote()], new Date('2026-12-02T12:00:00.000Z'));
    expect(enElLimite).toEqual([{ lote: lote(), diasRestantes: 7 }]);

    // A las 23:30 del 1 de diciembre en Lima faltan 8 días, aunque en UTC ya sea día 2.
    expect(lotesPorVencer([lote()], new Date('2026-12-02T04:30:00.000Z'))).toEqual([]);
  });

  it('cuenta 0 el último día y deja de avisar cuando ya venció', () => {
    expect(lotesPorVencer([lote()], new Date('2026-12-09T20:00:00.000Z'))[0]?.diasRestantes).toBe(
      0,
    );
    expect(lotesPorVencer([lote()], new Date('2026-12-10T05:00:00.000Z'))).toEqual([]);
  });

  it('no avisa de lotes agotados, sin vencimiento o con fecha ilegible', () => {
    const ahora = new Date('2026-12-08T12:00:00.000Z');
    expect(
      lotesPorVencer(
        [
          lote({ available: 0 }),
          lote({ source: 'TRIAL', expiresAt: null }),
          lote({ expiresAt: 'no es una fecha' }),
        ],
        ahora,
      ),
    ).toEqual([]);
  });

  it('respeta el orden en que llegan (FEFO) y deja fuera lo que vence después del plazo', () => {
    const periodo = lote({
      id: 'periodo',
      source: 'MEMBERSHIP_PERIOD',
      productName: null,
      expiresAt: '2026-12-06T05:00:00.000Z',
      available: 30,
    });
    const lejano = lote({ id: 'lejano', expiresAt: '2027-03-01T05:00:00.000Z' });
    const resultado = lotesPorVencer(
      [periodo, lote(), lejano],
      new Date('2026-12-04T15:00:00.000Z'),
    );
    expect(resultado.map(({ lote: l, diasRestantes }) => [l.id, diasRestantes])).toEqual([
      ['periodo', 1],
      ['lote-1', 5],
    ]);
  });
});

describe('textos', () => {
  it('describe los días que quedan', () => {
    expect(describirDiasRestantes(0)).toBe('hoy');
    expect(describirDiasRestantes(1)).toBe('mañana');
    expect(describirDiasRestantes(5)).toBe('en 5 días');
  });

  it('pone en singular una sola página', () => {
    expect(describirPaginas(1)).toBe('1 página');
    expect(describirPaginas(1200)).toBe('1,200 páginas');
  });

  it('resume en una línea el primer lote que vence', () => {
    expect(proximoVencimiento([lote()], new Date('2026-12-08T12:00:00.000Z'))).toBe(
      '120 páginas vencen mañana',
    );
    expect(proximoVencimiento([lote({ available: 1 })], new Date('2026-12-09T12:00:00.000Z'))).toBe(
      '1 página vence hoy',
    );
    expect(proximoVencimiento([lote()], new Date('2026-11-01T12:00:00.000Z'))).toBeNull();
  });
});
