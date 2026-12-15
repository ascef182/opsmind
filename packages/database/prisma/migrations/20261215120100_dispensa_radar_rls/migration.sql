-- Row-Level Security do radar de dispensas — mesmo padrão de
-- 20260827164710_enable_row_level_security (ver lá o motivo da branch `IS NULL`).

ALTER TABLE "procurement_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "procurement_items" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "procurement_items"
  USING (
    "organization_id" = current_setting('app.current_org_id', true)
    OR NULLIF(current_setting('app.current_org_id', true), '') IS NULL
  );

ALTER TABLE "dispensa_radar_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "dispensa_radar_settings" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "dispensa_radar_settings"
  USING (
    "organization_id" = current_setting('app.current_org_id', true)
    OR NULLIF(current_setting('app.current_org_id', true), '') IS NULL
  );
