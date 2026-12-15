-- Execução da licitação ganha: empenho → pedido ao fornecedor → entrega → nota
-- fiscal → ateste → pago.
--
-- Decisões:
-- - Separado de procurement_status_changes: GANHA continua sendo estado final da
--   disputa; a execução é outra linha do tempo, com datas e documentos próprios.
-- - Uma linha por etapa (UNIQUE opportunity_id + stage). A ordem é garantida no
--   serviço (nextFulfillmentStage); o banco garante que não se repete etapa.
-- - due_date tem sentido por etapa: EMPENHO = prazo de entrega ao órgão;
--   PEDIDO_FORNECEDOR = vencimento do boleto do fornecedor; ATESTE = pagamento
--   previsto. Os alertas saem de fulfillmentAlerts (shared-types), nunca gravados.
-- - RLS em 20261215180100_procurement_fulfillment_rls.

CREATE TYPE "FulfillmentStage" AS ENUM ('EMPENHO', 'PEDIDO_FORNECEDOR', 'ENTREGA', 'NOTA_FISCAL', 'ATESTE', 'PAGO');

CREATE TABLE "procurement_fulfillment_events" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "opportunity_id" TEXT NOT NULL,
    "stage" "FulfillmentStage" NOT NULL,
    "occurred_on" DATE NOT NULL,
    "due_date" DATE,
    "document_number" TEXT,
    "amount_cents" INTEGER,
    "notes" TEXT,
    "actor_type" "AuditActorType" NOT NULL,
    "actor_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "procurement_fulfillment_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "procurement_fulfillment_events_values_check" CHECK (
      ("amount_cents" IS NULL OR "amount_cents" >= 0)
      AND ("due_date" IS NULL OR "due_date" >= "occurred_on")
    )
);

CREATE UNIQUE INDEX "procurement_fulfillment_events_opportunity_id_stage_key"
  ON "procurement_fulfillment_events"("opportunity_id", "stage");
CREATE INDEX "procurement_fulfillment_events_organization_id_stage_idx"
  ON "procurement_fulfillment_events"("organization_id", "stage");

ALTER TABLE "procurement_fulfillment_events" ADD CONSTRAINT "procurement_fulfillment_events_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "procurement_fulfillment_events" ADD CONSTRAINT "procurement_fulfillment_events_opportunity_id_fkey"
  FOREIGN KEY ("opportunity_id") REFERENCES "procurement_opportunities"("id") ON DELETE CASCADE ON UPDATE CASCADE;
