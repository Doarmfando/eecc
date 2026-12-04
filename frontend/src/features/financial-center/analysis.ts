import { orderBanks, type SourceBankId } from './bank-accent';
import { compareChronologically, type LedgerRow } from './ledger';
import { computeTotals, type LedgerTotals } from './ledger-filters';

/**
 * Agregación por descripción de los movimientos anexados del `ledger`.
 *
 * Es la única fuente de las vistas «Análisis», el resumen del Panel y el
 * Wrapped. Funciones puras sobre centavos enteros: no se suma coma flotante, no
 * se mezclan monedas (quien llama entrega filas de una sola) y no se quita
 * ningún movimiento; las copias exactas ya las apartó `buildLedger` y las
 * posibles repeticiones entre documentos superpuestos solo se cuentan para avisar.
 */

export const NO_DESCRIPTION = '(Sin descripción)';

/**
 * Clave de agrupación: solo espacios y mayúsculas. Tildes, números, referencias y
 * códigos se conservan; dos textos que difieran en ellos son descripciones distintas.
 */
export function descriptionKey(description: string): string {
  return description.replace(/\s+/g, ' ').trim().toLocaleUpperCase('es-PE');
}

export interface DescriptionGroup extends LedgerTotals {
  key: string;
  /** La forma original más frecuente: es la que se muestra. */
  label: string;
  /** Todas las formas originales que cayeron en el grupo, sin modificar. */
  variants: string[];
  debitMovements: number;
  creditMovements: number;
  banks: SourceBankId[];
  rows: LedgerRow[];
}

export interface DescriptionAnalysis {
  groups: DescriptionGroup[];
  totals: LedgerTotals;
  /** Movimientos que podrían estar repetidos por documentos superpuestos. */
  possibleRepeats: number;
  mostFrequent: DescriptionGroup | null;
  topDebit: DescriptionGroup | null;
  topCredit: DescriptionGroup | null;
}

export type Metric = 'cargos' | 'abonos' | 'frecuencia';

export function metricValue(group: LedgerTotals, metric: Metric): number {
  return metric === 'cargos'
    ? group.debitCents
    : metric === 'abonos'
      ? group.creditCents
      : group.count;
}

/** Participación (0–1) del grupo en el total de la misma medida. */
export function metricShare(group: LedgerTotals, totals: LedgerTotals, metric: Metric): number {
  const total = metricValue(totals, metric);
  return total === 0 ? 0 : metricValue(group, metric) / total;
}

const collator = new Intl.Collator('es-PE', { sensitivity: 'base', numeric: true });

/**
 * De mayor a menor en la medida elegida; los grupos que no aportan a ella no
 * entran en el ranking. A igualdad: más movimientos, más importe y alfabético.
 */
export function rankGroups(
  groups: readonly DescriptionGroup[],
  metric: Metric,
): DescriptionGroup[] {
  return groups
    .filter((group) => metricValue(group, metric) > 0)
    .sort(
      (a, b) =>
        metricValue(b, metric) - metricValue(a, metric) ||
        b.count - a.count ||
        b.debitCents + b.creditCents - (a.debitCents + a.creditCents) ||
        collator.compare(a.label, b.label),
    );
}

export type GroupSortKey =
  | 'descripcion'
  | 'movimientos'
  | 'nCargos'
  | 'nAbonos'
  | 'cargos'
  | 'abonos'
  | 'neto'
  | 'participacion';

export interface GroupSort {
  key: GroupSortKey;
  direction: 'asc' | 'desc';
}

export function sortGroups(
  groups: readonly DescriptionGroup[],
  sort: GroupSort,
  metric: Metric,
): DescriptionGroup[] {
  const value = (group: DescriptionGroup): number => {
    switch (sort.key) {
      case 'movimientos':
        return group.count;
      case 'nCargos':
        return group.debitMovements;
      case 'nAbonos':
        return group.creditMovements;
      case 'cargos':
        return group.debitCents;
      case 'abonos':
        return group.creditCents;
      case 'neto':
        return group.netCents;
      case 'participacion':
        return metricValue(group, metric);
      case 'descripcion':
        return 0;
    }
  };
  const sign = sort.direction === 'asc' ? 1 : -1;
  return [...groups].sort((a, b) =>
    sort.key === 'descripcion'
      ? sign * collator.compare(a.label, b.label)
      : sign * (value(a) - value(b)) || collator.compare(a.label, b.label),
  );
}

interface Accumulator {
  rows: LedgerRow[];
  variants: Map<string, number>;
  banks: Set<SourceBankId>;
  debitCents: number;
  creditCents: number;
  debitMovements: number;
  creditMovements: number;
}

export function analyzeDescriptions(rows: readonly LedgerRow[]): DescriptionAnalysis {
  const accumulators = new Map<string, Accumulator>();
  let possibleRepeats = 0;
  for (const row of rows) {
    const { transaction } = row;
    const key = descriptionKey(transaction.description);
    let group = accumulators.get(key);
    if (!group) {
      group = {
        rows: [],
        variants: new Map(),
        banks: new Set(),
        debitCents: 0,
        creditCents: 0,
        debitMovements: 0,
        creditMovements: 0,
      };
      accumulators.set(key, group);
    }
    group.rows.push(row);
    group.variants.set(
      transaction.description,
      (group.variants.get(transaction.description) ?? 0) + 1,
    );
    group.banks.add(row.statement.bancoOrigen);
    group.debitCents += transaction.debitCents;
    group.creditCents += transaction.creditCents;
    if (transaction.debitCents > 0) group.debitMovements += 1;
    if (transaction.creditCents > 0) group.creditMovements += 1;
    if (row.possibleRepeat) possibleRepeats += 1;
  }

  const groups: DescriptionGroup[] = [...accumulators.entries()].map(([key, group]) => {
    const variants = [...group.variants.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([text]) => text);
    return {
      key,
      label: variants[0]?.trim() || NO_DESCRIPTION,
      variants,
      count: group.rows.length,
      debitCents: group.debitCents,
      creditCents: group.creditCents,
      netCents: group.creditCents - group.debitCents,
      debitMovements: group.debitMovements,
      creditMovements: group.creditMovements,
      banks: orderBanks(group.banks),
      rows: [...group.rows].sort((a, b) => compareChronologically(b, a)),
    };
  });

  return {
    groups,
    totals: computeTotals(rows),
    possibleRepeats,
    mostFrequent: rankGroups(groups, 'frecuencia')[0] ?? null,
    topDebit: rankGroups(groups, 'cargos')[0] ?? null,
    topCredit: rankGroups(groups, 'abonos')[0] ?? null,
  };
}

const PERCENT = new Intl.NumberFormat('es-PE', { style: 'percent', maximumFractionDigits: 1 });

export function formatShare(share: number): string {
  return PERCENT.format(share);
}
