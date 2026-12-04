import { FileText, Trash2 } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

import { LOGO_ACCEPT, LogoError, readLogo, type ReportLogo } from './logo';
import type { PdfOptions } from './pdf-report';

/**
 * Opciones del reporte PDF. El logotipo vive solo en el estado de este diálogo:
 * al cerrarlo o terminar, el componente se desmonta y no queda en ningún sitio.
 */
export function PdfDialog({
  defaultTitle,
  generating,
  error,
  onGenerate,
  onClose,
}: {
  defaultTitle: string;
  generating: boolean;
  error: string | null;
  onGenerate: (options: PdfOptions) => void;
  onClose: () => void;
}): ReactNode {
  const [title, setTitle] = useState(defaultTitle);
  const [orientation, setOrientation] = useState<PdfOptions['orientation']>('landscape');
  const [includeSummary, setIncludeSummary] = useState(true);
  const [useLogo, setUseLogo] = useState(false);
  const [logo, setLogo] = useState<ReportLogo | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const choose = async (file: File | undefined): Promise<void> => {
    // Se vacía el campo: volver a elegir el mismo archivo debe leerlo otra vez.
    if (input.current) input.current.value = '';
    if (!file) return;
    setLogoError(null);
    setReading(true);
    try {
      setLogo(await readLogo(file));
    } catch (failure) {
      setLogo(null);
      setLogoError(failure instanceof LogoError ? failure.message : 'No se pudo leer la imagen.');
    } finally {
      setReading(false);
    }
  };

  const missingLogo = useLogo && logo === null;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !generating) onClose();
      }}
    >
      <DialogContent className="max-h-[94dvh] max-w-lg overflow-y-auto">
        <DialogTitle>Generar reporte PDF</DialogTitle>
        <DialogDescription>
          Se genera en tu dispositivo con los movimientos filtrados de la tabla.
        </DialogDescription>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            onGenerate({ title, orientation, includeSummary, logo: useLogo ? logo : null });
          }}
        >
          <label className="block space-y-1 text-sm font-medium">
            Título del reporte
            <Input
              value={title}
              maxLength={120}
              onChange={(event) => {
                setTitle(event.target.value);
              }}
            />
          </label>
          <fieldset className="space-y-1 text-sm">
            <legend className="font-medium">Orientación A4</legend>
            {(
              [
                ['landscape', 'Horizontal'],
                ['portrait', 'Vertical'],
              ] as const
            ).map(([value, label]) => (
              <label key={value} className="mr-5 inline-flex items-center gap-2">
                <input
                  type="radio"
                  name="orientacion"
                  checked={orientation === value}
                  onChange={() => {
                    setOrientation(value);
                  }}
                />
                {label}
              </label>
            ))}
          </fieldset>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={includeSummary}
              onChange={(event) => {
                setIncludeSummary(event.target.checked);
              }}
            />
            Incluir resumen financiero
          </label>

          <fieldset className="space-y-2 text-sm">
            <legend className="font-medium">¿Deseas incorporar un logotipo?</legend>
            {(
              [
                [false, 'Sin logotipo'],
                [true, 'Utilizar mi propio logotipo'],
              ] as const
            ).map(([value, label]) => (
              <label key={label} className="mr-5 inline-flex items-center gap-2">
                <input
                  type="radio"
                  name="logotipo"
                  checked={useLogo === value}
                  onChange={() => {
                    setUseLogo(value);
                    if (!value) {
                      setLogo(null);
                      setLogoError(null);
                    }
                  }}
                />
                {label}
              </label>
            ))}
            {useLogo ? (
              <div className="space-y-2 rounded-lg border border-dashed border-border p-3">
                <label className="block space-y-1">
                  <span className="text-xs text-muted-foreground">
                    PNG, JPG o WebP · hasta 2 MB y 4000 px por lado
                  </span>
                  <input
                    ref={input}
                    type="file"
                    accept={LOGO_ACCEPT}
                    aria-label={logo ? 'Reemplazar logotipo' : 'Elegir logotipo'}
                    onChange={(event) => {
                      void choose(event.target.files?.[0]);
                    }}
                    className="block w-full text-xs file:mr-3 file:cursor-pointer file:rounded-md file:border file:border-input file:bg-card file:px-3 file:py-1.5 file:text-xs file:font-medium"
                  />
                </label>
                {reading ? <p role="status">Leyendo la imagen…</p> : null}
                {logo ? (
                  <div className="flex items-center justify-between gap-3">
                    <img
                      src={logo.dataUrl}
                      alt="Vista previa del logotipo"
                      className="max-h-16 max-w-48 rounded border border-border bg-[conic-gradient(#e5e7eb_25%,#fff_0_50%,#e5e7eb_0_75%,#fff_0)] bg-[length:12px_12px] object-contain"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setLogo(null);
                      }}
                    >
                      <Trash2 aria-hidden />
                      Retirar
                    </Button>
                  </div>
                ) : null}
                {logoError ? (
                  <p role="alert" className="font-medium text-destructive">
                    {logoError}
                  </p>
                ) : null}
                <p className="text-xs text-muted-foreground">
                  No se guarda ni se envía: solo se usa para este PDF.
                </p>
              </div>
            ) : null}
          </fieldset>

          {error ? <Alert variant="destructive" title={error} /> : null}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" disabled={generating} onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={generating || reading || missingLogo}>
              <FileText aria-hidden />
              {generating ? 'Generando…' : 'Generar PDF'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
