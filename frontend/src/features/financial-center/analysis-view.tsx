import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCount, formatMoney, type Currency } from '@/lib/format';
import { cn } from '@/lib/utils';

import {
  analyzeDescriptions,
  formatShare,
  metricShare,
  metricValue,
  rankGroups,
  sortGroups,
  type DescriptionGroup,
  type GroupSort,
  type GroupSortKey,
  type Metric,
} from './analysis';
import { BANK_ACCENTS } from './bank-accent';
import { BankMark } from './bank-mark';
import { DescriptionDrawer } from './description-drawer';
import type { LedgerRow } from './ledger';
import { SegmentedControl } from './segmented-control';

const METRIC_OPTIONS = [
  { value: 'cargos', label: 'Cargos' },
  { value: 'abonos', label: 'Abonos' },
  { value: 'frecuencia', label: 'Frecuencia' },
] as const;

const SIZE_OPTIONS = [
  { value: '5', label: 'Top 5' },
  { value: '10', label: 'Top 10' },
  { value: 'todas', label: 'Todas' },
] as const;

type Size = (typeof SIZE_OPTIONS)[number]['value'];

const RANKING_PAGE = 20;
const TABLE_PAGE = 25;

const METRIC_TITLES: Record<Metric, string> = {
  cargos: 'Ranking por importe de cargos',
  abonos: 'Ranking por importe de abonos',
  frecuencia: 'Ranking por frecuencia',
};

const BAR_CLASS: Record<Metric, string> = {
  cargos: 'bg-destructive',
  abonos: 'bg-success',
  frecuencia: 'bg-primary',
};

