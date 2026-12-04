import * as DialogPrimitive from '@radix-ui/react-dialog';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import { CURRENCY_NAMES, type Currency } from '@/lib/format';
import { cn } from '@/lib/utils';

import type { FinancialStatement } from '../types';
import { buildCards, formatValue, type Value, type WrappedCard } from './cards';
import { BACKGROUND, PALETTES } from './draw-card';
import { ShareDialog } from './share-dialog';
import { useCountUp } from './use-count-up';
import { buildWrapped, describeCoverage, wrappedCurrencies, wrappedYears } from './wrapped-data';

/** Ruido SVG en línea: el grano del fondo, sin imágenes externas. */
const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.35'/%3E%3C/svg%3E")`;

const SWIPE_PX = 50;

function cardStyle(card: WrappedCard): CSSProperties {
  const colors = PALETTES[card.palette];
  return {
    backgroundColor: BACKGROUND,
    backgroundImage: `${GRAIN}, radial-gradient(circle at 85% 12%, ${colors.glow}, transparent 55%), radial-gradient(circle at 10% 88%, ${colors.glow2}, transparent 58%)`,
  };
}

function AnimatedValue({ value, currency }: { value: Value; currency: Currency }): ReactNode {
  const target = value.kind === 'money' ? value.cents : value.kind === 'count' ? value.value : 0;
  const current = useCountUp(target);
  const final = formatValue(value, currency);
  if (value.kind === 'text') return final;
  const shown = formatValue(
    value.kind === 'money' ? { ...value, cents: current } : { ...value, value: current },
    currency,
  );
  return (
    <>
      <span aria-hidden>{shown}</span>
      <span className="sr-only">{final}</span>
    </>
  );
}

