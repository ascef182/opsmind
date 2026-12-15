-- Row-Level Security de supplier_inquiries — mesmo padrão de
-- 20260827164710_enable_row_level_security (ver lá o motivo da branch `IS NULL`).

ALTER TABLE "supplier_inquiries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "supplier_inquiries" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "supplier_inquiries"
  USING (
    "organization_id" = current_setting('app.current_org_id', true)
    OR NULLIF(current_setting('app.current_org_id', true), '') IS NULL
  );
