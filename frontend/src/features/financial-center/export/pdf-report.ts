import { jsPDF } from 'jspdf';
import { autoTable, type CellInput, type RowInput, type UserOptions } from 'jspdf-autotable';

import { CURRENCY_NAMES, formatCount, formatMoney } from '@/lib/format';

import { formatIsoDate, formatTimestamp, type ExportModel, type ExportRow } from './export-data';
import type { ReportLogo } from './logo';

/**
 * Reporte PDF A4 con texto real (seleccionable), generado en el navegador. Usa las
 * fuentes estándar de PDF, que cubren el español; un carácter fuera de ese juego
 * se sustituye por «?» y el reporte lo dice. No lleva marcas propias.
 */

export interface PdfOptions {
  title: string;
  orientation: 'landscape' | 'portrait';
  includeSummary: boolean;
  logo: ReportLogo | null;
}

export const DEFAULT_TITLE = 'Reporte de movimientos bancarios';

type Rgb = [number, number, number];
const NAVY: Rgb = [16, 33, 63];
const INK: Rgb = [31, 41, 55];
const GREY: Rgb = [100, 112, 132];
const LINE: Rgb = [213, 218, 227];
const STRIPE: Rgb = [245, 247, 250];
const RED: Rgb = [185, 28, 28];
const GREEN: Rgb = [21, 128, 61];

const MARGIN = 12;
const FOOTER = 14;
const LOGO_BOX = { width: 45, height: 18 };
const REPLACEMENTS: Record<string, string> = {
  '‘': "'",
  '’': "'",
  '“': '"',
  '”': '"',
  '–': '-',
  '—': '-',
  '−': '-',
  '…': '...',
  '•': '·',
};

/** Texto al juego Latin-1 de las fuentes estándar; `lost` cuenta lo irrepresentable. */
export function toPdfText(value: string, lost?: { count: number }): string {
  return value.replace(/\s+/g, ' ').replace(/[^ -ÿ]/g, (character) => {
    const replacement = REPLACEMENTS[character];
    if (replacement !== undefined) return replacement;
    if (lost) lost.count += 1;
    return '?';
  });
}

function money(cents: number, model: ExportModel): string {
  const sign = cents < 0 ? '- ' : '';
  return `${sign}${toPdfText(formatMoney(Math.abs(cents), model.currency))}`;
}

function lastY(doc: jsPDF): number {
  return (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? MARGIN;
}

function heading(
  doc: jsPDF,
  model: ExportModel,
  options: PdfOptions,
  lost: { count: number },
): number {
  const width = doc.internal.pageSize.getWidth();
  let left = MARGIN;
  let bottom = MARGIN;
  if (options.logo) {
    const scale = Math.min(
      LOGO_BOX.width / options.logo.width,
      LOGO_BOX.height / options.logo.height,
    );
    const size = { width: options.logo.width * scale, height: options.logo.height * scale };
    doc.addImage(options.logo.dataUrl, 'PNG', MARGIN, MARGIN, size.width, size.height);
    left = MARGIN + size.width + 6;
    bottom = MARGIN + size.height;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...NAVY);
  const title = doc.splitTextToSize(
    toPdfText(options.title.trim() || DEFAULT_TITLE, lost),
    width - left - MARGIN,
  ) as string[];
  doc.text(title, left, MARGIN + 5.5);
  let y = MARGIN + 5.5 + title.length * 6.2;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...GREY);
  doc.text(toPdfText(`Generado el ${formatTimestamp(model.generatedAt)}`), left, y);
  y = Math.max(y + 4, bottom + 3);

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.6);
  doc.line(MARGIN, y, width - MARGIN, y);
  y += 5;

  const applied = model.filters.map(([label, value]) => `${label}: ${value}`).join('  ·  ');
  const text = doc.splitTextToSize(
    toPdfText(`${applied}  ·  Orden: ${model.sortLabel}`, lost),
    width - MARGIN * 2,
  ) as string[];
  doc.setTextColor(...INK);
  doc.text(text, MARGIN, y);
  return y + text.length * 3.8 + 2;
}

