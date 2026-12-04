import { CURRENCY_NAMES, type Currency } from '@/lib/format';
import { getMonthLabel } from '@/lib/month';

import { BANK_ACCENTS } from '../bank-accent';
import type { Ledger, LedgerRow } from '../ledger';
import {
  computeSubtotals,
  computeTotals,
  type LedgerTotals,
  type SortKey,
  type SortState,
} from '../ledger-filters';
import {
  accountLabel,
  describeIssue,
  documentLabel,
  MOVEMENT_ISSUE_LABELS,
} from '../ledger-labels';

/**
 * Lo que se exporta, preparado una sola vez para Excel y PDF: las filas filtradas
 * y ordenadas de la Tabla, con totales calculados sobre esas mismas filas (con las
 * funciones del `ledger`), nunca sobre lo que declaran los documentos.
 */

export interface ExportRow {
  /** ISO `AAAA-MM-DD`; vacío sin fecha legible. */
  date: string;
  period: string;
  bank: string;
  /** Enmascarada: solo los últimos caracteres. */
  account: string;
  description: string;
  debitCents: number;
  creditCents: number;
  /** `null` si el banco no imprime saldo en la fila: no es cero. */
  balanceCents: number | null;
  currency: Currency;
  document: string;
  page: number | null;
  row: number;
  notes: string[];
}

export interface BankTotals extends LedgerTotals {
  bank: string;
  currency: Currency;
}

export interface ExportModel {
  generatedAt: Date;
  currency: Currency;
  rows: ExportRow[];
  totals: LedgerTotals;
  byBank: BankTotals[];
  documents: string[];
  accounts: string[];
  periodLabel: string;
  /** Pares «filtro, valor» tal como estaban en la pantalla. */
  filters: [string, string][];
  sortLabel: string;
  warnings: string[];
}

export interface ExportContext {
  ledger: Ledger;
  currency: Currency;
  scope: 'periodo' | 'acumulado';
  /** El mes elegido en alcance «periodo». */
  month: string;
  /** Nombres de los bancos filtrados; vacío: todos. */
  banks: string[];
  accountFilter: string;
  periodFilter: string;
  dateFrom: string;
  dateTo: string;
  search: string;
  sort: SortState;
}

const SORT_LABELS: Record<SortKey, string> = {
  fecha: 'Fecha',
  periodo: 'Periodo',
  banco: 'Banco',
  cuenta: 'Banco y cuenta',
  descripcion: 'Descripción',
  categoria: 'Categoría',
  cargo: 'Cargo',
  abono: 'Abono',
  saldo: 'Saldo',
  documento: 'Documento',
};

export function formatIsoDate(iso: string): string {
  const [year, month, day] = iso.split('-');
  return year && month && day ? `${day}/${month}/${year}` : '';
}

function rowNotes(row: LedgerRow): string[] {
  const notes = row.transaction.issues.map((issue) => MOVEMENT_ISSUE_LABELS[issue]);
  if (row.possibleRepeat) notes.push('Posible repetición en documentos superpuestos');
  if (row.statement.estado === 'NEEDS_REVIEW') notes.push('Documento en «Requiere revisión»');
  if (row.transaction.outsidePeriod) notes.push('Fecha fuera del periodo del documento');
  if (!row.statement.monedaDeclarada) notes.push('Moneda no declarada; se supone soles');
  return notes;
}

/**
 * Los avisos del consolidado que tocan a lo exportado: los de sus documentos o
 * cuentas. Los totales son de filas filtradas, así que se dice cuando hay algo
 * que puede afectarlos.
 */
function exportWarnings(ledger: Ledger, rows: readonly LedgerRow[]): string[] {
  const statements = new Set(rows.map((row) => row.statement.id));
  const accounts = new Set(rows.map((row) => row.account.key));
  const warnings = ledger.issues
    .filter((issue) => {
      switch (issue.kind) {
        case 'DOCUMENTO_DUPLICADO':
          return statements.has(issue.duplicateOf);
        case 'PERIODO_SUPERPUESTO':
        case 'SALDO_DISCONTINUO':
          return issue.statementIds.some((id) => statements.has(id));
        case 'PERIODOS_FALTANTES':
          return accounts.has(issue.accountKey);
        default:
          return statements.has(issue.statementId);
      }
    })
    .map((issue) => describeIssue(issue, ledger).text);
  const repeats = rows.filter((row) => row.possibleRepeat).length;
  if (repeats > 0) {
    warnings.unshift(
      `Movimientos exportados que podrían estar repetidos por documentos superpuestos: ${String(repeats)}. No se eliminó ninguno.`,
    );
  }
  const unreconciled = rows.filter((row) => !row.transaction.reconciled).length;
  if (unreconciled > 0) {
    warnings.push(
      unreconciled === 1
        ? '1 movimiento no tiene un saldo impreso que permita comprobarlo.'
        : `${String(unreconciled)} movimientos no tienen un saldo impreso que permita comprobarlos.`,
    );
  }
  return warnings;
}

