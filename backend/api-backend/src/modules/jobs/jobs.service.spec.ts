import { NotFoundException } from '@nestjs/common';
import { JobStatus } from '@prisma/client';

import type { PrismaService } from '../../common/prisma/prisma.service';
import { encodeJobCursor } from './job-cursor';
import { JobsService } from './jobs.service';

const ORGANIZATION_ID = '11111111-1111-4111-8111-111111111111';
const JOB_ID = '33333333-3333-4333-8333-333333333333';
const USER_ID = '44444444-4444-4444-8444-444444444444';

function buildService(job: unknown): { service: JobsService; findFirst: jest.Mock } {
  const findFirst = jest.fn().mockResolvedValue(job);
  const prisma = { job: { findFirst } } as unknown as PrismaService;
  return { service: new JobsService(prisma), findFirst };
}

describe('JobsService', () => {
  it('siempre acota la consulta a la organización y a quien subió el documento', async () => {
    const { service, findFirst } = buildService({
      id: JOB_ID,
      statementId: 'statement-id',
      createdAt: new Date('2026-08-26T15:30:00.000Z'),
      status: JobStatus.NEEDS_REVIEW,
      statement: { sourceFileName: 'Cuenta sintética agosto.pdf' },
      attempts: [
        {
          attemptNumber: 2,
          extractorId: 'bcp-coordinate-v1',
          extractorVersion: '0.1.0',
          rowCount: 10,
          movementCount: 6,
          pageCount: 2,
          checks: [{ code: 'BCP_PAGE_TOTALS', status: 'FAILED' }],
          warnings: [{ code: 'BCP_AMOUNT_UNPARSEABLE' }],
          artifacts: [
            {
              id: 'artifact-id',
              kind: 'RESULT_XLSX',
              byteSize: 2048,
              objectKey: 'worker/o/j/statement.xlsx',
            },
          ],
        },
      ],
    });

    const response = await service.findOne(ORGANIZATION_ID, USER_ID, JOB_ID);

    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: JOB_ID,
          organizationId: ORGANIZATION_ID,
          statement: { uploadedById: USER_ID },
        },
      }),
    );
    expect(response.status).toEqual(JobStatus.NEEDS_REVIEW);
    expect(response.sourceFileName).toBe('Cuenta sintética agosto.pdf');
    expect(response.attemptNumber).toEqual(2);
    expect(response.checks).toEqual([{ code: 'BCP_PAGE_TOTALS', status: 'FAILED' }]);
    expect(response.artifacts).toEqual([
      { id: 'artifact-id', kind: 'RESULT_XLSX', byteSize: 2048, name: 'statement.xlsx' },
    ]);
  });

  it('devuelve 404 para un trabajo ajeno o sin intentos', async () => {
    await expect(
      buildService(null).service.findOne(ORGANIZATION_ID, USER_ID, JOB_ID),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      buildService({
        id: JOB_ID,
        statementId: 'statement-id',
        status: JobStatus.PENDING,
        attempts: [],
      }).service.findOne(ORGANIZATION_ID, USER_ID, JOB_ID),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('JobsService.list', () => {
  function buildList(rows: unknown[]): { service: JobsService; findMany: jest.Mock } {
    const findMany = jest.fn().mockResolvedValue(rows);
    const prisma = { job: { findMany } } as unknown as PrismaService;
    return { service: new JobsService(prisma), findMany };
  }

  function row(index: number, watermarked = false): unknown {
    return {
      id: `3333333${String(index)}-3333-4333-8333-333333333333`,
      statementId: 'statement-id',
      status: 'SUCCEEDED',
      createdAt: new Date(`2026-08-2${String(index)}T10:00:00Z`),
      statement: { uploadedById: USER_ID, sourceFileName: 'Cuenta sintética agosto.pdf' },
      attempts: [
        {
          extractorId: 'bcp-coordinate-v1',
          movementCount: 5,
          watermarked,
          // Tres filas, dos códigos: un aviso ubicado en dos páginas cuenta una vez.
          warnings: [
            { code: 'BCP_BALANCE_MISMATCH' },
            { code: 'BCP_PAGE_INCOMPLETE' },
            { code: 'BCP_PAGE_INCOMPLETE' },
          ],
          _count: { artifacts: 6 },
        },
      ],
    };
  }

  it('devuelve solo los documentos de quien consulta, más reciente primero', async () => {
    const { service, findMany } = buildList([row(1)]);

    const result = await service.list(ORGANIZATION_ID, USER_ID);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: ORGANIZATION_ID, statement: { uploadedById: USER_ID } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 21,
      }),
    );
    expect(result.nextCursor).toBeNull();
    expect(result.items[0]).toMatchObject({
      status: 'SUCCEEDED',
      movementCount: 5,
      warningCount: 2,
      artifactCount: 6,
      uploadedByMe: true,
      sourceFileName: 'Cuenta sintética agosto.pdf',
      watermarked: false,
    });
  });

  it('dice qué documentos salieron con marca de agua (ADR-0023)', async () => {
    const { service } = buildList([row(1, true), row(2)]);

    const result = await service.list(ORGANIZATION_ID, USER_ID);

    expect(result.items.map((item) => item.watermarked)).toEqual([true, false]);
  });

  it('una credencial de servicio ve solo lo subido por credenciales de servicio', async () => {
    const { service, findMany } = buildList([]);

    await service.list(ORGANIZATION_ID, null);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: ORGANIZATION_ID, statement: { uploadedById: null } },
      }),
    );
  });

  it('entrega un cursor solo cuando hay más páginas', async () => {
    const { service } = buildList([row(1), row(2), row(3)]);

    const result = await service.list(ORGANIZATION_ID, USER_ID, { limit: 2 });

    expect(result.items).toHaveLength(2);
    expect(result.nextCursor).not.toBeNull();
  });

  it('acota el límite pedido al máximo del contrato', async () => {
    const { service, findMany } = buildList([]);

    await service.list(ORGANIZATION_ID, USER_ID, { limit: 1000 });

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 101 }));
  });

  it('continúa desde el cursor sin repetir ni saltar filas', async () => {
    const { service, findMany } = buildList([]);
    const cursor = encodeJobCursor({
      createdAt: new Date('2026-08-26T10:00:00Z'),
      id: '33333333-3333-4333-8333-333333333333',
    });

    await service.list(ORGANIZATION_ID, USER_ID, { cursor });

    const where = (findMany.mock.calls[0]?.[0] as { where: { OR: unknown[] } }).where;
    expect(where.OR).toHaveLength(2);
  });

  it('tolera un trabajo sin intentos todavía', async () => {
    const { service } = buildList([
      {
        id: '33333333-3333-4333-8333-333333333333',
        statementId: 'statement-id',
        status: 'PENDING',
        createdAt: new Date('2026-08-26T10:00:00Z'),
        statement: { uploadedById: USER_ID },
        attempts: [],
      },
    ]);

    const result = await service.list(ORGANIZATION_ID, USER_ID);

    expect(result.items[0]).toMatchObject({
      status: 'PENDING',
      extractorId: '',
      movementCount: 0,
      warningCount: 0,
      artifactCount: 0,
      watermarked: false,
    });
  });
});