function summary(doc: jsPDF, model: ExportModel, y: number): number {
  const width = doc.internal.pageSize.getWidth() - MARGIN * 2;
  const gap = 3;
  const box = (width - gap * 3) / 4;
  const items: [string, string, Rgb][] = [
    ['Movimientos', formatCount(model.totals.count), NAVY],
    [`Cargos (${model.currency})`, money(model.totals.debitCents, model), RED],
    [`Abonos (${model.currency})`, money(model.totals.creditCents, model), GREEN],
    [`Flujo neto (${model.currency})`, money(model.totals.netCents, model), NAVY],
  ];
  items.forEach(([label, value, color], index) => {
    const x = MARGIN + index * (box + gap);
    doc.setFillColor(...STRIPE);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    doc.rect(x, y, box, 15, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...GREY);
    doc.text(toPdfText(label), x + 3, y + 5);
    doc.setFont('helvetica', 'bold');
    let size = 12;
    doc.setFontSize(size);
    while (size > 7 && doc.getTextWidth(value) > box - 6) {
      size -= 0.5;
      doc.setFontSize(size);
    }
    doc.setTextColor(...color);
    doc.text(value, x + 3, y + 11.5);
  });
  return y + 20;
}

/** Ancho que necesita la columna para no partir ningún importe. */
function amountWidth(doc: jsPDF, texts: readonly string[], fontSize: number): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(fontSize);
  return texts.reduce((max, text) => Math.max(max, doc.getTextWidth(text)), 12) + 4;
}

interface Layout {
  head: string[];
  body: RowInput[];
  foot: CellInput[];
  columnStyles: UserOptions['columnStyles'];
  amountColumns: { debit: number; credit: number; balance: number };
  fontSize: number;
}

function layout(
  doc: jsPDF,
  model: ExportModel,
  orientation: PdfOptions['orientation'],
  lost: { count: number },
): Layout {
  const wide = orientation === 'landscape';
  const fontSize = wide ? 7.5 : 7.2;
  const debit = (row: ExportRow): string =>
    row.debitCents === 0 ? '' : money(row.debitCents, model);
  const credit = (row: ExportRow): string =>
    row.creditCents === 0 ? '' : money(row.creditCents, model);
  const balance = (row: ExportRow): string =>
    row.balanceCents === null ? '' : money(row.balanceCents, model);
  const debitTotal = money(model.totals.debitCents, model);
  const creditTotal = money(model.totals.creditCents, model);
  const widths = {
    debit: amountWidth(doc, [...model.rows.map(debit), debitTotal], fontSize),
    credit: amountWidth(doc, [...model.rows.map(credit), creditTotal], fontSize),
    balance: amountWidth(doc, model.rows.map(balance), fontSize),
  };
  const clean = (value: string): string => toPdfText(value, lost);
  const origin = (row: ExportRow): string =>
    `${row.document} · ${row.page ? `pág. ${String(row.page)}, ` : ''}fila ${String(row.row)}`;
  const flag = (row: ExportRow): string => (row.notes.length > 0 ? ' (*)' : '');
  const right = (cellWidth: number) => ({ cellWidth, halign: 'right' as const });

  if (wide) {
    return {
      head: [
        'Fecha',
        'Periodo',
        'Banco · cuenta',
        'Descripción',
        'Cargo',
        'Abono',
        'Saldo',
        'Documento · origen',
      ],
      body: model.rows.map((row) => [
        formatIsoDate(row.date) || 'Sin fecha',
        clean(row.period),
        clean(`${row.bank} ${row.account}`),
        `${clean(row.description)}${flag(row)}`,
        debit(row),
        credit(row),
        balance(row),
        clean(origin(row)),
      ]),
      foot: [
        { content: `Totales de ${formatCount(model.totals.count)} movimientos`, colSpan: 4 },
        { content: debitTotal, styles: { halign: 'right' } },
        { content: creditTotal, styles: { halign: 'right' } },
        { content: `Neto ${money(model.totals.netCents, model)}`, colSpan: 2 },
      ],
      columnStyles: {
        0: { cellWidth: 17 },
        1: { cellWidth: 21 },
        2: { cellWidth: 25 },
        3: { cellWidth: 'auto' },
        4: right(widths.debit),
        5: right(widths.credit),
        6: right(widths.balance),
        7: { cellWidth: 52, textColor: GREY },
      },
      amountColumns: { debit: 4, credit: 5, balance: 6 },
      fontSize,
    };
  }
  // En vertical, periodo, cuenta y origen van como segunda línea de la descripción:
  // se compacta sin quitar información.
  return {
    head: ['Fecha', 'Banco · cuenta', 'Descripción y origen', 'Cargo', 'Abono', 'Saldo'],
    body: model.rows.map((row) => [
      formatIsoDate(row.date) || 'Sin fecha',
      clean(`${row.bank} ${row.account}`),
      `${clean(row.description)}${flag(row)}\n${clean(`${row.period} · ${origin(row)}`)}`,
      debit(row),
      credit(row),
      balance(row),
    ]),
    foot: [
      {
        content: `Totales de ${formatCount(model.totals.count)} movimientos · Neto ${money(model.totals.netCents, model)}`,
        colSpan: 3,
      },
      { content: debitTotal, styles: { halign: 'right' } },
      { content: creditTotal, styles: { halign: 'right' } },
      '',
    ],
    columnStyles: {
      0: { cellWidth: 16 },
      1: { cellWidth: 21 },
      2: { cellWidth: 'auto' },
      3: right(widths.debit),
      4: right(widths.credit),
      5: right(widths.balance),
    },
    amountColumns: { debit: 3, credit: 4, balance: 5 },
    fontSize,
  };
}

