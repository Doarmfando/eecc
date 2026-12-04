import { formatCount, formatMoney, type Currency } from '@/lib/format';

import { rankGroups, type Metric } from '../analysis';
import { BANK_ACCENTS } from '../bank-accent';
import { monthName, type WrappedData } from './wrapped-data';

/**
 * Las once tarjetas del Wrapped como datos: la pantalla y el PNG dibujan este
 * mismo modelo. Las frases nunca contienen descripciones ni importes, para que
 * las opciones de privacidad basten con tratar `value` y las etiquetas.
 */

export type Palette = 'lime' | 'lavender' | 'coral' | 'sky';

export type Value =
  | { kind: 'money'; cents: number; signed?: boolean }
  | { kind: 'count'; value: number }
  | { kind: 'text'; text: string };

export interface CardItem {
  label: string;
  /** La etiqueta es una descripción del banco: puede ser sensible. */
  isDescription: boolean;
  value: Value;
}

export interface WrappedCard {
  id: string;
  palette: Palette;
  kicker: string;
  headline: Value;
  caption: string;
  items: CardItem[];
}

export function formatValue(value: Value, currency: Currency): string {
  if (value.kind === 'text') return value.text;
  if (value.kind === 'count') return formatCount(value.value);
  const sign = value.signed ? (value.cents < 0 ? '− ' : '+ ') : '';
  return `${sign}${formatMoney(Math.abs(value.cents), currency)}`;
}

const text = (content: string): Value => ({ kind: 'text', text: content });
const money = (cents: number, signed = false): Value => ({ kind: 'money', cents, signed });
const count = (value: number): Value => ({ kind: 'count', value });

function topCard(
  data: WrappedData,
  metric: Metric,
  card: Pick<WrappedCard, 'id' | 'palette' | 'kicker' | 'caption'>,
): WrappedCard {
  const top = rankGroups(data.analysis.groups, metric).slice(0, 5);
  return {
    ...card,
    headline: text(top.length > 0 ? `Top ${String(top.length)}` : 'Sin datos'),
    caption: top.length > 0 ? card.caption : 'No hay movimientos de este tipo en lo procesado.',
    items: top.map((group) => ({
      label: group.label,
      isDescription: true,
      value:
        metric === 'frecuencia'
          ? text(`${formatCount(group.count)} veces`)
          : money(metric === 'cargos' ? group.debitCents : group.creditCents),
    })),
  };
}

