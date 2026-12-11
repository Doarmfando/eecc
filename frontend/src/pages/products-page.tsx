import { Check, Minus } from 'lucide-react';
import type { ReactNode } from 'react';

import { useSession } from '@/app/use-session';
import { Alert } from '@/components/ui/alert';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { usePlans, useSupportPhone } from '@/features/access/queries';
import { describirProducto } from '@/features/balance/products';
import { useCommercialProducts } from '@/features/balance/queries';
import { mensajeDeError } from '@/features/users/error-messages';
import { formatCount, formatPrice } from '@/lib/format';
import type { CommercialProduct, PlanOption } from '@/lib/session-client';

/** Códigos del catálogo (ADR-0019). Los precios y las páginas salen siempre de la API. */
const GRATUITO = 'GRATUITO';
const PERSONAL = 'PERSONAL';

const VISTAS_DE_PERSONAL = [
  'Historial de documentos',
  'Centro Financiero',
  'Calendario Financiero',
];

function Etiqueta({ children }: { children: ReactNode }): ReactNode {
  return (
    <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
      {children}
    </span>
  );
}

function Incluye({ si, no = [] }: { si: string[]; no?: string[] }): ReactNode {
  return (
    <ul className="space-y-1.5 text-sm">
      {si.map((texto) => (
        <li key={texto} className="flex items-start gap-2 text-foreground">
          <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-primary" />
          {texto}
        </li>
      ))}
      {no.map((texto) => (
        <li key={texto} className="flex items-start gap-2 text-muted-foreground">
          <Minus aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            <span className="sr-only">No incluye: </span>
            {texto}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Tarjeta de un producto con su mensaje de posicionamiento (prompt maestro §14).
 * `vende` es lo que el producto ofrece en una palabra: el valor, control,
 * capacidad o productividad.
 */
function Producto({
  nombre,
  mensaje,
  vende,
  precio,
  etiqueta,
  children,
}: {
  nombre: string;
  mensaje: string;
  vende: string;
  precio: ReactNode;
  etiqueta?: string;
  children: ReactNode;
}): ReactNode {
  return (
    <Card className="h-full" role="article" aria-label={nombre}>
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>{nombre}</CardTitle>
          {etiqueta ? <Etiqueta>{etiqueta}</Etiqueta> : null}
        </div>
        <p className="text-sm font-medium text-primary">{mensaje}</p>
        <p className="text-xs tracking-wide text-muted-foreground uppercase">Vende {vende}</p>
      </div>
      <div className="text-foreground">{precio}</div>
      {children}
    </Card>
  );
}

function Precio({ principal, detalle }: { principal: string; detalle?: string }): ReactNode {
  return (
    <p>
      <strong className="text-2xl font-semibold tracking-tight tabular-nums">{principal}</strong>
      {detalle ? <span className="ml-1 text-sm text-muted-foreground">{detalle}</span> : null}
    </p>
  );
}

function TarjetaGratuito({ plan, actual }: { plan: PlanOption; actual: boolean }): ReactNode {
  const paginas = plan.monthlyPageQuota ?? 0;
  return (
    <Producto
      nombre={plan.name}
      mensaje="Conoce lo que ATLAS puede hacer por ti."
      vende="el valor del producto"
      etiqueta={actual ? 'Tu membresía' : undefined}
      precio={
        <Precio
          principal={formatPrice(plan.priceCents ?? 0, plan.currency)}
          detalle={
            plan.trialOneTime
              ? `${formatCount(paginas)} páginas, una sola vez`
              : `${formatCount(paginas)} páginas al mes`
          }
        />
      }
    >
      <Incluye si={['Convierte PDF a Excel', 'Descarga tu archivo']} no={VISTAS_DE_PERSONAL} />
    </Producto>
  );
}

function TarjetaPersonal({
  plan,
  actual,
}: {
  plan: PlanOption | null;
  actual: boolean;
}): ReactNode {
  let etiqueta = 'Más completo';
  if (actual) {
    etiqueta = 'Tu membresía';
  } else if (!plan) {
    etiqueta = 'Próximamente';
  }
  return (
    <Producto
      nombre={plan?.name ?? 'ATLAS Personal'}
      mensaje="Entiende tu dinero. Controla tus finanzas."
      vende="control financiero"
      etiqueta={etiqueta}
      precio={
        plan?.priceCents ? (
          <Precio
            principal={formatPrice(plan.priceCents, plan.currency)}
            detalle={`al mes · ${formatCount(plan.monthlyPageQuota ?? 0)} páginas por mes`}
          />
        ) : (
          <p className="text-sm text-muted-foreground">Todavía no se ofrece.</p>
        )
      }
    >
      <Incluye
        si={['Todo lo del Gratuito', ...VISTAS_DE_PERSONAL, 'Herramientas de gestión personal']}
      />
      <p className="text-xs text-muted-foreground">
        Las páginas del mes que no uses vencen con el periodo. Si cancelas, conservas lo que ya
        pagaste hasta que termine.
      </p>
    </Producto>
  );
}

function TarjetaRecargas({ producto }: { producto: CommercialProduct }): ReactNode {
  return (
    <Producto
      nombre={producto.name}
      mensaje="Paga únicamente por la capacidad adicional que necesitas."
      vende="capacidad"
      precio={<Precio principal={describirProducto(producto)} />}
    >
      <Incluye
        si={[
          'Páginas que se suman a tu membresía, sin cambiarla',
          `Vencen a los ${formatCount(producto.validityDays)} días`,
          'Pago único, sin renovación',
        ]}
      />
    </Producto>
  );
}

function TarjetaProfesional({ paquetes }: { paquetes: CommercialProduct[] }): ReactNode {
  const dias = Math.min(...paquetes.map((paquete) => paquete.validityDays));
  return (
    <Producto
      nombre="ATLAS Profesional"
      mensaje="Procesa más documentos en menos tiempo."
      vende="productividad"
      precio={
        <ul className="space-y-1">
          {paquetes.map((paquete) => (
            <li key={paquete.code} className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-sm font-medium">{paquete.name}</span>
              <span className="text-sm text-muted-foreground tabular-nums">
                {describirProducto(paquete)}
              </span>
            </li>
          ))}
        </ul>
      }
    >
      <Incluye
        si={[
          'Procesa grandes volúmenes',
          `Vigencia de ${formatCount(dias)} días`,
          'Pago único',
          'Sin necesidad de suscripción',
        ]}
        no={['No habilita las vistas de Personal']}
      />
    </Producto>
  );
}

/** WhatsApp del teléfono de soporte; un celular peruano de 9 dígitos lleva el 51 delante. */
function enlaceDeWhatsApp(telefono: string): string {
  const digitos = telefono.replace(/\D/g, '');
  return `https://wa.me/${digitos.length === 9 ? `51${digitos}` : digitos}`;
}

/**
 * Los cuatro productos de ATLAS con su posicionamiento (prompt maestro §13 y
 * §14, ADR-0019). Una sola cuenta para todos: la membresía decide las vistas y
 * las compras solo suman páginas. Nada aquí está escrito a mano: precios,
 * páginas y vigencias vienen del catálogo, que se edita sin desplegar.
 */
export function ProductsPage(): ReactNode {
  const { usuario } = useSession();
  const planes = usePlans();
  const productos = useCommercialProducts();
  const telefono = useSupportPhone();

  const gratuito = planes.data?.find((plan) => plan.code === GRATUITO) ?? null;
  const personal = planes.data?.find((plan) => plan.code === PERSONAL) ?? null;
  const recarga = productos.data?.find((producto) => producto.pricing === 'PER_PAGE') ?? null;
  const paquetes = productos.data?.filter((producto) => producto.pricing === 'PACKAGE') ?? [];
  const actual = usuario?.plan?.code;
  const error = planes.error ?? productos.error;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Planes y precios</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Una sola cuenta. Diferentes necesidades. Total libertad para elegir.
        </p>
      </div>

      {error ? (
        <Alert variant="destructive" title="No se pudieron cargar los precios">
          {mensajeDeError(error)}
        </Alert>
      ) : null}
      {planes.isPending || productos.isPending ? (
        <p role="status" className="text-sm text-muted-foreground">
          Cargando los precios…
        </p>
      ) : null}

      <section aria-labelledby="membresias" className="space-y-3">
        <div>
          <h2 id="membresias" className="text-lg font-semibold text-foreground">
            Membresías
          </h2>
          <p className="text-sm text-muted-foreground">
            Deciden qué vistas tienes. Se tiene una a la vez.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {gratuito ? <TarjetaGratuito plan={gratuito} actual={actual === GRATUITO} /> : null}
          {planes.data ? <TarjetaPersonal plan={personal} actual={actual === PERSONAL} /> : null}
        </div>
      </section>

      <section aria-labelledby="saldo" className="space-y-3">
        <div>
          <h2 id="saldo" className="text-lg font-semibold text-foreground">
            Páginas adicionales
          </h2>
          <p className="text-sm text-muted-foreground">
            Se suman a cualquier membresía y no habilitan vistas nuevas. Cada compra tiene su propio
            vencimiento y se gasta primero lo que vence antes.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {recarga ? <TarjetaRecargas producto={recarga} /> : null}
          {paquetes.length > 0 ? <TarjetaProfesional paquetes={paquetes} /> : null}
        </div>
        {productos.data?.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Por ahora no hay páginas adicionales a la venta.
          </p>
        ) : null}
      </section>

      <Card>
        <div>
          <CardTitle>Cómo comprar</CardTitle>
          <CardDescription>
            {telefono ? (
              <>
                Para coordinar precios de recargas y suscripciones, escríbenos al{' '}
                <a
                  href={enlaceDeWhatsApp(telefono)}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-foreground underline"
                >
                  {telefono}
                </a>{' '}
                (WhatsApp).
              </>
            ) : (
              'Para coordinar precios de recargas y suscripciones, pregunta a tu administrador.'
            )}{' '}
            Se paga por Yape y lo que compres se activa apenas se confirma el pago.
          </CardDescription>
        </div>
      </Card>
    </div>
  );
}