/** `rows`: las filas ya filtradas y ordenadas por la Tabla, completas (sin paginar). */
export function buildExportModel(
  rows: readonly LedgerRow[],
  context: ExportContext,
  generatedAt: Date = new Date(),
): ExportModel {
  const { ledger, currency, sort } = context;
  const foreign = rows.find((row) => row.statement.moneda !== currency);
  if (foreign) throw new Error('No se pueden exportar monedas distintas en un mismo total.');

  const documents = [...new Set(rows.map((row) => documentLabel(row.statement)))];
  const accounts = [...new Set(rows.map((row) => accountLabel(row.account)))];
  const months = [...new Set(rows.map((row) => row.statement.fechaPeriodo))].sort();
  const range =
    months.length > 1
      ? `${getMonthLabel(months[0] as string)} a ${getMonthLabel(months.at(-1) as string)}`
      : months[0]
        ? getMonthLabel(months[0])
        : '—';
  // En acumulado, los meses de las filas exportadas; el alcance se lista aparte.
  const periodLabel =
    context.scope === 'periodo'
      ? getMonthLabel(context.month)
      : context.periodFilter
        ? getMonthLabel(context.periodFilter)
        : range;
  const chosenAccount = ledger.accounts.find((account) => account.key === context.accountFilter);

  const filters: [string, string][] = [
    ['Alcance', context.scope === 'periodo' ? 'Periodo' : 'Acumulado'],
    ['Periodo', periodLabel],
    ['Moneda', `${CURRENCY_NAMES[currency]} (${currency})`],
    ['Bancos', context.banks.length > 0 ? context.banks.join(', ') : 'Todos'],
    ['Cuenta', chosenAccount ? accountLabel(chosenAccount) : 'Todas'],
    ['Desde', formatIsoDate(context.dateFrom) || 'Sin límite'],
    ['Hasta', formatIsoDate(context.dateTo) || 'Sin límite'],
    ['Búsqueda', context.search.trim() || 'Sin búsqueda'],
  ];

  return {
    generatedAt,
    currency,
    rows: rows.map((row) => ({
      date: row.transaction.date,
      period: getMonthLabel(row.statement.fechaPeriodo),
      bank: BANK_ACCENTS[row.statement.bancoOrigen].name,
      account: row.account.terminacion ? `···${row.account.terminacion}` : 'Sin identificar',
      description: row.transaction.description,
      debitCents: row.transaction.debitCents,
      creditCents: row.transaction.creditCents,
      balanceCents: row.transaction.balanceCents,
      currency: row.statement.moneda,
      document: documentLabel(row.statement),
      page: row.transaction.source.page,
      row: row.transaction.source.row,
      notes: rowNotes(row),
    })),
    totals: computeTotals(rows),
    byBank: computeSubtotals(rows, 'banco').map((subtotal) => ({
      ...subtotal,
      bank: BANK_ACCENTS[subtotal.sample.statement.bancoOrigen].name,
      currency,
    })),
    documents,
    accounts,
    periodLabel,
    filters,
    sortLabel: `${SORT_LABELS[sort.key]}, ${sort.direction === 'asc' ? 'ascendente' : 'descendente'}`,
    warnings: exportWarnings(ledger, rows),
  };
}

export function formatTimestamp(date: Date): string {
  return new Intl.DateTimeFormat('es-PE', { dateStyle: 'long', timeStyle: 'short' }).format(date);
}

/** Sin nombres ni cuentas: moneda y fecha local. */
export function exportFileName(model: ExportModel, extension: 'xlsx' | 'pdf'): string {
  const date = model.generatedAt;
  const day = `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return `movimientos-bancarios_${model.currency}_${day}.${extension}`;
}
