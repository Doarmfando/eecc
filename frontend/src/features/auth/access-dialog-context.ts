import { createContext, useContext } from 'react';

import type { SessionUser } from '@/lib/session-client';

import type { ModoDeAcceso } from './account-access';

export interface AbrirAcceso {
  modo?: ModoDeAcceso;
  /** Nombre del archivo que la persona intentaba convertir: sigue esperando. */
  archivo?: string;
  /** Por qué se cerró la sesión (p. ej. tras cambiar la contraseña): se muestra arriba. */
  aviso?: string;
  onAutenticado?: (usuario: SessionUser, modo: ModoDeAcceso) => void;
}

export interface AccessDialogValue {
  abrirAcceso: (opciones?: AbrirAcceso) => void;
}

export const AccessDialogContext = createContext<AccessDialogValue | null>(null);

/** Abre el modal de crear cuenta o entrar desde cualquier pantalla. */
export function useAccessDialog(): AccessDialogValue {
  const valor = useContext(AccessDialogContext);
  if (!valor) {
    throw new Error('useAccessDialog fuera de AccessDialogProvider');
  }
  return valor;
}
