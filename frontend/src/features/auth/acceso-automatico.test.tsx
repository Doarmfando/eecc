import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render';

import { AccesoAutomatico } from './acceso-automatico';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** Opciones del registro y teléfono de soporte, como los da la API. */
function fetchDeOpciones(enabled: boolean): ReturnType<typeof vi.fn> {
  return vi
    .fn()
    .mockImplementation((url: string) =>
      Promise.resolve(
        url.includes('/v1/support')
          ? jsonResponse(200, { phone: '+51 900 000 000' })
          : jsonResponse(200, { enabled, freePages: 3 }),
      ),
    );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AccesoAutomatico', () => {
  it('si la sesión se cerró con un motivo, abre «Iniciar sesión» y lo explica', async () => {
    // Tras cambiar la contraseña el servidor cierra todas las sesiones: sin este
    // aviso, volver a pedir la contraseña parecería un fallo.
    vi.stubGlobal('fetch', fetchDeOpciones(true));
    renderWithProviders(<AccesoAutomatico />, {
      usuario: null,
      aviso: 'Contraseña cambiada. Entra con la nueva.',
    });

    const modal = await screen.findByRole('dialog', { name: 'Inicia sesión' });
    expect(within(modal).getByRole('status')).toHaveTextContent(
      'Contraseña cambiada. Entra con la nueva.',
    );
  });

  it('cerrado el modal del aviso, no se vuelve a abrir solo', async () => {
    vi.stubGlobal('fetch', fetchDeOpciones(true));
    const user = userEvent.setup();
    renderWithProviders(<AccesoAutomatico />, { usuario: null, aviso: 'Sesión cerrada.' });

    await screen.findByRole('dialog', { name: 'Inicia sesión' });
    await user.click(screen.getByRole('button', { name: 'Cerrar' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    // Las opciones del registro llegan después y cambian el proveedor: no debe reabrir.
    await new Promise((listo) => setTimeout(listo, 50));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('sin enlace ni aviso, la portada se ve sin modal', () => {
    vi.stubGlobal('fetch', fetchDeOpciones(true));
    renderWithProviders(<AccesoAutomatico />, { usuario: null });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('con el registro cerrado, «Crear cuenta» dice cómo conseguir una cuenta', async () => {
    vi.stubGlobal('fetch', fetchDeOpciones(false));
    renderWithProviders(<AccesoAutomatico />, { usuario: null, ruta: '/?acceso=registro' });

    const modal = await screen.findByRole('dialog');
    expect(
      await within(modal).findByText('El registro todavía no está abierto'),
    ).toBeInTheDocument();
    expect(within(modal).queryByRole('button', { name: 'Enviar código' })).not.toBeInTheDocument();
  });

  it('con sesión, el enlace no abre nada', () => {
    vi.stubGlobal('fetch', fetchDeOpciones(true));
    renderWithProviders(<AccesoAutomatico />, { ruta: '/?acceso=entrar' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
