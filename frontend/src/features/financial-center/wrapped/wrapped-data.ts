import { getMonthLabel, shiftMonth } from '@/lib/month';
import type { Currency } from '@/lib/format';

import { analyzeDescriptions, type DescriptionAnalysis } from '../analysis';
import type { SourceBankId } from '../bank-accent';
import { buildLedger, type LedgerAccount, type LedgerRow } from '../ledger';
import type { FinancialStatement } from '../types';

/**
 * Los datos del Wrapped: un año de una sola moneda, calculado con el mismo
 * `ledger` y la misma agregación que la vista «Análisis».
 *
 * El año es el de la **fecha del movimiento** (no el del documento que lo
 * imprime). Nada se estima ni se completa: la cobertura dice qué meses tienen
 * documentos y los totales son solo de lo que hay.
 */

export interface Coverage {
  /** Meses del año con algún documento procesado, "AAAA-MM" en orden. */
  months: string[];
  firstDate: string;
  lastDate: string;
  documents: number;
  accounts: number;
  /** Cuentas a las que les faltan meses que otras sí tienen. */
  unevenAccounts: number;
  /** `true` solo si todas las cuentas tienen los doce meses. */
  complete: boolean;
  /** Movimientos sin fecha legible en documentos de ese año: quedan fuera. */
  undated: number;
}

export interface WrappedData {
  year: string;
  currency: Currency;
  rows: LedgerRow[];
  analysis: DescriptionAnalysis;
  /** Mes con más cargos; `null` sin cargos. */
  topDebitMonth: { month: string; debitCents: number } | null;
  /** Banco con más movimientos; `null` sin movimientos. */
  topBank: { bankId: SourceBankId; count: number } | null;
  coverage: Coverage;
}

export function wrappedCurrencies(statements: readonly FinancialStatement[]): Currency[] {
  return (['PEN', 'USD'] as const).filter((currency) =>
    statements.some(
      (statement) =>
        statement.moneda === currency && statement.movimientos.some((item) => item.date !== ''),
    ),
  );
}

/** Años con movimientos fechados en esa moneda (o en cualquiera), el más reciente primero. */
export function wrappedYears(
  statements: readonly FinancialStatement[],
  currency?: Currency,
): string[] {
  const years = new Set<string>();
  for (const statement of statements) {
    if (currency && statement.moneda !== currency) continue;
    for (const movement of statement.movimientos) {
      if (movement.date) years.add(movement.date.slice(0, 4));
    }
  }
  return [...years].sort().reverse();
}

function statementMonths(statement: FinancialStatement, year: string): string[] {
  const period = statement.periodoDeclarado;
  const months: string[] = [];
  if (period) {
    const last = period.end.slice(0, 7);
    for (let month = period.start.slice(0, 7); month <= last; month = shiftMonth(month, 1)) {
      months.push(month);
    }
  } else {
    months.push(statement.fechaPeriodo);
  }
  return months.filter((month) => month.startsWith(year));
}

function computeCoverage(
  rows: readonly LedgerRow[],
  statements: readonly FinancialStatement[],
  accountOf: (statementId: string) => LedgerAccount | undefined,
  year: string,
): Coverage {
  const withRows = new Set(rows.map((row) => row.statement.id));
  const byAccount = new Map<string, Set<string>>();
  const months = new Set<string>();
  let documents = 0;
  let undated = 0;
  for (const statement of statements) {
    const own = statementMonths(statement, year);
    if (own.length === 0 && !withRows.has(statement.id)) continue;
    documents += 1;
    if (statement.fechaPeriodo.startsWith(year)) {
      undated += statement.movimientos.filter((movement) => movement.date === '').length;
    }
    const key = accountOf(statement.id)?.key ?? statement.bancoOrigen;
    const set = byAccount.get(key) ?? new Set<string>();
    for (const month of own) {
      set.add(month);
      months.add(month);
    }
    byAccount.set(key, set);
  }
  const dates = rows.map((row) => row.transaction.date).sort();
  const sets = [...byAccount.values()];
  return {
    months: [...months].sort(),
    firstDate: dates[0] ?? '',
    lastDate: dates.at(-1) ?? '',
    documents,
    accounts: byAccount.size,
    unevenAccounts: sets.filter((set) => set.size < months.size).length,
    complete: sets.length > 0 && sets.every((set) => set.size === 12),
    undated,
  };
}

export function buildWrapped(
  statements: readonly FinancialStatement[],
  currency: Currency,
  year: string,
): WrappedData {
  const ledger = buildLedger(statements.filter((statement) => statement.moneda === currency));
  const rows = ledger.rows.filter((row) => row.transaction.date.startsWith(`${year}-`));

  const debitByMonth = new Map<string, number>();
  const countByBank = new Map<SourceBankId, number>();
  for (const { transaction, statement } of rows) {
    const month = transaction.date.slice(0, 7);
    debitByMonth.set(month, (debitByMonth.get(month) ?? 0) + transaction.debitCents);
    countByBank.set(statement.bancoOrigen, (countByBank.get(statement.bancoOrigen) ?? 0) + 1);
  }
  const month = [...debitByMonth.entries()]
    .filter(([, cents]) => cents > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  const bank = [...countByBank.entries()].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  )[0];

  return {
    year,
    currency,
    rows,
    analysis: analyzeDescriptions(rows),
    topDebitMonth: month ? { month: month[0], debitCents: month[1] } : null,
    topBank: bank ? { bankId: bank[0], count: bank[1] } : null,
    coverage: computeCoverage(rows, ledger.statements, ledger.accountOf, year),
  };
}

const SHORT_MONTHS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'set',
  'oct',
  'nov',
  'dic',
] as const;

function shortMonth(monthKey: string): string {
  return SHORT_MONTHS[Number(monthKey.slice(5, 7)) - 1] ?? monthKey;
}

/** «Basado en 3 documentos · 2 de 12 meses (abr, jul)». */
export function describeCoverage(data: WrappedData): string {
  const { months, documents, complete } = data.coverage;
  const docs = `${String(documents)} ${documents === 1 ? 'documento' : 'documentos'}`;
  if (complete) return `Basado en ${docs} · los 12 meses de ${data.year}`;
  const consecutive = months.every(
    (month, index) => index === 0 || shiftMonth(months[index - 1] as string, 1) === month,
  );
  const list =
    consecutive && months.length > 2
      ? `${shortMonth(months[0] as string)}–${shortMonth(months.at(-1) as string)}`
      : months.map(shortMonth).join(', ');
  return `Basado en ${docs} · ${String(months.length)} de 12 meses (${list})`;
}

export function monthName(monthKey: string): string {
  return getMonthLabel(monthKey).split(' ')[0] ?? monthKey;
}
