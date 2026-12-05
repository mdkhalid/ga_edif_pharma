-- Phase 4 — Scale: range-partition audit_log by created_at month.
--
-- Same rebuild shape as the stock ledger migration: a partitioned table cannot
-- be created by altering the old one, so rows are copied into a new table inside
-- this migration transaction. The append-only guards are recreated on the new
-- table — partitioning must not quietly turn an evidence table into an editable
-- one. See the long rationale for those guards in 20260911000000_init_tenancy_iam.
--
-- The partition key must be part of the PK, so (id) becomes (id, created_at).
-- A standalone UNIQUE (id) is impossible on a partitioned table; id uniqueness
-- rests on UUID generation. No application code looks an audit row up by id.

ALTER TABLE "audit_log" RENAME TO "audit_log_unpartitioned";

CREATE TABLE "audit_log" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "action" VARCHAR(120) NOT NULL,
    "entity" VARCHAR(80),
    "entity_id" UUID,
    "actor_type" "ActorType" NOT NULL,
    "actor_id" UUID,
    "actor_email" VARCHAR(320),
    "actor_role" VARCHAR(64),
    "outcome" "AuditOutcome" NOT NULL DEFAULT 'SUCCESS',
    "correlation_id" VARCHAR(64),
    "request_id" VARCHAR(64),
    "ip_address" VARCHAR(45),
    "user_agent" VARCHAR(500),
    "changes" JSONB,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
) PARTITION BY RANGE ("created_at");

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
            'audit_log_' || to_char(month_start, 'YYYY_MM'),
            'audit_log',
            to_char(month_start, 'YYYY-MM-DD') || ' 00:00:00+00',
            to_char((month_start + interval '1 month')::date, 'YYYY-MM-DD') || ' 00:00:00+00'
        );
    END LOOP;
END $$;

CREATE TABLE "audit_log_default" PARTITION OF "audit_log" DEFAULT;

INSERT INTO "audit_log" (
    "id", "tenant_id", "action", "entity", "entity_id", "actor_type",
    "actor_id", "actor_email", "actor_role", "outcome", "correlation_id",
    "request_id", "ip_address", "user_agent", "changes", "metadata", "created_at"
)
SELECT
    "id", "tenant_id", "action", "entity", "entity_id", "actor_type",
    "actor_id", "actor_email", "actor_role", "outcome", "correlation_id",
    "request_id", "ip_address", "user_agent", "changes", "metadata", "created_at"
FROM "audit_log_unpartitioned";

DROP TABLE "audit_log_unpartitioned";

-- Append-only guards first: between the DROP and these statements the new table
-- has no protection, but the whole migration is one transaction and no request
-- can observe the intermediate state.
CREATE TRIGGER "audit_log_no_row_mutation"
    BEFORE UPDATE OR DELETE ON "audit_log"
    FOR EACH ROW
    EXECUTE FUNCTION "audit_log_reject_mutation"();

CREATE TRIGGER "audit_log_no_truncate"
    BEFORE TRUNCATE ON "audit_log"
    FOR EACH STATEMENT
    EXECUTE FUNCTION "audit_log_reject_mutation"();

REVOKE UPDATE, DELETE, TRUNCATE ON "audit_log" FROM PUBLIC;

ALTER TABLE "audit_log"
    ADD CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id", "created_at");

CREATE INDEX "audit_log_tenant_id_created_at_idx" ON "audit_log"("tenant_id", "created_at");
CREATE INDEX "audit_log_tenant_id_entity_entity_id_idx" ON "audit_log"("tenant_id", "entity", "entity_id");
CREATE INDEX "audit_log_tenant_id_actor_id_created_at_idx" ON "audit_log"("tenant_id", "actor_id", "created_at");
CREATE INDEX "audit_log_correlation_id_idx" ON "audit_log"("correlation_id");

-- medichain_ensure_monthly_partition() is created by the stock ledger migration
-- immediately before this one and accepts both table names.
