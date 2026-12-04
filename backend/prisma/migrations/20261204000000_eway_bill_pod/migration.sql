-- E-way bill and proof of delivery (Phase 3, criterion 1).
--
-- Columns on `shipment`, not new tables: both documents belong to one
-- consignment and are idempotent, so one row each is the whole model.
ALTER TABLE "shipment" ADD COLUMN "ewb_number" VARCHAR(15),
  ADD COLUMN "ewb_generated_at" TIMESTAMPTZ(6),
  ADD COLUMN "ewb_valid_until" TIMESTAMPTZ(6),
  ADD COLUMN "pod_received_by" VARCHAR(200),
  ADD COLUMN "pod_signed_at" TIMESTAMPTZ(6),
  ADD COLUMN "pod_notes" TEXT;
