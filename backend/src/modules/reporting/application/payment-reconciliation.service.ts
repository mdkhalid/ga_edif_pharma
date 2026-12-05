import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import { ActorType, type PaymentReconciliationReport } from '@medichain/shared-types';

import { createRequestContext, requestContext } from '../../../common/context/request-context';
import {
  ExtendedPrismaClient,
  PRISMA_EXTENDED,
  PRISMA_READ,
} from '../../../database/prisma.service';
import { UnitOfWork } from '../../../database/unit-of-work';
import { AuditService } from '../../audit';
import type { SummaryReportQuery } from '../api/dto/report.dto';
import {
  buildPaymentReconciliation,
  reconciliationToCsv,
} from '../domain/payment-reconciliation';

/**
 * Nightly payment reconciliation (Phase 3, criterion 7).
 *
 * ## Why it is derived, not stored
 *
 * There is no reconciliation table. Both sides are summed from the ledger and
 * the invoice register each time, so a stored result could not disagree with
 * them — because there is nothing to disagree. The report says what is not
 * explained; it never posts money or changes an exposure.
 *
 * ## Why the loop is under an advisory lock
 *
 * Two pods with the same timer would otherwise run the same nightly pass twice
 * and write two audit rows for one night. `withAdvisoryLock` serialises the
 * whole pass and is released on commit or error, including a crash mid-run.
 *
 * The window on the HTTP report selects payments and invoices by their own
 * creation date (not by the instant money moved), so a capture that arrives a
 * day after the order is still compared with its invoice.
 */
@Injectable()
export class PaymentReconciliationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PaymentReconciliationService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    /** Read-routed (replica when configured) — used for report queries only. */
    @Inject(PRISMA_READ) private readonly prisma: ExtendedPrismaClient,
    /** Primary — used for advisory lock / audit writes in the nightly pass. */
    @Inject(PRISMA_EXTENDED) private readonly primary: ExtendedPrismaClient,
    private readonly uow: UnitOfWork,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test') return;
    const intervalMs = Number(process.env['RECONCILIATION_INTERVAL_MS'] ?? 86_400_000);
    this.timer = setInterval(() => {
      void this.runNightly().catch((error: unknown) =>
        this.logger.error(
          `Nightly reconciliation failed: ${error instanceof Error ? error.message : String(error)}`,
        ),
      );
    }, intervalMs);
  }

  onModuleDestroy(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  async build(tenantId: string, query: SummaryReportQuery): Promise<PaymentReconciliationReport> {
    const from = query.from ?? null;
    const to = query.to ?? null;
    const window = {
      ...(from === null ? {} : { gte: new Date(from) }),
      ...(to === null ? {} : { lte: new Date(to) }),
    };

    const [payments, invoices, creditNotes] = await Promise.all([
      this.prisma.payment.findMany({
        where: { tenantId, ...(Object.keys(window).length === 0 ? {} : { createdAt: window }) },
        select: {
          orderId: true,
          events: {
            select: { type: true, amount: true, createdAt: true },
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          },
        },
      }),
      this.prisma.invoice.findMany({
        where: {
          tenantId,
          status: 'ISSUED',
          ...(Object.keys(window).length === 0 ? {} : { invoiceDate: window }),
        },
        select: { id: true, orderId: true, invoiceNumber: true, total: true },
        orderBy: [{ invoiceDate: 'asc' }, { invoiceNumber: 'asc' }],
      }),
      // Credit notes are read for all issued notes of the tenant and netted
      // only against invoices selected above. A note dated outside the window
      // still belongs to an invoice inside it, so filtering the note by date
      // would create a false difference.
      this.prisma.creditNote.findMany({
        where: { tenantId, status: 'ISSUED' },
        select: { invoiceId: true, total: true },
      }),
    ]);

    return buildPaymentReconciliation({ from, to }, payments, invoices, creditNotes);
  }

  async csv(tenantId: string, query: SummaryReportQuery): Promise<string> {
    return reconciliationToCsv(await this.build(tenantId, query));
  }

  /**
   * One pass over every tenant, serialised so two schedulers cannot double-run
   * it. Returns counts for the caller's log; the audit rows are the durable
   * record that a night happened.
   */
  async runNightly(): Promise<{ tenants: number; differences: number }> {
    return this.uow.withAdvisoryLock('payment-reconciliation-nightly', async (tx) => {
      const tenants = await requestContext.runUnscoped(
        () => this.primary.tenant.findMany({ select: { id: true }, orderBy: { id: 'asc' } }),
        'payment-reconciliation-tenants',
      );

      let differences = 0;
      for (const tenant of tenants) {
        // Each tenant's reads run in their own scope: the extension injects
        // that tenant into every query, including the ones the service does
        // not filter explicitly.
        const context = createRequestContext({
          requestId: `recon_${tenant.id.slice(0, 8)}`,
          correlationId: `payment-reconciliation:${tenant.id.slice(0, 8)}`,
        });
        context.tenantId = tenant.id;
        const report = await requestContext.run(context, async () => {
          const built = await this.build(tenant.id, {});
          // The audit row belongs to the same tenant pass as its figures, so
          // it is written inside that context — a raw tx write outside one
          // would hit the tenant-scoping extension with no tenant to inject.
          await this.audit.recordInTransaction(tx, {
            tenantId: tenant.id,
            actorType: ActorType.SYSTEM,
            actorId: null,
            action: 'payment.reconciliation.run',
            entity: 'PaymentReconciliation',
            metadata: {
              orderCount: built.summary.orderCount,
              differenceCount: built.summary.differenceCount,
              balanced: built.summary.balanced,
            },
          });
          return built;
        });

        differences += report.summary.differenceCount;
      }

      return { tenants: tenants.length, differences };
    });
  }
}
