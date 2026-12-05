/**
 * Saldo de páginas en lotes (ADR-0019), tal como lo devuelve la API: la prueba
 * gratuita, el periodo de la membresía y cada compra, con lo que queda en cada
 * uno y en el orden en que se gastan (primero el que vence antes).
 */

import { formatCount } from './format';

export type PageLotSource = 'TRIAL' | 'MEMBERSHIP_PERIOD' | 'PURCHASE' | 'ADJUSTMENT';

export interface PageLot {
  /** Nulo: el lote de la prueba o del periodo se crea al primer uso. */
  id: string | null;
  source: PageLotSource;
  planCode: string | null;
  productCode: string | null;
  productName: string | null;
  quantity: number;
  consumed: number;
  /** Apartado por una subida en curso. */
  held: number;
  available: number;
  startsAt: string;
  /** Nulo: no vence (la prueba gratuita). */
  expiresAt: string | null;
  pricePaidCents: number | null;
  currency: string | null;
  paymentReference: string | null;
  note: string | null;
  registeredByName: string | null;
  createdAt: string | null;
}

export interface PageBalance {
  /** Consumido del periodo en curso o de la prueba. */
  pagesUsed: number;
  /** Páginas por periodo de la membresía. Nulo: no da páginas propias o no tiene tope. */
  monthlyPageQuota: number | null;
  /** Sin tope de cobro (plan interno de administración). */
  unlimited: boolean;
  membershipExpired: boolean;
  /** Suma de lo disponible en todos los lotes vigentes. Nulo si `unlimited`. */
  pagesAvailable: number | null;
  period: { startsAt: string; endsAt: string } | null;
  lots: PageLot[];
}

const FUENTES: readonly PageLotSource[] = ['TRIAL', 'MEMBERSHIP_PERIOD', 'PURCHASE', 'ADJUSTMENT'];

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null;
}

function texto(valor: unknown): string | null {
  return typeof valor === 'string' ? valor : null;
}

function numero(valor: unknown): number | null {
  return typeof valor === 'number' && Number.isFinite(valor) ? valor : null;
}

/** `null` si la fila no es un lote: se descarta en vez de mostrar números inventados. */
export function parsePageLot(valor: unknown): PageLot | null {
  if (!esObjeto(valor)) {
    return null;
  }
  const source = valor.source;
  const quantity = numero(valor.quantity);
  const consumed = numero(valor.consumed);
  const available = numero(valor.available);
  const startsAt = texto(valor.startsAt);
  if (
    typeof source !== 'string' ||
    !FUENTES.includes(source as PageLotSource) ||
    quantity === null ||
    consumed === null ||
    available === null ||
    startsAt === null
  ) {
    return null;
  }
  return {
    id: texto(valor.id),
    source: source as PageLotSource,
    planCode: texto(valor.planCode),
    productCode: texto(valor.productCode),
    productName: texto(valor.productName),
    quantity,
    consumed,
    held: numero(valor.held) ?? 0,
    available,
    startsAt,
    expiresAt: texto(valor.expiresAt),
    pricePaidCents: numero(valor.pricePaidCents),
    currency: texto(valor.currency),
    paymentReference: texto(valor.paymentReference),
    note: texto(valor.note),
    registeredByName: texto(valor.registeredByName),
    createdAt: texto(valor.createdAt),
  };
}

export function parsePageLots(valor: unknown): PageLot[] {
  if (!Array.isArray(valor)) {
    return [];
  }
  return valor.map(parsePageLot).filter((lote): lote is PageLot => lote !== null);
}

/**
 * `null` si no trae lo mínimo (`pagesUsed` y `monthlyPageQuota`). Lo demás se
 * completa con lo que se deduce de eso, por si responde una API anterior a los
 * lotes durante un despliegue.
 */
export function parsePageBalance(valor: unknown): PageBalance | null {
  if (!esObjeto(valor)) {
    return null;
  }
  const pagesUsed = numero(valor.pagesUsed);
  const quota = valor.monthlyPageQuota;
  if (pagesUsed === null || !(quota === null || numero(quota) !== null)) {
    return null;
  }
  const monthlyPageQuota = quota as number | null;
  const unlimited =
    typeof valor.unlimited === 'boolean' ? valor.unlimited : monthlyPageQuota === null;
  const periodo = esObjeto(valor.period) ? valor.period : null;
  const inicio = texto(periodo?.startsAt);
  const fin = texto(periodo?.endsAt);
  return {
    pagesUsed,
    monthlyPageQuota,
    unlimited,
    membershipExpired: valor.membershipExpired === true,
    pagesAvailable:
      valor.pagesAvailable === null || unlimited
        ? null
        : (numero(valor.pagesAvailable) ??
          (monthlyPageQuota === null ? null : Math.max(0, monthlyPageQuota - pagesUsed))),
    period: inicio && fin ? { startsAt: inicio, endsAt: fin } : null,
    lots: parsePageLots(valor.lots),
  };
}

