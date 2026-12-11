import type { QueryClient } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from '@/app/app';
import { createQueryClient } from '@/app/query-client';

const JOB = {
  jobId: '33333333-3333-4333-8333-333333333333',
  statementId: '22222222-2222-4222-8222-222222222222',
  status: 'NEEDS_REVIEW',
  attemptNumber: 1,
  extractorId: 'bcp-coordinate-v1',
  extractorVersion: '0.1.0',
  rowCount: 12,
  movementCount: 8,
  pageCount: 2,
  warningCodes: ['BCP_AMOUNT_UNPARSEABLE'],
  checks: [
    { code: 'BCP_ROWS_PRESENT', status: 'PASSED' },
    { code: 'BCP_DECLARED_TOTALS', status: 'FAILED' },
  ],
  artifacts: [{ id: 'artifact-id', kind: 'RESULT_XLSX', byteSize: 2048, name: 'statement.xlsx' }],
  reused: false,
};

const SESION = {
  userId: '11111111-1111-4111-8111-111111111111',
  email: 'persona@empresa.pe',
  displayName: 'Persona de prueba',
  organizationId: '22222222-2222-4222-8222-222222222222',
  organizationName: 'Organización de prueba',
  role: 'MEMBER',
  retainedStatementsPerUser: 3,
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** Dónde quedó la dirección: para ver que un parámetro se consumió. */
function Ubicacion(): ReactNode {
  const { pathname, search } = useLocation();
  return <output data-testid="ubicacion">{pathname + search}</output>;
}

function renderApp(client: QueryClient = createQueryClient(), ruta = '/'): void {
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <App queryClient={client} />
      <Ubicacion />
    </MemoryRouter>,
  );
}

/**
 * La aplicación pregunta al servidor si hay sesión antes de dibujar nada, porque
 * la cookie es httpOnly y no puede leerla. Se espera a que aparezca el formulario.
 */
async function esperarSesion(): Promise<void> {
  await screen.findByLabelText('Estado de cuenta en PDF');
}

function pdfFile(name = 'estado.pdf'): File {
  return new File(['%PDF-1.7 contenido'], name, { type: 'application/pdf' });
}

const EMPTY_HISTORY = { items: [], nextCursor: null };

/**
 * La página consulta el historial, y al navegar el detalle consulta el trabajo:
 * el doble responde por ruta para que cada prueba mida solo lo suyo.
 */
function routedFetch(uploadResponse: () => Response): ReturnType<typeof vi.fn> {
  return vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    if ((init?.method ?? 'GET') !== 'GET') {
      return Promise.resolve(uploadResponse());
    }
    if (url.includes('/v1/auth/me')) {
      return Promise.resolve(jsonResponse(200, SESION));
    }
    const isHistory = /\/v1\/jobs(\?|$)/.test(url);
    return Promise.resolve(isHistory ? jsonResponse(200, EMPTY_HISTORY) : jsonResponse(200, JOB));
  });
}

/**
 * Sin sesión: la portada pregunta si el registro está abierto y, en el modal, se
 * pide el código y se verifica. El código bueno es 482913; cualquier otro falla.
 */
function fetchSinSesion(): ReturnType<typeof vi.fn> {
  let conSesion = false;
  return vi.fn().mockImplementation((url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    if (url.includes('/v1/auth/me')) {
      return Promise.resolve(
        conSesion
          ? jsonResponse(200, SESION)
          : jsonResponse(401, { code: 'AUTHENTICATION_REQUIRED' }),
      );
    }
    if (url.includes('/v1/auth/signup/verify')) {
      const { code } = JSON.parse(init?.body as string) as { code: string };
      if (code !== '482913') {
        return Promise.resolve(
          jsonResponse(400, { code: 'SIGNUP_CODE_INVALID', meta: { attemptsLeft: 4 } }),
        );
      }
      conSesion = true;
      return Promise.resolve(jsonResponse(200, SESION));
    }
    if (url.includes('/v1/auth/signup')) {
      return Promise.resolve(
        metodo === 'POST'
          ? jsonResponse(202, { expiresInSeconds: 900, resendAfterSeconds: 60 })
          : jsonResponse(200, { enabled: true, freePages: 3 }),
      );
    }
    if (url.includes('/v1/support')) {
      return Promise.resolve(jsonResponse(200, { phone: null }));
    }
    if (metodo === 'POST') {
      return Promise.resolve(jsonResponse(201, JOB));
    }
    const isHistory = /\/v1\/jobs(\?|$)/.test(url);
    return Promise.resolve(isHistory ? jsonResponse(200, EMPTY_HISTORY) : jsonResponse(200, JOB));
  });
}

