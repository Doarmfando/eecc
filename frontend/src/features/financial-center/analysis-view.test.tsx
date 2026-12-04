import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { statementFixture, transactionFixture } from '@/test/financial-fixtures';

import { FinancialCenter } from './financial-center';
import type { FinancialStatement } from './types';

function doc(id: string, moneda: 'PEN' | 'USD', names: readonly string[]): FinancialStatement {
  return statementFixture({
    id,
    moneda,
    movimientos: names.map((description, index) =>
      transactionFixture({
        id: `${id}-${String(index)}`,
        statementId: id,
        currency: moneda,
        description,
        type: 'CARGO',
        amountCents: (index + 1) * 100,
        source: { page: 1, row: index + 1 },
      }),
    ),
  });
}

const MANY = Array.from({ length: 30 }, (_, index) => `SERVICIO ${String(index + 1)}`);

describe('FinancialCenter: vista Análisis', () => {
  it('el Panel resume las tres principales y «Ver análisis completo» abre la vista', async () => {
    const user = userEvent.setup();
    render(<FinancialCenter statements={[doc('a', 'PEN', MANY)]} />);
    const resumen = screen
      .getByText('Principales descripciones por cargos')
      .closest('div')!.parentElement!;
    expect(within(resumen).getAllByRole('listitem')).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: /Ver análisis completo/ }));
    expect(screen.getByRole('button', { name: 'Análisis' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByText('Descripciones distintas')).toBeInTheDocument();
  });

  it('Top 5, Top 10 y todas paginadas', async () => {
    const user = userEvent.setup();
    render(<FinancialCenter statements={[doc('a', 'PEN', MANY)]} />);
    await user.click(screen.getByRole('button', { name: 'Análisis' }));
    const ranking = () => screen.getByRole('list', { name: 'Ranking por importe de cargos' });
    expect(within(ranking()).getAllByRole('listitem')).toHaveLength(5);
    await user.click(screen.getByRole('button', { name: 'Top 10' }));
    expect(within(ranking()).getAllByRole('listitem')).toHaveLength(10);
    await user.click(screen.getByRole('button', { name: 'Todas' }));
    expect(within(ranking()).getAllByRole('listitem')).toHaveLength(20);
    const pager = screen.getByRole('navigation', { name: 'Páginas del ranking' });
    await user.click(within(pager).getByRole('button', { name: 'Siguiente' }));
    expect(within(ranking()).getAllByRole('listitem')).toHaveLength(10);
  });

  it('abre los movimientos de una descripción y al cerrar conserva los filtros', async () => {
    const user = userEvent.setup();
    render(<FinancialCenter statements={[doc('a', 'PEN', ['LUZ', 'AGUA'])]} />);
    await user.click(screen.getByRole('button', { name: 'Análisis' }));
    await user.type(screen.getByRole('searchbox'), 'luz');
    const table = screen.getByRole('table');
    await user.click(within(table).getByRole('button', { name: 'LUZ' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(1);
    await user.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
    expect(screen.getByRole('searchbox')).toHaveValue('luz');
    expect(screen.getByRole('button', { name: 'Análisis' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('no mezcla monedas', async () => {
    const user = userEvent.setup();
    render(
      <FinancialCenter statements={[doc('a', 'PEN', ['LUZ']), doc('b', 'USD', ['HOSTING'])]} />,
    );
    await user.click(screen.getByRole('button', { name: 'Análisis' }));
    expect(screen.queryByText('HOSTING')).not.toBeInTheDocument();
    expect(screen.getByRole('table')).toHaveTextContent('LUZ');
  });

  it('estado vacío cuando el filtro no deja nada', async () => {
    const user = userEvent.setup();
    render(<FinancialCenter statements={[doc('a', 'PEN', ['LUZ'])]} />);
    await user.click(screen.getByRole('button', { name: 'Análisis' }));
    await user.type(screen.getByRole('searchbox'), 'zzz');
    expect(screen.getByText('No hay movimientos para este filtro.')).toBeInTheDocument();
  });
});
