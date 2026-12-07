import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { saveBlob } from '@/lib/save-file';
import { syntheticStatement } from '@/test/export-fixtures';

import { FinancialCenter } from '../financial-center';
import type { ExportModel } from './export-data';
import { detectImageFormat, LOGO_LIMITS, LogoError, readLogo, type Decoder } from './logo';

vi.mock('@/lib/save-file', () => ({ saveBlob: vi.fn() }));
const built = vi.hoisted(() => ({ xlsx: [] as ExportModel[], pdf: [] as unknown[] }));
vi.mock('./xlsx-report', () => ({
  buildXlsx: (model: ExportModel) => {
    built.xlsx.push(model);
    return Promise.resolve(new ArrayBuffer(4));
  },
}));
vi.mock('./pdf-report', () => ({
  buildPdf: (model: ExportModel, options: unknown) => {
    built.pdf.push({ model, options });
    return new ArrayBuffer(4);
  },
}));

afterEach(() => {
  built.xlsx.length = 0;
  built.pdf.length = 0;
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

const STATEMENTS = [syntheticStatement('alfa', 120)];

async function openTable() {
  const user = userEvent.setup();
  render(<FinancialCenter statements={STATEMENTS} />);
  await user.click(screen.getByRole('button', { name: 'Tabla' }));
  return user;
}

// Escriben letra por letra y renderizan la Tabla entera: con todo el conjunto en paralelo
// y la máquina cargada pasaban los 5 s por defecto (docs/calidad/fallos-y-trampas.md).
describe('Exportar desde la Tabla', { timeout: 15000 }, () => {
  it('exporta todas las filas filtradas, con el orden de la pantalla y no solo la página', async () => {
    const user = await openTable();
    await user.click(screen.getByRole('button', { name: 'Cargo' }));
    await user.type(screen.getByRole('searchbox'), 'sintético');
    await user.type(screen.getByLabelText('Desde'), '2026-01-02');
    await user.click(screen.getByRole('button', { name: /Exportar movimientos/ }));
    await user.click(screen.getByRole('button', { name: 'Exportar a Excel (.xlsx)' }));
    await waitFor(() => {
      expect(saveBlob).toHaveBeenCalledTimes(1);
    });
    const model = built.xlsx[0]!;
    const expected = STATEMENTS[0]!.movimientos.filter(
      (item) => item.description.includes('SINTÉTICO') && item.date >= '2026-01-02',
    );
    expect(model.rows.length).toBe(expected.length);
    expect(model.rows.length).toBeGreaterThan(50);
    expect(screen.getByText(new RegExp(`de ${String(expected.length)}$`))).toBeInTheDocument();
    const debits = model.rows.map((row) => row.debitCents);
    expect(debits).toEqual([...debits].sort((a, b) => b - a));
    expect(model.totals.debitCents).toBe(expected.reduce((sum, item) => sum + item.debitCents, 0));
    expect(model.sortLabel).toBe('Cargo, descendente');
    expect(Object.fromEntries(model.filters)).toMatchObject({
      Búsqueda: 'sintético',
      Desde: '02/01/2026',
    });
  });

  it('sin resultados no se puede exportar', async () => {
    const user = await openTable();
    await user.type(screen.getByRole('searchbox'), 'zzzz');
    expect(screen.getByRole('button', { name: /Exportar movimientos/ })).toBeDisabled();
  });

  it('PDF: opciones por defecto, y nada del logotipo sale ni se guarda', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const storage = vi.spyOn(Storage.prototype, 'setItem');
    vi.stubGlobal('createImageBitmap', () =>
      Promise.resolve({ width: 200, height: 100, close: () => undefined }),
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: () => undefined,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/png;base64,AAAA',
    );
    const user = await openTable();
    const openPdf = async () => {
      await user.click(screen.getByRole('button', { name: /Exportar movimientos/ }));
      await user.click(screen.getByRole('button', { name: 'Generar reporte PDF (.pdf)' }));
    };
    await openPdf();
    expect(screen.getByRole('textbox', { name: 'Título del reporte' })).toHaveValue(
      'Reporte de movimientos bancarios',
    );
    expect(screen.getByRole('radio', { name: 'Horizontal' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Incluir resumen financiero' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Sin logotipo' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Utilizar mi propio logotipo' }));
    expect(screen.getByRole('button', { name: 'Generar PDF' })).toBeDisabled();
    const png = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0])], 'marca.png', {
      type: 'image/png',
    });
    await user.upload(screen.getByLabelText('Elegir logotipo'), png);
    expect(await screen.findByRole('img', { name: 'Vista previa del logotipo' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Retirar' }));
    await user.upload(screen.getByLabelText('Elegir logotipo'), png);
    await screen.findByRole('img', { name: 'Vista previa del logotipo' });
    await user.click(screen.getByRole('button', { name: 'Generar PDF' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(built.pdf[0]).toMatchObject({ options: { logo: { width: 200, height: 100 } } });
    // Al volver a abrir, hay que elegirlo otra vez.
    await openPdf();
    expect(screen.getByRole('radio', { name: 'Sin logotipo' })).toBeChecked();
    expect(
      screen.queryByRole('img', { name: 'Vista previa del logotipo' }),
    ).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(storage).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});

describe('logotipo', () => {
  const PNG = [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0];
  const decoder =
    (width: number, height: number): Decoder =>
    () =>
      Promise.resolve({
        width,
        height,
        toPng: (w: number, h: number) => `data:image/png;base64,${String(w)}x${String(h)}`,
        release: () => undefined,
      });
  const file = (bytes: number[], size?: number) => {
    const content = new Uint8Array(size ?? bytes.length);
    content.set(bytes);
    return new File([content], 'logo.png', { type: 'image/png' });
  };

  it('reconoce el formato por su contenido', () => {
    expect(detectImageFormat(new Uint8Array(PNG))).toBe('png');
    expect(detectImageFormat(new Uint8Array([255, 216, 255, 0]))).toBe('jpeg');
    expect(detectImageFormat(new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]))).toBe(
      'webp',
    );
    expect(detectImageFormat(new TextEncoder().encode('<svg></svg>'))).toBeNull();
  });

  it('rechaza archivos falsos, pesados, dañados o fuera de dimensiones', async () => {
    const reject = async (input: File, decode = decoder(100, 100)) =>
      expect(readLogo(input, decode)).rejects.toBeInstanceOf(LogoError);
    await reject(file([1, 2, 3, 4]));
    await reject(file([]));
    await reject(file(PNG, LOGO_LIMITS.maxBytes + 1));
    await reject(file(PNG), decoder(8, 100));
    await reject(file(PNG), decoder(5000, 100));
    await reject(file(PNG), () => Promise.reject(new Error('dañada')));
  });

  it('conserva la proporción al reducir', async () => {
    await expect(readLogo(file(PNG), decoder(1800, 600))).resolves.toMatchObject({
      width: 900,
      height: 300,
    });
  });
});
