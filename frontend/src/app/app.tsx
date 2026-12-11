import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  ChartColumn,
  FileClock,
  Gem,
  Home,
  Tag,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useSearchParams,
} from 'react-router-dom';

import excelIcon from '@/assets/files/excel.svg';
import pdfIcon from '@/assets/files/pdf.svg';
import logo from '@/assets/logo.svg';
import { NotificationRegion } from '@/components/notifications/notification-region';
import { NotificationsProvider } from '@/components/notifications/notifications-provider';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FEATURE, type FeatureCode } from '@/features/access/access';
import { FuncionNoIncluida, PlanBadge } from '@/features/access/plan-gate';
import { AccessDialogProvider } from '@/features/auth/access-dialog';
import { useAccessDialog } from '@/features/auth/access-dialog-context';
import { AccountMenu } from '@/features/auth/account-menu';
import { useSignupOptions } from '@/features/auth/signup-queries';
import { cn } from '@/lib/utils';
import { BalancePage } from '@/pages/balance-page';
import { CommercialReportPage } from '@/pages/commercial-report-page';
import { FinancialCalendarPage } from '@/pages/financial-calendar-page';
import { FinancialCenterPage } from '@/pages/financial-center-page';
import { HistoryPage } from '@/pages/history-page';
import { JobPage } from '@/pages/job-page';
import { LoginPage } from '@/pages/login-page';
import { MemberDetailPage } from '@/pages/member-detail-page';
import { MembersPage } from '@/pages/members-page';
import { PlansPage } from '@/pages/plans-page';
import { ProductsPage } from '@/pages/products-page';
import { UploadPage } from '@/pages/upload-page';

import { createQueryClient } from './query-client';
import { SessionProvider } from './session-provider';
import { useSession } from './use-session';

/** Sin sesión, la cabecera ofrece entrar o crear la cuenta en vez del menú de la cuenta. */
function AccesoEnCabecera(): ReactNode {
  const { abrirAcceso } = useAccessDialog();
  return (
    <div className="flex items-center gap-2">
      <Button
        variant="ghost"
        size="sm"
        className="text-white hover:bg-white/10 hover:text-white"
        onClick={() => {
          abrirAcceso({ modo: 'entrar' });
        }}
      >
        Iniciar sesión
      </Button>
      <Button
        size="sm"
        onClick={() => {
          abrirAcceso({ modo: 'registro' });
        }}
      >
        Crear cuenta
      </Button>
    </div>
  );
}

function Header(): ReactNode {
  const { estado } = useSession();
  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 bg-slate-900 px-4 sm:px-6">
      <Link to="/" className="flex min-w-0 items-center gap-2 text-base font-semibold text-white">
        <img src={logo} alt="" aria-hidden className="h-7 w-auto" />
        <span className="hidden truncate sm:inline">Conversor de estados de cuenta</span>
      </Link>
      {estado === 'anonimo' ? <AccesoEnCabecera /> : <AccountMenu />}
    </header>
  );
}

const navLinkClass =
  'relative flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-all duration-200 ease-in-out will-change-transform hover:bg-accent hover:text-foreground';

/** Barrita vertical antes que el borde: no reserva espacio en el estado inactivo. */
const navLinkActiveClass =
  'bg-primary/8 text-primary before:absolute before:top-1/2 before:left-0 before:h-5 before:w-1 before:-translate-y-1/2 before:rounded-r-full before:bg-primary hover:bg-primary/8 hover:text-primary';

/** Solo el ítem inactivo se desliza al pasar el cursor; el activo ya destaca con su barrita. */
const navLinkHoverShiftClass = 'hover:translate-x-1';

const seccionClass =
  'px-3 pb-2 text-[11px] font-semibold tracking-wide text-muted-foreground/70 uppercase';

interface Enlace {
  to: string;
  etiqueta: string;
  Icono: LucideIcon;
  end?: boolean;
  /** Función de la membresía que la habilita. Sin ella, la tienen todas. */
  funcion?: FeatureCode;
}

const ENLACES: Enlace[] = [
  { to: '/', etiqueta: 'Nuevo documento', Icono: Home, end: true },
  { to: '/historial', etiqueta: 'Historial', Icono: FileClock, funcion: FEATURE.HISTORY },
  {
    to: '/centro-financiero',
    etiqueta: 'Centro Financiero',
    Icono: ChartColumn,
    funcion: FEATURE.FINANCIAL_CENTER,
  },
  {
    to: '/calendario-financiero',
    etiqueta: 'Calendario',
    Icono: CalendarDays,
    funcion: FEATURE.FINANCIAL_CALENDAR,
  },
  // Para todas las membresías: el saldo y cómo comprar no dependen de las vistas (ADR-0019).
  { to: '/saldo', etiqueta: 'Mi saldo', Icono: Wallet },
  // Los cuatro productos con su precio, para cualquier membresía (prompt maestro §13 y §14).
  { to: '/productos', etiqueta: 'Planes y precios', Icono: Tag },
];

