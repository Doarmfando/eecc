import { useEffect, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';

import { useSession } from '@/app/use-session';

import type { ModoDeAcceso } from './account-access';
import { useAccessDialog, type AbrirAcceso } from './access-dialog-context';

/**
 * No hay página de entrada: se entra o se crea la cuenta en el modal, sobre la
 * portada (ADR-0024). Este componente, puesto en la portada, lo abre solo en tres
 * casos:
 *
 * - `/?acceso=entrar` o `/?acceso=registro`: el enlace de la landing (y adonde
 *   llevan `/entrar` y `/registro`, para no romper enlaces viejos).
 * - Se llegó sin sesión a una página privada: al entrar, vuelve a ella (`desde`).
 * - La sesión se cerró con un motivo, como un cambio de contraseña: el modal lo
 *   dice, para que volver a pedir la contraseña no parezca un fallo.
 *
 * El parámetro se quita de la dirección, para que recargar no lo vuelva a abrir.
 */
export function AccesoAutomatico(): null {
  const { estado, aviso } = useSession();
  const { abrirAcceso } = useAccessDialog();
  const [parametros, setParametros] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const pedido = parametros.get('acceso');
  const desde = (location.state as { desde?: string } | null)?.desde;
  // El aviso sigue en la sesión hasta entrar: cerrado el modal, no se vuelve a abrir.
  const avisoMostrado = useRef<string | null>(null);

  useEffect(() => {
    if (estado === 'cargando') return;
    if (aviso === null) avisoMostrado.current = null;
    const porEnlace = pedido === 'entrar' || pedido === 'registro';
    const porAviso = aviso !== null && avisoMostrado.current !== aviso;

    if (estado === 'anonimo' && (porEnlace || porAviso)) {
      avisoMostrado.current = aviso;
      const opciones: AbrirAcceso = { modo: modoPedido(pedido) };
      if (aviso !== null) opciones.aviso = aviso;
      if (desde !== undefined) {
        opciones.onAutenticado = () => void navigate(desde, { replace: true });
      }
      abrirAcceso(opciones);
    }
    if (pedido !== null) {
      setParametros(
        (actuales) => {
          actuales.delete('acceso');
          return actuales;
        },
        { replace: true },
      );
    }
  }, [estado, aviso, pedido, desde, abrirAcceso, navigate, setParametros]);

  return null;
}

function modoPedido(pedido: string | null): ModoDeAcceso {
  return pedido === 'registro' ? 'registro' : 'entrar';
}
