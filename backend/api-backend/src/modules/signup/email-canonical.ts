/** Proveedores que ignoran los puntos de la parte local: `a.b@gmail.com` llega a `ab@gmail.com`. */
const SIN_PUNTOS = new Set(['gmail.com', 'googlemail.com']);

/** El mismo buzón con otro nombre de dominio. */
const DOMINIO_EQUIVALENTE: Readonly<Record<string, string>> = { 'googlemail.com': 'gmail.com' };

/**
 * El buzón al que de verdad llega un correo, para que sus alias no cuenten como
 * personas distintas (ADR-0024): sin la `+etiqueta` (la admiten Gmail, Outlook,
 * Hotmail, iCloud y casi todos) y, en Gmail, sin puntos.
 *
 * Solo sirve para comparar. La cuenta se guarda con el correo tal como se
 * escribió, porque es con el que la persona entra.
 */
export function canonicalEmail(email: string): string {
  const normalizado = email.trim().toLowerCase();
  const arroba = normalizado.lastIndexOf('@');
  if (arroba <= 0) {
    return normalizado;
  }
  const dominioOriginal = normalizado.slice(arroba + 1);
  const dominio = DOMINIO_EQUIVALENTE[dominioOriginal] ?? dominioOriginal;
  let local = normalizado.slice(0, arroba);
  const etiqueta = local.indexOf('+');
  // Una parte local que empieza por `+` no tiene nombre que conservar.
  if (etiqueta > 0) {
    local = local.slice(0, etiqueta);
  }
  if (SIN_PUNTOS.has(dominio)) {
    local = local.replaceAll('.', '');
  }
  return `${local}@${dominio}`;
}

/**
 * Lo que comparten todos los correos que pueden dar este canónico: su primera
 * letra y su dominio. Basta para que la base devuelva pocos candidatos sin un
 * índice especial; la comparación exacta se hace después con `canonicalEmail`.
 */
export function canonicalCandidates(email: string): { prefix: string; domains: string[] } {
  const canonico = canonicalEmail(email);
  const arroba = canonico.lastIndexOf('@');
  const dominio = canonico.slice(arroba + 1);
  const equivalentes = Object.entries(DOMINIO_EQUIVALENTE)
    .filter(([, destino]) => destino === dominio)
    .map(([origen]) => origen);
  return { prefix: canonico.slice(0, 1), domains: [dominio, ...equivalentes] };
}
