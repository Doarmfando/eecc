import { X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';

import { Button } from '@/components/ui/button';
import { formatCount, formatMoney, type Currency } from '@/lib/format';
import { getMonthShortLabel } from '@/lib/month';
import { cn } from '@/lib/utils';

import type { DescriptionGroup } from './analysis';
import { BANK_ACCENTS } from './bank-accent';
import { BankMark } from './bank-mark';
import { accountLabel } from './ledger-labels';

const PAGE = 50;

function formatDay(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return 'Sin fecha legible';
  return new Intl.DateTimeFormat('es-PE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(year, month - 1, day));
}

/**
 * Los movimientos de una descripción, en un panel lateral. No cambia ningún
 * filtro: al cerrarlo la vista sigue como estaba.
 */
export function DescriptionDrawer({
  group,
  currency,
  onClose,
}: {
  group: DescriptionGroup | null;
  currency: Currency;
  onClose: () => void;
}): ReactNode {
  return (
    <DialogPrimitive.Root
      open={group !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-slate-950/60" />
        {group ? <DrawerBody key={group.key} group={group} currency={currency} /> : null}
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function DrawerBody({
  group,
  currency,
}: {
  group: DescriptionGroup;
  currency: Currency;
}): ReactNode {
  const [visible, setVisible] = useState(PAGE);
  const money = (cents: number): string => formatMoney(cents, currency);
  return (
    <DialogPrimitive.Content className="fixed inset-y-0 right-0 z-[51] flex w-full flex-col border-l border-border bg-card text-card-foreground shadow-xl motion-safe:animate-in motion-safe:slide-in-from-right sm:max-w-lg">
      <header className="space-y-3 border-b border-border p-5">
        <div className="flex items-start justify-between gap-3">
          <DialogPrimitive.Title className="text-lg leading-snug font-semibold break-words">
            {group.label}
          </DialogPrimitive.Title>
          <DialogPrimitive.Close className="cursor-pointer rounded-sm p-1 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
            <X aria-hidden className="size-5" />
            <span className="sr-only">Cerrar</span>
          </DialogPrimitive.Close>
        </div>
        <DialogPrimitive.Description className="text-sm text-muted-foreground">
          {formatCount(group.count)} movimientos con los filtros actuales.
          {group.variants.length > 1
            ? ` Agrupa ${formatCount(group.variants.length)} escrituras que solo difieren en espacios o mayúsculas.`
            : ''}
        </DialogPrimitive.Description>
        <dl className="grid grid-cols-3 gap-3 text-sm">
          <div>
            <dt className="text-muted-foreground">Cargos</dt>
            <dd className="font-semibold text-destructive">{money(group.debitCents)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Abonos</dt>
            <dd className="font-semibold text-success">{money(group.creditCents)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Flujo neto</dt>
            <dd className="font-semibold">
              {group.netCents < 0 ? '− ' : '+ '}
              {money(Math.abs(group.netCents))}
            </dd>
          </div>
        </dl>
      </header>

      <ul className="flex-1 divide-y divide-border overflow-y-auto px-5">
        {group.rows.slice(0, visible).map(({ transaction, statement, account, possibleRepeat }) => (
          <li key={transaction.id} className="flex items-start gap-3 py-3">
            <BankMark
              bankId={statement.bancoOrigen}
              labelled
              className="mt-0.5 h-6 w-9 shrink-0 object-left text-muted-foreground"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium break-words">{transaction.description}</p>
              <p className="text-xs text-muted-foreground">
                {formatDay(transaction.date)} · {accountLabel(account)} · EECC{' '}
                {getMonthShortLabel(statement.fechaPeriodo)}
              </p>
              {possibleRepeat ? (
                <p className="text-xs font-medium text-warning-foreground">
                  Podría repetirse en otro documento superpuesto
                </p>
              ) : null}
            </div>
            <div className="shrink-0 text-right text-sm font-semibold">
              {transaction.debitCents > 0 ? (
                <p className="text-foreground/80">− {money(transaction.debitCents)}</p>
              ) : null}
              {transaction.creditCents > 0 ? (
                <p className={cn('text-success')}>+ {money(transaction.creditCents)}</p>
              ) : null}
              <p className="sr-only">{BANK_ACCENTS[statement.bancoOrigen].name}</p>
            </div>
          </li>
        ))}
      </ul>

      {group.rows.length > visible ? (
        <footer className="flex items-center justify-between gap-3 border-t border-border p-4">
          <p className="text-xs text-muted-foreground">
            Mostrando {formatCount(visible)} de {formatCount(group.rows.length)}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setVisible((current) => current + PAGE);
            }}
          >
            Cargar más
          </Button>
        </footer>
      ) : null}
    </DialogPrimitive.Content>
  );
}
