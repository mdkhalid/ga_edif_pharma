-- CreateTable
CREATE TABLE "shipment" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "order_id" UUID,
    "shipment_no" VARCHAR(40) NOT NULL,
    "transporter_name" VARCHAR(200),
    "tracking_number" VARCHAR(120),
    "status" VARCHAR(32) NOT NULL DEFAULT 'CREATED',
    "failure_reason" VARCHAR(500),
    "expected_delivery_at" TIMESTAMPTZ(6),
    "dispatched_at" TIMESTAMPTZ(6),
    "delivered_at" TIMESTAMPTZ(6),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "shipment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shipment_tenant_id_shipment_no_key" ON "shipment"("tenant_id", "shipment_no");

-- CreateIndex
CREATE INDEX "shipment_tenant_id_status_idx" ON "shipment"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "shipment_tenant_id_organisation_id_idx" ON "shipment"("tenant_id", "organisation_id");

-- CreateIndex
CREATE INDEX "shipment_tenant_id_created_at_idx" ON "shipment"("tenant_id", "created_at");

-- AddForeignKey
ALTER TABLE "shipment" ADD CONSTRAINT "shipment_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment" ADD CONSTRAINT "shipment_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment" ADD CONSTRAINT "shipment_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "customer_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
