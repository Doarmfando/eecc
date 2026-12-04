import { Sparkles } from 'lucide-react';
import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';

import type { FinancialStatement } from '../types';
import { wrappedYears } from './wrapped-data';

// La experiencia se descarga solo si alguien la abre.
const WrappedExperience = lazy(() => import('./wrapped-experience'));

/** El botón «Mi Wrapped AAAA», con el año más reciente que tenga movimientos. */
export function WrappedLauncher({
  statements,
  failedDocuments,
}: {
  statements: readonly FinancialStatement[];
  failedDocuments: number;
}): ReactNode {
  const [open, setOpen] = useState(false);
  const latest = useMemo(() => wrappedYears(statements)[0], [statements]);
  if (!latest) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
        className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#c8ff4d] via-[#8fdcff] to-[#c3b2ff] px-4 py-2 text-sm font-bold text-[#0c0b14] shadow-sm transition-[filter] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Sparkles aria-hidden className="size-4" />
        Mi Wrapped {latest}
      </button>
      {open ? (
        <Suspense fallback={<p role="status">Preparando tu Wrapped…</p>}>
          <WrappedExperience
            statements={statements}
            failedDocuments={failedDocuments}
            onClose={() => {
              setOpen(false);
            }}
          />
        </Suspense>
      ) : null}
    </>
  );
}
