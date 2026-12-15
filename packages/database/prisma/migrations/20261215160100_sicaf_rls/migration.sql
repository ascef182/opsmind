-- Row-Level Security da ficha e dos níveis do SICAF — mesmo padrão de
-- 20260827164710_enable_row_level_security (ver lá o motivo da branch `IS NULL`).

ALTER TABLE "sicaf_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sicaf_profiles" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "sicaf_profiles"
  USING (
    "organization_id" = current_setting('app.current_org_id', true)
    OR NULLIF(current_setting('app.current_org_id', true), '') IS NULL
  );

ALTER TABLE "sicaf_levels" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sicaf_levels" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "sicaf_levels"
  USING (
    "organization_id" = current_setting('app.current_org_id', true)
    OR NULLIF(current_setting('app.current_org_id', true), '') IS NULL
  );