export function buildCards(data: WrappedData): WrappedCard[] {
  const { analysis, year, topBank, topDebitMonth, coverage } = data;
  const totals = analysis.totals;
  const creditMovements = data.rows.filter((row) => row.transaction.creditCents > 0).length;
  const debitMovements = data.rows.filter((row) => row.transaction.debitCents > 0).length;
  const bankName = topBank ? BANK_ACCENTS[topBank.bankId].name : 'Sin datos';
  const month = topDebitMonth ? monthName(topDebitMonth.month) : 'Sin cargos';

  return [
    {
      id: 'intro',
      palette: 'lavender',
      kicker: 'Tu resumen',
      headline: text(year),
      caption: coverage.complete
        ? 'Doce meses de estados de cuenta, en un par de toques.'
        : 'No es el año completo: solo lo que procesaste. Igual hay historia.',
      items: [],
    },
    {
      id: 'movimientos',
      palette: 'lime',
      kicker: 'Movimientos',
      headline: count(totals.count),
      caption: 'Filas que no tuviste que contar a mano.',
      items: [],
    },
    {
      id: 'abonos',
      palette: 'sky',
      kicker: 'Total de abonos',
      headline: money(totals.creditCents),
      caption: 'Lo que entró a tus cuentas. No todo abono es un ingreso.',
      items: [
        { label: 'Movimientos con abono', isDescription: false, value: count(creditMovements) },
      ],
    },
    {
      id: 'cargos',
      palette: 'coral',
      kicker: 'Total de cargos',
      headline: money(totals.debitCents),
      caption: 'Lo que salió de tus cuentas. No todo cargo es un gasto.',
      items: [
        { label: 'Movimientos con cargo', isDescription: false, value: count(debitMovements) },
      ],
    },
    {
      id: 'neto',
      palette: 'lavender',
      kicker: 'Flujo neto',
      headline: money(totals.netCents, true),
      caption: 'Abonos menos cargos de lo procesado. Es un flujo, no tu saldo.',
      items: [],
    },
    {
      id: 'mes',
      palette: 'coral',
      kicker: 'Mes con más cargos',
      headline: text(month),
      caption: topDebitMonth ? 'Ese mes el estado de cuenta tuvo trabajo.' : 'Sin cargos fechados.',
      items: topDebitMonth
        ? [
            {
              label: 'Cargos del mes',
              isDescription: false,
              value: money(topDebitMonth.debitCents),
            },
          ]
        : [],
    },
    {
      id: 'banco',
      palette: 'sky',
      kicker: 'Banco con más movimientos',
      headline: text(bankName),
      caption: 'El que más apareció en tus documentos.',
      items: topBank
        ? [{ label: 'Movimientos', isDescription: false, value: count(topBank.count) }]
        : [],
    },
    topCard(data, 'frecuencia', {
      id: 'frecuentes',
      palette: 'lime',
      kicker: 'Lo que más se repite',
      caption: 'Ya casi son de la familia.',
    }),
    topCard(data, 'cargos', {
      id: 'top-cargos',
      palette: 'coral',
      kicker: 'Mayores cargos por descripción',
      caption: 'Sin juzgar: solo ordenar.',
    }),
    topCard(data, 'abonos', {
      id: 'top-abonos',
      palette: 'sky',
      kicker: 'Mayores abonos por descripción',
      caption: 'Los que más sumaron.',
    }),
    {
      id: 'resumen',
      palette: 'lime',
      kicker: `Resumen ${year}`,
      headline: text('Listo'),
      caption: 'Así se vio lo que procesaste.',
      items: [
        { label: 'Movimientos', isDescription: false, value: count(totals.count) },
        { label: 'Abonos', isDescription: false, value: money(totals.creditCents) },
        { label: 'Cargos', isDescription: false, value: money(totals.debitCents) },
        { label: 'Flujo neto', isDescription: false, value: money(totals.netCents, true) },
        { label: 'Mes con más cargos', isDescription: false, value: text(month) },
        { label: 'Banco más activo', isDescription: false, value: text(bankName) },
      ],
    },
  ];
}

export interface ShareOptions {
  hideAmounts: boolean;
  includeDescriptions: boolean;
}

/** Por privacidad, las descripciones no salen salvo que la persona lo pida. */
export const DEFAULT_SHARE_OPTIONS: ShareOptions = {
  hideAmounts: false,
  includeDescriptions: false,
};

export const HIDDEN_AMOUNT = '••••••';

/**
 * Oculta lo reconocible de una descripción: correos y cualquier secuencia con
 * tres o más dígitos (cuentas, referencias, documentos). No detecta nombres de
 * personas: por eso incluir descripciones es opcional y se previsualiza.
 */
export function maskDescription(description: string): string {
  return description
    .replace(/\S+@\S+/g, '•••')
    .replace(/[A-Za-z]*\d(?:[\d\s.-]*\d){2,}[A-Za-z]*/g, '•••');
}

export function applyPrivacy(card: WrappedCard, options: ShareOptions): WrappedCard {
  const hide = (value: Value): Value =>
    options.hideAmounts && value.kind === 'money' ? text(HIDDEN_AMOUNT) : value;
  return {
    ...card,
    headline: hide(card.headline),
    items: card.items.map((item, index) => ({
      ...item,
      label: !item.isDescription
        ? item.label
        : options.includeDescriptions
          ? maskDescription(item.label)
          : `Descripción ${String(index + 1)} (oculta)`,
      value: hide(item.value),
    })),
  };
}
