import { canonicalCandidates, canonicalEmail } from './email-canonical';

describe('canonicalEmail: el buzón al que de verdad llega', () => {
  it.each([
    ['Ana.Perez@Gmail.com', 'anaperez@gmail.com'],
    ['ana.perez+promo@gmail.com', 'anaperez@gmail.com'],
    ['a.n.a.perez@googlemail.com', 'anaperez@gmail.com'],
    // Fuera de Gmail los puntos sí distinguen buzones; la etiqueta no.
    ['ana.perez+x@hotmail.com', 'ana.perez@hotmail.com'],
    ['ana.perez@empresa.pe', 'ana.perez@empresa.pe'],
    // Sin nombre antes del `+`, no hay etiqueta que quitar.
    ['+solo@outlook.com', '+solo@outlook.com'],
    ['sin-arroba', 'sin-arroba'],
  ])('%s → %s', (entrada, esperado) => {
    expect(canonicalEmail(entrada)).toBe(esperado);
  });
});

describe('canonicalCandidates: lo que comparten todos sus alias', () => {
  it('Gmail se busca también como googlemail', () => {
    expect(canonicalCandidates('Ana.Perez+x@googlemail.com')).toEqual({
      prefix: 'a',
      domains: ['gmail.com', 'googlemail.com'],
    });
  });

  it('otro dominio, solo el suyo', () => {
    expect(canonicalCandidates('luis@hotmail.com')).toEqual({
      prefix: 'l',
      domains: ['hotmail.com'],
    });
  });
});
