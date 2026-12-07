import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { JobPage } from '@/pages/job-page';
import { renderWithProviders } from '@/test/render';

import { JobHistory } from './job-history';

/**
 * El Historial ya no ofrece borrar, vaciar ni elegir qué reemplazar (ADR-0022).
 * La API conserva esas rutas; aquí solo se comprueba que la pantalla no las muestra.
 */

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function item(id: string, nombre: string): Record<string, unknown> {
  return {
    jobId: `3333333${id}-3333-4333-8333-333333333333`,
    statementId: `2222222${id}-2222-4222-8222-222222222222`,
    sourceFileName: nombre,
    status: 'SUCCEEDED',
    createdAt: '2026-10-20T15:30:00.000Z',
    extractorId: 'bbva-account-v1',
    movementCount: 8,
    warningCount: 0,
    artifactCount: 0,
    uploadedByMe: true,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('El Historial no ofrece borrar', () => {
  it('lista los documentos propios sin botones de borrar ni de vaciar', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(200, {
          items: [item('1', 'Junio.pdf'), item('2', 'Julio.pdf')],
          nextCursor: null,
        }),
      ),
    );
    renderWithProviders(<JobHistory />);

    expect(await screen.findByText('Junio.pdf')).toBeInTheDocument();
    expect(screen.getByText('Julio.pdf')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Borrar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Vaciar historial' })).not.toBeInTheDocument();
  });

  it('el resultado de una conversión no ofrece borrar el documento', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(200, {
          jobId: '33333333-3333-4333-8333-333333333333',
          statementId: '44444444-4444-4444-8444-444444444444',
          sourceFileName: 'Agosto.pdf',
          createdAt: '2026-10-20T05:30:00.000Z',
          status: 'SUCCEEDED',
          attemptNumber: 1,
          extractorId: 'bbva-account-v1',
          extractorVersion: '0.5.0',
          rowCount: 3,
          movementCount: 2,
          pageCount: 1,
          warningCodes: [],
          checks: [],
          artifacts: [],
          reused: false,
        }),
      ),
    );
    renderWithProviders(
      <Routes>
        <Route path="/jobs/:jobId" element={<JobPage />} />
      </Routes>,
      { ruta: '/jobs/33333333-3333-4333-8333-333333333333' },
    );

    expect(await screen.findByText('Volver a cargar otro documento')).toBeInTheDocument();
    expect(await screen.findByText(/Agosto\.pdf/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Borrar/ })).not.toBeInTheDocument();
  });
});