function tableTheme(fontSize: number): UserOptions {
  return {
    theme: 'plain',
    margin: { left: MARGIN, right: MARGIN, top: MARGIN, bottom: FOOTER },
    styles: {
      font: 'helvetica',
      fontSize,
      textColor: INK,
      cellPadding: { top: 1.4, bottom: 1.4, left: 1.6, right: 1.6 },
      overflow: 'linebreak',
      valign: 'top',
      lineColor: LINE,
      lineWidth: { bottom: 0.15 },
    },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold' },
    footStyles: { fillColor: [230, 234, 242], textColor: NAVY, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: STRIPE },
    showHead: 'everyPage',
    showFoot: 'lastPage',
    rowPageBreak: 'avoid',
  };
}

function footers(doc: jsPDF): void {
  const pages = doc.getNumberOfPages();
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    doc.line(MARGIN, height - 10, width - MARGIN, height - 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...GREY);
    doc.text('Documento confidencial. Contiene información financiera.', MARGIN, height - 6);
    doc.text(`Página ${String(page)} de ${String(pages)}`, width - MARGIN, height - 6, {
      align: 'right',
    });
  }
}

export function buildPdf(model: ExportModel, options: PdfOptions): ArrayBuffer {
  const doc = new jsPDF({
    orientation: options.orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  const lost = { count: 0 };
  doc.setProperties({ title: toPdfText(options.title.trim() || DEFAULT_TITLE) });
  let y = heading(doc, model, options, lost);
  if (options.includeSummary) {
    y = summary(doc, model, y);
    if (model.byBank.length > 1) {
      autoTable(doc, {
        ...tableTheme(7.5),
        startY: y - 3,
        showFoot: 'never',
        head: [['Banco', 'Movimientos', 'Cargos', 'Abonos', 'Flujo neto']],
        body: model.byBank.map((bank) => [
          toPdfText(bank.bank, lost),
          formatCount(bank.count),
          money(bank.debitCents, model),
          money(bank.creditCents, model),
          money(bank.netCents, model),
        ]),
        didParseCell: (data) => {
          if (data.column.index > 0) data.cell.styles.halign = 'right';
        },
        columnStyles: {
          1: { halign: 'right' },
          2: { halign: 'right', textColor: RED },
          3: { halign: 'right', textColor: GREEN },
          4: { halign: 'right' },
        },
      });
      y = lastY(doc) + 5;
    }
  }

  const table = layout(doc, model, options.orientation, lost);
  autoTable(doc, {
    ...tableTheme(table.fontSize),
    startY: y,
    head: [table.head],
    body: table.body,
    foot: [table.foot],
    columnStyles: table.columnStyles,
    didParseCell: (data) => {
      const { amountColumns } = table;
      if (data.section === 'head' && data.column.index >= amountColumns.debit) {
        if (data.column.index <= amountColumns.balance) data.cell.styles.halign = 'right';
      }
      if (data.section !== 'body') return;
      if (data.column.index === amountColumns.debit) data.cell.styles.textColor = RED;
      if (data.column.index === amountColumns.credit) data.cell.styles.textColor = GREEN;
    },
  });

  const notes = [...model.warnings];
  if (model.rows.some((row) => row.notes.length > 0)) {
    notes.push(
      '(*) El movimiento tiene una observación (revisión, posible repetición, fecha o moneda). El detalle está en la exportación a Excel.',
    );
  }
  notes.push(
    `Importes en ${CURRENCY_NAMES[model.currency].toLowerCase()}. Totales calculados sobre las filas de este reporte; el flujo neto no es un saldo.`,
  );
  if (lost.count > 0) {
    notes.push(
      `${String(lost.count)} caracteres no representables en este PDF se sustituyeron por «?». El Excel conserva el texto original.`,
    );
  }
  autoTable(doc, {
    ...tableTheme(7.5),
    startY: lastY(doc) + 6,
    showFoot: 'never',
    head: [['Advertencias y notas']],
    body: notes.map((note) => [toPdfText(note)]),
    headStyles: { fillColor: [230, 234, 242], textColor: NAVY, fontStyle: 'bold' },
  });
  footers(doc);
  return doc.output('arraybuffer');
}