/**
 * Solo se ofrece lo que incluye su membresía: un enlace a una vista bloqueada no
 * informa, entorpece. Quien llegue por URL ve qué membresía la incluye.
 */
function useEnlacesVisibles(): Enlace[] {
  const { estado, tieneFuncion } = useSession();
  // Sin sesión no hay herramientas que ofrecer: solo la carga, que pide la cuenta al usarla.
  if (estado !== 'autenticado') {
    return ENLACES.filter((enlace) => enlace.to === '/');
  }
  return ENLACES.filter((enlace) => !enlace.funcion || tieneFuncion(enlace.funcion));
}

/**
 * Igual que `useEnlacesVisibles`, pero para la sección de administración: cada
 * enlace depende de un permiso, no de una función del plan (ADR-0018).
 */
function useEnlacesDeAdministracion(): Enlace[] {
  const { puedeAdministrar, puedeAdministrarPlanes } = useSession();
  const enlaces: Enlace[] = [];
  if (puedeAdministrar) {
    enlaces.push({ to: '/usuarios', etiqueta: 'Usuarios', Icono: Users });
    enlaces.push({ to: '/comercial', etiqueta: 'Comercial', Icono: ChartColumn });
  }
  if (puedeAdministrarPlanes) {
    enlaces.push({ to: '/planes', etiqueta: 'Planes', Icono: Gem });
  }
  return enlaces;
}

/**
 * Ilustración conceptual del pie del sidebar: un PDF se desvanece hacia abajo
 * mientras un Excel aparece desde arriba, en loop. Puramente decorativa —sin
 * datos, sin red— y directamente sobre el fondo del sidebar, sin tarjeta.
 */
function SidebarConversionArt(): ReactNode {
  return (
    <div className="mt-auto px-2 pt-6 pb-2">
      <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
        {/* Rayado de hoja de cálculo, apenas insinuado: sin caja, sin borde. */}
        <div
          aria-hidden
          className="absolute inset-x-1 top-1/2 flex -translate-y-1/2 flex-col gap-2"
        >
          <span className="h-px w-full bg-border/70" />
          <span className="h-px w-full bg-border/70" />
          <span className="h-px w-full bg-border/70" />
        </div>

        {/* Barrido del escáner, sincronizado con la fase "PDF" del ciclo. */}
        <span
          aria-hidden
          className="absolute inset-x-1 h-px animate-doc-scan bg-primary shadow-[0_0_6px_1px_var(--color-primary)] will-change-transform motion-reduce:hidden"
        />

        <img
          src={pdfIcon}
          alt=""
          aria-hidden
          className="absolute size-8 animate-doc-pdf opacity-100 will-change-transform motion-reduce:animate-none"
        />
        <img
          src={excelIcon}
          alt=""
          aria-hidden
          className="absolute size-8 animate-doc-excel opacity-0 will-change-transform motion-reduce:hidden"
        />
      </div>
    </div>
  );
}

/** En el lugar de la membresía, para quien todavía no tiene cuenta. */
function InvitacionACrearCuenta(): ReactNode {
  const { estado } = useSession();
  const { abrirAcceso } = useAccessDialog();
  const opciones = useSignupOptions();
  if (estado !== 'anonimo' || !opciones.data?.enabled) {
    return null;
  }
  return (
    <div className="space-y-2 rounded-lg border border-border/70 bg-muted/30 px-3 py-3">
      <p className="text-xs font-semibold text-foreground">Crea tu cuenta gratis</p>
      <p className="text-xs text-muted-foreground">
        {opciones.data.freePages
          ? `Incluye ${String(opciones.data.freePages)} páginas de prueba para convertir tus estados de cuenta.`
          : 'Para convertir tus estados de cuenta.'}
      </p>
      <Button
        size="sm"
        className="w-full"
        onClick={() => {
          abrirAcceso({ modo: 'registro' });
        }}
      >
        Crear cuenta
      </Button>
    </div>
  );
}