export default function WrappedExperience({
  statements,
  failedDocuments,
  onClose,
}: {
  statements: readonly FinancialStatement[];
  /** Documentos marcados que no se pudieron leer: el resumen no los incluye. */
  failedDocuments: number;
  onClose: () => void;
}): ReactNode {
  const currencies = useMemo(() => wrappedCurrencies(statements), [statements]);
  const [chosenCurrency, setCurrency] = useState<Currency | null>(null);
  const currency =
    chosenCurrency && currencies.includes(chosenCurrency)
      ? chosenCurrency
      : (currencies[0] ?? 'PEN');
  const years = useMemo(() => wrappedYears(statements, currency), [statements, currency]);
  const [chosenYear, setYear] = useState<string | null>(null);
  const year = chosenYear && years.includes(chosenYear) ? chosenYear : years[0];

  return (
    <DialogPrimitive.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          // El foco queda en el resumen, no en el selector de año: así las flechas avanzan.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus();
          }}
          className="fixed inset-0 z-40 flex flex-col overflow-hidden text-white"
          style={{ backgroundColor: BACKGROUND }}
        >
          <DialogPrimitive.Title className="sr-only">ATLAS Wrapped</DialogPrimitive.Title>
          {year ? (
            <Story
              key={`${currency}-${year}`}
              statements={statements}
              currency={currency}
              year={year}
              failedDocuments={failedDocuments}
              controls={
                <>
                  <Picker
                    label="Año"
                    value={year}
                    options={years.map((item) => ({ value: item, label: item }))}
                    onChange={setYear}
                  />
                  {currencies.length > 1 ? (
                    <Picker
                      label="Moneda"
                      value={currency}
                      options={currencies.map((item) => ({
                        value: item,
                        label: CURRENCY_NAMES[item],
                      }))}
                      onChange={(value) => {
                        setCurrency(value === 'USD' ? 'USD' : 'PEN');
                      }}
                    />
                  ) : null}
                </>
              }
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
              <p className="text-2xl font-black">Todavía no hay nada que resumir</p>
              <p className="text-white/70">
                Marca en el Historial documentos con movimientos fechados.
              </p>
            </div>
          )}
          <DialogPrimitive.Close className="absolute top-8 right-3 cursor-pointer rounded-full bg-white/10 p-2 hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white">
            <X aria-hidden className="size-5" />
            <span className="sr-only">Cerrar y volver al Centro Financiero</span>
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Picker({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
}): ReactNode {
  return (
    <label className="flex items-center gap-1.5 text-xs font-semibold text-white/70">
      {label}
      <select
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        className="cursor-pointer rounded-lg border border-white/25 bg-black/40 px-2 py-1 text-sm text-white"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} className="text-black">
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function Story({
  statements,
  currency,
  year,
  failedDocuments,
  controls,
}: {
  statements: readonly FinancialStatement[];
  currency: Currency;
  year: string;
  failedDocuments: number;
  controls: ReactNode;
}): ReactNode {
  const data = useMemo(
    () => buildWrapped(statements, currency, year),
    [statements, currency, year],
  );
  const cards = useMemo(() => buildCards(data), [data]);
  const coverage = describeCoverage(data);
  const [index, setIndex] = useState(0);
  const [sharing, setSharing] = useState(false);
  const pointer = useRef<number | null>(null);
  const card = cards[index] as WrappedCard;
  const last = cards.length - 1;
  const go = (next: number): void => {
    setIndex(Math.min(last, Math.max(0, next)));
  };

  // Flechas del teclado, esté donde esté el foco dentro del resumen.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (sharing || event.target instanceof HTMLSelectElement) return;
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (step !== 0) setIndex((current) => Math.min(last, Math.max(0, current + step)));
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [sharing, last]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col" style={cardStyle(card)}>
      <div className="mx-auto w-full max-w-xl px-4 pt-3">
        <div
          role="progressbar"
          aria-label="Avance del resumen"
          aria-valuemin={1}
          aria-valuemax={cards.length}
          aria-valuenow={index + 1}
          className="flex gap-1"
        >
          {cards.map((item, position) => (
            <span
              key={item.id}
              className={cn(
                'h-1 flex-1 rounded-full',
                position <= index ? 'bg-white' : 'bg-white/25',
              )}
            />
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 pr-12">
          <span className="text-sm font-black tracking-wide">ATLAS Wrapped</span>
          {controls}
        </div>
      </div>

      <div
        className="mx-auto flex min-h-0 w-full max-w-xl flex-1 touch-pan-y flex-col overflow-y-auto px-6 py-6"
        onPointerDown={(event) => {
          pointer.current = event.clientX;
        }}
        onPointerUp={(event) => {
          const delta = pointer.current === null ? 0 : event.clientX - pointer.current;
          pointer.current = null;
          if (Math.abs(delta) > SWIPE_PX) go(index + (delta < 0 ? 1 : -1));
        }}
      >
        <section
          key={card.id}
          aria-live="polite"
          className="my-auto space-y-5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-6 motion-safe:duration-500"
        >
          <h2 className="text-xl font-extrabold sm:text-2xl">{card.kicker}</h2>
          <p
            className={cn(
              'font-black tracking-tight break-words',
              card.items.length > 0 ? 'text-4xl sm:text-5xl' : 'text-5xl sm:text-7xl',
            )}
            style={{ color: PALETTES[card.palette].main }}
          >
            <AnimatedValue value={card.headline} currency={currency} />
          </p>
          {card.items.length > 0 ? (
            <ul className="space-y-2">
              {card.items.map((item, position) => (
                <li
                  key={`${item.label}-${String(position)}`}
                  className="flex items-baseline justify-between gap-3 rounded-2xl bg-white/10 px-4 py-3 backdrop-blur-sm"
                >
                  <span className="min-w-0 text-sm font-semibold break-words">
                    {item.isDescription ? `${String(position + 1)}. ` : ''}
                    {item.label}
                  </span>
                  <span
                    className="shrink-0 text-base font-black"
                    style={{ color: PALETTES[card.palette].main }}
                  >
                    {formatValue(item.value, currency)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="text-base font-medium text-white/90">{card.caption}</p>
          {card.id === 'intro' || card.id === 'resumen' ? (
            <div className="space-y-1 text-sm text-white/70">
              <p>{coverage}</p>
              {data.coverage.firstDate ? (
                <p>
                  Movimientos del {data.coverage.firstDate} al {data.coverage.lastDate} ·{' '}
                  {CURRENCY_NAMES[currency]}
                </p>
              ) : null}
              {data.coverage.unevenAccounts > 0 ? (
                <p>No todas tus cuentas cubren los mismos meses.</p>
              ) : null}
              {data.coverage.undated > 0 ? (
                <p>{data.coverage.undated} movimientos sin fecha legible no se cuentan.</p>
              ) : null}
              {data.analysis.possibleRepeats > 0 ? (
                <p>
                  {data.analysis.possibleRepeats} movimientos podrían repetirse por documentos
                  superpuestos.
                </p>
              ) : null}
              {failedDocuments > 0 ? (
                <p role="alert">
                  {failedDocuments} documentos no se pudieron leer y no se incluyen.
                </p>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>

      <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-3 px-4 pb-5">
        <NavButton
          disabled={index === 0}
          onClick={() => {
            go(index - 1);
          }}
        >
          <ChevronLeft aria-hidden className="size-4" />
          Anterior
        </NavButton>
        <NavButton
          onClick={() => {
            setSharing(true);
          }}
        >
          <Download aria-hidden className="size-4" />
          PNG
        </NavButton>
        <NavButton
          disabled={index === last}
          onClick={() => {
            go(index + 1);
          }}
        >
          Siguiente
          <ChevronRight aria-hidden className="size-4" />
        </NavButton>
      </div>

      {sharing ? (
        <ShareDialog
          card={card}
          year={year}
          currency={currency}
          coverage={coverage}
          onClose={() => {
            setSharing(false);
          }}
        />
      ) : null}
    </div>
  );
}

function NavButton({
  children,
  onClick,
  disabled = false,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}): ReactNode {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white/15 px-4 py-2.5 text-sm font-bold hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white disabled:cursor-default disabled:opacity-35"
    >
      {children}
    </button>
  );
}
