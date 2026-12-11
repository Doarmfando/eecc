import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Loader2, MailCheck } from 'lucide-react';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { useSession } from '@/app/use-session';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MIN_PASSWORD_LENGTH } from '@/features/users/member-schemas';
import { FieldError, PasswordInput } from '@/features/users/form-fields';
import { ApiError } from '@/lib/api-error';
import {
  requestSignupCode,
  verifySignupCode,
  type SessionUser,
  type SignupCodeSent,
} from '@/lib/session-client';

import { describirEspera, mensajeDeRegistro } from './auth-messages';

const datosSchema = z.object({
  displayName: z.string().trim().min(1, 'Escribe tu nombre').max(160, 'Nombre demasiado largo'),
  email: z
    .string()
    .trim()
    .min(1, 'Escribe tu correo')
    .email('Ese correo no tiene un formato válido')
    .max(320, 'Correo demasiado largo'),
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `Al menos ${String(MIN_PASSWORD_LENGTH)} caracteres`)
    .max(200, 'Contraseña demasiado larga'),
});

type Datos = z.infer<typeof datosSchema>;

const codigoSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'El código son 6 dígitos'),
});

type Codigo = z.infer<typeof codigoSchema>;

/** Segundos que faltan para poder pedir otro código; cuenta hacia atrás. */
function useCuentaAtras(): [number, (segundos: number) => void] {
  const [hasta, setHasta] = useState<number | null>(null);
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (hasta === null) return;
    const timer = window.setInterval(() => {
      setAhora(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [hasta]);
  const restantes = hasta === null ? 0 : Math.max(0, Math.ceil((hasta - ahora) / 1000));
  return [
    restantes,
    (segundos) => {
      setAhora(Date.now());
      setHasta(Date.now() + segundos * 1000);
    },
  ];
}

/**
 * Crear una cuenta en dos pasos (ADR-0024): datos y, después, el código de 6
 * dígitos que llega al correo. La cuenta no existe hasta escribir el código.
 */
export function SignupForm({
  onAutenticado,
  onIrAEntrar,
  freePages,
  autoFocus = false,
}: {
  onAutenticado: (usuario: SessionUser) => void;
  /** Para cuando el correo ya tiene cuenta: pasar a «Iniciar sesión». */
  onIrAEntrar: () => void;
  freePages: number | null;
  autoFocus?: boolean;
}): ReactNode {
  const [enviado, setEnviado] = useState<{ datos: Datos; respuesta: SignupCodeSent } | null>(null);
  // Al volver para cambiar el correo, el resto de lo escrito sigue ahí.
  const [anteriores, setAnteriores] = useState<Datos | null>(null);

  if (enviado) {
    return (
      <PasoDelCodigo
        datos={enviado.datos}
        respuesta={enviado.respuesta}
        onAutenticado={onAutenticado}
        onIrAEntrar={onIrAEntrar}
        onCambiarCorreo={() => {
          setAnteriores(enviado.datos);
          setEnviado(null);
        }}
      />
    );
  }
  return (
    <PasoDeDatos
      freePages={freePages}
      autoFocus={autoFocus}
      anteriores={anteriores}
      onEnviado={(datos, respuesta) => {
        setEnviado({ datos, respuesta });
      }}
    />
  );
}

function PasoDeDatos({
  freePages,
  autoFocus,
  anteriores,
  onEnviado,
}: {
  freePages: number | null;
  autoFocus: boolean;
  anteriores: Datos | null;
  onEnviado: (datos: Datos, respuesta: SignupCodeSent) => void;
}): ReactNode {
  const { baseUrl } = useSession();
  const nombreId = useId();
  const emailId = useId();
  const passwordId = useId();
  const pistaId = useId();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Datos>({
    resolver: zodResolver(datosSchema),
    defaultValues: anteriores ?? { displayName: '', email: '', password: '' },
  });

  const mutation = useMutation({
    mutationFn: (datos: Datos) => requestSignupCode(baseUrl, datos),
    onSuccess: (respuesta, datos) => {
      onEnviado(datos, respuesta);
    },
  });

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        void handleSubmit((datos) => {
          mutation.mutate({ ...datos, email: datos.email.trim() });
        })(event);
      }}
    >
      {mutation.isError ? (
        <Alert variant="destructive" title="No se envió el código">
          {mensajeDeRegistro(mutation.error)}
        </Alert>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor={nombreId}>Nombre</Label>
        <Input
          id={nombreId}
          autoComplete="name"
          autoFocus={autoFocus}
          className="h-11"
          aria-invalid={errors.displayName ? true : undefined}
          {...register('displayName')}
        />
        <FieldError message={errors.displayName?.message} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={emailId}>Correo</Label>
        <Input
          id={emailId}
          type="email"
          autoComplete="email"
          inputMode="email"
          className="h-11"
          aria-invalid={errors.email ? true : undefined}
          {...register('email')}
        />
        <FieldError message={errors.email?.message} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={passwordId}>Contraseña</Label>
        <PasswordInput
          id={passwordId}
          autoComplete="new-password"
          className="h-11"
          aria-describedby={pistaId}
          aria-invalid={errors.password ? true : undefined}
          {...register('password')}
        />
        {errors.password ? (
          <FieldError message={errors.password.message} />
        ) : (
          <p id={pistaId} className="text-xs text-muted-foreground">
            Al menos {MIN_PASSWORD_LENGTH} caracteres. Una frase corta es fácil de recordar.
          </p>
        )}
      </div>

      <Button type="submit" size="lg" className="w-full" disabled={mutation.isPending}>
        {mutation.isPending ? <Loader2 aria-hidden className="animate-spin" /> : null}
        {mutation.isPending ? 'Enviando código…' : 'Enviar código'}
      </Button>

      <p className="text-xs text-muted-foreground">
        Te enviaremos un código de 6 dígitos para confirmar que el correo es tuyo.
        {freePages ? ` La cuenta es gratis e incluye ${String(freePages)} páginas de prueba.` : ''}
      </p>
    </form>
  );
}

function PasoDelCodigo({
  datos,
  respuesta,
  onAutenticado,
  onIrAEntrar,
  onCambiarCorreo,
}: {
  datos: Datos;
  respuesta: SignupCodeSent;
  onAutenticado: (usuario: SessionUser) => void;
  onIrAEntrar: () => void;
  onCambiarCorreo: () => void;
}): ReactNode {
  const { baseUrl, establecer } = useSession();
  const codigoId = useId();
  const [espera, empezarEspera] = useCuentaAtras();
  const [reenviado, setReenviado] = useState(false);
  const minutos = Math.round(respuesta.expiresInSeconds / 60);

  useEffect(() => {
    empezarEspera(respuesta.resendAfterSeconds);
    // Solo al llegar a este paso: el reenvío arranca su propia espera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const {
    register,
    handleSubmit,
    setFocus,
    resetField,
    formState: { errors },
  } = useForm<Codigo>({
    resolver: zodResolver(codigoSchema),
    defaultValues: { code: '' },
  });

  useEffect(() => {
    setFocus('code');
  }, [setFocus]);

  const verificar = useMutation({
    mutationFn: ({ code }: Codigo) => verifySignupCode(baseUrl, datos.email, code),
    onSuccess: (usuario) => {
      establecer(usuario);
      onAutenticado(usuario);
    },
    onError: () => {
      resetField('code');
      setFocus('code');
    },
  });

  const reenviar = useMutation({
    mutationFn: () => requestSignupCode(baseUrl, datos),
    onSuccess: (nueva) => {
      setReenviado(true);
      verificar.reset();
      empezarEspera(nueva.resendAfterSeconds);
      setFocus('code');
    },
    onError: (error) => {
      if (error instanceof ApiError && error.meta?.retryAfterSeconds) {
        empezarEspera(error.meta.retryAfterSeconds);
      }
    },
  });

  const yaTieneCuenta =
    verificar.error instanceof ApiError && verificar.error.code === 'SIGNUP_EMAIL_TAKEN';
  const error = verificar.error ?? reenviar.error;

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        void handleSubmit((valores) => {
          verificar.mutate(valores);
        })(event);
      }}
    >
      <div className="flex items-start gap-3 rounded-lg bg-primary/5 p-3">
        <MailCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-primary" />
        <p className="text-sm text-foreground" aria-live="polite">
          {reenviado ? 'Te enviamos otro código a' : 'Te enviamos un código a'}
          <strong className="block font-semibold [overflow-wrap:anywhere]">{datos.email}</strong>
          Vence en {minutos} minutos.
        </p>
      </div>

      {error ? (
        <Alert
          variant="destructive"
          title={yaTieneCuenta ? 'Ya tienes una cuenta' : 'Revisa el código'}
        >
          {mensajeDeRegistro(error)}
          {yaTieneCuenta ? (
            <>
              {' '}
              <button
                type="button"
                className="cursor-pointer font-medium underline"
                onClick={onIrAEntrar}
              >
                Iniciar sesión
              </button>
            </>
          ) : null}
        </Alert>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor={codigoId}>Código de 6 dígitos</Label>
        <Input
          id={codigoId}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          className="h-14 text-center font-semibold tabular-nums text-2xl tracking-[0.5em]"
          aria-invalid={errors.code ? true : undefined}
          {...register('code')}
        />
        <FieldError message={errors.code?.message} />
      </div>

      <Button type="submit" size="lg" className="w-full" disabled={verificar.isPending}>
        {verificar.isPending ? <Loader2 aria-hidden className="animate-spin" /> : null}
        {verificar.isPending ? 'Creando tu cuenta…' : 'Crear cuenta'}
      </Button>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <button
          type="button"
          className="cursor-pointer font-medium text-primary underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
          disabled={espera > 0 || reenviar.isPending}
          onClick={() => {
            reenviar.mutate();
          }}
        >
          {reenviar.isPending
            ? 'Enviando…'
            : espera > 0
              ? `Reenviar código en ${describirEspera(espera)}`
              : 'Reenviar código'}
        </button>
        <button
          type="button"
          className="cursor-pointer text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          onClick={onCambiarCorreo}
        >
          Cambiar correo
        </button>
      </div>

      <p className="text-xs text-muted-foreground">
        ¿No llega? Revisa la carpeta de spam. Si ese correo ya tenía una cuenta, te escribimos cómo
        entrar en lugar del código.
      </p>
    </form>
  );
}
