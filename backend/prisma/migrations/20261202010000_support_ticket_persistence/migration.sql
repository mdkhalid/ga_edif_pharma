-- CreateTable
CREATE TABLE "support_ticket" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "order_id" UUID,
    "ticket_no" VARCHAR(40) NOT NULL,
    "subject" VARCHAR(200) NOT NULL,
    "category" VARCHAR(40) NOT NULL DEFAULT 'OTHER',
    "priority" VARCHAR(16) NOT NULL DEFAULT 'NORMAL',
    "status" VARCHAR(24) NOT NULL DEFAULT 'OPEN',
    "assignee_id" UUID,
    "raised_by" UUID,
    "description" TEXT,
    "resolved_at" TIMESTAMPTZ(6),
    "closed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "support_ticket_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "support_ticket_tenant_id_ticket_no_key" ON "support_ticket"("tenant_id", "ticket_no");

-- CreateIndex
CREATE INDEX "support_ticket_tenant_id_status_idx" ON "support_ticket"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "support_ticket_tenant_id_organisation_id_idx" ON "support_ticket"("tenant_id", "organisation_id");

-- CreateIndex
CREATE INDEX "support_ticket_tenant_id_assignee_id_idx" ON "support_ticket"("tenant_id", "assignee_id");

-- CreateIndex
CREATE INDEX "support_ticket_tenant_id_created_at_idx" ON "support_ticket"("tenant_id", "created_at");

-- AddForeignKey
ALTER TABLE "support_ticket" ADD CONSTRAINT "support_ticket_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket" ADD CONSTRAINT "support_ticket_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_ticket" ADD CONSTRAINT "support_ticket_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "customer_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