function Sidebar(): ReactNode {
  const enlaces = useEnlacesVisibles();
  const enlacesAdministracion = useEnlacesDeAdministracion();

  return (
    <aside
      aria-label="Navegación principal"
      className="hidden w-60 shrink-0 flex-col gap-6 overflow-y-auto border-r border-border/70 p-4 md:flex"
    >
      <div>
        <p className={seccionClass}>Menú</p>
        <nav className="flex flex-col gap-1">
          {enlaces.map(({ to, etiqueta, Icono, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(navLinkClass, isActive ? navLinkActiveClass : navLinkHoverShiftClass)
              }
            >
              <Icono aria-hidden className="size-4" />
              {etiqueta}
            </NavLink>
          ))}
        </nav>
      </div>
      {/* Solo se ofrece a quien puede usarla: un enlace que lleva a un aviso de
          permisos no informa, entorpece. */}
      {enlacesAdministracion.length > 0 ? (
        <div>
          <p className={seccionClass}>Administración</p>
          <nav aria-label="Administración" className="flex flex-col gap-1">
            {enlacesAdministracion.map(({ to, etiqueta, Icono }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cn(navLinkClass, isActive ? navLinkActiveClass : navLinkHoverShiftClass)
                }
              >
                <Icono aria-hidden className="size-4" />
                {etiqueta}
              </NavLink>
            ))}
          </nav>
        </div>
      ) : null}

      <PlanBadge />
      <InvitacionACrearCuenta />

      <SidebarConversionArt />
    </aside>
  );
}

