import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { statementFixture, transactionFixture } from '@/test/financial-fixtures';

import type { FinancialStatement } from '../types';
import { applyPrivacy, buildCards, HIDDEN_AMOUNT, maskDescription } from './cards';
import { drawCard } from './draw-card';
import { buildWrapped, describeCoverage, wrappedYears } from './wrapped-data';
import { WrappedLauncher } from './wrapped-launcher';

function doc(
  id: string,
  month: string,
  moneda: 'PEN' | 'USD' = 'PEN',
  extraDate?: string,
): FinancialStatement {
  const dates = [`${month}-05`, extraDate ?? `${month}-20`];
  return statementFixture({
    id,
    moneda,
    fechaPeriodo: month,
    movimientos: dates.map((date, index) =>
      transactionFixture({
        id: `${id}-${String(index)}`,
        statementId: id,
        currency: moneda,
        date,
        description: index === 0 ? 'ABONO CLIENTE 00123456' : 'PAGO PROVEEDOR',
        type: index === 0 ? 'ABONO' : 'CARGO',
        amountCents: index === 0 ? 500000 : 120050,
        balanceCents: Number(month.slice(5)) * 1000 + index,
        source: { page: 1, row: index + 1 },
      }),
    ),
  });
}

const STATEMENTS = [
  doc('ene', '2026-01', 'PEN', '2025-12-31'),
  doc('mar', '2026-03'),
  doc('usd', '2026-02', 'USD'),
];

describe('datos del Wrapped', () => {
  const data = buildWrapped(STATEMENTS, 'PEN', '2026');

  it('usa el año de la fecha del movimiento y una sola moneda', () => {
    expect(wrappedYears(STATEMENTS)).toEqual(['2026', '2025']);
    expect(data.analysis.totals).toMatchObject({
      count: 3,
      creditCents: 1000000,
      debitCents: 120050,
      netCents: 879950,
    });
    expect(data.topDebitMonth).toEqual({ month: '2026-03', debitCents: 120050 });
    expect(data.topBank).toEqual({ bankId: 'bcp', count: 3 });
  });

  it('declara la cobertura y no presenta el año como completo', () => {
    expect(data.coverage).toMatchObject({ months: ['2026-01', '2026-03'], complete: false });
    expect(describeCoverage(data)).toBe('Basado en 2 documentos · 2 de 12 meses (ene, mar)');
  });

  it('genera las once tarjetas, también sin datos', () => {
    expect(buildCards(data)).toHaveLength(11);
    const empty = buildCards(buildWrapped(STATEMENTS, 'PEN', '1999'));
    expect(empty).toHaveLength(11);
    expect(empty.find((card) => card.id === 'mes')?.items).toEqual([]);
  });
});

describe('privacidad al exportar', () => {
  const card = buildCards(buildWrapped(STATEMENTS, 'PEN', '2026')).find(
    (item) => item.id === 'frecuentes',
  )!;

  it('por defecto no salen descripciones; al incluirlas se ocultan los números', () => {
    const hidden = applyPrivacy(card, { hideAmounts: false, includeDescriptions: false });
    expect(JSON.stringify(hidden)).not.toMatch(/CLIENTE|PROVEEDOR/);
    const shown = applyPrivacy(card, { hideAmounts: false, includeDescriptions: true });
    expect(JSON.stringify(shown)).toContain('ABONO CLIENTE •••');
    expect(JSON.stringify(shown)).not.toContain('00123456');
    expect(maskDescription('TRF 193-2345678-0-45 a@b.pe')).not.toMatch(/\d{3}|@/);
  });

  it('puede ocultar todos los importes, y lo dibujado respeta la tarjeta filtrada', () => {
    const summary = buildCards(buildWrapped(STATEMENTS, 'PEN', '2026')).at(-1)!;
    const safe = applyPrivacy(summary, { hideAmounts: true, includeDescriptions: false });
    const painted: string[] = [];
    const gradient = { addColorStop: () => undefined };
    const target: Record<string, unknown> = {
      fillText: (content: string) => painted.push(content),
      measureText: (content: string) => ({ width: content.length * 10 }),
      createRadialGradient: () => gradient,
    };
    const context = new Proxy(target, {
      get: (object, key: string) => object[key] ?? (() => undefined),
      set: () => true,
    });
    drawCard(context as unknown as CanvasRenderingContext2D, safe, {
      year: '2026',
      currency: 'PEN',
      coverage: 'Basado en 2 documentos',
    });
    expect(painted).toContain(HIDDEN_AMOUNT);
    expect(painted.join(' ')).not.toContain('S/');
    expect(painted).toContain('Basado en 2 documentos');
  });
});

describe('experiencia', () => {
  it('abre, navega con botones y teclado, cambia de año y vuelve al Centro Financiero', async () => {
    const user = userEvent.setup();
    render(<WrappedLauncher statements={STATEMENTS} failedDocuments={1} />);
    await user.click(screen.getByRole('button', { name: 'Mi Wrapped 2026' }));
    const progress = await screen.findByRole('progressbar');
    expect(progress).toHaveAttribute('aria-valuenow', '1');
    expect(screen.getByText(/2 de 12 meses/)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('1 documentos no se pudieron leer');
    expect(screen.getByRole('button', { name: /Anterior/ })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /Siguiente/ }));
    expect(screen.getByRole('heading', { name: 'Movimientos' })).toBeInTheDocument();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Año' }), '2025');
    expect(screen.getByText(/1 de 12 meses|Basado en/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Cerrar y volver/ }));
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('la vista previa descarga con las descripciones desactivadas', async () => {
    const user = userEvent.setup();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    render(<WrappedLauncher statements={STATEMENTS} failedDocuments={0} />);
    await user.click(screen.getByRole('button', { name: 'Mi Wrapped 2026' }));
    await screen.findByRole('progressbar');
    for (let step = 0; step < 7; step += 1) await user.keyboard('{ArrowRight}');
    await user.click(screen.getByRole('button', { name: 'PNG' }));
    expect(screen.getByRole('checkbox', { name: 'Incluir descripciones' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Ocultar importes' })).not.toBeChecked();
    vi.restoreAllMocks();
  });

  it('sin movimientos fechados no hay botón', () => {
    render(<WrappedLauncher statements={[statementFixture({})]} failedDocuments={0} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