/** Cómo se llama cada lote para quien lo mira. */
export function nombreDeLote(lote: Pick<PageLot, 'source' | 'productName'>): string {
  switch (lote.source) {
    case 'TRIAL':
      return 'Prueba gratuita';
    case 'MEMBERSHIP_PERIOD':
      return 'Incluidas en la membresía';
    case 'PURCHASE':
      return lote.productName ?? 'Compra';
    case 'ADJUSTMENT':
      return 'Ajuste';
  }
}

/** Páginas compradas o ajustadas que siguen disponibles: las que sobreviven al periodo. */
export function paginasCompradas(saldo: Pick<PageBalance, 'lots'>): number {
  return saldo.lots
    .filter((lote) => lote.source === 'PURCHASE' || lote.source === 'ADJUSTMENT')
    .reduce((total, lote) => total + lote.available, 0);
}

/** Fecha corta de vencimiento en la zona del navegador; «No vence» si no tiene. */
export function describirVencimiento(expiresAt: string | null): string {
  if (expiresAt === null) {
    return 'No vence';
  }
  // El lote vale hasta el instante en que empieza el día siguiente al último:
  // se muestra ese último día, que es lo que una persona entiende por «vence el».
  const ultimoDia = new Date(new Date(expiresAt).getTime() - 1);
  return ultimoDia.toLocaleDateString('es-PE', { dateStyle: 'medium' });
}

/** Días antes del vencimiento en que se avisa de las páginas que quedan en un lote. */
export const DIAS_DE_AVISO_DE_VENCIMIENTO = 7;

const ZONA_COMERCIAL = 'America/Lima';
const MS_POR_DIA = 24 * 60 * 60 * 1000;

/** Día calendario (AAAA-MM-DD) de un instante en Lima, la zona comercial (ADR-0017). */
export function diaEnLima(instante: Date): string {
  // `en-CA` da el formato AAAA-MM-DD; la zona la fija el negocio, no el navegador.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_COMERCIAL,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instante);
}

function diasEntre(desde: string, hasta: string): number {
  return Math.round(
    (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / MS_POR_DIA,
  );
}

export interface LotePorVencer {
  lote: PageLot;
  /** Días de Lima hasta su último día de vigencia: 0 si vence hoy, 1 si mañana. */
  diasRestantes: number;
}

/**
 * Lotes vigentes con páginas disponibles cuyo último día cae dentro de los
 * próximos `dias` días de Lima, en el orden en que llegan (la API ya los manda
 * en orden FEFO). Los que no vencen, los agotados y los ya vencidos no avisan.
 */
export function lotesPorVencer(
  lotes: readonly PageLot[],
  ahora: Date = new Date(),
  dias: number = DIAS_DE_AVISO_DE_VENCIMIENTO,
): LotePorVencer[] {
  const hoy = diaEnLima(ahora);
  const resultado: LotePorVencer[] = [];
  for (const lote of lotes) {
    if (lote.expiresAt === null || lote.available <= 0) {
      continue;
    }
    const fin = new Date(lote.expiresAt).getTime();
    if (Number.isNaN(fin) || fin <= ahora.getTime()) {
      continue;
    }
    // `expiresAt` es el primer instante sin vigencia: el último día es el anterior.
    const diasRestantes = diasEntre(hoy, diaEnLima(new Date(fin - 1)));
    if (diasRestantes <= dias) {
      resultado.push({ lote, diasRestantes });
    }
  }
  return resultado;
}

/** «hoy», «mañana» o «en 5 días». */
export function describirDiasRestantes(dias: number): string {
  if (dias <= 0) {
    return 'hoy';
  }
  if (dias === 1) {
    return 'mañana';
  }
  return `en ${String(dias)} días`;
}

/** «1 página» o «120 páginas». */
export function describirPaginas(cantidad: number): string {
  return cantidad === 1 ? '1 página' : `${formatCount(cantidad)} páginas`;
}

/**
 * Una línea con el lote que vence primero dentro del plazo de aviso, para donde
 * ya se muestra el saldo: «120 páginas vencen mañana». Nulo si nada vence pronto.
 */
export function proximoVencimiento(lotes: readonly PageLot[], ahora?: Date): string | null {
  const [primero] = lotesPorVencer(lotes, ahora);
  if (!primero) {
    return null;
  }
  const { lote, diasRestantes } = primero;
  const verbo = lote.available === 1 ? 'vence' : 'vencen';
  return `${describirPaginas(lote.available)} ${verbo} ${describirDiasRestantes(diasRestantes)}`;
}

/** Fecha corta de un instante en la zona del navegador (el inicio de un periodo, por ejemplo). */
export function describirFecha(iso: string): string {
  return new Date(iso).toLocaleDateString('es-PE', { dateStyle: 'medium' });
}
