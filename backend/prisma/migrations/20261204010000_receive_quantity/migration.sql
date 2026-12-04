-- Receive quantity for partial return inspection (Phase 3, criterion 7).
--
-- Allows recording how many units of each product were actually received/
-- inspected, which can be fewer than the requested return quantity.
ALTER TABLE "return_request_line" ADD COLUMN "receive_quantity" DECIMAL(18,4) NOT NULL DEFAULT 0;
