-- Aviso de fechamento de proposta reaproveita ComplianceReminder (único por assunto+prazo+janela),
-- então só precisa de um novo tipo de assunto. offset_days guarda a janela (1 = 24h, 0 = 3h), ver
-- packages/shared-types/src/proposal-reminder.ts.
ALTER TYPE "ComplianceSubjectType" ADD VALUE IF NOT EXISTS 'PROCUREMENT';
