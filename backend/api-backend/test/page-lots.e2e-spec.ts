import { randomBytes, randomUUID } from 'node:crypto';

import { PrismaClient } from '@prisma/client';
import type { ConfigService } from '@nestjs/config';

import type { PrismaService } from '../src/common/prisma/prisma.service';
import type { AppConfig } from '../src/config/app-config';
import { CommercialService } from '../src/modules/commercial/commercial.service';
import { StatementRetentionService } from '../src/modules/statements/statement-retention.service';
import { StatementUsageService } from '../src/modules/statements/statement-usage.service';
import type { ObjectStorageService } from '../src/modules/storage/object-storage.service';
import type { WorkerClientService } from '../src/modules/worker-client/worker-client.service';

/**
 * Saldo de páginas en lotes contra PostgreSQL real (ADR-0019): FEFO, el lock de
 * aviso con subidas simultáneas, las restricciones de la base y el borrado.
 *
 * Se ejecuta solo con una base disponible y `RUN_DB_TESTS=1`:
 *   RUN_DB_TESTS=1 DATABASE_URL=postgresql://... npx jest test/page-lots.e2e-spec.ts
 *
 * Necesita el catálogo de las migraciones (planes y productos). Crea su propia
 * organización con prefijo reconocible y la borra al terminar.
 */
const ENABLED = process.env.RUN_DB_TESTS === '1';
const describeDatabase = ENABLED ? describe : describe.skip;

const PREFIJO = 'prueba-lotes';
const VIGENCIA_LEJANA = new Date('2099-12-31T00:00:00Z');

