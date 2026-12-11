import { Loader2 } from 'lucide-react';
import { useId, type ReactNode } from 'react';

import { Alert } from '@/components/ui/alert';
import { useSupportPhone } from '@/features/access/queries';
import type { SessionUser } from '@/lib/session-client';
import { cn } from '@/lib/utils';

import { LoginForm } from './login-form';
import { SignupForm } from './signup-form';
import { useSignupOptions } from './signup-queries';

export type ModoDeAcceso = 'registro' | 'entrar';

const PESTANAS: ReadonlyArray<{ modo: ModoDeAcceso; etiqueta: string }> = [
  { modo: 'registro', etiqueta: 'Crear cuenta' },
  { modo: 'entrar', etiqueta: 'Iniciar sesión' },
];

/**
 * Crear una cuenta o entrar, en el mismo sitio (ADR-0024). Lo usan el modal que
 * interrumpe una conversión y la página de entrada, para que las dos digan y
 * validen lo mismo.
 */
export function AccesoACuenta({
  modo,
  onModo,
  onAutenticado,
  autoFocus = false,
}: {
  modo: ModoDeAcceso;
  onModo: (modo: ModoDeAcceso) => void;
  onAutenticado: (usuario: SessionUser, modo: ModoDeAcceso) => void;
  autoFocus?: boolean;
}): ReactNode {
  const opciones = useSignupOptions();
  const idBase = useId();

  return (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label="Cómo quieres entrar"
        className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
      >
        {PESTANAS.map((pestana) => {
          const activa = pestana.modo === modo;
          return (
            <button
              key={pestana.modo}
              type="button"
              role="tab"
              id={`${idBase}-${pestana.modo}`}
              aria-selected={activa}
              aria-controls={`${idBase}-panel`}
              className={cn(
                'h-9 cursor-pointer rounded-md text-sm font-medium transition-colors',
                activa
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
              onClick={() => {
                onModo(pestana.modo);
              }}
            >
              {pestana.etiqueta}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`${idBase}-panel`} aria-labelledby={`${idBase}-${modo}`}>
        {modo === 'entrar' ? (
          <LoginForm
            autoFocus={autoFocus}
            onAutenticado={(usuario) => {
              onAutenticado(usuario, 'entrar');
            }}
          />
        ) : opciones.isPending ? (
          <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 aria-hidden className="size-4 animate-spin" />
            Preparando el registro…
          </p>
        ) : opciones.data?.enabled ? (
          <SignupForm
            autoFocus={autoFocus}
            freePages={opciones.data.freePages}
            onIrAEntrar={() => {
              onModo('entrar');
            }}
            onAutenticado={(usuario) => {
              onAutenticado(usuario, 'registro');
            }}
          />
        ) : (
          <RegistroCerrado />
        )}
      </div>
    </div>
  );
}

/** Sin servicio de correo o cerrado a mano: se dice cómo conseguir una cuenta. */
function RegistroCerrado(): ReactNode {
  const telefono = useSupportPhone();
  return (
    <Alert title="El registro todavía no está abierto">
      {telefono
        ? `Para tener una cuenta, escríbenos o llámanos al ${telefono}.`
        : 'Para tener una cuenta, pídela a quien administra el servicio.'}{' '}
      Si ya tienes una, entra en «Iniciar sesión».
    </Alert>
  );
}