/** Llamadas cuyo URL termina en esa ruta (sin parámetros). */
function llamadasA(mock: ReturnType<typeof vi.fn>, ruta: string): [string, RequestInit?][] {
  return (mock.mock.calls as [string, RequestInit?][]).filter(([url]) =>
    new URL(url, 'http://localhost').pathname.endsWith(ruta),
  );
}

function uploadCalls(mock: ReturnType<typeof vi.fn>): unknown[] {
  return mock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === 'POST');
}

/** El formulario que viajó en el envío número `index` (desde 0). */
function uploadedForm(mock: ReturnType<typeof vi.fn>, index: number): FormData {
  const call = uploadCalls(mock)[index] as [string, RequestInit] | undefined;
  if (!(call?.[1].body instanceof FormData)) {
    throw new Error(`No hubo un envío número ${String(index + 1)}.`);
  }
  return call[1].body;
}

/**
 * El resultado de prueba requiere revisión: al llegar, el aviso pregunta qué hacer
 * y un Enter continúa. `revisar` mira el aviso antes de cerrarlo.
 */
async function continuarTrasElAviso(
  user: ReturnType<typeof userEvent.setup>,
  revisar: (dialogo: HTMLElement) => void = () => undefined,
): Promise<void> {
  const dialogo = await screen.findByRole('dialog', { name: 'El resultado requiere revisión' });
  expect(within(dialogo).getByRole('button', { name: 'Continuar' })).toHaveFocus();
  revisar(dialogo);
  await user.keyboard('{Enter}');
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('UploadPage', () => {
  it('sin sesión muestra la carga sin herramientas y ofrece crear la cuenta', async () => {
    vi.stubGlobal('fetch', fetchSinSesion());
    renderApp();

    await esperarSesion();
    const navegacion = screen.getByRole('complementary', { name: 'Navegación principal' });
    expect(within(navegacion).getByRole('link', { name: 'Nuevo documento' })).toBeInTheDocument();
    for (const herramienta of ['Historial', 'Centro Financiero', 'Calendario', 'Mi saldo']) {
      expect(screen.queryByRole('link', { name: herramienta })).not.toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(screen.getByText(/Para procesarlo necesitas una cuenta/)).toBeInTheDocument();
  });

  it('«Iniciar sesión» de la cabecera abre el modal para entrar y deja la sesión', async () => {
    const fetchMock = fetchSinSesion();
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(jsonResponse(401, { code: 'AUTHENTICATION_REQUIRED' })),
    );
    const base = fetchMock.getMockImplementation() as (url: string, init?: RequestInit) => unknown;
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      url.includes('/v1/auth/login') ? Promise.resolve(jsonResponse(200, SESION)) : base(url, init),
    );
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderApp();
    await esperarSesion();

    await user.click(screen.getByRole('button', { name: 'Iniciar sesión' }));
    const modal = await screen.findByRole('dialog', { name: 'Inicia sesión' });
    await user.type(within(modal).getByLabelText('Correo'), 'persona@empresa.pe');
    await user.type(within(modal).getByLabelText('Contraseña'), 'clave');
    await user.click(within(modal).getByRole('button', { name: 'Iniciar sesión' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(
      await screen.findByRole('button', { name: 'Cuenta de Persona de prueba' }),
    ).toBeInTheDocument();
  });

  it('el enlace de la landing (/?acceso=entrar) abre la portada con el modal levantado', async () => {
    vi.stubGlobal('fetch', fetchSinSesion());
    renderApp(createQueryClient(), '/?acceso=entrar');

    expect(await screen.findByRole('dialog', { name: 'Inicia sesión' })).toBeInTheDocument();
    // Detrás, la portada; y recargar no vuelve a abrir el modal.
    expect(screen.getByLabelText('Estado de cuenta en PDF')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('ubicacion')).toHaveTextContent(/^\/$/);
    });
  });

  it('/registro ya no es una página: abre la portada con el modal en «Crear cuenta»', async () => {
    vi.stubGlobal('fetch', fetchSinSesion());
    renderApp(createQueryClient(), '/registro');

    const modal = await screen.findByRole('dialog', { name: 'Crea tu cuenta' });
    expect(await within(modal).findByRole('button', { name: 'Enviar código' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('ubicacion')).toHaveTextContent(/^\/$/);
    });
  });

  it('/entrar ya no es una página: abre la app con el modal de iniciar sesión', async () => {
    vi.stubGlobal('fetch', fetchSinSesion());
    renderApp(createQueryClient(), '/entrar');

    expect(await screen.findByRole('dialog', { name: 'Inicia sesión' })).toBeInTheDocument();
    expect(screen.getByLabelText('Estado de cuenta en PDF')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('ubicacion')).toHaveTextContent(/^\/$/);
    });
  });

  it('una página privada sin sesión pide entrar en el modal y, al entrar, vuelve a ella', async () => {
    const fetchMock = fetchSinSesion();
    const base = fetchMock.getMockImplementation() as (url: string, init?: RequestInit) => unknown;
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      url.includes('/v1/auth/login') ? Promise.resolve(jsonResponse(200, SESION)) : base(url, init),
    );
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderApp(createQueryClient(), '/historial');

    const modal = await screen.findByRole('dialog', { name: 'Inicia sesión' });
    await user.type(within(modal).getByLabelText('Correo'), 'persona@empresa.pe');
    await user.type(within(modal).getByLabelText('Contraseña'), 'clave');
    await user.click(within(modal).getByRole('button', { name: 'Iniciar sesión' }));

    await waitFor(() => {
      expect(screen.getByTestId('ubicacion')).toHaveTextContent(/^\/historial$/);
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('con sesión, el enlace de la landing no abre el modal', async () => {
    vi.stubGlobal(
      'fetch',
      routedFetch(() => jsonResponse(201, JOB)),
    );
    renderApp(createQueryClient(), '/?acceso=entrar');
    await esperarSesion();

    await waitFor(() => {
      expect(screen.getByTestId('ubicacion')).toHaveTextContent(/^\/$/);
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('al convertir sin sesión pide la cuenta y el archivo no sale del navegador', async () => {
    const fetchMock = fetchSinSesion();
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderApp();
    await esperarSesion();

    await user.upload(screen.getByLabelText('Estado de cuenta en PDF'), pdfFile('junio.pdf'));
    await user.click(screen.getByRole('button', { name: /Procesar estado de cuenta/ }));

    const modal = await screen.findByRole('dialog', { name: 'Crea tu cuenta para convertirlo' });
    expect(within(modal).getByText('junio.pdf')).toBeInTheDocument();
    expect(within(modal).getByRole('tab', { name: 'Crear cuenta' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(llamadasA(fetchMock, '/v1/statements')).toHaveLength(0);
  });

  it('tras crear la cuenta en el modal, el mismo archivo se procesa sin volver a elegirlo', async () => {
    const fetchMock = fetchSinSesion();
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderApp();
    await esperarSesion();

    await user.upload(screen.getByLabelText('Estado de cuenta en PDF'), pdfFile('junio.pdf'));
    await user.click(screen.getByRole('button', { name: /Procesar estado de cuenta/ }));
    const modal = await screen.findByRole('dialog', { name: 'Crea tu cuenta para convertirlo' });

    await user.type(within(modal).getByLabelText('Nombre'), 'Ana Pérez');
    await user.type(within(modal).getByLabelText('Correo'), 'ana@gmail.com');
    await user.type(within(modal).getByLabelText('Contraseña'), 'una-clave-larga-de-prueba');
    await user.click(within(modal).getByRole('button', { name: 'Enviar código' }));

    // Un código equivocado dice cuántos intentos quedan, sin crear nada.
    await user.type(await within(modal).findByLabelText('Código de 6 dígitos'), '000000');
    await user.click(within(modal).getByRole('button', { name: 'Crear cuenta' }));
    expect(await within(modal).findByText(/Te quedan 4 intentos/)).toBeInTheDocument();

    await user.type(within(modal).getByLabelText('Código de 6 dígitos'), '482913');
    await user.click(within(modal).getByRole('button', { name: 'Crear cuenta' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Tu cuenta está lista')).toBeInTheDocument();
    const pedido = llamadasA(fetchMock, '/v1/auth/signup').find(
      ([, init]) => init?.method === 'POST',
    );
    expect(JSON.parse(pedido?.[1]?.body as string)).toEqual({
      displayName: 'Ana Pérez',
      email: 'ana@gmail.com',
      password: 'una-clave-larga-de-prueba',
    });
    expect(llamadasA(fetchMock, '/v1/statements')).toHaveLength(0);

    // El formulario no se desmontó: el archivo sigue elegido y se procesa con un clic.
    expect(screen.getByText('junio.pdf')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Procesar estado de cuenta/ }));
    await waitFor(() => {
      expect(llamadasA(fetchMock, '/v1/statements')).toHaveLength(1);
    });
    const form = (llamadasA(fetchMock, '/v1/statements')[0]?.[1] as RequestInit).body as FormData;
    expect((form.get('document') as File).name).toBe('junio.pdf');
  });

  it('muestra el formulario de carga con la sesión resuelta', async () => {
    vi.stubGlobal(
      'fetch',
      routedFetch(() => jsonResponse(201, JOB)),
    );
    renderApp();
    await esperarSesion();

    expect(screen.getByRole('button', { name: /Procesar estado de cuenta/ })).toBeEnabled();
    // La identidad vive en el diálogo de cuenta, no en la barra: lo que la
    // cabecera expone es el nombre accesible del botón.
    expect(screen.getByRole('button', { name: 'Cuenta de Persona de prueba' })).toBeInTheDocument();
  });

  it('envía el nombre con acentos como texto UTF-8 y lo conserva al abrir el resultado', async () => {
    const sourceFileName = 'Cuenta sintética agosto.pdf';
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url.includes('/v1/auth/me')) return Promise.resolve(jsonResponse(200, SESION));
      if (/\/v1\/jobs(\?|$)/.test(url)) return Promise.resolve(jsonResponse(200, EMPTY_HISTORY));
      return Promise.resolve(
        jsonResponse(init?.method === 'POST' ? 201 : 200, { ...JOB, sourceFileName }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);
    const user = userEvent.setup();
    renderApp();
    await esperarSesion();
    await user.upload(screen.getByLabelText('Estado de cuenta en PDF'), pdfFile(sourceFileName));
    await user.click(screen.getByRole('button', { name: 'Procesar estado de cuenta' }));
    await continuarTrasElAviso(user, (dialogo) => {
      expect(within(dialogo).getByText(sourceFileName)).toBeInTheDocument();
    });
    await screen.findByRole('link', { name: 'Volver a cargar otro documento' });
    expect(await screen.findByText(sourceFileName)).toBeVisible();
    expect(uploadedForm(fetchMock, 0).get('sourceFileName')).toBe(sourceFileName);
  });

  it('ofrece los bancos con extractor y deja fuera el que aún no tiene', async () => {
    vi.stubGlobal(
      'fetch',
      routedFetch(() => jsonResponse(201, JOB)),
    );
    const user = userEvent.setup();
    renderApp();
    await esperarSesion();

    for (const bank of ['BBVA', 'Interbank', 'Banco de la Nación']) {
      await user.click(screen.getByRole('radio', { name: bank }));
      expect(screen.getByRole('radio', { name: bank })).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByText(`Cargando archivo para: ${bank}`)).toBeInTheDocument();
      expect(screen.getByLabelText('Estado de cuenta en PDF')).toBeInTheDocument();
    }

    expect(screen.getByRole('radio', { name: /Scotiabank/ })).toBeDisabled();
    expect(
      screen.getByText(
        'Por ahora se procesan estados de cuenta de BCP, BBVA, Interbank y Banco de la Nación en PDF.',
      ),
    ).toBeInTheDocument();
  });

  it('pide la contraseña de un PDF protegido y la envía al reintentar', async () => {
    let attempt = 0;
    const fetchMock = routedFetch(() => {
      attempt += 1;
      return attempt === 1
        ? jsonResponse(422, { code: 'PDF_PASSWORD_REQUIRED', requestId: 'req-123456789' })
        : jsonResponse(201, JOB);
    });
    vi.stubGlobal('fetch', fetchMock);
    renderApp();
    await esperarSesion();

    const user = userEvent.setup();
    await user.upload(screen.getByLabelText('Estado de cuenta en PDF'), pdfFile());
    await user.click(screen.getByRole('button', { name: /Procesar estado de cuenta/ }));

    expect(
      await screen.findByText('Este PDF pide contraseña para abrirse. Escríbela aquí.'),
    ).toBeInTheDocument();
    const password = screen.getByLabelText(/Contraseña del PDF/);
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => {
      expect(password).toHaveFocus();
    });
    expect(uploadedForm(fetchMock, 0).has('pdfPassword')).toBe(false);

    await user.type(password, '12345678');
    await user.click(screen.getByRole('button', { name: /Procesar estado de cuenta/ }));

    await screen.findByRole('link', { name: /Volver a cargar otro documento/ });
    expect(uploadedForm(fetchMock, 1).get('pdfPassword')).toBe('12345678');
  });

  it('distingue una contraseña equivocada de una que falta', async () => {
    vi.stubGlobal(
      'fetch',
      routedFetch(() => jsonResponse(422, { code: 'PDF_PASSWORD_INCORRECT' })),
    );
    renderApp();
    await esperarSesion();

    const user = userEvent.setup();
    await user.upload(screen.getByLabelText('Estado de cuenta en PDF'), pdfFile());
    await user.type(screen.getByLabelText(/Contraseña del PDF/), 'equivocada');
    await user.click(screen.getByRole('button', { name: /Procesar estado de cuenta/ }));

    expect(await screen.findByText('Esa contraseña no abre el PDF.')).toBeInTheDocument();
    expect(
      screen.getByText('La contraseña no abre el PDF. Revísala y vuelve a procesarlo.'),
    ).toBeInTheDocument();
  });

  it('muestra el saldo disponible y el acceso a Mi saldo antes de subir', async () => {
    const sesionConPlan = {
      ...SESION,
      plan: {
        code: 'BASICA',
        name: 'Básica',
        maxRetainedStatements: 3,
        maxPagesPerDocument: 1000,
        monthlyPageQuota: 10,
        trialOneTime: false,
        trialAvailable: true,
        features: [],
      },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.includes('/v1/auth/me')) {
          return Promise.resolve(jsonResponse(200, sesionConPlan));
        }
        if (url.includes('/v1/statements/usage')) {
          return Promise.resolve(jsonResponse(200, { pagesUsed: 7, monthlyPageQuota: 10 }));
        }
        return Promise.resolve(jsonResponse(200, { items: [], nextCursor: null }));
      }),
    );
    renderApp();
    await esperarSesion();

    const enlace = await screen.findByRole('link', { name: 'Ver mi saldo' });
    expect(enlace).toHaveAttribute('href', '/saldo');
    expect(enlace.closest('p')).toHaveTextContent('Te quedan 3 páginas (3 de tu membresía)');
  });

  it('rechaza en el borde un archivo vacío, sin llamar al servidor', async () => {
    const fetchMock = routedFetch(() => jsonResponse(201, JOB));
    vi.stubGlobal('fetch', fetchMock);
    renderApp();
    await esperarSesion();

    const user = userEvent.setup();
    await user.upload(
      screen.getByLabelText('Estado de cuenta en PDF'),
      new File([], 'vacio.pdf', { type: 'application/pdf' }),
    );

    expect(await screen.findByText(/«vacio.pdf» está vacío/)).toBeInTheDocument();
    expect(uploadCalls(fetchMock)).toHaveLength(0);
  });

  it('procesa un documento y muestra el resultado sin llamarlo éxito', async () => {
    // Cada llamada necesita su propia respuesta: el cuerpo solo puede leerse una vez.
    const fetchMock = routedFetch(() => jsonResponse(201, JOB));
    vi.stubGlobal('fetch', fetchMock);
    renderApp();
    await esperarSesion();

    const user = userEvent.setup();
    await user.upload(screen.getByLabelText('Estado de cuenta en PDF'), pdfFile());
    await user.click(screen.getByRole('button', { name: /Procesar estado de cuenta/ }));

    // Requiere revisión: lo explica el aviso con sus opciones, no un «convertido» en verde.
    await continuarTrasElAviso(user, (dialogo) => {
      expect(
        within(dialogo).getByText('Un importe no pudo interpretarse con certeza.'),
      ).toBeInTheDocument();
    });
    expect(screen.queryByText('estado.pdf convertido')).not.toBeInTheDocument();

    // Al terminar se abre el detalle del trabajo. Antes de navegar, la página de
    // subida pinta un instante el mismo resumen: buscar el texto sin más lo
    // encontraba ahí y, al desmontarse con la navegación, la aserción veía un nodo
    // ya retirado (~1 de cada 3 corridas). Se ancla primero en el detalle.
    await screen.findByRole('link', { name: /Volver a cargar otro documento/ });
    expect(
      await screen.findByText('Hay salida utilizable, pero con discrepancias'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('status-badge')).toHaveTextContent('Requiere revisión');
    expect(screen.getByText('Un importe no pudo interpretarse con certeza.')).toBeInTheDocument();
    expect(screen.getByText('Los totales declarados cuadran')).toBeInTheDocument();
    expect(screen.getByText('No cumple')).toBeInTheDocument();
    expect(screen.getByText('Excel del estado de cuenta')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Descargar/ })).toBeInTheDocument();
  });

  it('un resultado con marca de agua lo dice al convertir y en el detalle (ADR-0023)', async () => {
    const conMarca = {
      ...JOB,
      status: 'SUCCEEDED',
      warningCodes: [],
      checks: [],
      watermarked: true,
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if ((init?.method ?? 'GET') !== 'GET') {
          return Promise.resolve(jsonResponse(201, conMarca));
        }
        if (url.includes('/v1/auth/me')) {
          return Promise.resolve(jsonResponse(200, SESION));
        }
        const isHistory = /\/v1\/jobs(\?|$)/.test(url);
        return Promise.resolve(
          isHistory ? jsonResponse(200, EMPTY_HISTORY) : jsonResponse(200, conMarca),
        );
      }),
    );
    renderApp();
    await esperarSesion();

    const user = userEvent.setup();
    await user.upload(screen.getByLabelText('Estado de cuenta en PDF'), pdfFile());
    await user.click(screen.getByRole('button', { name: /Procesar estado de cuenta/ }));

    expect(await screen.findByText('estado.pdf convertido con marca de agua')).toBeInTheDocument();
    expect(
      screen.getByText(
        'El Excel lleva la marca de agua de ATLAS y no tiene CSV; no se descontaron páginas. Con páginas compradas sale limpio.',
      ),
    ).toBeInTheDocument();
    await screen.findByRole('link', { name: /Volver a cargar otro documento/ });
    expect(
      await screen.findByText('Este Excel tiene marca de agua y no trae CSV'),
    ).toBeInTheDocument();
  });

  it('muestra progreso mientras el servidor procesa', async () => {
    let resolveResponse: (value: Response) => void = () => undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string, init?: RequestInit) => {
        if (url.includes('/v1/auth/me')) {
          return Promise.resolve(jsonResponse(200, SESION));
        }
        if ((init?.method ?? 'GET') === 'GET') {
          return Promise.resolve(jsonResponse(200, EMPTY_HISTORY));
        }
        return new Promise<Response>((resolve) => {
          resolveResponse = resolve;
        });
      }),
    );
    renderApp();
    await esperarSesion();

    const user = userEvent.setup();
    await user.upload(screen.getByLabelText('Estado de cuenta en PDF'), pdfFile());
    await user.click(screen.getByRole('button', { name: /Procesar estado de cuenta/ }));

    expect(await screen.findByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByText(/Extrayendo, validando invariantes/)).toBeInTheDocument();

    resolveResponse(jsonResponse(201, JOB));
    await waitFor(() => {
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    });
  });

  it('muestra un mensaje entendible y la referencia cuando el servidor rechaza', async () => {
    vi.stubGlobal(
      'fetch',
      routedFetch(() =>
        jsonResponse(422, { code: 'UNSUPPORTED_DOCUMENT', requestId: 'req-987654321' }),
      ),
    );
    renderApp();
    await esperarSesion();

    const user = userEvent.setup();
    await user.upload(screen.getByLabelText('Estado de cuenta en PDF'), pdfFile());
    await user.click(screen.getByRole('button', { name: /Procesar estado de cuenta/ }));

    // El aviso dice qué pasó, por qué, y lo que soporte necesita: tipo, código y
    // referencia, que se pueden dictar por teléfono.
    const aviso = await screen.findByRole('alert');
    expect(within(aviso).getByText('No se pudo procesar «estado.pdf»')).toBeInTheDocument();
    expect(
      within(aviso).getByText(/El documento no corresponde a un estado de cuenta compatible/),
    ).toBeInTheDocument();
    expect(within(aviso).getByText('Documento')).toBeInTheDocument();
    expect(within(aviso).getByText('UNSUPPORTED_DOCUMENT')).toBeInTheDocument();
    expect(within(aviso).getByText('req-987654321')).toBeInTheDocument();
  });
});
