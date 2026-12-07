import { Loader2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { Link } from 'react-router-dom';

import { useSession } from '@/app/use-session';
import { Alert } from '@/components/ui/alert';
import { topeConMarcaDeAgua } from '@/features/access/access';
import { Progress } from '@/components/ui/progress';
import type { MonthlyUsage } from '@/lib/api-client';
import { formatCount } from '@/lib/format';
import {
  describirFecha,
  describirPaginas,
  paginasCompradas,
  proximoVencimiento,
} from '@/lib/page-balance';
import { countPdfPages } from '@/lib/pdf-pages';

import { useMonthlyUsage } from './queries';

/** Desglose corto: de dónde salen las páginas que le quedan. */
function desglose(saldo: MonthlyUsage): string {
  const compradas = paginasCompradas(saldo);
  const propias = (saldo.pagesAvailable ?? 0) - compradas;
  const partes: string[] = [];
  if (propias > 0) {
    const origen = saldo.lots.some((lote) => lote.source === 'TRIAL')
      ? 'de tu prueba gratuita'
      : saldo.period
        ? 'de tu membresía este periodo'
        : 'de tu membresía';
    partes.push(`${formatCount(propias)} ${origen}`);
  }
  if (compradas > 0) {
    partes.push(`${formatCount(compradas)} compradas`);
  }
  return partes.join(' y ');
}

/** Qué hacer cuando no alcanza: comprar o esperar el próximo periodo. */
function SinSaldoSuficiente(): ReactNode {
  return (
    <>
      Puedes{' '}
      <Link to="/saldo" className="font-medium underline">
        comprar más páginas
      </Link>{' '}
      o dividir el PDF en partes más cortas.
    </>
  );
}

/** Para un resultado limpio: comprar páginas o mirar los planes. */
function ParaUnResultadoLimpio(): ReactNode {
  return (
    <>
      Para un resultado limpio,{' '}
      <Link to="/saldo" className="font-medium underline">
        compra más páginas
      </Link>{' '}
      o mira{' '}
      <Link to="/productos" className="font-medium underline">
        Planes y precios
      </Link>
      .
    </>
  );
}

/**
 * Cuántas páginas le quedan a la persona, sumando su membresía o su prueba y lo
 * que compró aparte (ADR-0019), y cuántas traería el PDF que acaba de elegir,
 * antes de enviarlo.
 *
 * El cobro es por páginas, no por documentos guardados: por eso esto solo habla
 * de páginas. El cupo de documentos sigue existiendo por almacenamiento, pero ya
 * no se anuncia aquí.
 *
 * En el plan Gratuito (ADR-0023), un archivo que pasa sus páginas gratis no se
 * rechaza hasta cierto tope: sale con marca de agua y sin CSV, y no descuenta.
 * Se avisa antes de enviarlo, para que nadie se lleve la sorpresa en el Excel.
 */
export function PageQuotaNotice({ selectedFile }: { selectedFile: File | null }): ReactNode {
  const { usuario } = useSession();
  const usage = useMonthlyUsage();
  const [filePages, setFilePages] = useState<number | null>(null);
  const [counting, setCounting] = useState(false);

  useEffect(() => {
    if (!selectedFile) {
      setFilePages(null);
      setCounting(false);
      return;
    }
    let cancelado = false;
    setCounting(true);
    setFilePages(null);
    void countPdfPages(selectedFile).then((paginas) => {
      if (!cancelado) {
        setFilePages(paginas);
        setCounting(false);
      }
    });
    return () => {
      cancelado = true;
    };
  }, [selectedFile]);

  const plan = usuario?.plan;
  if (!plan) {
    return null;
  }
  const saldo = usage.data;
  if (!saldo) {
    return null;
  }

  if (saldo.unlimited) {
    return (
      <p className="mt-3 text-xs text-muted-foreground">
        Membresía <strong>{plan.name}</strong>: volumen de páginas a cotizar, sin tope fijo.
      </p>
    );
  }

  const disponible = saldo.pagesAvailable ?? 0;
  // Con marca solo si el tope pasa de lo que le queda: si no, nada sale con marca.
  const tope = topeConMarcaDeAgua(usuario);
  const conMarca = tope !== null && tope > disponible ? tope : null;
  if (disponible <= 0 && conMarca === null) {
    const pruebaUsada = plan.trialOneTime && paginasCompradas(saldo) === 0;
    return (
      <Alert
        variant="destructive"
        title={pruebaUsada ? 'Ya usaste tu prueba gratuita' : 'No te quedan páginas'}
        className="mt-3"
      >
        {pruebaUsada
          ? 'No se renueva. '
          : saldo.period
            ? `Tu membresía te da páginas nuevas el ${describirFecha(saldo.period.endsAt)}. `
            : ''}
        Para seguir convirtiendo,{' '}
        <Link to="/saldo" className="font-medium underline">
          compra más páginas
        </Link>
        .
      </Alert>
    );
  }

  // Contando páginas de un PDF pesado puede tardar un momento: sin esto, la
  // pantalla se queda en silencio entre elegir el archivo y saber si entra.
  if (counting) {
    return (
      <div
        className="mt-3 flex items-center gap-3 rounded-lg border border-primary/20 bg-primary/5 p-3"
        aria-live="polite"
      >
        <Loader2 aria-hidden className="size-4 shrink-0 animate-spin text-primary" />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-sm font-medium text-foreground">
            Analizando tu archivo: contando sus páginas…
          </p>
          <Progress aria-label="Contando las páginas del archivo" />
        </div>
      </div>
    );
  }

  if (filePages !== null && filePages > disponible && conMarca !== null && filePages <= conMarca) {
    return (
      <Alert
        variant="warning"
        title="Este archivo saldrá con marca de agua y sin CSV"
        className="mt-3"
      >
        Tiene <strong>{formatCount(filePages)}</strong> páginas y{' '}
        {disponible > 0 ? (
          <>
            te quedan <strong>{formatCount(disponible)}</strong> ({desglose(saldo)})
          </>
        ) : (
          'ya usaste tus páginas gratis'
        )}
        . Lo convertimos igual y no se descuentan páginas, pero el Excel llevará la marca de agua de
        ATLAS y no tendrá CSV. <ParaUnResultadoLimpio />
      </Alert>
    );
  }

  if (filePages !== null) {
    const seExcede = filePages > disponible;
    return (
      <Alert
        variant={seExcede ? 'destructive' : 'default'}
        title={
          seExcede
            ? `No te alcanzan las páginas: el archivo tiene ${formatCount(filePages)}`
            : `Este archivo tiene ${formatCount(filePages)} páginas`
        }
        className="mt-3"
      >
        {disponible > 0 ? (
          <>
            Te quedan <strong>{formatCount(disponible)}</strong> páginas ({desglose(saldo)}).{' '}
          </>
        ) : null}
        {seExcede ? (
          <>
            {conMarca !== null ? (
              <>Con marca de agua se convierten archivos de hasta {describirPaginas(conMarca)}. </>
            ) : null}
            {disponible > 0 ? (
              <>
                Te faltan <strong>{formatCount(filePages - disponible)}</strong>.{' '}
              </>
            ) : null}
            <SinSaldoSuficiente />
          </>
        ) : (
          <>
            Después de convertirlo te quedarían{' '}
            <strong>{formatCount(disponible - filePages)}</strong>.
          </>
        )}
      </Alert>
    );
  }

  if (disponible <= 0 && conMarca !== null) {
    return (
      <Alert variant="warning" title="Ya usaste tu prueba gratuita" className="mt-3">
        Puedes seguir convirtiendo archivos de hasta {describirPaginas(conMarca)} sin que se
        descuenten, pero saldrán con marca de agua y sin CSV. <ParaUnResultadoLimpio />
      </Alert>
    );
  }

  const vencePronto = proximoVencimiento(saldo.lots);
  return (
    <p className="mt-3 text-xs text-muted-foreground" aria-live="polite">
      Te quedan <strong>{formatCount(disponible)}</strong> páginas ({desglose(saldo)}).{' '}
      {vencePronto ? (
        <strong className="font-medium text-warning-foreground">Ojo: {vencePronto}. </strong>
      ) : null}
      {conMarca !== null ? (
        <>
          Si tu archivo trae más, se convierte igual hasta {describirPaginas(conMarca)}, pero con
          marca de agua y sin CSV.{' '}
        </>
      ) : null}
      <Link to="/saldo" className="underline">
        Ver mi saldo
      </Link>
    </p>
  );
}
