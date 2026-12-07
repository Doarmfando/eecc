import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { JOB_LIST, stubApi } from '@/test/financial-api';
import { renderWithProviders, TEST_USER } from '@/test/render';

import { formatProcessedAt } from './format-processed-at';
import { JobHistory } from './job-history';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

const ITEM = {
  jobId: '33333333-3333-4333-8333-333333333333',
  statementId: '22222222-2222-4222-8222-222222222222',
  status: 'NEEDS_REVIEW',
  createdAt: '2026-08-26T15:30:00.000Z',
  extractorId: 'bcp-coordinate-v1',
  movementCount: 8,
  warningCount: 2,
  artifactCount: 5,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('formatProcessedAt', () => {
  it('no inventa una fecha cuando el valor es inválido', () => {
    expect(formatProcessedAt('no es fecha')).toBe('—');
    expect(formatProcessedAt(ITEM.createdAt)).not.toBe('—');
  });
});

describe('JobHistory', () => {
  it('conserva el nombre recibido del servidor y permite buscarlo', async () => {
    const user = userEvent.setup();
    const sourceFileName = 'Cuenta sintética agosto.pdf';
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse(200, { items: [{ ...ITEM, sourceFileName }], nextCursor: null }),
        ),
    );
    renderWithProviders(<JobHistory />);
    expect(await screen.findByText(sourceFileName)).toBeInTheDocument();
    await user.type(screen.getByRole('searchbox'), 'sintetica agosto');
    expect(screen.getByRole('link')).toHaveTextContent(sourceFileName);
  });

  it('lista los documentos procesados con su estado y conteos', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse(200, { items: [ITEM], nextCursor: null })),
    );
    renderWithProviders(<JobHistory />);

    expect(await screen.findByTestId('status-badge')).toHaveTextContent('Requiere revisión');
    expect(screen.getByText('BCP')).toBeInTheDocument();
    expect(screen.getByText(/8 movimientos/)).toBeInTheDocument();
    expect(screen.getByText(/2 advertencias/)).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', `/jobs/${ITEM.jobId}`);
  });

  it('declara el estado vacío en lugar de mostrar una lista sin filas', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse(200, { items: [], nextCursor: null })),
    );
    renderWithProviders(<JobHistory />);

    expect(await screen.findByText(/Todavía no has procesado/)).toBeInTheDocument();
  });

  it('avisa cuando hay documentos más antiguos que los mostrados', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse(200, { items: [ITEM], nextCursor: 'abc' })),
    );
    renderWithProviders(<JobHistory />);

    expect(await screen.findByText(/documentos más antiguos/)).toBeInTheDocument();
  });

  it('muestra el motivo cuando el servidor rechaza la consulta', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse(401, { code: 'SESSION_EXPIRED' })),
    );
    renderWithProviders(<JobHistory />);

    expect(await screen.findByRole('alert')).toHaveTextContent('sesión');
  });

  it('marca qué documentos entran al análisis, todos por defecto, y lo recuerda', async () => {
    const user = userEvent.setup();
    const fallido = { ...ITEM, jobId: '44444444-4444-4444-8444-444444444444', status: 'FAILED' };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse(200, { items: [ITEM, fallido], nextCursor: null })),
    );
    renderWithProviders(<JobHistory />);

    // Solo se ofrece en el que tiene archivos publicados; el fallido no tiene nada que analizar.
    const check = await screen.findByRole('checkbox');
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(check).toBeChecked();

    await user.click(check);
    expect(check).not.toBeChecked();
    expect(window.localStorage.getItem(`eecc:statements-excluded:${TEST_USER.userId}`)).toContain(
      ITEM.jobId,
    );
    window.localStorage.clear();
  });

  it('un documento con marca de agua lo dice y no se ofrece para el análisis (ADR-0023)', async () => {
    const conMarca = {
      ...ITEM,
      jobId: '55555555-5555-4555-8555-555555555555',
      status: 'SUCCEEDED',
      artifactCount: 2,
      watermarked: true,
    };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse(200, { items: [ITEM, conMarca], nextCursor: null })),
    );
    renderWithProviders(<JobHistory />);

    expect(await screen.findByText('Con marca de agua')).toBeInTheDocument();
    expect(screen.getAllByText('Con marca de agua')).toHaveLength(1);
    // Solo el limpio se puede marcar: el de la marca no tiene CSV que consolidar.
    await screen.findByRole('checkbox');
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
  });

  it('no consulta el historial sin sesión', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderWithProviders(<JobHistory />, { usuario: null });

    await waitFor(() => {
      expect(screen.getByText(/Cargando el historial/)).toBeInTheDocument();
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('JobHistory: periodo y buscador', () => {
  const FALLIDO = {
    ...JOB_LIST.items[0],
    jobId: 'job-2',
    status: 'FAILED',
    extractorId: 'interbank-savings-v1',
  };

  it('dice a qué mes y moneda pertenece cada documento', async () => {
    stubApi({ items: [...JOB_LIST.items, FALLIDO], nextCursor: null });
    renderWithProviders(<JobHistory />);

    expect(await screen.findByText('Setiembre de 2026 · S/ Soles')).toBeInTheDocument();
  });

  it('filtra lo que se ve en pantalla, sin distinguir tildes ni mayúsculas', async () => {
    const user = userEvent.setup();
    stubApi({ items: [...JOB_LIST.items, FALLIDO], nextCursor: null });
    renderWithProviders(<JobHistory />);
    await screen.findByText('Setiembre de 2026 · S/ Soles');
    const search = screen.getByRole('searchbox', { name: 'Buscar en el historial' });

    await user.type(search, 'INTERBANK');
    expect(screen.getByText('Interbank')).toBeInTheDocument();
    expect(screen.queryByText('BCP')).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'setiembre soles');
    expect(screen.getByText('BCP')).toBeInTheDocument();
    expect(screen.queryByText('Interbank')).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'revision');
    expect(screen.getByText(/Ningún documento coincide/)).toBeInTheDocument();
  });
});

describe('aviso del cupo de documentos', () => {
  function mios(cantidad: number): unknown {
    return {
      items: Array.from({ length: cantidad }, (_, indice) => ({
        ...ITEM,
        jobId: `3333333${String(indice)}-3333-4333-8333-333333333333`,
        uploadedByMe: true,
      })),
      nextCursor: null,
    };
  }

  it('dice cuántos quedan mientras hay margen', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, mios(1))));
    renderWithProviders(<JobHistory />);

    // El cupo de la sesión de prueba es 3.
    expect(await screen.findByText(/1 de 3 usados/)).toBeInTheDocument();
  });

  it('advierte que al llegar al cupo se borrará el más antiguo', async () => {
    // Es la advertencia que evita perder un documento sin haber sido avisado.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(200, mios(3))));
    renderWithProviders(<JobHistory />);

    expect(
      await screen.findByText(/al procesar el siguiente se borra el más antiguo/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/elegirás cuál reemplazar/)).not.toBeInTheDocument();
  });

  it('no cuenta los documentos de otras personas: el cupo es por persona', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(200, {
          items: [
            { ...ITEM, jobId: '11111111-1111-4111-8111-111111111111', uploadedByMe: false },
            { ...ITEM, jobId: '22222222-2222-4222-8222-222222222222', uploadedByMe: false },
            { ...ITEM, jobId: '33333333-3333-4333-8333-333333333333', uploadedByMe: true },
          ],
          nextCursor: null,
        }),
      ),
    );
    renderWithProviders(<JobHistory />);

    expect(await screen.findByText(/1 de 3 usados/)).toBeInTheDocument();
  });
});
