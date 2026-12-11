import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render';

import { LoginPage } from './login-page';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LoginPage', () => {
  it('explica por qué se cerró la sesión cuando hubo un motivo', () => {
    // Tras cambiar la contraseña el servidor cierra todas las sesiones: sin este
    // aviso, volver a la pantalla de entrada parecería un fallo.
    renderWithProviders(<LoginPage />, {
      usuario: null,
      aviso: 'Contraseña cambiada. Entra con la nueva.',
    });

    expect(screen.getByText('Contraseña cambiada. Entra con la nueva.')).toBeInTheDocument();
  });

  it('no muestra aviso en una entrada normal', () => {
    renderWithProviders(<LoginPage />, { usuario: null });

    expect(screen.getByRole('tab', { name: 'Iniciar sesión' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('la pestaña «Crear cuenta» muestra el registro, con las páginas gratis del catálogo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse(200, { enabled: true, freePages: 3 })),
    );
    renderWithProviders(<LoginPage />, { usuario: null });
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Crear cuenta' }));

    expect(screen.getByRole('heading', { name: 'Crea tu cuenta' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Enviar código' })).toBeInTheDocument();
    expect(screen.getByText(/incluye 3 páginas de prueba/)).toBeInTheDocument();
  });

  it('con el registro cerrado dice cómo conseguir una cuenta', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockImplementation((url: string) =>
          Promise.resolve(
            url.includes('/v1/support')
              ? jsonResponse(200, { phone: '+51 900 000 000' })
              : jsonResponse(200, { enabled: false, freePages: 3 }),
          ),
        ),
    );
    renderWithProviders(<LoginPage />, { usuario: null });
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Crear cuenta' }));

    expect(await screen.findByText('El registro todavía no está abierto')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar código' })).not.toBeInTheDocument();
  });
});
