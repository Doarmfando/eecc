import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render';

import { AccesoACuenta, type ModoDeAcceso } from './account-access';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** Responde el registro según la ruta; `verificar` decide la respuesta al código. */
function fetchDeRegistro(
  opciones: { pedir?: () => Response; verificar?: () => Response } = {},
): ReturnType<typeof vi.fn> {
  return vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    if (url.includes('/v1/auth/signup/verify')) {
      return Promise.resolve(
        opciones.verificar?.() ?? jsonResponse(400, { code: 'SIGNUP_CODE_EXPIRED' }),
      );
    }
    if (url.includes('/v1/auth/signup') && init?.method === 'POST') {
      return Promise.resolve(
        opciones.pedir?.() ?? jsonResponse(202, { expiresInSeconds: 900, resendAfterSeconds: 60 }),
      );
    }
    return Promise.resolve(jsonResponse(200, { enabled: true, freePages: 3 }));
  });
}

function Acceso({ onAutenticado = vi.fn() }: { onAutenticado?: () => void }): ReactNode {
  const [modo, setModo] = useState<ModoDeAcceso>('registro');
  return <AccesoACuenta modo={modo} onModo={setModo} onAutenticado={onAutenticado} />;
}

async function enviarDatos(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.type(await screen.findByLabelText('Nombre'), 'Ana Pérez');
  await user.type(screen.getByLabelText('Correo'), 'ana@gmail.com');
  await user.type(screen.getByLabelText('Contraseña'), 'una-clave-larga-de-prueba');
  await user.click(screen.getByRole('button', { name: 'Enviar código' }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SignupForm', () => {
  it('valida antes de pedir el código: contraseña de al menos 12 caracteres', async () => {
    const fetchMock = fetchDeRegistro();
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderWithProviders(<Acceso />, { usuario: null });

    await user.type(await screen.findByLabelText('Nombre'), 'Ana');
    await user.type(screen.getByLabelText('Correo'), 'ana@gmail.com');
    await user.type(screen.getByLabelText('Contraseña'), 'corta');
    await user.click(screen.getByRole('button', { name: 'Enviar código' }));

    expect(await screen.findByText('Al menos 12 caracteres')).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([, init]) => (init as RequestInit | undefined)?.method === 'POST'),
    ).toBe(false);
  });

  it('tras enviar el código espera para reenviarlo y deja cambiar el correo sin perder lo escrito', async () => {
    vi.stubGlobal('fetch', fetchDeRegistro());
    const user = userEvent.setup();
    renderWithProviders(<Acceso />, { usuario: null });

    await enviarDatos(user);

    expect(await screen.findByText('ana@gmail.com')).toBeInTheDocument();
    expect(screen.getByText(/Vence en 15/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reenviar código en/ })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Cambiar correo' }));
    expect(screen.getByLabelText('Nombre')).toHaveValue('Ana Pérez');
    expect(screen.getByLabelText('Correo')).toHaveValue('ana@gmail.com');
  });

  it('si pidió demasiados códigos, dice cuánto esperar', async () => {
    vi.stubGlobal(
      'fetch',
      fetchDeRegistro({
        pedir: () =>
          jsonResponse(429, { code: 'SIGNUP_RATE_LIMITED', meta: { retryAfterSeconds: 45 } }),
      }),
    );
    const user = userEvent.setup();
    renderWithProviders(<Acceso />, { usuario: null });

    await enviarDatos(user);

    expect(await screen.findByText(/Espera 45 segundos antes de pedir otro/)).toBeInTheDocument();
  });

  it('si el correo ya tiene cuenta, ofrece pasar a iniciar sesión', async () => {
    vi.stubGlobal(
      'fetch',
      fetchDeRegistro({ verificar: () => jsonResponse(409, { code: 'SIGNUP_EMAIL_TAKEN' }) }),
    );
    const user = userEvent.setup();
    renderWithProviders(<Acceso />, { usuario: null });

    await enviarDatos(user);
    await user.type(await screen.findByLabelText('Código de 6 dígitos'), '123456');
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }));
    await user.click(await screen.findByRole('button', { name: 'Iniciar sesión' }));

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Iniciar sesión' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
    });
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('autocomplete', 'current-password');
  });

  it('el código vencido pide uno nuevo y el campo queda listo para escribirlo', async () => {
    vi.stubGlobal('fetch', fetchDeRegistro());
    const user = userEvent.setup();
    renderWithProviders(<Acceso />, { usuario: null });

    await enviarDatos(user);
    const campo = await screen.findByLabelText('Código de 6 dígitos');
    await user.type(campo, '123456');
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }));

    expect(await screen.findByText(/venció o ya no sirve/)).toBeInTheDocument();
    expect(campo).toHaveValue('');
  });
});
