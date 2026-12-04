import ExcelJS from 'exceljs';

import { currencySymbol, type Currency } from '@/lib/format';

import { formatTimestamp, type ExportModel } from './export-data';

/**
 * Libro XLSX con tres hojas, generado en el navegador. Todo texto que viene de un
 * documento se escribe como cadena (nunca como fórmula) y, además, se antepone un
 * apóstrofo si empieza como una: así tampoco se ejecuta si alguien lo guarda como
 * CSV o lo pega en otra hoja.
 */

const NAVY = 'FF10213F';
const WHITE = 'FFFFFFFF';
const STRIPE = 'FFF3F5F9';
const RED = 'FFB91C1C';
const GREEN = 'FF15803D';
const GREY = 'FFD5DAE3';

const FORMULA_START = /^[=+\-@\t\r]/;
/** Caracteres de control que XML no admite. */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;
/** Máximo de caracteres de una celda de Excel. */
const CELL_LIMIT = 32767;

export function safeText(value: string): string {
  const clean = value.replace(CONTROL, '');
  return (FORMULA_START.test(clean) ? `'${clean}` : clean).slice(0, CELL_LIMIT);
}

export function moneyFormat(currency: Currency): string {
  const symbol = `"${currencySymbol(currency)}" `;
  return `${symbol}#,##0.00;-${symbol}#,##0.00`;
}

const units = (cents: number): number => cents / 100;

function header(row: ExcelJS.Row): void {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
    cell.alignment = { vertical: 'middle', wrapText: true };
  });
  row.height = 22;
}

function movementsSheet(book: ExcelJS.Workbook, model: ExportModel): void {
  const sheet = book.addWorksheet('Movimientos', {
    views: [{ state: 'frozen', ySplit: 1 }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  const money = moneyFormat(model.currency);
  sheet.columns = [
    { header: 'Fecha', key: 'date', width: 12, style: { numFmt: 'dd/mm/yyyy' } },
    { header: 'Periodo', key: 'period', width: 18 },
    { header: 'Banco', key: 'bank', width: 20 },
    { header: 'Cuenta', key: 'account', width: 15 },
    { header: 'Descripción', key: 'description', width: 52 },
    { header: 'Cargo', key: 'debit', width: 16, style: { numFmt: money } },
    { header: 'Abono', key: 'credit', width: 16, style: { numFmt: money } },
    { header: 'Saldo', key: 'balance', width: 18, style: { numFmt: money } },
    { header: 'Moneda', key: 'currency', width: 9 },
    { header: 'Documento de origen', key: 'document', width: 30 },
    { header: 'Página', key: 'page', width: 8 },
    { header: 'Fila', key: 'row', width: 7 },
    { header: 'Observaciones', key: 'notes', width: 44 },
  ];
  header(sheet.getRow(1));

  model.rows.forEach((item, index) => {
    const [year, month, day] = item.date.split('-').map(Number);
    const added = sheet.addRow({
      // A medianoche UTC: Excel muestra exactamente la fecha impresa, sin husos.
      date: year && month && day ? new Date(Date.UTC(year, month - 1, day)) : null,
      period: safeText(item.period),
      bank: safeText(item.bank),
      account: safeText(item.account),
      description: safeText(item.description),
      debit: item.debitCents === 0 ? null : units(item.debitCents),
      credit: item.creditCents === 0 ? null : units(item.creditCents),
      balance: item.balanceCents === null ? null : units(item.balanceCents),
      currency: item.currency,
      document: safeText(item.document),
      page: item.page,
      row: item.row,
      notes: safeText(item.notes.join('. ')),
    });
    added.alignment = { vertical: 'top' };
    added.getCell('description').alignment = { vertical: 'top', wrapText: true };
    added.getCell('debit').font = { color: { argb: RED } };
    added.getCell('credit').font = { color: { argb: GREEN } };
    if (index % 2 === 1) {
      for (let column = 1; column <= 13; column += 1) {
        added.getCell(column).fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: STRIPE },
        };
      }
    }
  });
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: model.rows.length + 1, column: 13 },
  };
}

