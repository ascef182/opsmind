-- Plano de entrega da licitação: onde, em quantos dias, como e quanto custa levar.
--
-- Decisões:
-- - Colunas na própria licitação (uma entrega por licitação). Todas anuláveis:
--   o radar cria a licitação sem saber, a pessoa preenche ao ler o edital.
-- - delivery_mode é texto com CHECK, não enum de banco, para acrescentar um modo
--   (ex.: transportadora) sem migration de tipo.
--   SUPPLIER_SHIPS = fornecedor entrega no órgão; SELF = a própria pessoa leva;
--   COURIER = Uber/moto/entregador; PICKUP = o órgão retira.
-- - delivery_cost_cents entra na conta de margem como frete quando preenchido.

ALTER TABLE "procurement_opportunities"
  ADD COLUMN "delivery_address" TEXT,
  ADD COLUMN "delivery_deadline_days" INTEGER,
  ADD COLUMN "delivery_mode" TEXT,
  ADD COLUMN "delivery_cost_cents" INTEGER,
  ADD COLUMN "delivery_notes" TEXT;

ALTER TABLE "procurement_opportunities" ADD CONSTRAINT "procurement_opportunities_delivery_check" CHECK (
  ("delivery_mode" IS NULL OR "delivery_mode" IN ('SUPPLIER_SHIPS', 'SELF', 'COURIER', 'PICKUP'))
  AND ("delivery_deadline_days" IS NULL OR "delivery_deadline_days" BETWEEN 0 AND 365)
  AND ("delivery_cost_cents" IS NULL OR "delivery_cost_cents" >= 0)
);
