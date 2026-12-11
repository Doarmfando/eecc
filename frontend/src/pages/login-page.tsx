import { useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';

import { useSession } from '@/app/use-session';
import { AccesoACuenta, type ModoDeAcceso } from '@/features/auth/account-access';

import './login-page.css';

/**
 * Entrar o crear la cuenta en página propia: a dónde lleva un enlace directo
 * (`/entrar`, `/registro`) o una ruta con sesión a la que se llegó sin ella. Los
 * formularios son los mismos que los del modal de acceso (ADR-0024).
 */
export function LoginPage({ modoInicial = 'entrar' }: { modoInicial?: ModoDeAcceso }): ReactNode {
  const { estado, aviso } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [modo, setModo] = useState<ModoDeAcceso>(modoInicial);

  if (estado === 'autenticado') {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="asm-login-screen">
      <div className="asm-login-shapes" aria-hidden>
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>

      <div className="asm-login-shell">
        <aside className="asm-login-left" aria-label="Identidad de la aplicación">
          <img className="asm-login-left-image" src="/login-assets/panel.jpg" alt="" aria-hidden />
          <div className="asm-login-left-overlay" />
        </aside>

        <main className="asm-login-main">
          <section className="asm-login-card" aria-labelledby="login-title">
            <h1 id="login-title">{modo === 'registro' ? 'Crea tu cuenta' : 'Inicia sesión'}</h1>
            {/* Sin esto, en móvil —donde el panel lateral se oculta— la pantalla no
                dice a qué aplicación se está entrando. */}
            <p className="asm-login-subtitle">Conversor de estados de cuenta</p>

            {/* Tras cambiar la contraseña el servidor cierra todas las sesiones: sin
                este aviso, volver aquí parecería un fallo. */}
            {aviso ? (
              <div className="asm-login-notice" role="status">
                {aviso}
              </div>
            ) : null}

            <AccesoACuenta
              modo={modo}
              onModo={setModo}
              autoFocus
              onAutenticado={() => {
                const destino = (location.state as { desde?: string } | null)?.desde ?? '/';
                void navigate(destino, { replace: true });
              }}
            />

            <p className="mt-6 text-center text-sm text-muted-foreground">
              <Link to="/" className="font-medium text-primary underline-offset-4 hover:underline">
                Volver a la página de carga
              </Link>
            </p>
          </section>
        </main>

        <footer className="asm-login-footer" aria-label="Créditos">
          <span className="asm-login-footer-brand">
            <img src="/login-assets/atlas-isotipo.png" alt="" aria-hidden />
          </span>
        </footer>
      </div>
    </div>
  );
}
