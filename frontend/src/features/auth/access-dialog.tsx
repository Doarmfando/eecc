import { ShieldCheck, X } from 'lucide-react';
import { useCallback, useMemo, useState, type ReactNode } from 'react';

import excelIcon from '@/assets/files/excel.svg';
import pdfIcon from '@/assets/files/pdf.svg';
import logo from '@/assets/logo.svg';
import { useNotifications } from '@/components/notifications/notifications-context';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { AVAILABLE_BANKS_LABEL } from '@/features/statements/bank-selector';

import { AccesoACuenta, type ModoDeAcceso } from './account-access';
import { AccessDialogContext, type AbrirAcceso } from './access-dialog-context';
import { useSignupOptions } from './signup-queries';

function titulo(modo: ModoDeAcceso, conArchivo: boolean): string {
  if (modo === 'registro') {
    return conArchivo ? 'Crea tu cuenta para convertirlo' : 'Crea tu cuenta';
  }
  return conArchivo ? 'Inicia sesión para convertirlo' : 'Inicia sesión';
}

/**
 * El archivo que la persona eligió, a la espera. Es lo que el modal interrumpe:
 * verlo ahí dice que no se perdió y qué va a pasar con él al entrar.
 */
function PanelDelArchivo({
  archivo,
  freePages,
  modo,
}: {
  archivo: string | undefined;
  freePages: number | null | undefined;
  modo: ModoDeAcceso;
}): ReactNode {
  return (
    <aside
      aria-label={archivo ? 'Tu archivo' : 'Qué hace la aplicación'}
      className="flex flex-col gap-6 bg-[#002c5f] p-5 pr-14 text-white sm:p-7"
    >
      <img src={logo} alt="" aria-hidden className="hidden h-7 w-fit sm:block" />

      <div className="flex items-center gap-3 sm:flex-col sm:items-stretch sm:gap-0">
        <div className="relative flex min-w-0 flex-1 items-center gap-3 overflow-hidden rounded-xl bg-white/8 p-3 ring-1 ring-white/12">
          <img src={pdfIcon} alt="" aria-hidden className="size-9 shrink-0" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold" title={archivo}>
              {archivo ?? 'Tu estado de cuenta'}
            </p>
            <p className="text-xs text-white/65">PDF del banco</p>
          </div>
          {/* Un solo movimiento en todo el modal: el escaneo del documento que espera. */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 h-px animate-doc-scan bg-sky-300 shadow-[0_0_8px_1px_var(--color-sky-300)] motion-reduce:hidden"
          />
        </div>

        <span aria-hidden className="hidden h-6 w-px self-center bg-white/25 sm:block" />

        <div className="hidden items-center gap-3 rounded-xl border border-dashed border-white/25 p-3 sm:flex">
          <img src={excelIcon} alt="" aria-hidden className="size-9 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold">Excel y CSV</p>
            <p className="text-xs text-white/65">Validados, listos para descargar</p>
          </div>
        </div>
      </div>

      <div className="mt-auto hidden space-y-3 text-sm text-white/80 sm:block">
        {/* En «Crear cuenta» el formulario ya lo dice; aquí invita a quien iba a entrar. */}
        {modo === 'entrar' && freePages ? (
          <p>
            ¿Aún no tienes cuenta? Crearla es gratis e incluye{' '}
            <strong className="font-semibold text-white">{freePages} páginas</strong> de prueba.
          </p>
        ) : null}
        {archivo ? (
          <p className="flex gap-2">
            <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-sky-300" />
            Tu archivo se queda en este navegador: no se envía hasta que entres.
          </p>
        ) : (
          <p>Convierte estados de cuenta de {AVAILABLE_BANKS_LABEL}.</p>
        )}
      </div>
    </aside>
  );
}

/**
 * Modal de acceso (ADR-0024). Aparece encima de lo que la persona intentaba
 * hacer —convertir un estado de cuenta sin sesión— y, al entrar, la devuelve
 * ahí mismo: la pantalla de debajo no se desmonta, así que el archivo elegido,
 * el banco y la contraseña del PDF siguen donde estaban.
 */
export function AccessDialogProvider({ children }: { children: ReactNode }): ReactNode {
  const [abierto, setAbierto] = useState(false);
  const [modo, setModo] = useState<ModoDeAcceso>('registro');
  const [peticion, setPeticion] = useState<AbrirAcceso>({});
  // Solo con el modal abierto: el resto de la pantalla ya la pidió si la necesitaba,
  // y montar el proveedor no debe llamar a la API.
  const opciones = useSignupOptions(abierto);
  const { notify } = useNotifications();

  const abrirAcceso = useCallback(
    (nueva: AbrirAcceso = {}) => {
      setPeticion(nueva);
      // Con el registro cerrado no se abre en una pestaña que no lleva a nada.
      const registroCerrado = opciones.data !== undefined && !opciones.data.enabled;
      setModo(registroCerrado ? 'entrar' : (nueva.modo ?? 'registro'));
      setAbierto(true);
    },
    [opciones.data],
  );

  const valor = useMemo(() => ({ abrirAcceso }), [abrirAcceso]);
  const conArchivo = peticion.archivo !== undefined;

  return (
    <AccessDialogContext value={valor}>
      {children}
      <Dialog open={abierto} onOpenChange={setAbierto}>
        <DialogContent
          showCloseButton={false}
          className="max-h-[calc(100dvh-2rem)] max-w-3xl gap-0 overflow-y-auto p-0 sm:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
        >
          {/* Propio y no el del diálogo: en móvil queda sobre el panel azul y necesita
              otro color para verse. */}
          <DialogClose className="absolute top-4 right-4 z-10 cursor-pointer rounded-sm text-white/80 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-muted-foreground sm:hover:text-foreground">
            <X aria-hidden className="size-5" />
            <span className="sr-only">Cerrar</span>
          </DialogClose>
          <PanelDelArchivo
            archivo={peticion.archivo}
            freePages={opciones.data?.freePages}
            modo={modo}
          />
          <div className="space-y-5 p-5 sm:p-7">
            <div className="space-y-1.5 pr-6">
              <DialogTitle className="text-xl leading-tight">
                {titulo(modo, conArchivo)}
              </DialogTitle>
              <DialogDescription>
                {modo === 'registro'
                  ? 'Necesitas una cuenta para convertir tus estados de cuenta.'
                  : 'Entra con tu correo y tu contraseña.'}
              </DialogDescription>
            </div>
            {peticion.aviso ? (
              <p
                role="status"
                className="rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-sm text-foreground"
              >
                {peticion.aviso}
              </p>
            ) : null}
            <AccesoACuenta
              modo={modo}
              onModo={setModo}
              autoFocus
              onAutenticado={(usuario, como) => {
                setAbierto(false);
                notify({
                  id: 'acceso',
                  variant: 'success',
                  title:
                    como === 'registro'
                      ? 'Tu cuenta está lista'
                      : `Hola, ${usuario.displayName.split(' ')[0] ?? usuario.displayName}`,
                  description: peticion.archivo
                    ? `«${peticion.archivo}» sigue cargado. Revisa el aviso de páginas y pulsa «Procesar estado de cuenta».`
                    : 'Ya puedes convertir tus estados de cuenta.',
                });
                peticion.onAutenticado?.(usuario, como);
              }}
            />
          </div>
        </DialogContent>
      </Dialog>
    </AccessDialogContext>
  );
}
