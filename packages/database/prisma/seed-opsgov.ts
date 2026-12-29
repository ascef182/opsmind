/**
 * Seed opcional do OpsGov para uma organização existente: regime SIMEI
 * vigente, cadastro MEI (se o CNPJ for informado), os CNAEs da empresa (lidos
 * de um arquivo JSON, ver seed-opsgov.example.json) e as
 * decisões pendentes com o contador (DEFAULT_ACCOUNTING_DECISIONS).
 *
 * Uso: pnpm --filter @opsmind/database seed:opsgov -- --org <slug> --since AAAA-MM-DD [--cnpj <cnpj>] [--cnaes <arquivo.json>]
 *
 * Idempotente: não grava nada numa tabela de vigência que já tenha registros
 * da organização — histórico existente nunca é tocado. A atividade principal
 * e o grupo de receita de cada CNAE são o ponto de partida mais provável e
 * devem ser conferidos na tela (uma correção vira nova versão, não edição).
 */
import { readFileSync } from 'node:fs';

import { PrismaClient } from '@prisma/client';
import { DEFAULT_ACCOUNTING_DECISIONS, normalizeCnpj } from '@opsmind/shared-types';

interface SeedCnae {
  cnae: string;
  description: string;
  isPrimary: boolean;
  revenueGroup: 'TECNOLOGIA' | 'TRADUCAO_LEGENDAGEM' | 'OUTROS';
}

// Os CNAEs são da empresa de quem roda o seed, então vêm de um arquivo e não do
// código. Sem --cnaes, nenhum CNAE é criado.
function loadCnaes(path: string | undefined): SeedCnae[] {
  if (!path) return [];
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!Array.isArray(parsed)) throw new Error('--cnaes deve apontar para um array JSON');
  return parsed as SeedCnae[];
}

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

const prisma = new PrismaClient();

async function main() {
  const slug = arg('org');
  const since = arg('since');
  if (!slug || !since || !/^\d{4}-\d{2}-\d{2}$/.test(since)) {
    throw new Error('Uso: seed:opsgov -- --org <slug> --since AAAA-MM-DD [--cnpj <cnpj>] [--cnaes <arquivo.json>]');
  }
  const rawCnpj = arg('cnpj');
  const cnpj = rawCnpj ? normalizeCnpj(rawCnpj) : null;
  if (rawCnpj && !cnpj) throw new Error('CNPJ inválido');

  const cnaes = loadCnaes(arg('cnaes'));
  const org = await prisma.organization.findUniqueOrThrow({ where: { slug } });
  const validFrom = new Date(since);
  const actor = { actorType: 'SYSTEM' as const, actorId: null };

  await prisma.$transaction(async (tx) => {
    if ((await tx.taxRegimePeriod.count({ where: { organizationId: org.id } })) === 0) {
      await tx.taxRegimePeriod.create({
        data: { organizationId: org.id, regime: 'SIMEI', ibsCbsMode: 'NAO_SE_APLICA', validFrom, notes: 'Seed OpsGov', ...actor },
      });
      console.log('regime SIMEI criado');
    }
    if (cnpj && (await tx.companyRegistrationPeriod.count({ where: { organizationId: org.id } })) === 0) {
      await tx.companyRegistrationPeriod.create({
        data: { organizationId: org.id, naturezaJuridica: 'MEI', cnpj, validFrom, notes: 'Seed OpsGov', ...actor },
      });
      console.log('cadastro MEI criado');
    }
    if (cnaes.length > 0 && (await tx.companyActivity.count({ where: { organizationId: org.id } })) === 0) {
      await tx.companyActivity.createMany({
        data: cnaes.map((c) => ({ organizationId: org.id, ...c, validFrom, ...actor })),
      });
      console.log(`${cnaes.length} CNAEs criados`);
    }
    const decisions = await tx.accountingDecision.createMany({
      data: DEFAULT_ACCOUNTING_DECISIONS.map((d) => ({
        organizationId: org.id,
        seedKey: d.key,
        topic: d.topic,
        question: d.question,
        ...actor,
      })),
      skipDuplicates: true,
    });
    if (decisions.count > 0) console.log(`${decisions.count} decisões com o contador criadas`);
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
