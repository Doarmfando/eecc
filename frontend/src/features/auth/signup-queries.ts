import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useSession } from '@/app/use-session';
import type { ApiError } from '@/lib/api-error';
import { fetchSignupOptions, type SignupOptions } from '@/lib/session-client';

/**
 * Si el registro está abierto y cuántas páginas gratis trae una cuenta nueva. Es
 * público: lo necesita quien todavía no tiene sesión, y solo se consulta entonces.
 */
export function useSignupOptions(activa = true): UseQueryResult<SignupOptions, ApiError> {
  const { baseUrl, estado } = useSession();
  return useQuery<SignupOptions, ApiError>({
    queryKey: ['registro', 'opciones'],
    // Con sesión no hay registro que ofrecer: no se pregunta.
    enabled: activa && estado === 'anonimo',
    queryFn: ({ signal }) => fetchSignupOptions(baseUrl, signal),
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}
