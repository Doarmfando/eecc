import { describe, expect, it } from 'vitest';

import type { JobListItem } from '@/types/job';

import { isConsolidable } from './statement-selection';

function item(overrides: Partial<JobListItem> = {}): JobListItem {
  return {
    jobId: '33333333-3333-4333-8333-333333333333',
    statementId: '22222222-2222-4222-8222-222222222222',
    status: 'SUCCEEDED',
    createdAt: '2026-08-26T15:30:00.000Z',
    extractorId: 'bcp-coordinate-v1',
    movementCount: 8,
    warningCount: 0,
    artifactCount: 5,
    uploadedByMe: true,
    ...overrides,
  };
}

describe('isConsolidable', () => {
  it('entra un documento terminado con archivos publicados', () => {
    expect(isConsolidable(item())).toBe(true);
    expect(isConsolidable(item({ status: 'NEEDS_REVIEW' }))).toBe(true);
    expect(isConsolidable(item({ watermarked: false }))).toBe(true);
  });

  it('no entra uno fallido, en proceso o sin archivos', () => {
    expect(isConsolidable(item({ status: 'FAILED' }))).toBe(false);
    expect(isConsolidable(item({ status: 'PROCESSING' }))).toBe(false);
    expect(isConsolidable(item({ artifactCount: 0 }))).toBe(false);
  });

  it('no entra uno con marca de agua: no publica CSV de donde leer (ADR-0023)', () => {
    expect(isConsolidable(item({ watermarked: true }))).toBe(false);
  });
});
