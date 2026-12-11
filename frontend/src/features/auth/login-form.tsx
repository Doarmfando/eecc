import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { useSession } from '@/app/use-session';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FieldError, PasswordInput } from '@/features/users/form-fields';
import { login, type SessionUser } from '@/lib/session-client';

import { mensajeDeLogin } from './auth-messages';

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Escribe tu correo')
    .email('Ese correo no tiene un formato válido'),
  password: z.string().min(1, 'Escribe tu contraseña'),
});

type LoginValues = z.infer<typeof loginSchema>;

/** Entrar con correo y contraseña. Lo usan la página de entrada y el modal de acceso. */
export function LoginForm({
  onAutenticado,
  autoFocus = false,
}: {
  onAutenticado: (usuario: SessionUser) => void;
  autoFocus?: boolean;
}): ReactNode {
  const { baseUrl, establecer } = useSession();
  const emailId = useId();
  const passwordId = useId();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const mutation = useMutation({
    mutationFn: ({ email, password }: LoginValues) => login(baseUrl, email, password),
    onSuccess: (usuario) => {
      establecer(usuario);
      onAutenticado(usuario);
    },
  });

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        void handleSubmit((valores) => {
          mutation.mutate(valores);
        })(event);
      }}
    >
      {mutation.isError ? (
        <Alert variant="destructive" title="No pudiste entrar">
          {mensajeDeLogin(mutation.error)}
        </Alert>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor={emailId}>Correo</Label>
        <Input
          id={emailId}
          type="email"
          autoComplete="username"
          inputMode="email"
          autoFocus={autoFocus}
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
          autoComplete="current-password"
          className="h-11"
          aria-invalid={errors.password ? true : undefined}
          {...register('password')}
        />
        <FieldError message={errors.password?.message} />
      </div>

      <Button type="submit" size="lg" className="w-full" disabled={mutation.isPending}>
        {mutation.isPending ? <Loader2 aria-hidden className="animate-spin" /> : null}
        {mutation.isPending ? 'Entrando…' : 'Iniciar sesión'}
      </Button>

      {/* No hay recuperación por correo todavía: se dice a quién acudir en vez de
          ofrecer un enlace que no lleva a ningún sitio. */}
      <p className="text-xs text-muted-foreground">
        ¿Olvidaste tu contraseña? Pide a un administrador que te asigne una nueva.
      </p>
    </form>
  );
}
