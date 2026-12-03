-- AlterTable
ALTER TABLE "return_request"
    ADD COLUMN "received_at" TIMESTAMPTZ(6),
    ADD COLUMN "received_by" UUID,
    ADD COLUMN "received_warehouse_id" VARCHAR(100),
    ADD COLUMN "credited_at" TIMESTAMPTZ(6),
    ADD COLUMN "credited_by" UUID;

-- CreateTable
CREATE TABLE "return_request_line" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "return_request_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "line_no" INTEGER NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "unit_price" DECIMAL(18,4) NOT NULL,
    "taxable_value" DECIMAL(18,4) NOT NULL,
    "tax_rate" DECIMAL(5,2) NOT NULL,
    "hsn_code" VARCHAR(16) NOT NULL,
    "description" VARCHAR(300),

    CONSTRAINT "return_request_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_ledger_entry" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "warehouse_id" VARCHAR(100) NOT NULL,
    "batch_id" VARCHAR(64),
    "movement_type" VARCHAR(16) NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "balance_after" DECIMAL(18,4) NOT NULL,
    "reference_type" VARCHAR(32),
    "reference_id" UUID,
    "reason" VARCHAR(64),
    "actor_id" UUID,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_ledger_entry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_note" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "invoice_id" UUID,
    "return_request_id" UUID NOT NULL,
    "credit_note_number" VARCHAR(64) NOT NULL,
    "note_date" TIMESTAMPTZ(6) NOT NULL,
    "fiscal_year" VARCHAR(9) NOT NULL,
    "gst_type" VARCHAR(10) NOT NULL,
    "supplier_state_code" VARCHAR(2) NOT NULL,
    "customer_state_code" VARCHAR(2) NOT NULL,
    "taxable_amount" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "cgst" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "sgst" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "igst" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "total_tax" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "round_off" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "total" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "status" VARCHAR(16) NOT NULL DEFAULT 'ISSUED',
    "reason" VARCHAR(64),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "credit_note_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_note_line" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "credit_note_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "line_no" INTEGER NOT NULL,
    "hsn_code" VARCHAR(16) NOT NULL,
    "tax_rate" DECIMAL(5,2) NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "taxable_value" DECIMAL(18,4) NOT NULL,
    "cgst" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "sgst" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "igst" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "line_total" DECIMAL(18,4) NOT NULL,
    "description" VARCHAR(300),

    CONSTRAINT "credit_note_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credit_note_sequence" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "fiscal_year" VARCHAR(9) NOT NULL,
    "last_number" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "credit_note_sequence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "return_request_line_return_request_id_line_no_key" ON "return_request_line"("return_request_id", "line_no");

-- CreateIndex
CREATE UNIQUE INDEX "return_request_line_return_request_id_product_id_key" ON "return_request_line"("return_request_id", "product_id");

-- CreateIndex
CREATE INDEX "return_request_line_tenant_id_return_request_id_idx" ON "return_request_line"("tenant_id", "return_request_id");

-- CreateIndex
CREATE INDEX "stock_ledger_entry_tenant_id_product_id_occurred_at_idx" ON "stock_ledger_entry"("tenant_id", "product_id", "occurred_at");

-- CreateIndex
CREATE INDEX "stock_ledger_entry_tenant_id_reference_type_reference_id_idx" ON "stock_ledger_entry"("tenant_id", "reference_type", "reference_id");

-- CreateIndex
CREATE UNIQUE INDEX "credit_note_return_request_id_key" ON "credit_note"("return_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "credit_note_tenant_id_credit_note_number_key" ON "credit_note"("tenant_id", "credit_note_number");

-- CreateIndex
CREATE INDEX "credit_note_tenant_id_status_idx" ON "credit_note"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "credit_note_tenant_id_organisation_id_idx" ON "credit_note"("tenant_id", "organisation_id");

-- CreateIndex
CREATE INDEX "credit_note_tenant_id_invoice_id_idx" ON "credit_note"("tenant_id", "invoice_id");

-- CreateIndex
CREATE UNIQUE INDEX "credit_note_line_credit_note_id_line_no_key" ON "credit_note_line"("credit_note_id", "line_no");

-- CreateIndex
CREATE INDEX "credit_note_line_tenant_id_credit_note_id_idx" ON "credit_note_line"("tenant_id", "credit_note_id");

-- CreateIndex
CREATE UNIQUE INDEX "credit_note_sequence_tenant_id_fiscal_year_key" ON "credit_note_sequence"("tenant_id", "fiscal_year");

-- AddForeignKey
ALTER TABLE "return_request_line" ADD CONSTRAINT "return_request_line_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_request_line" ADD CONSTRAINT "return_request_line_return_request_id_fkey" FOREIGN KEY ("return_request_id") REFERENCES "return_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "return_request_line" ADD CONSTRAINT "return_request_line_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_ledger_entry" ADD CONSTRAINT "stock_ledger_entry_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_ledger_entry" ADD CONSTRAINT "stock_ledger_entry_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_note" ADD CONSTRAINT "credit_note_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_note" ADD CONSTRAINT "credit_note_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_note" ADD CONSTRAINT "credit_note_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_note" ADD CONSTRAINT "credit_note_return_request_id_fkey" FOREIGN KEY ("return_request_id") REFERENCES "return_request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_note_line" ADD CONSTRAINT "credit_note_line_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_note_line" ADD CONSTRAINT "credit_note_line_credit_note_id_fkey" FOREIGN KEY ("credit_note_id") REFERENCES "credit_note"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_note_line" ADD CONSTRAINT "credit_note_line_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "credit_note_sequence" ADD CONSTRAINT "credit_note_sequence_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
