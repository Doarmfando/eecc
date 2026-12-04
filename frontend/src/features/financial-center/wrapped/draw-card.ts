import type { Currency } from '@/lib/format';

import { formatValue, type Palette, type WrappedCard } from './cards';

/**
 * Dibuja una tarjeta en un canvas de 1080 × 1920. Todo ocurre en el navegador:
 * el PNG no pasa por ningún servidor. Recibe la tarjeta ya filtrada por las
 * opciones de privacidad.
 */

export const CARD_WIDTH = 1080;
export const CARD_HEIGHT = 1920;

export const PALETTES: Record<Palette, { main: string; glow: string; glow2: string }> = {
  lime: { main: '#c8ff4d', glow: 'rgba(200,255,77,.42)', glow2: 'rgba(127,212,255,.34)' },
  lavender: { main: '#c3b2ff', glow: 'rgba(195,178,255,.48)', glow2: 'rgba(255,122,107,.30)' },
  coral: { main: '#ff8a7a', glow: 'rgba(255,138,122,.46)', glow2: 'rgba(195,178,255,.34)' },
  sky: { main: '#8fdcff', glow: 'rgba(143,220,255,.44)', glow2: 'rgba(200,255,77,.28)' },
};

export const BACKGROUND = '#0c0b14';
const FONT = '"Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif';
const MARGIN = 90;
const WIDTH = CARD_WIDTH - MARGIN * 2;

function font(weight: number, size: number): string {
  return `${String(weight)} ${String(size)}px ${FONT}`;
}

function wrap(ctx: CanvasRenderingContext2D, content: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of content.split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Recorta con puntos suspensivos lo que no quepa en una línea. */
function ellipsis(ctx: CanvasRenderingContext2D, content: string, maxWidth: number): string {
  if (ctx.measureText(content).width <= maxWidth) return content;
  let cut = content;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut}…`;
}

function fit(
  ctx: CanvasRenderingContext2D,
  content: string,
  weight: number,
  size: number,
  maxWidth: number,
): number {
  let current = size;
  ctx.font = font(weight, current);
  while (current > 40 && ctx.measureText(content).width > maxWidth) {
    current -= 6;
    ctx.font = font(weight, current);
  }
  return current;
}

function background(ctx: CanvasRenderingContext2D, palette: Palette): void {
  const colors = PALETTES[palette];
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  for (const [x, y, radius, color] of [
    [900, 260, 780, colors.glow],
    [120, 1560, 860, colors.glow2],
  ] as const) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);
  }
  // Grano determinista: la misma tarjeta se exporta igual.
  let seed = 7;
  const next = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let index = 0; index < 14000; index += 1) {
    ctx.fillStyle = next() > 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.18)';
    ctx.fillRect(next() * CARD_WIDTH, next() * CARD_HEIGHT, 2, 2);
  }
}

export function drawCard(
  ctx: CanvasRenderingContext2D,
  card: WrappedCard,
  meta: { year: string; currency: Currency; coverage: string },
): void {
  const colors = PALETTES[card.palette];
  background(ctx, card.palette);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  ctx.fillStyle = '#ffffff';
  ctx.font = font(900, 44);
  ctx.fillText('ATLAS', MARGIN, 130);
  ctx.textAlign = 'right';
  ctx.fillStyle = colors.main;
  ctx.fillText(`Wrapped ${meta.year}`, CARD_WIDTH - MARGIN, 130);
  ctx.textAlign = 'left';

  let y = 330;
  ctx.fillStyle = '#ffffff';
  ctx.font = font(800, 62);
  for (const line of wrap(ctx, card.kicker, WIDTH)) {
    ctx.fillText(line, MARGIN, y);
    y += 74;
  }

  const headline = formatValue(card.headline, meta.currency);
  const size = fit(ctx, headline, 900, card.items.length > 0 ? 150 : 230, WIDTH);
  y += size + 20;
  ctx.fillStyle = colors.main;
  ctx.fillText(headline, MARGIN, y);
  y += 90;

  const rowHeight = card.items.length > 5 ? 138 : 158;
  card.items.forEach((item, index) => {
    ctx.fillStyle = 'rgba(255,255,255,.10)';
    ctx.beginPath();
    ctx.roundRect(MARGIN - 20, y, WIDTH + 40, rowHeight - 18, 28);
    ctx.fill();
    ctx.font = font(700, 32);
    ctx.fillStyle = '#e6e4f2';
    const prefix = item.isDescription ? `${String(index + 1)}. ` : '';
    ctx.fillText(ellipsis(ctx, `${prefix}${item.label}`, WIDTH - 20), MARGIN + 6, y + 48);
    const value = formatValue(item.value, meta.currency);
    fit(ctx, value, 900, 48, WIDTH - 20);
    ctx.fillStyle = colors.main;
    ctx.fillText(value, MARGIN + 6, y + rowHeight - 44);
    y += rowHeight;
  });

  y += 70;
  ctx.fillStyle = '#ffffff';
  ctx.font = font(600, 44);
  for (const line of wrap(ctx, card.caption, WIDTH)) {
    ctx.fillText(line, MARGIN, y);
    y += 60;
  }

  ctx.font = font(500, 28);
  ctx.fillStyle = 'rgba(255,255,255,.72)';
  let footer = CARD_HEIGHT - 130;
  for (const line of wrap(ctx, meta.coverage, WIDTH)) {
    ctx.fillText(line, MARGIN, footer);
    footer += 40;
  }
}