describeDatabase('Lotes de páginas (base real)', () => {
  let prisma: PrismaClient;
  let usage: StatementUsageService;
  let retention: StatementRetentionService;
  let organizationId: string;
  let adminId: string;

  async function persona(planCode: string, extra: Record<string, unknown> = {}): Promise<string> {
    const user = await prisma.user.create({
      data: {
        emailNormalized: `${PREFIJO}-${planCode.toLowerCase()}-${String(Date.now())}-${String(Math.random()).slice(2)}@eecc.local`,
        displayName: `${PREFIJO} ${planCode}`,
        status: 'ACTIVE',
      },
    });
    await prisma.organizationMembership.create({
      data: {
        organizationId,
        userId: user.id,
        roleCode: 'MEMBER',
        planCode,
        planExpiresOn: VIGENCIA_LEJANA,
        ...extra,
      },
    });
    return user.id;
  }

  async function codigoDe(promesa: Promise<unknown>): Promise<string | undefined> {
    try {
      await promesa;
      return undefined;
    } catch (error) {
      return (error as { response?: { code?: string } }).response?.code;
    }
  }

  /**
   * Un documento convertido como lo registra `StatementsService`: reserva antes de
   * llamar al worker y, en una transacción, el intento, su consumo y la reserva
   * resuelta. Devuelve el documento y su intento.
   */
  async function documentoConvertido(
    userId: string,
    paginas: number,
  ): Promise<{ statementId: string; jobAttemptId: string }> {
    const reserva = await usage.reserveMonthlyQuota(organizationId, userId, paginas);
    const reservationId = reserva.reservationId as string;
    return prisma.$transaction(async (tx) => {
      const statement = await tx.statement.create({
        data: {
          organizationId,
          uploadedById: userId,
          contentFingerprint: randomBytes(32).toString('hex'),
          byteSize: 1024,
          status: 'PROCESSED',
        },
      });
      const job = await tx.job.create({
        data: {
          organizationId,
          statementId: statement.id,
          idempotencyKey: randomUUID(),
          profileVersion: 'prueba',
          status: 'SUCCEEDED',
          attemptCount: 1,
        },
      });
      const intento = await tx.jobAttempt.create({
        data: {
          organizationId,
          jobId: job.id,
          attemptNumber: 1,
          status: 'SUCCEEDED',
          pageCount: paginas,
          finishedAt: new Date(),
        },
      });
      await tx.pageConsumptionEntry.create({
        data: {
          organizationId,
          userId,
          jobAttemptId: intento.id,
          statementId: statement.id,
          pageCount: paginas,
          occurredAt: intento.finishedAt ?? new Date(),
          countedStatus: 'SUCCEEDED',
          reservationId,
        },
      });
      await usage.settleReservation(tx, reservationId, paginas);
      return { statementId: statement.id, jobAttemptId: intento.id };
    });
  }

  async function disponibles(userId: string): Promise<number | null> {
    return (await usage.balance(organizationId, userId)).pagesAvailable;
  }

  beforeAll(async () => {
    prisma = new PrismaClient();
    await prisma.$connect();
    const db = prisma as unknown as PrismaService;
    const config = {
      get: (clave: string): unknown =>
        ({
          WORKER_TIMEOUT_MS: 120_000,
          BUSINESS_TIMEZONE: 'America/Lima',
          RETAINED_STATEMENTS_PER_USER: 3,
          FREE_WATERMARK_MAX_PAGES: 5,
        })[clave],
    } as unknown as ConfigService<AppConfig, true>;
    usage = new StatementUsageService(db, config, new CommercialService(db));
    // Los documentos de estas pruebas no tienen archivos: el almacenamiento y el
    // worker no se llegan a usar, pero el borrado pasa por el mismo camino real.
    retention = new StatementRetentionService(
      db,
      { remove: jest.fn() } as unknown as ObjectStorageService,
      { discardJob: jest.fn() } as unknown as WorkerClientService,
      config,
    );
    const org = await prisma.organization.create({ data: { displayName: PREFIJO } });
    organizationId = org.id;
    adminId = await persona('ATLAS', { roleCode: 'ADMIN', planExpiresOn: null });
  });

  afterAll(async () => {
    if (organizationId) {
      // Borrar la organización arrastra lotes, reservas y asignaciones en una sola
      // sentencia: es justo lo que la clave `NO ACTION` de las asignaciones permite.
      await prisma.organization.delete({ where: { id: organizationId } });
    }
    await prisma.user.deleteMany({ where: { emailNormalized: { startsWith: `${PREFIJO}-` } } });
    await prisma.$disconnect();
  });

  it('gasta primero el periodo y después la compra, y confirma solo lo consumido', async () => {
    const userId = await persona('PERSONAL');
    await usage.registerPurchase({
      organizationId,
      userId,
      actorUserId: adminId,
      productCode: 'RECARGA',
      pages: 40,
      paymentReference: 'YAPE-1',
    });

    const reserva = await usage.reserveMonthlyQuota(organizationId, userId, 1000);
    expect(reserva.maxPages).toBe(90);
    await prisma.$transaction((tx) =>
      usage.settleReservation(tx, reserva.reservationId as string, 60),
    );

    const saldo = await usage.balance(organizationId, userId);
    expect(saldo.lots.map((lote) => [lote.source, lote.consumed, lote.available])).toEqual([
      ['MEMBERSHIP_PERIOD', 50, 0],
      ['PURCHASE', 10, 30],
    ]);
    expect(saldo.pagesAvailable).toBe(30);
  });

  it('subidas simultáneas nunca apartan más de lo disponible', async () => {
    const userId = await persona('PERSONAL');

    const resultados = await Promise.allSettled(
      Array.from({ length: 8 }, () => usage.reserveMonthlyQuota(organizationId, userId, 10)),
    );

    const apartado = resultados
      .filter(
        (
          r,
        ): r is PromiseFulfilledResult<{
          maxPages: number | undefined;
          reservationId: string | null;
        }> => r.status === 'fulfilled',
      )
      .reduce((total, r) => total + (r.value.maxPages ?? 0), 0);
    expect(apartado).toBe(50);
    const rechazos = resultados.filter((r) => r.status === 'rejected');
    expect(rechazos.length).toBe(3);
    for (const rechazo of rechazos) {
      expect((rechazo as PromiseRejectedResult).reason).toMatchObject({
        response: { code: 'UPLOAD_IN_PROGRESS' },
      });
    }
    const lotes = await prisma.pageLot.count({ where: { organizationId, userId } });
    expect(lotes).toBe(1);
  });

  it('la prueba gratuita da 3 páginas en total, una sola vez; después, solo con marca (ADR-0023)', async () => {
    const userId = await persona('GRATUITO');

    const primera = await usage.reserveMonthlyQuota(organizationId, userId, 1000);
    expect(primera).toMatchObject({ maxPages: 5, watermarkAbovePages: 3 });
    await prisma.$transaction((tx) =>
      usage.settleReservation(tx, primera.reservationId as string, 3),
    );

    // Gastadas sus 3 páginas ya no se rechaza: convierte con marca sin apartar nada.
    await expect(usage.reserveMonthlyQuota(organizationId, userId, 1000)).resolves.toEqual({
      maxPages: 5,
      reservationId: null,
      watermarkAbovePages: 0,
    });
    const lotes = await prisma.pageLot.findMany({ where: { organizationId, userId } });
    expect(lotes).toHaveLength(1);
    const membresia = await prisma.organizationMembership.findUniqueOrThrow({
      where: { organizationId_userId: { organizationId, userId } },
    });
    expect(membresia.trialUsedAt).not.toBeNull();
  });

  it('con la membresía vencida solo convierte con lo comprado', async () => {
    const userId = await persona('PERSONAL', { planExpiresOn: new Date('2020-01-01T00:00:00Z') });
    expect(await codigoDe(usage.reserveMonthlyQuota(organizationId, userId, 1000))).toBe(
      'MEMBERSHIP_EXPIRED',
    );

    await usage.registerPurchase({
      organizationId,
      userId,
      actorUserId: adminId,
      productCode: 'PROFESIONAL_500',
    });
    await expect(usage.hasPurchasedBalance(organizationId, userId)).resolves.toBe(true);
    await expect(usage.reserveMonthlyQuota(organizationId, userId, 1000)).resolves.toMatchObject({
      maxPages: 500,
    });
  });

  it('la base rechaza un lote o una asignación que rompen las reglas', async () => {
    const userId = await persona('PERSONAL');

    await expect(
      prisma.pageLot.create({
        data: {
          organizationId,
          userId,
          source: 'PURCHASE',
          productCode: 'RECARGA',
          quantity: 5,
          startsAt: new Date(),
          expiresAt: new Date(Date.now() + 86_400_000),
        },
      }),
    ).rejects.toThrow(/page_lots_source_shape/);

    const reserva = await usage.reserveMonthlyQuota(organizationId, userId, 10);
    await expect(
      prisma.pageLotAllocation.updateMany({
        where: { reservationId: reserva.reservationId as string },
        data: { consumedPages: 11 },
      }),
    ).rejects.toThrow(/page_lot_allocations_consumed_range/);
  });

  it('pagina el historial comercial propio y conserva los consumos sin documento', async () => {
    const userId = await persona('GRATUITO');
    const otraPersona = await persona('GRATUITO');
    const fecha = new Date('2026-01-05T12:00:00Z');
    await prisma.pageConsumptionEntry.createMany({
      data: [
        ...Array.from({ length: 21 }, () => ({
          organizationId,
          userId,
          pageCount: 1,
          occurredAt: fecha,
          countedStatus: 'SUCCEEDED' as const,
        })),
        {
          organizationId,
          userId: otraPersona,
          pageCount: 12,
          occurredAt: fecha,
          countedStatus: 'NEEDS_REVIEW',
        },
      ],
    });
    const primera = await usage.consumptionHistory(organizationId, userId);
    expect(primera.items).toHaveLength(20);
    expect(primera.nextCursor).toBeTruthy();
    const segunda = await usage.consumptionHistory(
      organizationId,
      userId,
      primera.nextCursor ?? undefined,
    );
    expect(segunda.items).toHaveLength(1);
    expect(segunda.nextCursor).toBeNull();
    const total = [...primera.items, ...segunda.items];
    expect(new Set(total.map((item) => item.id)).size).toBe(21);
    expect(total.every((item) => item.kind === 'consumption' && item.pages === 1)).toBe(true);
    await expect(
      usage.consumptionHistory(organizationId, otraPersona, primera.nextCursor ?? undefined),
    ).resolves.toEqual({ items: [], nextCursor: null });

    const compra = await usage.registerPurchase({
      organizationId,
      userId,
      actorUserId: adminId,
      productCode: 'RECARGA',
      pages: 23,
      paymentReference: 'YAPE-HISTORIA',
      note: 'Nota interna de prueba',
    });
    await prisma.pageLot.update({
      where: { id: compra.id ?? '' },
      data: { startsAt: fecha, expiresAt: new Date('2026-02-01T05:00:00Z') },
    });
    const compras = await usage.purchaseHistory(organizationId, userId);
    expect(compras.items).toEqual([
      {
        kind: 'purchase',
        id: compra.id,
        pages: 23,
        productName: 'ATLAS Recargas',
        priceCents: 345,
        currency: 'PEN',
        occurredAt: compra.createdAt?.toISOString(),
        expiresOn: '2026-01-31',
      },
    ]);
    await expect(usage.purchaseHistory(organizationId, otraPersona)).resolves.toEqual({
      items: [],
      nextCursor: null,
    });
  });

  it('borrar, reemplazar o vaciar el historial nunca devuelve páginas (escenarios 10 a 13)', async () => {
    const userId = await persona('PERSONAL');
    const a = await documentoConvertido(userId, 10);
    const b = await documentoConvertido(userId, 8);
    const c = await documentoConvertido(userId, 5);
    expect(await disponibles(userId)).toBe(27);

    // 10. Borrar un documento desde el historial.
    await expect(retention.removeOwn(organizationId, userId, a.statementId)).resolves.toHaveLength(
      1,
    );
    expect(await disponibles(userId)).toBe(27);

    // 11. Reemplazo manual: con el cupo de 3 lleno, la persona elige cuál sale.
    const d = await documentoConvertido(userId, 4);
    const e = await documentoConvertido(userId, 3);
    expect(await disponibles(userId)).toBe(20);
    const manual = await retention.enforceForUploader(organizationId, userId, {
      keepStatementId: e.statementId,
      preferredStatementId: c.statementId,
    });
    expect(manual.map((borrado) => borrado.statementId)).toEqual([c.statementId]);
    expect(await disponibles(userId)).toBe(20);

    // 12. Reemplazo automático: sin elección, sale el más antiguo.
    const f = await documentoConvertido(userId, 2);
    expect(await disponibles(userId)).toBe(18);
    const automatico = await retention.enforceForUploader(organizationId, userId, {
      keepStatementId: f.statementId,
    });
    expect(automatico.map((borrado) => borrado.statementId)).toEqual([b.statementId]);
    expect(await disponibles(userId)).toBe(18);

    // 13. Vaciar el historial completo.
    const vaciado = await retention.removeOwn(organizationId, userId);
    expect(vaciado.map((borrado) => borrado.statementId)).toEqual([
      d.statementId,
      e.statementId,
      f.statementId,
    ]);
    await expect(
      prisma.statement.count({ where: { organizationId, uploadedById: userId } }),
    ).resolves.toBe(0);
    expect(await disponibles(userId)).toBe(18);

    // El consumo sobrevive a sus documentos, sin vínculo a ellos, y una subida
    // nueva solo puede apartar lo que de verdad queda.
    const consumos = await prisma.pageConsumptionEntry.findMany({
      where: { organizationId, userId },
    });
    expect(consumos).toHaveLength(6);
    expect(consumos.reduce((total, consumo) => total + consumo.pageCount, 0)).toBe(32);
    expect(consumos.every((consumo) => consumo.statementId === null)).toBe(true);
    expect(consumos.every((consumo) => consumo.jobAttemptId === null)).toBe(true);
    const otra = await usage.reserveMonthlyQuota(organizationId, userId, 1000);
    expect(otra.maxPages).toBe(18);
    await usage.releaseReservation(otra.reservationId as string);
  });

  it('la base no deja contar dos veces el mismo intento (escenario 17)', async () => {
    const userId = await persona('PERSONAL');
    const documento = await documentoConvertido(userId, 7);

    await expect(
      prisma.pageConsumptionEntry.create({
        data: {
          organizationId,
          userId,
          jobAttemptId: documento.jobAttemptId,
          statementId: documento.statementId,
          pageCount: 7,
          occurredAt: new Date(),
          countedStatus: 'SUCCEEDED',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    expect(await disponibles(userId)).toBe(43);
  });

  it('Profesional se compra sin suscripción, junto a una recarga, y vence aparte (escenarios 6, 7, 20 y 25)', async () => {
    const userId = await persona('GRATUITO');

    // 7. Dos productos distintos registrados a la vez.
    const [paquete, recarga] = await Promise.all([
      usage.registerPurchase({
        organizationId,
        userId,
        actorUserId: adminId,
        productCode: 'PROFESIONAL_500',
        paymentReference: 'YAPE-PRO-500',
      }),
      usage.registerPurchase({
        organizationId,
        userId,
        actorUserId: adminId,
        productCode: 'RECARGA',
        pages: 20,
        paymentReference: 'YAPE-REC-20',
      }),
    ]);
    expect([paquete.quantity, paquete.pricePaidCents]).toEqual([500, 2990]);
    expect([recarga.quantity, recarga.pricePaidCents]).toEqual([20, 300]);

    // 25. Comprar no cambia la membresía ni habilita sus vistas.
    const membresia = await prisma.organizationMembership.findUniqueOrThrow({
      where: { organizationId_userId: { organizationId, userId } },
    });
    expect(membresia.planCode).toBe('GRATUITO');
    expect(await disponibles(userId)).toBe(3 + 500 + 20);

    // El paquete vence antes que la recarga: se gasta primero (FEFO).
    await prisma.pageLot.update({
      where: { id: paquete.id ?? '' },
      data: { expiresAt: new Date(Date.now() + 2 * 86_400_000) },
    });
    const reserva = await usage.reserveMonthlyQuota(organizationId, userId, 1000);
    await prisma.$transaction((tx) =>
      usage.settleReservation(tx, reserva.reservationId as string, 30),
    );
    const saldo = await usage.balance(organizationId, userId);
    expect(saldo.lots.map((lote) => [lote.productCode, lote.consumed, lote.available])).toEqual([
      ['PROFESIONAL_500', 30, 470],
      ['RECARGA', 0, 20],
      [null, 0, 3],
    ]);

    // 20. Vencido el paquete, sus 470 páginas dejan de contar; lo demás sigue.
    await prisma.pageLot.update({
      where: { id: paquete.id ?? '' },
      data: {
        startsAt: new Date('2026-01-01T05:00:00Z'),
        expiresAt: new Date('2026-04-01T05:00:00Z'),
      },
    });
    const vencido = await usage.balance(organizationId, userId);
    expect(vencido.lots.map((lote) => lote.productCode)).toEqual(['RECARGA', null]);
    expect(vencido.pagesAvailable).toBe(23);
    const otra = await usage.reserveMonthlyQuota(organizationId, userId, 1000);
    expect(otra.maxPages).toBe(23);
    await usage.releaseReservation(otra.reservationId as string);
  });

  it('borrar a la persona conserva sus lotes, sin dueño', async () => {
    const userId = await persona('GRATUITO');
    await usage.reserveMonthlyQuota(organizationId, userId, 1000);

    await prisma.user.delete({ where: { id: userId } });

    const huerfanos = await prisma.pageLot.count({
      where: { organizationId, userId: null, source: 'TRIAL' },
    });
    expect(huerfanos).toBeGreaterThanOrEqual(1);
  });
});
