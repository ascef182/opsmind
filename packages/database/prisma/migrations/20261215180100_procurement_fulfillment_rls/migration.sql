-- Row-Level Security da execução das licitações — mesmo padrão de
-- 20260827164710_enable_row_level_security (ver lá o motivo da branch `IS NULL`).

ALTER TABLE "procurement_fulfillment_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "procurement_fulfillment_events" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "procurement_fulfillment_events"
  USING (
    "organization_id" = current_setting('app.current_org_id', true)
    OR NULLIF(current_setting('app.current_org_id', true), '') IS NULL
  );
