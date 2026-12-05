-- Phase 4 — Scale: range-partition stock_ledger_entry by occurred_at month.
--
-- Postgres requires every unique/primary key to contain the partition key. The
-- original PK on (id) therefore becomes (id, occurred_at). A standalone
-- UNIQUE (id) is NOT possible on a partitioned table — the partition key must be
-- in every unique constraint — so id's global uniqueness rests on UUID
-- generation rather than a constraint. Nothing in the application looks a
-- ledger row up by id alone; tenant/product/time queries use the indexes below.
--
-- There is no `ALTER TABLE ... PARTITION BY`, so the table is rebuilt: rename the
-- old one, create a partitioned table, copy rows, drop the old table, then add
-- the constraints and indexes. Everything is one migration transaction, so a
-- failure at any step leaves the original table intact.
--
-- A DEFAULT partition catches dates outside the pre-created window rather than
-- rejecting a write. It is a safety net, not a target: see
-- medichain_ensure_monthly_partition() at the end for ongoing maintenance.

ALTER TABLE "stock_ledger_entry" RENAME TO "stock_ledger_entry_unpartitioned";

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
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
) PARTITION BY RANGE ("occurred_at");

-- Six months back and six months forward from deploy time. Bounds are explicit
-- UTC instants: a bare date literal would be interpreted in the session's
-- TimeZone, which can move a boundary by a day between hosts.
DO $$
DECLARE
    month_start date;
BEGIN
    FOR month_start IN
        SELECT generate_series(
            date_trunc('month', now() AT TIME ZONE 'UTC' - interval '6 months')::date,
            date_trunc('month', now() AT TIME ZONE 'UTC' + interval '6 months')::date,
            interval '1 month'
        )::date
    LOOP
        EXECUTE format(
            'CREATE TABLE IF NOT EXISTS %I PARTITION OF %I FOR VALUES FROM (%L) TO (%L)',
            'stock_ledger_entry_' || to_char(month_start, 'YYYY_MM'),
            'stock_ledger_entry',
            to_char(month_start, 'YYYY-MM-DD') || ' 00:00:00+00',
            to_char((month_start + interval '1 month')::date, 'YYYY-MM-DD') || ' 00:00:00+00'
        );
    END LOOP;
END $$;

CREATE TABLE "stock_ledger_entry_default" PARTITION OF "stock_ledger_entry" DEFAULT;

INSERT INTO "stock_ledger_entry" (
    "id", "tenant_id", "product_id", "warehouse_id", "batch_id",
    "movement_type", "quantity", "balance_after", "reference_type",
    "reference_id", "reason", "actor_id", "occurred_at"
)
SELECT
    "id", "tenant_id", "product_id", "warehouse_id", "batch_id",
    "movement_type", "quantity", "balance_after", "reference_type",
    "reference_id", "reason", "actor_id", "occurred_at"
FROM "stock_ledger_entry_unpartitioned";

DROP TABLE "stock_ledger_entry_unpartitioned";

-- Added after the copy and after the old table is gone: the old PK/index/FK
-- names are released only by the DROP above.
ALTER TABLE "stock_ledger_entry"
    ADD CONSTRAINT "stock_ledger_entry_pkey" PRIMARY KEY ("id", "occurred_at");

CREATE INDEX "stock_ledger_entry_tenant_id_product_id_occurred_at_idx"
    ON "stock_ledger_entry"("tenant_id", "product_id", "occurred_at");
CREATE INDEX "stock_ledger_entry_tenant_id_reference_type_reference_id_idx"
    ON "stock_ledger_entry"("tenant_id", "reference_type", "reference_id");

ALTER TABLE "stock_ledger_entry"
    ADD CONSTRAINT "stock_ledger_entry_tenant_id_fkey" FOREIGN KEY ("tenant_id")
    REFERENCES "tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "stock_ledger_entry"
    ADD CONSTRAINT "stock_ledger_entry_product_id_fkey" FOREIGN KEY ("product_id")
    REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Reusable by a scheduler: call with the first of the month to create ahead of
-- writes. A partition cannot be created over rows already sitting in DEFAULT,
-- so this must run before the month begins (the deploy window above buys that
-- lead time). Whitelisting the table prevents dynamic SQL from being pointed at
-- an arbitrary relation by a caller.
CREATE OR REPLACE FUNCTION medichain_ensure_monthly_partition(p_table text, p_month date)
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
    partition_name text;
BEGIN
    IF p_table NOT IN ('stock_ledger_entry', 'audit_log') THEN
        RAISE EXCEPTION 'Unsupported partition table: %', p_table;
    END IF;
    IF p_month <> date_trunc('month', p_month)::date THEN
        RAISE EXCEPTION 'p_month must be the first day of a month: %', p_month;
    END IF;

    partition_name := format('%s_%s', p_table, to_char(p_month, 'YYYY_MM'));
    EXECUTE format(
        'CREATE TABLE IF NOT EXISTS %I PARTITION OF %I FOR VALUES FROM (%L) TO (%L)',
        partition_name,
        p_table,
        to_char(p_month, 'YYYY-MM-DD') || ' 00:00:00+00',
        to_char((p_month + interval '1 month')::date, 'YYYY-MM-DD') || ' 00:00:00+00'
    );
    RETURN partition_name;
END;
$$;