function summarySheet(book: ExcelJS.Workbook, model: ExportModel): void {
  const sheet = book.addWorksheet('Resumen');
  const money = moneyFormat(model.currency);
  sheet.columns = [
    { width: 30 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
    { width: 10 },
  ];
  const title = sheet.addRow(['Resumen de lo exportado']);
  title.font = { bold: true, size: 14, color: { argb: NAVY } };
  sheet.addRow([]);
  const line = (label: string, value: number, format?: string, color?: string): void => {
    const row = sheet.addRow([label, value]);
    row.getCell(1).font = { bold: true };
    if (format) row.getCell(2).numFmt = format;
    if (color) row.getCell(2).font = { color: { argb: color } };
  };
  line('Cantidad de movimientos', model.totals.count, '#,##0');
  line('Total de cargos', units(model.totals.debitCents), money, RED);
  line('Total de abonos', units(model.totals.creditCents), money, GREEN);
  line('Flujo neto', units(model.totals.netCents), money);
  line('Documentos incluidos', model.documents.length, '#,##0');
  sheet.addRow([]);

  header(sheet.addRow(['Banco', 'Movimientos', 'Cargos', 'Abonos', 'Flujo neto', 'Moneda']));
  for (const bank of model.byBank) {
    const row = sheet.addRow([
      safeText(bank.bank),
      bank.count,
      units(bank.debitCents),
      units(bank.creditCents),
      units(bank.netCents),
      bank.currency,
    ]);
    [3, 4, 5].forEach((column) => {
      row.getCell(column).numFmt = money;
    });
    row.getCell(3).font = { color: { argb: RED } };
    row.getCell(4).font = { color: { argb: GREEN } };
    row.eachCell((cell) => {
      cell.border = { bottom: { style: 'thin', color: { argb: GREY } } };
    });
  }
  sheet.addRow([]);
  sheet.addRow(['Flujo neto = abonos − cargos de las filas exportadas. No es un saldo.']).font = {
    italic: true,
  };
}

function controlSheet(book: ExcelJS.Workbook, model: ExportModel): void {
  const sheet = book.addWorksheet('Filtros y control');
  sheet.columns = [{ width: 26 }, { width: 100 }];
  const add = (label: string, value: string): void => {
    const row = sheet.addRow([label, safeText(value)]);
    row.getCell(1).font = { bold: true };
    row.alignment = { vertical: 'top' };
    row.getCell(2).alignment = { vertical: 'top', wrapText: true };
  };
  const section = (label: string): void => {
    sheet.addRow([]);
    header(sheet.addRow([label, '']));
  };
  add('Fecha de generación', formatTimestamp(model.generatedAt));
  add('Periodo consultado', model.periodLabel);
  add('Ordenamiento', model.sortLabel);
  section('Filtros aplicados');
  model.filters.forEach(([label, value]) => {
    add(label, value);
  });
  section('Cuentas incluidas');
  model.accounts.forEach((account, index) => {
    add(`Cuenta ${String(index + 1)}`, account);
  });
  section('Documentos incluidos');
  model.documents.forEach((document, index) => {
    add(`Documento ${String(index + 1)}`, document);
  });
  section('Advertencias');
  if (model.warnings.length === 0) add('—', 'Sin advertencias para las filas exportadas.');
  model.warnings.forEach((warning, index) => {
    add(`Aviso ${String(index + 1)}`, warning);
  });
  section('Nota de seguridad');
  add(
    'Textos',
    'Los textos que empiezan con =, +, - o @ llevan un apóstrofo inicial para que no se interpreten como fórmulas.',
  );
}

export async function buildXlsx(model: ExportModel): Promise<ArrayBuffer> {
  const book = new ExcelJS.Workbook();
  book.created = model.generatedAt;
  movementsSheet(book, model);
  summarySheet(book, model);
  controlSheet(book, model);
  return await book.xlsx.writeBuffer();
}
