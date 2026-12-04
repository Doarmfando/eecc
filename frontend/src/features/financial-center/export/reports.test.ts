// @vitest-environment node
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';

import ExcelJS from 'exceljs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it } from 'vitest';

import { modelOf, syntheticStatement } from '@/test/export-fixtures';
import { transactionFixture } from '@/test/financial-fixtures';

import { buildPdf, toPdfText, type PdfOptions } from './pdf-report';
import { buildXlsx, safeText } from './xlsx-report';

const OPTIONS: PdfOptions = {
  title: 'Reporte de movimientos bancarios',
  orientation: 'landscape',
  includeSummary: true,
  logo: null,
};

async function open(buffer: ArrayBuffer): Promise<ExcelJS.Workbook> {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(buffer);
  return book;
}

async function pdfPages(buffer: ArrayBuffer): Promise<string[]> {
  const document = await getDocument({ data: new Uint8Array(buffer.slice(0)) }).promise;
  const pages: string[] = [];
  for (let number = 1; number <= document.numPages; number += 1) {
    const content = await (await document.getPage(number)).getTextContent();
    pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
  }
  return pages;
}

/** PNG RGBA mínimo (rectángulo azul con borde transparente), sin canvas. */
function logoPng(width: number, height: number): string {
  const crc = (bytes: Buffer): number => {
    let value = ~0;
    for (const byte of bytes) {
      value ^= byte;
      for (let bit = 0; bit < 8; bit += 1) value = (value >>> 1) ^ (0xedb88320 & -(value & 1));
    }
    return ~value >>> 0;
  };
  const chunk = (type: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const inside = x > 8 && x < width - 8 && y > 8 && y < height - 8;
      raw.set(inside ? [30, 90, 200, 255] : [0, 0, 0, 0], y * (width * 4 + 1) + 1 + x * 4);
    }
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

const sample = syntheticStatement('alfa', 120);
const second = syntheticStatement('beta', 40, { bancoOrigen: 'interbank' });
const { model } = modelOf([sample, second]);

describe('modelo de exportación', () => {
  it('lleva todas las filas y totales calculados sobre ellas, no los del documento', () => {
    expect(model.rows).toHaveLength(160);
    const debit = model.rows.reduce((total, row) => total + row.debitCents, 0);
    const credit = model.rows.reduce((total, row) => total + row.creditCents, 0);
    expect(model.totals).toMatchObject({
      count: 160,
      debitCents: debit,
      creditCents: credit,
      netCents: credit - debit,
    });
    expect(model.byBank.reduce((total, bank) => total + bank.debitCents, 0)).toBe(debit);
    expect(model.documents).toHaveLength(2);
    expect(model.accounts.join()).not.toContain('clave');
  });

  it('rechaza mezclar monedas', () => {
    const usd = syntheticStatement('usd', 2, { moneda: 'USD' });
    expect(() => modelOf([sample, usd])).toThrow(/monedas/);
  });

  it('arrastra las advertencias de documentos superpuestos', () => {
    const overlap = syntheticStatement('gamma', 10, { cuenta: sample.cuenta });
    const result = modelOf([sample, overlap]).model;
    expect(result.warnings.join(' ')).toMatch(/superpuestos|mismo periodo/);
  });
});

describe('Excel', () => {
  it('tres hojas, en el orden recibido, con fechas e importes nativos y saldos vacíos', async () => {
    const book = await open(await buildXlsx(model));
    expect(book.worksheets.map((sheet) => sheet.name)).toEqual([
      'Movimientos',
      'Resumen',
      'Filtros y control',
    ]);
    const sheet = book.getWorksheet('Movimientos')!;
    expect(sheet.rowCount).toBe(161);
    expect(sheet.views[0]).toMatchObject({ state: 'frozen', ySplit: 1 });
    expect(sheet.autoFilter).toBeTruthy();
    let debit = 0;
    let credit = 0;
    model.rows.forEach((row, index) => {
      const cells = sheet.getRow(index + 2);
      expect(cells.getCell(5).value).toBe(row.description);
      expect(cells.getCell(1).value).toBeInstanceOf(Date);
      expect((cells.getCell(1).value as Date).toISOString().slice(0, 10)).toBe(row.date);
      debit += Math.round(Number(cells.getCell(6).value ?? 0) * 100);
      credit += Math.round(Number(cells.getCell(7).value ?? 0) * 100);
      if (row.balanceCents === null) expect(cells.getCell(8).value).toBeNull();
      else expect(typeof cells.getCell(8).value).toBe('number');
    });
    expect(debit).toBe(model.totals.debitCents);
    expect(credit).toBe(model.totals.creditCents);
    const resumen = book.getWorksheet('Resumen')!;
    expect(resumen.getRow(3).getCell(2).value).toBe(160);
    expect(Math.round(Number(resumen.getRow(4).getCell(2).value) * 100)).toBe(debit);
  });

  it('ningún texto se convierte en fórmula', async () => {
    const attacks = ['=HYPERLINK("http://x")', '+1+1', '-2+3', '@SUM(A1)', '\t=1'];
    const hostile = syntheticStatement('ataque', 0, {
      nombreDocumento: '=cmd.pdf',
      movimientos: attacks.map((description, index) =>
        transactionFixture({ id: `x${String(index)}`, statementId: 'ataque', description }),
      ),
    });
    const result = modelOf([hostile], { search: '=1' }).model;
    const book = await open(await buildXlsx(result));
    book.eachSheet((sheet) => {
      sheet.eachRow((row) => {
        row.eachCell((cell) => {
          expect(cell.type).not.toBe(ExcelJS.ValueType.Formula);
          if (typeof cell.value === 'string') expect(cell.value).not.toMatch(/^[=+\-@\t]/);
        });
      });
    });
    expect(safeText('=1+1')).toBe("'=1+1");
    expect(safeText('PAGO = 1')).toBe('PAGO = 1');
  });
});

describe('PDF', () => {
  it('contiene todas las filas como texto, repite encabezados y numera las páginas', async () => {
    const pages = await pdfPages(buildPdf(model, OPTIONS));
    expect(pages.length).toBeGreaterThan(2);
    const all = pages.join(' ');
    for (const row of model.rows) expect(all).toContain(row.description.split(' ').at(-1));
    pages.forEach((page, index) => {
      expect(page).toContain(`Página ${String(index + 1)} de ${String(pages.length)}`);
      expect(page).toContain('Documento confidencial');
      expect(page.trim().length).toBeGreaterThan(200);
    });
    const withTable = pages.filter((page) => page.includes('MOVIMIENTO SINTÉTICO'));
    for (const page of withTable) expect(page).toContain('Descripción');
    expect(all).toContain('Totales de 160 movimientos');
    expect(all).toContain('S/ 1,234,567,');
    expect(all).not.toContain('ATLAS');
  });

  it('en vertical conserva periodo, cuenta y origen; sin resumen y con logotipo', async () => {
    const logo = { dataUrl: logoPng(240, 96), width: 240, height: 96 };
    const buffer = buildPdf(model, {
      ...OPTIONS,
      orientation: 'portrait',
      includeSummary: false,
      title: 'Informe para gerencia',
      logo,
    });
    const all = (await pdfPages(buffer)).join(' ');
    expect(all).toContain('Informe para gerencia');
    expect(all).toContain('alfa-sintetico.pdf');
    expect(all).toContain('Enero de 2026');
    expect(all).toContain('···4321');
    expect(all).not.toContain('Flujo neto (PEN)');
    expect(Buffer.from(buffer).toString('latin1')).toContain('/Image');
    expect(Buffer.from(buildPdf(model, OPTIONS)).toString('latin1')).not.toContain(
      '/Subtype /Image',
    );
  });

  it('sustituye lo irrepresentable y lo declara', () => {
    const lost = { count: 0 };
    expect(toPdfText('PAGO → ñandú — S/', lost)).toBe('PAGO ? ñandú - S/');
    expect(lost.count).toBe(1);
  });

  it('miles de movimientos: Excel y PDF completos en tiempo razonable', async () => {
    const big = modelOf([syntheticStatement('grande', 5000)]).model;
    const started = performance.now();
    const book = await open(await buildXlsx(big));
    const pages = await pdfPages(buildPdf(big, OPTIONS));
    expect(performance.now() - started).toBeLessThan(60_000);
    expect(book.getWorksheet('Movimientos')!.rowCount).toBe(5001);
    expect(pages.join(' ')).toContain('Totales de 5,000 movimientos');
  }, 90_000);

  it.runIf(Boolean(process.env.EXPORT_SAMPLES_DIR))('escribe los reportes de muestra', async () => {
    const out = process.env.EXPORT_SAMPLES_DIR!;
    mkdirSync(out, { recursive: true });
    const logo = { dataUrl: logoPng(240, 96), width: 240, height: 96 };
    writeFileSync(
      path.join(out, 'movimientos-sinteticos.xlsx'),
      Buffer.from(await buildXlsx(model)),
    );
    writeFileSync(
      path.join(out, 'reporte-horizontal-sin-logo.pdf'),
      Buffer.from(buildPdf(model, OPTIONS)),
    );
    writeFileSync(
      path.join(out, 'reporte-vertical-con-logo.pdf'),
      Buffer.from(buildPdf(model, { ...OPTIONS, orientation: 'portrait', logo })),
    );
  });
});
