import { describe, expect, it } from 'vitest';

import { statementFixture, transactionFixture } from '@/test/financial-fixtures';

import {
  analyzeDescriptions,
  descriptionKey,
  metricShare,
  rankGroups,
  sortGroups,
} from './analysis';
import { buildLedger } from './ledger';
import { filterLedgerRows, NO_FILTERS } from './ledger-filters';
import type { FinancialStatement, FinancialTransaction } from './types';

/** Cifras inventadas; los importes van en centavos. */
function doc(
  id: string,
  items: readonly [string, 'CARGO' | 'ABONO', number, string?][],
  overrides: Partial<FinancialStatement> = {},
): FinancialStatement {
  const bank = overrides.bancoOrigen ?? 'bcp';
  const movimientos: FinancialTransaction[] = items.map(
    ([description, type, amount, date], index) =>
      transactionFixture({
        id: `${id}-${String(index)}`,
        statementId: id,
        bankId: bank,
        description,
        type,
        amountCents: amount,
        date: date ?? '2026-01-10',
        balanceCents: 1000 + index,
        source: { page: 1, row: index + 1 },
      }),
  );
  return statementFixture({ id, movimientos, ...overrides });
}

const rowsOf = (...statements: FinancialStatement[]) => buildLedger(statements).rows;

describe('descriptionKey', () => {
  it('solo normaliza espacios y mayúsculas; conserva tildes, números y códigos', () => {
    expect(descriptionKey('  Pago   Servicio ')).toBe(descriptionKey('PAGO SERVICIO'));
    expect(descriptionKey('PAGO 001')).not.toBe(descriptionKey('PAGO 002'));
    expect(descriptionKey('Depósito')).not.toBe(descriptionKey('Deposito'));
  });
});

describe('analyzeDescriptions', () => {
  const rows = rowsOf(
    doc('a', [
      ['Alquiler  local', 'CARGO', 300000],
      ['ALQUILER LOCAL', 'CARGO', 300000],
      ['YAPE', 'ABONO', 1010],
      ['YAPE', 'ABONO', 2020],
      ['YAPE', 'CARGO', 30],
      ['PLANILLA', 'CARGO', 900000],
    ]),
    doc('b', [['yape', 'ABONO', 5]], { bancoOrigen: 'interbank' }),
  );
  const analysis = analyzeDescriptions(rows);
  const group = (key: string) => analysis.groups.find((item) => item.key === key)!;

  it('suma en centavos, cuenta cargos y abonos y reúne bancos y escrituras originales', () => {
    expect(group('YAPE')).toMatchObject({
      count: 4,
      debitMovements: 1,
      creditMovements: 3,
      debitCents: 30,
      creditCents: 3035,
      netCents: 3005,
      banks: ['bcp', 'interbank'],
      label: 'YAPE',
    });
    expect(group('YAPE').variants).toEqual(['YAPE', 'yape']);
    expect(group('ALQUILER LOCAL').debitCents).toBe(600000);
  });

  it('los grupos suman exactamente los totales', () => {
    const sum = (pick: 'count' | 'debitCents' | 'creditCents') =>
      analysis.groups.reduce((total, item) => total + item[pick], 0);
    expect(sum('count')).toBe(rows.length);
    expect(sum('debitCents')).toBe(analysis.totals.debitCents);
    expect(sum('creditCents')).toBe(analysis.totals.creditCents);
    expect(analysis.totals.debitCents).toBe(1500030);
  });

  it('ordena los tres rankings y deja fuera lo que no aporta a la medida', () => {
    expect(rankGroups(analysis.groups, 'cargos').map((item) => item.key)).toEqual([
      'PLANILLA',
      'ALQUILER LOCAL',
      'YAPE',
    ]);
    expect(rankGroups(analysis.groups, 'abonos').map((item) => item.key)).toEqual(['YAPE']);
    expect(rankGroups(analysis.groups, 'frecuencia')[0]?.key).toBe('YAPE');
    expect(analysis.mostFrequent?.key).toBe('YAPE');
    expect(analysis.topDebit?.key).toBe('PLANILLA');
    expect(metricShare(group('PLANILLA'), analysis.totals, 'cargos')).toBeCloseTo(900000 / 1500030);
    expect(sortGroups(analysis.groups, { key: 'neto', direction: 'asc' }, 'cargos')[0]?.key).toBe(
      'PLANILLA',
    );
  });

  it('respeta los filtros de banco y búsqueda', () => {
    const filtered = filterLedgerRows(rows, { ...NO_FILTERS, banks: new Set(['interbank']) });
    expect(analyzeDescriptions(filtered).totals).toMatchObject({ count: 1, creditCents: 5 });
    const searched = filterLedgerRows(rows, { ...NO_FILTERS, search: 'alquiler' });
    expect(analyzeDescriptions(searched).groups).toHaveLength(1);
  });

  it('documentos superpuestos: las copias exactas cuentan una vez; lo dudoso se avisa, no se borra', () => {
    const base = doc('x', [['PAGO', 'CARGO', 100]]);
    const copia = { ...doc('y', [['PAGO', 'CARGO', 100]]), movimientos: base.movimientos };
    expect(analyzeDescriptions(rowsOf(base, copia)).totals.debitCents).toBe(100);
    const solapado = doc('z', [
      ['PAGO', 'CARGO', 100],
      ['OTRO', 'CARGO', 50],
    ]);
    const result = analyzeDescriptions(rowsOf(base, solapado));
    expect(result.totals.debitCents).toBe(250);
    expect(result.possibleRepeats).toBe(2);
  });

  it('sin movimientos no inventa destacados', () => {
    expect(analyzeDescriptions([])).toMatchObject({
      groups: [],
      mostFrequent: null,
      topDebit: null,
      topCredit: null,
    });
  });

  it('agrega 30 000 movimientos sin perder centavos y en tiempo razonable', () => {
    const many = doc(
      'big',
      Array.from({ length: 30000 }, (_, index) => [
        `PROVEEDOR ${String(index % 2000)}`,
        'CARGO',
        1,
      ]),
    );
    const bigRows = rowsOf(many);
    const started = performance.now();
    const result = analyzeDescriptions(bigRows);
    expect(performance.now() - started).toBeLessThan(2000);
    expect(result.groups).toHaveLength(2000);
    expect(result.totals.debitCents).toBe(30000);
  });
});
