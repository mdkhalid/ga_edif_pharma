-- Phase 5: semantic-search embeddings.
--
-- One row per product. `embedding` is a native double-precision array rather
-- than a pgvector column so the schema still applies on a stock PostgreSQL
-- instance; the similarity function is in
-- `src/modules/embeddings/domain/vector.ts`.
CREATE TABLE "product_embedding" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "model" VARCHAR(120) NOT NULL,
    "dimension" INTEGER NOT NULL,
    "content_hash" VARCHAR(64) NOT NULL,
    "embedding" DOUBLE PRECISION[] NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "product_embedding_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "product_embedding_product_id_key"
    ON "product_embedding"("product_id");

CREATE INDEX "product_embedding_tenant_id_model_idx"
    ON "product_embedding"("tenant_id", "model");

ALTER TABLE "product_embedding"
    ADD CONSTRAINT "product_embedding_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenant"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "product_embedding"
    ADD CONSTRAINT "product_embedding_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "product"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
