import { useEffect, useState } from 'react';

const DURATION_MS = 900;

/** Sin `matchMedia` o con «reducir movimiento», no se anima. */
export function prefersReducedMotion(): boolean {
  return typeof window.matchMedia !== 'function'
    ? true
    : window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Cuenta de 0 a `target` (entero). El último fotograma es exactamente `target`. */
export function useCountUp(target: number): number {
  const [value, setValue] = useState(() => (prefersReducedMotion() ? target : 0));
  useEffect(() => {
    if (prefersReducedMotion()) {
      setValue(target);
      return undefined;
    }
    let frame = 0;
    const started = performance.now();
    const step = (now: number): void => {
      const progress = Math.min(1, (now - started) / DURATION_MS);
      const eased = 1 - (1 - progress) ** 3;
      setValue(progress >= 1 ? target : Math.round(target * eased));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [target]);
  return value;
}
