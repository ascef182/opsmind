-- Fornecedores e cotações por item de licitação.
--
-- Decisões:
-- - Supplier é separado de Customer/Lead: é de quem a empresa compra para revender.
--   payment_term_days = prazo de faturamento padrão (0 = só à vista); a regra de
--   disputar só com fornecedor que fatura a prazo usa o prazo de cada cotação.
-- - SupplierQuote pertence a um procurement_item. Margem e viabilidade NÃO são
--   gravadas: dependem da política do radar e do lance, então são calculadas na
--   leitura (evaluateDispensaMargin).
-- - Apagar fornecedor com cotação é bloqueado (RESTRICT): a cotação é histórico
--   da decisão de disputar.
-- - RLS em 20261215140100_suppliers_rls.

CREATE TABLE "suppliers" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "cnpj" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "website" TEXT,
    "payment_term_days" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "suppliers_values_check" CHECK (
      length(btrim("name")) > 0
      AND "payment_term_days" BETWEEN 0 AND 365
      AND ("cnpj" IS NULL OR "cnpj" ~ '^[0-9]{14}$')
    )
);

CREATE UNIQUE INDEX "suppliers_organization_id_name_key" ON "suppliers"("organization_id", "name");

CREATE TABLE "supplier_quotes" (
    "id" TEXT NOT NULL,
    "organization_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "supplier_id" TEXT NOT NULL,
    "unit_cost_cents" INTEGER NOT NULL,
    "freight_cents" INTEGER NOT NULL DEFAULT 0,
    "payment_term_days" INTEGER NOT NULL,
    "valid_until" DATE,
    "url" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "supplier_quotes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "supplier_quotes_values_check" CHECK (
      "unit_cost_cents" >= 0 AND "freight_cents" >= 0 AND "payment_term_days" BETWEEN 0 AND 365
    )
);

CREATE INDEX "supplier_quotes_organization_id_item_id_idx" ON "supplier_quotes"("organization_id", "item_id");

ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "supplier_quotes" ADD CONSTRAINT "supplier_quotes_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "supplier_quotes" ADD CONSTRAINT "supplier_quotes_item_id_fkey"
  FOREIGN KEY ("item_id") REFERENCES "procurement_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "supplier_quotes" ADD CONSTRAINT "supplier_quotes_supplier_id_fkey"
  FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
