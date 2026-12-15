-- Radar de dispensas eletrônicas (PNCP).
--
-- Decisões:
-- - Uma dispensa importada vira procurement_opportunities com source = 'PNCP' e
--   source_ref = número de controle do PNCP; UNIQUE (organization_id, source_ref)
--   impede importar a mesma compra duas vezes (cadastro manual fica com os dois nulos).
-- - proposal_closes_at é timestamptz: prazo de dispensa tem hora, e o
--   proposal_deadline (DATE) das outras modalidades não serve.
-- - procurement_items guarda os itens como o órgão publicou; a decisão de disputar
--   é por item (a faixa de valor e a margem olham o item, não a compra inteira).
-- - dispensa_radar_settings: uma linha por org, desligada por padrão. Caixa,
--   crédito e margem mínima alimentam evaluateDispensaMargin (shared-types).
-- - RLS em 20261215120100_dispensa_radar_rls.

ALTER TABLE "procurement_opportunities"
  ADD COLUMN "source" TEXT,
  ADD COLUMN "source_ref" TEXT,
  ADD COLUMN "proposal_closes_at" TIMESTAMPTZ(3),
  ADD CONSTRAINT "procurement_opportunities_source_check"
    CHECK (("source" IS NULL) = ("source_ref" IS NULL) AND ("source" IS NULL OR "source" IN ('PNCP')));

CREATE UNIQUE INDEX "procurement_opportunities_organization_id_source_ref_key"
  ON "procurement_opportunities"("organization_id", "source_ref");

CREATE TABLE "procurement_items" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "opportunity_id" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(14,4) NOT NULL,
    "unit" TEXT,
    "estimated_unit_cents" INTEGER,
    "estimated_total_cents" INTEGER,
    "is_material" BOOLEAN,
    "me_epp_only" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "procurement_items_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "procurement_items_values_check" CHECK (
      "number" > 0 AND "quantity" > 0
      AND ("estimated_unit_cents" IS NULL OR "estimated_unit_cents" >= 0)
      AND ("estimated_total_cents" IS NULL OR "estimated_total_cents" >= 0)
    )
);

CREATE INDEX "procurement_items_organization_id_idx" ON "procurement_items"("organization_id");
CREATE UNIQUE INDEX "procurement_items_opportunity_id_number_key" ON "procurement_items"("opportunity_id", "number");

ALTER TABLE "procurement_items" ADD CONSTRAINT "procurement_items_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "procurement_items" ADD CONSTRAINT "procurement_items_opportunity_id_fkey"
  FOREIGN KEY ("opportunity_id") REFERENCES "procurement_opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "dispensa_radar_settings" (
    "organization_id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "ufs" TEXT[] NOT NULL DEFAULT '{}',
    "keywords" TEXT[] NOT NULL DEFAULT '{}',
    "min_value_cents" INTEGER NOT NULL DEFAULT 50000,
    "max_value_cents" INTEGER NOT NULL DEFAULT 500000,
    "min_margin_bps" INTEGER NOT NULL DEFAULT 1500,
    "cash_cents" INTEGER NOT NULL DEFAULT 0,
    "credit_cents" INTEGER NOT NULL DEFAULT 0,
    "last_scan_at" TIMESTAMPTZ(3),
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "dispensa_radar_settings_pkey" PRIMARY KEY ("organization_id"),
    CONSTRAINT "dispensa_radar_settings_values_check" CHECK (
      "min_value_cents" >= 0 AND "max_value_cents" >= "min_value_cents"
      AND "min_margin_bps" >= 0 AND "min_margin_bps" < 10000
      AND "cash_cents" >= 0 AND "credit_cents" >= 0
      AND cardinality("ufs") <= 27 AND cardinality("keywords") <= 200
    )
);

ALTER TABLE "dispensa_radar_settings" ADD CONSTRAINT "dispensa_radar_settings_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