export function AnalysisView({
  rows,
  currency,
}: {
  /** Ya filtradas por alcance, bancos y búsqueda; todas en `currency`. */
  rows: readonly LedgerRow[];
  currency: Currency;
}): ReactNode {
  const analysis = useMemo(() => analyzeDescriptions(rows), [rows]);
  const [metric, setMetric] = useState<Metric>('cargos');
  const [size, setSize] = useState<Size>('5');
  const [openKey, setOpenKey] = useState<string | null>(null);

  const open = useMemo(
    () => analysis.groups.find((group) => group.key === openKey) ?? null,
    [analysis.groups, openKey],
  );
  const money = (cents: number): string => formatMoney(cents, currency);

  if (rows.length === 0) {
    return (
      <Card className="rounded-2xl">
        <p className="text-sm text-muted-foreground">No hay movimientos para este filtro.</p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {analysis.possibleRepeats > 0 ? (
        <Alert variant="warning" title="Hay documentos con periodos superpuestos">
          {formatCount(analysis.possibleRepeats)} movimientos podrían estar repetidos. Se cuentan
          tal como aparecen: nada se elimina automáticamente. Puedes desmarcar un documento en el
          Historial.
        </Alert>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Highlight
          title="Descripción más frecuente"
          group={analysis.mostFrequent}
          value={(group) => `${formatCount(group.count)} movimientos`}
          onOpen={setOpenKey}
        />
        <Highlight
          title="Mayor importe en cargos"
          group={analysis.topDebit}
          value={(group) => money(group.debitCents)}
          onOpen={setOpenKey}
        />
        <Highlight
          title="Mayor importe en abonos"
          group={analysis.topCredit}
          value={(group) => money(group.creditCents)}
          onOpen={setOpenKey}
        />
        <Card className="gap-1 rounded-2xl p-4">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Descripciones distintas
          </p>
          <p className="text-2xl font-bold">{formatCount(analysis.groups.length)}</p>
          <p className="text-sm text-muted-foreground">
            en {formatCount(analysis.totals.count)} movimientos
          </p>
        </Card>
      </div>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle>{METRIC_TITLES[metric]}</CardTitle>
          <CardDescription>
            Agrupado por la descripción que imprime el banco. Un cargo no es necesariamente un gasto
            ni un abono un ingreso.
          </CardDescription>
        </CardHeader>
        <div className="flex flex-wrap justify-between gap-3">
          <SegmentedControl
            label="Medida del ranking"
            value={metric}
            options={METRIC_OPTIONS}
            onChange={setMetric}
          />
          <SegmentedControl
            label="Cantidad de descripciones"
            value={size}
            options={SIZE_OPTIONS}
            onChange={setSize}
          />
        </div>
        <Ranking
          key={`${metric}-${size}`}
          analysis={analysis}
          metric={metric}
          size={size}
          currency={currency}
          onOpen={setOpenKey}
        />
      </Card>

      <DetailTable analysis={analysis} metric={metric} currency={currency} onOpen={setOpenKey} />

      <DescriptionDrawer
        group={open}
        currency={currency}
        onClose={() => {
          setOpenKey(null);
        }}
      />
    </div>
  );
}

function Highlight({
  title,
  group,
  value,
  onOpen,
}: {
  title: string;
  group: DescriptionGroup | null;
  value: (group: DescriptionGroup) => string;
  onOpen: (key: string) => void;
}): ReactNode {
  return (
    <Card className="gap-1 rounded-2xl p-4">
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</p>
      {group ? (
        <>
          <button
            type="button"
            onClick={() => {
              onOpen(group.key);
            }}
            className="cursor-pointer truncate text-left text-base font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            title={group.label}
          >
            {group.label}
          </button>
          <p className="text-sm text-muted-foreground">{value(group)}</p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Sin movimientos de este tipo</p>
      )}
    </Card>
  );
}

function Pager({
  page,
  pages,
  onChange,
  label,
}: {
  page: number;
  pages: number;
  onChange: (page: number) => void;
  label: string;
}): ReactNode {
  if (pages <= 1) return null;
  return (
    <nav aria-label={label} className="flex items-center justify-end gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={page === 0}
        onClick={() => {
          onChange(page - 1);
        }}
      >
        <ChevronLeft aria-hidden />
        Anterior
      </Button>
      <span className="text-xs text-muted-foreground">
        Página {formatCount(page + 1)} de {formatCount(pages)}
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={page >= pages - 1}
        onClick={() => {
          onChange(page + 1);
        }}
      >
        Siguiente
        <ChevronRight aria-hidden />
      </Button>
    </nav>
  );
}

function Ranking({
  analysis,
  metric,
  size,
  currency,
  onOpen,
}: {
  analysis: ReturnType<typeof analyzeDescriptions>;
  metric: Metric;
  size: Size;
  currency: Currency;
  onOpen: (key: string) => void;
}): ReactNode {
  const ranked = useMemo(() => rankGroups(analysis.groups, metric), [analysis.groups, metric]);
  const [page, setPage] = useState(0);
  const pages = size === 'todas' ? Math.max(1, Math.ceil(ranked.length / RANKING_PAGE)) : 1;
  const current = Math.min(page, pages - 1);
  const start = size === 'todas' ? current * RANKING_PAGE : 0;
  const shown = ranked.slice(start, start + (size === 'todas' ? RANKING_PAGE : Number(size)));
  const max = ranked[0] ? metricValue(ranked[0], metric) : 0;

  if (shown.length === 0) {
    return <p className="text-sm text-muted-foreground">No hay {metric} para este filtro.</p>;
  }

  return (
    <div className="space-y-3">
      <ol aria-label={METRIC_TITLES[metric]} className="space-y-1">
        {shown.map((group, index) => (
          <li key={group.key}>
            <button
              type="button"
              onClick={() => {
                onOpen(group.key);
              }}
              className="block w-full cursor-pointer rounded-lg px-2 py-2 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span className="flex items-baseline justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium">
                  <span className="mr-2 text-muted-foreground">{start + index + 1}.</span>
                  {group.label}
                </span>
                <span className="shrink-0 font-semibold">
                  {metric === 'frecuencia'
                    ? `${formatCount(group.count)} mov.`
                    : formatMoney(metricValue(group, metric), currency)}
                  <span className="ml-2 font-normal text-muted-foreground">
                    {formatShare(metricShare(group, analysis.totals, metric))}
                  </span>
                </span>
              </span>
              <span
                aria-hidden
                className="mt-1.5 block h-2.5 overflow-hidden rounded-full bg-muted"
              >
                <span
                  className={cn('block h-full rounded-full', BAR_CLASS[metric])}
                  style={{
                    width: `${String(Math.max(1, (metricValue(group, metric) / max) * 100))}%`,
                  }}
                />
              </span>
            </button>
          </li>
        ))}
      </ol>
      <Pager page={current} pages={pages} onChange={setPage} label="Páginas del ranking" />
    </div>
  );
}

const COLUMNS: readonly { key: GroupSortKey; label: string; numeric: boolean }[] = [
  { key: 'descripcion', label: 'Descripción', numeric: false },
  { key: 'movimientos', label: 'Movimientos', numeric: true },
  { key: 'nCargos', label: 'N.º cargos', numeric: true },
  { key: 'nAbonos', label: 'N.º abonos', numeric: true },
  { key: 'cargos', label: 'Total cargos', numeric: true },
  { key: 'abonos', label: 'Total abonos', numeric: true },
  { key: 'neto', label: 'Flujo neto', numeric: true },
  { key: 'participacion', label: 'Participación', numeric: true },
];

function DetailTable({
  analysis,
  metric,
  currency,
  onOpen,
}: {
  analysis: ReturnType<typeof analyzeDescriptions>;
  metric: Metric;
  currency: Currency;
  onOpen: (key: string) => void;
}): ReactNode {
  const [sort, setSort] = useState<GroupSort>({ key: 'movimientos', direction: 'desc' });
  const [page, setPage] = useState(0);
  const sorted = useMemo(
    () => sortGroups(analysis.groups, sort, metric),
    [analysis.groups, sort, metric],
  );
  useEffect(() => {
    setPage(0);
  }, [analysis, sort]);
  const pages = Math.max(1, Math.ceil(sorted.length / TABLE_PAGE));
  const current = Math.min(page, pages - 1);
  const money = (cents: number): string => formatMoney(cents, currency);

  const toggle = (key: GroupSortKey): void => {
    setSort((previous) =>
      previous.key === key
        ? { key, direction: previous.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: key === 'descripcion' ? 'asc' : 'desc' },
    );
  };

  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle>Detalle por descripción</CardTitle>
        <CardDescription>
          La participación es sobre el total de {metric} de lo filtrado.
        </CardDescription>
      </CardHeader>
      <div className="-mx-2 overflow-x-auto">
        <table className="w-full min-w-[58rem] text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              {COLUMNS.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={
                    sort.key !== column.key
                      ? 'none'
                      : sort.direction === 'asc'
                        ? 'ascending'
                        : 'descending'
                  }
                  className={cn('px-2 py-2', column.numeric ? 'text-right' : 'text-left')}
                >
                  <button
                    type="button"
                    onClick={() => {
                      toggle(column.key);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 font-semibold hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {column.label}
                    {sort.key === column.key ? (
                      sort.direction === 'asc' ? (
                        <ArrowUp aria-hidden className="size-3" />
                      ) : (
                        <ArrowDown aria-hidden className="size-3" />
                      )
                    ) : null}
                  </button>
                </th>
              ))}
              <th scope="col" className="px-2 py-2 text-left font-semibold">
                Bancos
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sorted.slice(current * TABLE_PAGE, (current + 1) * TABLE_PAGE).map((group) => (
              <tr key={group.key} className="hover:bg-muted/60">
                <td className="max-w-72 px-2 py-2">
                  <button
                    type="button"
                    onClick={() => {
                      onOpen(group.key);
                    }}
                    title={group.label}
                    className="block max-w-full cursor-pointer truncate text-left font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {group.label}
                  </button>
                </td>
                <td className="px-2 py-2 text-right">{formatCount(group.count)}</td>
                <td className="px-2 py-2 text-right">{formatCount(group.debitMovements)}</td>
                <td className="px-2 py-2 text-right">{formatCount(group.creditMovements)}</td>
                <td className="px-2 py-2 text-right">{money(group.debitCents)}</td>
                <td className="px-2 py-2 text-right text-success">{money(group.creditCents)}</td>
                <td className="px-2 py-2 text-right font-semibold">
                  {group.netCents < 0 ? '− ' : '+ '}
                  {money(Math.abs(group.netCents))}
                </td>
                <td className="px-2 py-2 text-right">
                  {formatShare(metricShare(group, analysis.totals, metric))}
                </td>
                <td className="px-2 py-2">
                  <span className="flex gap-1.5">
                    {group.banks.map((bankId) => (
                      <span key={bankId} title={BANK_ACCENTS[bankId].name}>
                        <BankMark
                          bankId={bankId}
                          labelled
                          className="h-5 w-8 object-left text-muted-foreground"
                        />
                      </span>
                    ))}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-border font-semibold">
              <th scope="row" className="px-2 py-2 text-left">
                Total ({formatCount(analysis.groups.length)} descripciones)
              </th>
              <td className="px-2 py-2 text-right">{formatCount(analysis.totals.count)}</td>
              <td />
              <td />
              <td className="px-2 py-2 text-right">{money(analysis.totals.debitCents)}</td>
              <td className="px-2 py-2 text-right">{money(analysis.totals.creditCents)}</td>
              <td className="px-2 py-2 text-right">
                {analysis.totals.netCents < 0 ? '− ' : '+ '}
                {money(Math.abs(analysis.totals.netCents))}
              </td>
              <td />
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <Pager page={current} pages={pages} onChange={setPage} label="Páginas de la tabla" />
    </Card>
  );
}