/** En pantallas estrechas la barra lateral no cabe; sin esto no habría forma de navegar. */
function NavegacionMovil(): ReactNode {
  const visibles = useEnlacesVisibles();
  const enlacesAdministracion = useEnlacesDeAdministracion();
  const enlaces = [...visibles, ...enlacesAdministracion];
  // Con un solo destino no hay nada entre qué navegar.
  if (enlaces.length < 2) {
    return null;
  }

  return (
    <nav
      aria-label="Navegación"
      className="flex items-center justify-around gap-1 border-b border-border/70 px-2 py-1.5 md:hidden"
    >
      {enlaces.map(({ to, etiqueta, Icono, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          aria-label={etiqueta}
          title={etiqueta}
          className={({ isActive }) =>
            cn(
              // 48×48: el mínimo recomendado para que un dedo lo toque sin fallar.
              'flex size-12 shrink-0 items-center justify-center rounded-xl text-muted-foreground',
              isActive ? 'bg-primary/8 text-primary' : 'hover:bg-accent hover:text-foreground',
            )
          }
        >
          {/* Solo el ícono: con cinco enlaces, el texto no cabe sin volver esto un
              carrusel horizontal. El nombre completo sigue en el sidebar de escritorio. */}
          <Icono aria-hidden className="size-5 shrink-0" />
        </NavLink>
      ))}
    </nav>
  );
}

function Footer(): ReactNode {
  return (
    <footer className="border-t border-border px-4 py-4 text-xs text-muted-foreground sm:px-6">
      Los documentos contienen información financiera. No compartas los archivos generados fuera de
      tu organización.
    </footer>
  );
}

function Layout({ children }: { children: ReactNode }): ReactNode {
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-900">
      <Header />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-2 pb-2">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px] bg-card shadow-sm md:flex-row">
          <Sidebar />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <NavegacionMovil />
            <main className="w-full flex-1 overflow-y-auto p-6 sm:p-8 lg:p-10">{children}</main>
            <Footer />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Puerta de las rutas con sesión.
 *
 * Mientras el estado es `cargando` no se decide nada: redirigir en ese momento
 * expulsaría al login a quien sí tiene sesión cada vez que recarga la página,
 * porque la cookie es httpOnly y solo el servidor puede confirmarla.
 */
function RutaProtegida({
  children,
  abierta,
  soloAdmin,
  soloPlanes,
  funcion,
}: {
  children: ReactNode;
  /**
   * Se ve sin sesión, sin herramientas (ADR-0024): la portada de carga, que pide
   * crear la cuenta o entrar al intentar convertir.
   */
  abierta?: boolean;
  soloAdmin?: boolean;
  /** Solo con `PLANS_MANAGE`: hoy, un superadministrador. */
  soloPlanes?: boolean;
  funcion?: FeatureCode | undefined;
}): ReactNode {
  const { estado, puedeAdministrar, puedeAdministrarPlanes, tieneFuncion } = useSession();
  const location = useLocation();

  if (estado === 'cargando') {
    return <p className="text-sm text-muted-foreground">Comprobando la sesión...</p>;
  }
  if (estado === 'anonimo' && abierta) {
    return children;
  }
  if (estado === 'anonimo') {
    // Se recuerda a dónde iba para volver ahí después de entrar.
    return <Navigate to="/entrar" replace state={{ desde: location.pathname }} />;
  }
  if (soloAdmin && !puedeAdministrar) {
    return (
      <Alert variant="warning" title="No tienes permisos para esta sección">
        Solo un administrador puede gestionar usuarios.
      </Alert>
    );
  }
  if (soloPlanes && !puedeAdministrarPlanes) {
    return (
      <Alert variant="warning" title="No tienes permisos para esta sección">
        Solo un superadministrador puede administrar el catálogo de planes.
      </Alert>
    );
  }
  if (funcion && !tieneFuncion(funcion)) {
    return <FuncionNoIncluida funcion={funcion} />;
  }
  return children;
}

function NotFoundPage(): ReactNode {
  return (
    <div className="mx-auto w-full max-w-3xl">
      <Alert variant="warning" title="Esa página no existe">
        <Link to="/" className="underline">
          Volver al inicio
        </Link>
      </Alert>
    </div>
  );
}

/** Cada ruta con sesión comparte armazón; solo cambia lo de dentro. */
function Protegida({
  children,
  abierta,
  soloAdmin,
  soloPlanes,
  funcion,
}: {
  children: ReactNode;
  abierta?: boolean;
  soloAdmin?: boolean;
  soloPlanes?: boolean;
  funcion?: FeatureCode;
}): ReactNode {
  return (
    <Layout>
      <RutaProtegida
        abierta={abierta}
        soloAdmin={soloAdmin}
        soloPlanes={soloPlanes}
        funcion={funcion}
      >
        {children}
      </RutaProtegida>
    </Layout>
  );
}

/**
 * `/?acceso=entrar` o `/?acceso=registro`: el enlace de la landing. Sin sesión abre
 * el modal de acceso sobre la portada; con sesión no hace falta. En los dos casos
 * se quita de la dirección, para que recargar no lo vuelva a abrir.
 */
function AccesoDesdeEnlace(): null {
  const { estado } = useSession();
  const { abrirAcceso } = useAccessDialog();
  const [parametros, setParametros] = useSearchParams();
  const pedido = parametros.get('acceso');

  useEffect(() => {
    if (pedido === null || estado === 'cargando') return;
    if (estado === 'anonimo' && (pedido === 'entrar' || pedido === 'registro')) {
      abrirAcceso({ modo: pedido });
    }
    setParametros(
      (actuales) => {
        actuales.delete('acceso');
        return actuales;
      },
      { replace: true },
    );
  }, [pedido, estado, abrirAcceso, setParametros]);

  return null;
}

/** El login queda fuera del armazón: sin sesión no hay navegación que mostrar. */
function Contenido(): ReactNode {
  return (
    <Routes>
      <Route path="/entrar" element={<LoginPage />} />
      {/* Ya no es una página: el registro es el modal sobre la portada. */}
      <Route path="/registro" element={<Navigate to="/?acceso=registro" replace />} />
      <Route
        path="/"
        element={
          <Protegida abierta>
            <AccesoDesdeEnlace />
            <UploadPage />
          </Protegida>
        }
      />
      <Route
        path="/historial"
        element={
          <Protegida funcion={FEATURE.HISTORY}>
            <HistoryPage />
          </Protegida>
        }
      />
      <Route
        path="/centro-financiero"
        element={
          <Protegida funcion={FEATURE.FINANCIAL_CENTER}>
            <FinancialCenterPage />
          </Protegida>
        }
      />
      <Route
        path="/calendario-financiero"
        element={
          <Protegida funcion={FEATURE.FINANCIAL_CALENDAR}>
            <FinancialCalendarPage />
          </Protegida>
        }
      />
      <Route
        path="/saldo"
        element={
          <Protegida>
            <BalancePage />
          </Protegida>
        }
      />
      <Route
        path="/productos"
        element={
          <Protegida>
            <ProductsPage />
          </Protegida>
        }
      />
      <Route
        path="/jobs/:jobId"
        element={
          <Protegida>
            <JobPage />
          </Protegida>
        }
      />
      <Route
        path="/usuarios"
        element={
          <Protegida soloAdmin>
            <MembersPage />
          </Protegida>
        }
      />
      <Route
        path="/usuarios/:userId"
        element={
          <Protegida soloAdmin>
            <MemberDetailPage />
          </Protegida>
        }
      />
      <Route
        path="/comercial"
        element={
          <Protegida soloAdmin>
            <CommercialReportPage />
          </Protegida>
        }
      />
      <Route
        path="/planes"
        element={
          <Protegida soloPlanes>
            <PlansPage />
          </Protegida>
        }
      />
      {/* La sección se llamó «Personas»: un marcador guardado no debe acabar en 404. */}
      <Route path="/personas" element={<Navigate to="/usuarios" replace />} />
      <Route
        path="*"
        element={
          <Layout>
            <NotFoundPage />
          </Layout>
        }
      />
    </Routes>
  );
}

export function App({ queryClient }: { queryClient?: QueryClient }): ReactNode {
  const [client] = useState(() => queryClient ?? createQueryClient());

  return (
    <QueryClientProvider client={client}>
      <SessionProvider>
        {/* Por encima de las rutas: un aviso sobrevive al cambio de página. */}
        <NotificationsProvider>
          {/* Dentro de los avisos: al entrar desde el modal se avisa que el archivo sigue ahí. */}
          <AccessDialogProvider>
            <Contenido />
          </AccessDialogProvider>
          <NotificationRegion />
        </NotificationsProvider>
      </SessionProvider>
    </QueryClientProvider>
  );
}
