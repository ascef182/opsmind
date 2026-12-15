-- Row-Level Security de fornecedores e cotações — mesmo padrão de
-- 20260827164710_enable_row_level_security (ver lá o motivo da branch `IS NULL`).

ALTER TABLE "suppliers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "suppliers" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "suppliers"
  USING (
    "organization_id" = current_setting('app.current_org_id', true)
    OR NULLIF(current_setting('app.current_org_id', true), '') IS NULL
  );

ALTER TABLE "supplier_quotes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "supplier_quotes" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "supplier_quotes"
  USING (
    "organization_id" = current_setting('app.current_org_id', true)
    OR NULLIF(current_setting('app.current_org_id', true), '') IS NULL
  );
