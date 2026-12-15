-- Contato com fornecedor por item: status, se tem o produto, se entrega e prazo de pagamento.
--
-- Decisões:
-- - Tabela própria, separada de supplier_quotes: a cotação exige preço, e o contato
--   acontece antes de existir preço.
-- - status é texto com CHECK (o fluxo ganha etapas sem migration de tipo).
-- - ON DELETE CASCADE no fornecedor: o contato não tem valor sem ele (a cotação, que
--   tem valor financeiro, continua RESTRICT).
-- - Uma linha por (item, fornecedor).

CREATE TABLE "supplier_inquiries" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "item_id" TEXT NOT NULL,
  "supplier_id" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'A_CONTATAR',
  "has_product" BOOLEAN,
  "can_deliver" BOOLEAN,
  "payment_term_days" INTEGER,
  "contacted_at" TIMESTAMPTZ(3),
  "replied_at" TIMESTAMPTZ(3),
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "supplier_inquiries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "supplier_inquiries_status_check" CHECK ("status" IN ('A_CONTATAR', 'CONTATADO', 'CONFIRMOU', 'RECUSOU', 'SEM_RESPOSTA')),
  CONSTRAINT "supplier_inquiries_term_check" CHECK ("payment_term_days" IS NULL OR "payment_term_days" BETWEEN 0 AND 365)
);

CREATE UNIQUE INDEX "supplier_inquiries_item_id_supplier_id_key" ON "supplier_inquiries"("item_id", "supplier_id");
CREATE INDEX "supplier_inquiries_organization_id_status_idx" ON "supplier_inquiries"("organization_id", "status");

ALTER TABLE "supplier_inquiries" ADD CONSTRAINT "supplier_inquiries_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "supplier_inquiries" ADD CONSTRAINT "supplier_inquiries_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "procurement_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "supplier_inquiries" ADD CONSTRAINT "supplier_inquiries_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
