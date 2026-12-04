import { statementFixture, transactionFixture } from '@/test/financial-fixtures';

import { buildLedger, type Ledger } from '@/features/financial-center/ledger';
import {
  CHRONOLOGICAL,
  sortLedgerRows,
  type SortState,
} from '@/features/financial-center/ledger-filters';
import type { FinancialStatement } from '@/features/financial-center/types';
import {
  buildExportModel,
  type ExportContext,
  type ExportModel,
} from '@/features/financial-center/export/export-data';

/** Datos inventados para las pruebas y los reportes de muestra. */
export function syntheticStatement(
  id: string,
  count: number,
  overrides: Partial<FinancialStatement> = {},
): FinancialStatement {
  const bank = overrides.bancoOrigen ?? 'bcp';
  return statementFixture({
    id,
    nombreDocumento: `${id}-sintetico.pdf`,
    cuenta: { clave: `clave-${id}`, terminacion: '4321' },
    movimientos: Array.from({ length: count }, (_, index) =>
      transactionFixture({
        id: `${id}-${String(index)}`,
        statementId: id,
        bankId: bank,
        currency: overrides.moneda ?? 'PEN',
        date: `2026-01-${String((index % 28) + 1).padStart(2, '0')}`,
        description:
          index % 17 === 3
            ? `PAGO A PROVEEDOR FICTICIO CON UNA DESCRIPCIÓN MUY LARGA ${'DETALLE DE LA OPERACIÓN '.repeat(8)}FIN ${String(index)}`
            : `MOVIMIENTO SINTÉTICO ${String(index)}`,
        type: index % 3 === 0 ? 'ABONO' : 'CARGO',
        amountCents: 1000 + index * 7 + (index === 5 ? 123456789000 : 0),
        balanceCents: index % 4 === 0 ? null : 500000 + index,
        source: { page: 1 + Math.floor(index / 30), row: index + 1 },
      }),
    ),
    ...overrides,
  });
}

export function modelOf(
  statements: readonly FinancialStatement[],
  context: Partial<ExportContext> = {},
  sort: SortState = CHRONOLOGICAL,
): { model: ExportModel; ledger: Ledger } {
  const ledger = buildLedger(statements);
  const model = buildExportModel(
    sortLedgerRows(ledger.rows, sort),
    {
      ledger,
      currency: 'PEN',
      scope: 'acumulado',
      month: '2026-01',
      banks: [],
      accountFilter: '',
      periodFilter: '',
      dateFrom: '',
      dateTo: '',
      search: '',
      sort,
      ...context,
    },
    new Date(2026, 11, 4, 10, 30),
  );
  return { model, ledger };
}
