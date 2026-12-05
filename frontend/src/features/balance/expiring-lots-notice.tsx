import type { ReactNode } from 'react';

import { Link } from 'react-router-dom';

import { Alert } from '@/components/ui/alert';
import {
  describirDiasRestantes,
  describirPaginas,
  describirVencimiento,
  lotesPorVencer,
  nombreDeLote,
  type PageLot,
} from '@/lib/page-balance';

/**
 * Aviso de las páginas que caducan pronto (prompt maestro §10: «informar al
 * usuario antes de que sus saldos caduquen»). Solo lotes vigentes con páginas
 * disponibles que vencen dentro de los próximos días de Lima. Sin nada que
 * avisar, no se muestra.
 */
export function ExpiringLotsNotice({
  lotes,
  ahora,
}: {
  lotes: readonly PageLot[];
  ahora?: Date;
}): ReactNode {
  const porVencer = lotesPorVencer(lotes, ahora);
  if (porVencer.length === 0) {
    return null;
  }
  return (
    <Alert variant="warning" title="Tienes páginas por vencer">
      <ul className="space-y-1">
        {porVencer.map(({ lote, diasRestantes }, indice) => (
          <li key={lote.id ?? `${lote.source}-${String(indice)}`}>
            <strong className="text-foreground">{describirPaginas(lote.available)}</strong> de{' '}
            {nombreDeLote(lote)} {lote.available === 1 ? 'vence' : 'vencen'}{' '}
            <strong className="text-foreground">{describirDiasRestantes(diasRestantes)}</strong> (
            {describirVencimiento(lote.expiresAt)}).
          </li>
        ))}
      </ul>
      <p className="mt-2">
        Las que no uses se pierden: se gastan primero las que vencen antes.{' '}
        <Link to="/" className="font-medium underline">
          Convertir un documento
        </Link>
      </p>
    </Alert>
  );
}
