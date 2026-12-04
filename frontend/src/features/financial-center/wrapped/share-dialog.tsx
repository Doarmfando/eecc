import { Download } from 'lucide-react';
import { useCallback, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { Currency } from '@/lib/format';
import { saveBlob } from '@/lib/save-file';

import { applyPrivacy, DEFAULT_SHARE_OPTIONS, type WrappedCard } from './cards';
import { CARD_HEIGHT, CARD_WIDTH, drawCard } from './draw-card';

/**
 * Vista previa de exactamente lo que se va a descargar. El PNG se genera en el
 * navegador; no se publica nada ni se crea ningún enlace.
 */
export function ShareDialog({
  card,
  year,
  currency,
  coverage,
  onClose,
}: {
  card: WrappedCard;
  year: string;
  currency: Currency;
  coverage: string;
  onClose: () => void;
}): ReactNode {
  const [options, setOptions] = useState(DEFAULT_SHARE_OPTIONS);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [failed, setFailed] = useState(false);
  const hasDescriptions = card.items.some((item) => item.isDescription);

  const attach = useCallback(
    (node: HTMLCanvasElement | null) => {
      const context = node?.getContext('2d');
      if (node && context) {
        drawCard(context, applyPrivacy(card, options), { year, currency, coverage });
      }
      setCanvas(node);
    },
    [card, options, year, currency, coverage],
  );

  const download = (): void => {
    setFailed(false);
    canvas?.toBlob((blob) => {
      if (blob) saveBlob(blob, `atlas-wrapped-${year}-${card.id}.png`);
      else setFailed(true);
    }, 'image/png');
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[94dvh] max-w-md gap-3 overflow-y-auto">
        <DialogTitle>Descargar tarjeta</DialogTitle>
        <DialogDescription>
          Esto es exactamente lo que tendrá la imagen. No incluye cuentas, nombres de titulares ni
          nombres de documentos. Se genera en tu dispositivo.
        </DialogDescription>
        <canvas
          ref={attach}
          width={CARD_WIDTH}
          height={CARD_HEIGHT}
          role="img"
          aria-label={`Vista previa de la tarjeta ${card.kicker}`}
          className="mx-auto h-auto max-h-[46dvh] w-auto max-w-full rounded-lg border border-border"
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={options.hideAmounts}
            onChange={(event) => {
              setOptions({ ...options, hideAmounts: event.target.checked });
            }}
          />
          Ocultar importes
        </label>
        {hasDescriptions ? (
          <div className="space-y-1">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={options.includeDescriptions}
                onChange={(event) => {
                  setOptions({ ...options, includeDescriptions: event.target.checked });
                }}
              />
              Incluir descripciones
            </label>
            {options.includeDescriptions ? (
              <p className="text-xs font-medium text-warning-foreground">
                Se ocultan números y correos, pero una descripción puede traer nombres de personas o
                empresas. Revísala antes de compartir.
              </p>
            ) : null}
          </div>
        ) : null}
        {failed ? (
          <p role="alert" className="text-sm text-destructive">
            No se pudo generar la imagen en este navegador.
          </p>
        ) : null}
        <Button type="button" onClick={download}>
          <Download aria-hidden />
          Descargar PNG
        </Button>
      </DialogContent>
    </Dialog>
  );
}
