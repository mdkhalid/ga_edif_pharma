-- AlterTable
ALTER TABLE "invoice" ADD COLUMN "shipment_id" UUID;

-- CreateIndex
CREATE INDEX "invoice_tenant_id_shipment_id_idx" ON "invoice"("tenant_id", "shipment_id");

-- AddForeignKey
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
