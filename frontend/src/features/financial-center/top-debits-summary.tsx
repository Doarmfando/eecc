import { ArrowRight } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCount, formatMoney, type Currency } from '@/lib/format';

import { analyzeDescriptions, rankGroups } from './analysis';
import type { LedgerRow } from './ledger';

/** Resumen compacto del Panel: las tres descripciones con más cargos de lo filtrado. */
export function TopDebitsSummary({
  rows,
  currency,
  onSeeAll,
}: {
  rows: readonly LedgerRow[];
  currency: Currency;
  onSeeAll: () => void;
}): ReactNode {
  const top = useMemo(
    () => rankGroups(analyzeDescriptions(rows).groups, 'cargos').slice(0, 3),
    [rows],
  );
  if (top.length === 0) return null;

  return (
    <Card className="gap-3 rounded-2xl">
      <CardHeader>
        <CardTitle>Principales descripciones por cargos</CardTitle>
      </CardHeader>
      <ol className="divide-y divide-border">
        {top.map((group) => (
          <li key={group.key} className="flex items-baseline justify-between gap-3 py-2 text-sm">
            <span className="min-w-0 truncate" title={group.label}>
              {group.label}
              <span className="ml-1 text-xs text-muted-foreground">
                ({formatCount(group.debitMovements)})
              </span>
            </span>
            <span className="shrink-0 font-semibold">
              {formatMoney(group.debitCents, currency)}
            </span>
          </li>
        ))}
      </ol>
      <Button type="button" variant="ghost" size="sm" className="self-start" onClick={onSeeAll}>
        Ver análisis completo
        <ArrowRight aria-hidden />
      </Button>
    </Card>
  );
}
