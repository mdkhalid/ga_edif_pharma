-- AlterTable
ALTER TABLE "shipment" ADD COLUMN "warehouse_id" VARCHAR(100);

-- CreateTable
CREATE TABLE "shipment_line" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "shipment_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "line_no" INTEGER NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,

    CONSTRAINT "shipment_line_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "shipment_line_shipment_id_line_no_key" ON "shipment_line"("shipment_id", "line_no");

-- CreateIndex
CREATE UNIQUE INDEX "shipment_line_shipment_id_product_id_key" ON "shipment_line"("shipment_id", "product_id");

-- CreateIndex
CREATE INDEX "shipment_line_tenant_id_shipment_id_idx" ON "shipment_line"("tenant_id", "shipment_id");

-- AddForeignKey
ALTER TABLE "shipment_line" ADD CONSTRAINT "shipment_line_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_line" ADD CONSTRAINT "shipment_line_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_line" ADD CONSTRAINT "shipment_line_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
