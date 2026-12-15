-- SICAF: ficha do credenciamento e situação dos 6 níveis por organização.
--
-- Decisões:
-- - O conhecimento sobre os níveis (o que cada um pede, quais certidões cobre)
--   é código, em packages/shared-types/src/sicaf.ts. Aqui só o dado da empresa.
-- - sicaf_profiles guarda CPF e contato do responsável: dado pessoal, nunca vai
--   para seed nem arquivo versionado.
-- - sicaf_levels.valid_until é a validade que o SICAF mostra. Nível VALIDADO
--   exige validade: é ela que permite o checklist da licitação considerar a
--   certidão coberta pelo SICAF na data da sessão.
-- - RLS em 20261215160100_sicaf_rls.

CREATE TYPE "SicafLevelStatus" AS ENUM ('NAO_INICIADO', 'EM_ANDAMENTO', 'VALIDADO');

CREATE TABLE "sicaf_profiles" (
    "organization_id" TEXT NOT NULL,
    "supply_kind" TEXT NOT NULL DEFAULT 'MATERIAL',
    "supply_lines" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "cep" TEXT,
    "contact_name" TEXT,
    "contact_email" TEXT,
    "contact_phone" TEXT,
    "legal_rep_name" TEXT,
    "legal_rep_cpf" TEXT,
    "registrant_name" TEXT,
    "registrant_cpf" TEXT,
    "registrant_email" TEXT,
    "bank_name" TEXT,
    "bank_agency" TEXT,
    "bank_account" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "sicaf_profiles_pkey" PRIMARY KEY ("organization_id"),
    CONSTRAINT "sicaf_profiles_values_check" CHECK (
      "supply_kind" IN ('MATERIAL', 'SERVICO', 'AMBOS')
      AND ("cep" IS NULL OR "cep" ~ '^[0-9]{8}$')
      AND ("legal_rep_cpf" IS NULL OR "legal_rep_cpf" ~ '^[0-9]{11}$')
      AND ("registrant_cpf" IS NULL OR "registrant_cpf" ~ '^[0-9]{11}$')
    )
);

CREATE TABLE "sicaf_levels" (
    "organization_id" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "status" "SicafLevelStatus" NOT NULL DEFAULT 'NAO_INICIADO',
    "valid_until" DATE,
    "notes" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "sicaf_levels_pkey" PRIMARY KEY ("organization_id", "level"),
    CONSTRAINT "sicaf_levels_values_check" CHECK (
      "level" BETWEEN 1 AND 6
      AND ("status" <> 'VALIDADO' OR "valid_until" IS NOT NULL)
    )
);

ALTER TABLE "sicaf_profiles" ADD CONSTRAINT "sicaf_profiles_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sicaf_levels" ADD CONSTRAINT "sicaf_levels_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
