import { ChevronDown, Download, FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { saveBlob } from '@/lib/save-file';

import { exportFileName, type ExportModel } from './export-data';
import { PdfDialog } from './pdf-dialog';
import type { PdfOptions } from './pdf-report';

const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const FAILED = 'No se pudo generar el archivo. Inténtalo de nuevo.';

/** Deja que el navegador pinte el estado «Generando…» antes del trabajo pesado. */
const nextTick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 30));

const itemClass =
  'flex w-full cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none';

/**
 * «Exportar movimientos». El modelo se arma al elegir una opción, con los filtros
 * de ese instante. Los generadores (y sus librerías) se descargan solo entonces.
 */
export function ExportMenu({
  disabled,
  buildModel,
}: {
  disabled: boolean;
  buildModel: () => ExportModel;
}): ReactNode {
  const [menu, setMenu] = useState(false);
  const [pdfModel, setPdfModel] = useState<ExportModel | null>(null);
  const [working, setWorking] = useState<'xlsx' | 'pdf' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const excel = async (): Promise<void> => {
    setMenu(false);
    setError(null);
    setWorking('xlsx');
    try {
      const model = buildModel();
      await nextTick();
      const { buildXlsx } = await import('./xlsx-report');
      saveBlob(
        new Blob([await buildXlsx(model)], { type: XLSX_TYPE }),
        exportFileName(model, 'xlsx'),
      );
    } catch {
      // El error no se registra: podría arrastrar contenido de los movimientos.
      setError(FAILED);
    } finally {
      setWorking(null);
    }
  };

  const pdf = async (model: ExportModel, options: PdfOptions): Promise<void> => {
    setError(null);
    setWorking('pdf');
    try {
      await nextTick();
      const { buildPdf } = await import('./pdf-report');
      saveBlob(
        new Blob([buildPdf(model, options)], { type: 'application/pdf' }),
        exportFileName(model, 'pdf'),
      );
      setPdfModel(null);
    } catch {
      setError(FAILED);
    } finally {
      setWorking(null);
    }
  };

  return (
    <div className="flex flex-col items-end gap-2">
      <Popover open={menu} onOpenChange={setMenu}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" size="sm" disabled={disabled || working !== null}>
            {working ? (
              <Loader2 aria-hidden className="motion-safe:animate-spin" />
            ) : (
              <Download aria-hidden />
            )}
            {working ? 'Generando…' : 'Exportar movimientos'}
            <ChevronDown aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-64 py-1">
          <button
            type="button"
            className={itemClass}
            onClick={() => {
              void excel();
            }}
          >
            <FileSpreadsheet aria-hidden className="size-4 text-success" />
            Exportar a Excel (.xlsx)
          </button>
          <button
            type="button"
            className={itemClass}
            onClick={() => {
              setMenu(false);
              setError(null);
              setPdfModel(buildModel());
            }}
          >
            <FileText aria-hidden className="size-4 text-destructive" />
            Generar reporte PDF (.pdf)
          </button>
        </PopoverContent>
      </Popover>
      <span role="status" className="sr-only">
        {working ? 'Generando el archivo' : ''}
      </span>
      {error && !pdfModel ? <Alert variant="destructive" title={error} /> : null}
      {pdfModel ? (
        <PdfDialog
          defaultTitle="Reporte de movimientos bancarios"
          generating={working === 'pdf'}
          error={error}
          onGenerate={(options) => {
            void pdf(pdfModel, options);
          }}
          onClose={() => {
            setPdfModel(null);
            setError(null);
          }}
        />
      ) : null}
    </div>
  );
}
