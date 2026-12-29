/**
 * Demo seed: a fictional company with enough data for every main screen to
 * show something (pipeline, leads with explainable scores, outreach drafts,
 * tasks, meetings and six months of finances).
 *
 * Usage: `pnpm seed:demo` (from the repo root). Pass `-- --reset` to delete the
 * demo organization and create it again from scratch, which is what the public
 * demo does on a schedule. Everything here is invented: no real company,
 * person, phone number or address.
 *
 * Login: DEMO_EMAIL / DEMO_PASSWORD (defaults: demo@opsmind.dev / opsmind-demo).
 */
import { Prisma, PrismaClient } from '@prisma/client';
import { hash } from 'argon2';
import { randomUUID } from 'node:crypto';
import { campaignIdentityKey } from '@opsmind/shared-types';

const prisma = new PrismaClient();

const DEMO_SLUG = 'demo';
const DEMO_EMAIL = process.env.DEMO_EMAIL ?? 'demo@opsmind.dev';
const DEMO_PASSWORD = process.env.DEMO_PASSWORD ?? 'opsmind-demo';
const SYSTEM = { actorType: 'SYSTEM' as const };

const DAY = 24 * 60 * 60 * 1000;
const now = new Date();
const daysFromNow = (days: number) => new Date(now.getTime() + days * DAY);
const dateOnly = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
const monthsAgo = (months: number, day: number) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, day));
const refMonth = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

async function resetDemo(): Promise<void> {
  const existing = await prisma.organization.findUnique({ where: { slug: DEMO_SLUG } });
  if (existing) {
    // Every tenant table references Organization with onDelete: Cascade.
    await prisma.organization.delete({ where: { id: existing.id } });
  }
}

async function main(): Promise<void> {
  if (process.argv.includes('--reset')) {
    await resetDemo();
  } else if (await prisma.organization.findUnique({ where: { slug: DEMO_SLUG } })) {
    console.log('Demo organization already exists. Run with --reset to recreate it.');
    return;
  }

  const org = await prisma.organization.create({
    data: {
      name: 'Northwind Digital',
      slug: DEMO_SLUG,
      plan: 'demo',
      // Caps what visitors of the public demo can spend on AI and scraping.
      aiMonthlyBudget: new Prisma.Decimal(5),
      scrapingMonthlyBudget: new Prisma.Decimal(0),
      outreachVoiceGuide: 'Tom direto e cordial, sem jargão. Uma pergunta no final.',
      outreachPhysicalAddress: 'Rua Exemplo, 100, São Paulo, SP, Brasil',
    },
  });

  const passwordHash = await hash(DEMO_PASSWORD);
  const user = await prisma.user.upsert({
    where: { email: DEMO_EMAIL },
    update: { passwordHash, name: 'Demo User' },
    create: { email: DEMO_EMAIL, name: 'Demo User', passwordHash, emailVerifiedAt: now },
  });
  await prisma.membership.create({ data: { userId: user.id, organizationId: org.id, role: 'OWNER' } });
  // Every organization starts with its sales agent stopped, as in OrganizationsService.create.
  await prisma.harveyAgent.create({ data: { organizationId: org.id } });
  const actor = { actorType: 'USER' as const, actorId: user.id };
  const base = { organizationId: org.id };

  // ── Offerings: what the AI is allowed to sell ──────────────────────────
  const [website, whatsapp, customApp] = await Promise.all([
    prisma.serviceOffering.create({
      data: {
        ...base,
        name: 'Site profissional',
        description: 'Site rápido, com agendamento e contato pelo celular.',
        kind: 'WEBSITE',
        signals: ['sem site', 'site desatualizado', 'sem versão mobile'],
        targetIndustries: ['Clínica odontológica', 'Academia', 'Restaurante'],
      },
    }),
    prisma.serviceOffering.create({
      data: {
        ...base,
        name: 'Atendimento automático no WhatsApp',
        description: 'Assistente que responde, agenda e encaminha leads 24 horas por dia.',
        kind: 'WHATSAPP_AUTOMATION',
        signals: ['atende pelo whatsapp', 'muitas mensagens', 'agendamento manual'],
        targetIndustries: ['Clínica odontológica', 'Salão de beleza', 'Academia'],
      },
    }),
    prisma.serviceOffering.create({
      data: {
        ...base,
        name: 'App sob medida',
        description: 'Aplicativo interno para processos que hoje vivem em planilhas.',
        kind: 'CUSTOM_APP',
        signals: ['planilha', 'processo manual'],
        targetIndustries: ['Logística', 'Distribuidora'],
      },
    }),
  ]);

  // ── Customers and pipeline ─────────────────────────────────────────────
  const customerSeeds = [
    { name: 'Marina Costa', company: 'Clínica Sorriso Leve', status: 'ACTIVE', tags: ['saúde'] },
    { name: 'Rafael Nunes', company: 'Academia Ponto Forte', status: 'ACTIVE', tags: ['fitness'] },
    { name: 'Juliana Prado', company: 'Bistrô Alecrim', status: 'LEAD', tags: ['restaurante'] },
    { name: 'Diego Martins', company: 'Transportes Rota Sul', status: 'LEAD', tags: ['logística'] },
    { name: 'Camila Rocha', company: 'Studio Bella Forma', status: 'ACTIVE', tags: ['beleza'] },
    { name: 'André Lima', company: 'Distribuidora Vale Verde', status: 'LEAD', tags: ['distribuição'] },
    { name: 'Patrícia Gomes', company: 'Pet Shop Amigo Fiel', status: 'INACTIVE', tags: ['varejo'] },
    { name: 'Lucas Ferreira', company: 'Escola de Idiomas Fluente', status: 'LEAD', tags: ['educação'] },
  ] as const;
  const customers = [];
  for (const [i, c] of customerSeeds.entries()) {
    customers.push(
      await prisma.customer.create({
        data: {
          ...base,
          name: c.name,
          company: c.company,
          status: c.status,
          tags: [...c.tags],
          email: `contato${i + 1}@example.com`,
          ownerUserId: user.id,
          lastActivityAt: daysFromNow(-(i * 3 + 1)),
        },
      }),
    );
  }

  const dealSeeds = [
    { c: 0, title: 'Assistente de WhatsApp para agendamentos', stage: 'WON', value: 4800, close: -20 },
    { c: 1, title: 'Novo site com matrícula online', stage: 'NEGOTIATION', value: 6500, close: 10 },
    { c: 2, title: 'Site com cardápio e reservas', stage: 'PROPOSAL', value: 3900, close: 18 },
    { c: 3, title: 'App de controle de entregas', stage: 'QUALIFICATION', value: 18000, close: 45 },
    { c: 4, title: 'Automação de lembretes de horário', stage: 'CONTRACT_SENT', value: 3200, close: 5 },
    { c: 5, title: 'Portal de pedidos para revendedores', stage: 'PROPOSAL', value: 22000, close: 30 },
    { c: 6, title: 'Redesign do site', stage: 'LOST', value: 2800, close: -35 },
    { c: 7, title: 'Site bilíngue com teste de nível', stage: 'QUALIFICATION', value: 5400, close: 25 },
    { c: 1, title: 'Atendimento automático no WhatsApp', stage: 'WON', value: 3600, close: -50 },
  ] as const;
  const deals = [];
  for (const d of dealSeeds) {
    const closed = d.stage === 'WON' || d.stage === 'LOST';
    deals.push(
      await prisma.deal.create({
        data: {
          ...base,
          ...actor,
          customerId: customers[d.c].id,
          title: d.title,
          stage: d.stage,
          value: new Prisma.Decimal(d.value),
          expectedCloseDate: daysFromNow(d.close),
          actualCloseDate: closed ? daysFromNow(d.close) : null,
          lostReason: d.stage === 'LOST' ? 'Preferiu adiar o projeto para o próximo semestre.' : null,
          ownerUserId: user.id,
          stageEnteredAt: daysFromNow(closed ? d.close : -7),
        },
      }),
    );
  }

  await prisma.meeting.createMany({
    data: [
      { ...base, ...actor, dealId: deals[1].id, title: 'Apresentação do protótipo', scheduledAt: daysFromNow(2), durationMinutes: 45, location: 'Google Meet' },
      { ...base, ...actor, dealId: deals[2].id, title: 'Revisão da proposta', scheduledAt: daysFromNow(4), durationMinutes: 30, location: 'Google Meet' },
      { ...base, ...actor, dealId: deals[5].id, title: 'Levantamento de requisitos', scheduledAt: daysFromNow(6), durationMinutes: 60, location: 'Presencial' },
    ],
  });

  // ── Tasks ──────────────────────────────────────────────────────────────
  const taskSeeds = [
    { title: 'Enviar proposta revisada ao Bistrô Alecrim', status: 'OPEN', due: 1, c: 2 },
    { title: 'Preparar protótipo da página de matrícula', status: 'IN_PROGRESS', due: 2, c: 1 },
    { title: 'Cobrar assinatura do contrato', status: 'OPEN', due: 0, c: 4 },
    { title: 'Mapear fluxo de entregas com a Rota Sul', status: 'OPEN', due: 7, c: 3 },
    { title: 'Revisar rascunhos de prospecção da semana', status: 'OPEN', due: 3, c: null },
    { title: 'Configurar respostas do assistente da clínica', status: 'DONE', due: -5, c: 0 },
    { title: 'Publicar relatório mensal de resultados', status: 'DONE', due: -2, c: 0 },
    { title: 'Retomar contato com o Pet Shop Amigo Fiel', status: 'CANCELLED', due: -10, c: 6 },
  ] as const;
  await prisma.task.createMany({
    data: taskSeeds.map((t) => ({
      ...base,
      ...actor,
      title: t.title,
      status: t.status,
      dueDate: daysFromNow(t.due),
      completedAt: t.status === 'DONE' ? daysFromNow(t.due) : null,
      assigneeId: user.id,
      customerId: t.c === null ? null : customers[t.c].id,
    })),
  });

  // ── Leads with explainable scores and evidence ─────────────────────────
  const leadSeeds = [
    { name: 'Odonto Vida Centro', cat: 'Clínica odontológica', city: 'Campinas', site: null, whats: true, status: 'OUTREACH_DRAFTED', offering: whatsapp, signals: ['social.has_whatsapp_link'] },
    { name: 'Academia Força Total', cat: 'Academia', city: 'São Paulo', site: 'http://academiaforcatotal.example.com', whats: true, status: 'CONTACTED', offering: website, signals: ['website.no_ssl', 'website.no_mobile_viewport'] },
    { name: 'Cantina da Praça', cat: 'Restaurante', city: 'Santos', site: 'http://cantinadapraca.example.com', whats: false, status: 'QUALIFIED', offering: website, signals: ['website.outdated_copyright_year', 'website.no_contact_form'] },
    { name: 'Salão Bem Me Quer', cat: 'Salão de beleza', city: 'Sorocaba', site: null, whats: true, status: 'REPLIED', offering: whatsapp, signals: ['social.has_whatsapp_link'] },
    { name: 'Clínica Dental Prime', cat: 'Clínica odontológica', city: 'Jundiaí', site: 'https://dentalprime.example.com', whats: false, status: 'QUALIFIED', offering: website, signals: ['social.no_whatsapp_link', 'website.no_contact_form'] },
    { name: 'Logística Expressa Norte', cat: 'Logística', city: 'Guarulhos', site: 'https://expressanorte.example.com', whats: false, status: 'DISCOVERED', offering: customApp, signals: [] },
    { name: 'Padaria Grão Dourado', cat: 'Padaria', city: 'Campinas', site: null, whats: true, status: 'DISCOVERED', offering: whatsapp, signals: ['social.has_whatsapp_link'] },
    { name: 'Studio Pilates Equilíbrio', cat: 'Academia', city: 'São Paulo', site: 'http://pilatesequilibrio.example.com', whats: true, status: 'OUTREACH_APPROVED', offering: website, signals: ['website.no_ssl'] },
    { name: 'Ótica Visão Clara', cat: 'Ótica', city: 'Osasco', site: 'https://visaoclara.example.com', whats: false, status: 'DISQUALIFIED', offering: null, signals: [] },
    { name: 'Restaurante Sabor Caseiro', cat: 'Restaurante', city: 'Campinas', site: null, whats: false, status: 'CONVERTED', offering: website, signals: [] },
  ] as const;

  const campaign = await prisma.salesCampaign.create({
    data: {
      ...base,
      name: 'Pequenos negócios em São Paulo',
      country: 'BR',
      regionLabel: 'Estado de São Paulo',
      language: 'pt-BR',
      timezone: 'America/Sao_Paulo',
      segment: 'Serviços locais',
      city: 'São Paulo',
      state: 'SP',
      identityKey: campaignIdentityKey('Serviços locais', 'São Paulo', 'SP'),
      monthlyBudgetUsd: new Prisma.Decimal(0),
    },
  });

  const runId = randomUUID();
  const leads = [];
  for (const [i, l] of leadSeeds.entries()) {
    const hasNoWebsitePoints = l.site ? 0 : 30;
    const signalFitPoints = l.signals.length * 15;
    const activityPoints = 10;
    const total = Math.min(100, hasNoWebsitePoints + signalFitPoints + activityPoints + (l.offering ? 15 : 0));
    const lead = await prisma.lead.create({
      data: {
        ...base,
        ...SYSTEM,
        sourceType: 'APIFY_GOOGLE_MAPS',
        entityType: 'BUSINESS',
        name: l.name,
        googleCategory: l.cat,
        city: l.city,
        state: 'SP',
        website: l.site,
        phone: `+55 11 90000-00${String(i).padStart(2, '0')}`,
        whatsapp: l.whats ? `+551190000${String(i).padStart(4, '0')}` : null,
        isWhatsappCandidate: l.whats,
        rating: new Prisma.Decimal((4 + (i % 10) / 10).toFixed(1)),
        reviewCount: 20 + i * 13,
        status: l.status,
        score: total,
        scoreBreakdown: {
          hasNoWebsitePoints,
          icpFitPoints: l.offering ? 15 : 0,
          activityPoints,
          keywordMatchPoints: 0,
          signalFitPoints,
          total,
          matchedOfferingId: l.offering?.id ?? null,
          matchedSignals: l.offering ? [...l.offering.signals].slice(0, 2) : [],
          matchedSignalCodes: [...l.signals],
        },
        suggestedOfferingId: l.offering?.id ?? null,
        disqualificationReason: l.status === 'DISQUALIFIED' ? 'Rede com site e atendimento já estruturados.' : null,
        convertedCustomerId: l.status === 'CONVERTED' ? customers[2].id : null,
        discoveredAt: daysFromNow(-(i + 2)),
        campaignId: campaign.id,
      },
    });
    leads.push(lead);
    await prisma.campaignLead.create({
      data: {
        ...base,
        campaignId: campaign.id,
        leadId: lead.id,
        origin: 'SEARCH',
        firstFoundAt: lead.discoveredAt,
        lastFoundAt: lead.discoveredAt,
      },
    });
    for (const code of l.signals) {
      await prisma.leadSignal.create({
        data: {
          ...base,
          leadId: lead.id,
          signalCode: code,
          confidence: new Prisma.Decimal('0.90'),
          collector: 'WEBSITE_PROFILER',
          evidenceUrl: l.site ?? undefined,
          evidenceQuote: code.startsWith('website.no_ssl') ? 'http:// sem certificado' : null,
          runId,
        },
      });
    }
  }

  // ── Outreach: a draft waiting for review, one sent and one answered ────
  await prisma.outreachMessage.createMany({
    data: [
      {
        ...base,
        ...SYSTEM,
        leadId: leads[0].id,
        campaignId: campaign.id,
        serviceOfferingId: whatsapp.id,
        channel: 'WHATSAPP',
        status: 'DRAFT',
        strategy: 'whatsapp_automation',
        generatedByModel: 'demo-seed',
        body:
          'Oi! Trabalho na Northwind Digital. Vi que a Odonto Vida Centro atende pelo WhatsApp e ainda não tem site. ' +
          'Montamos assistentes que respondem e agendam consultas sozinhos, inclusive fora do horário. ' +
          'Posso te mostrar um exemplo de 5 minutos esta semana?',
        evidenceQuotes: ['Link de WhatsApp no perfil do Google', 'Sem site cadastrado'],
      },
      {
        ...base,
        ...actor,
        leadId: leads[1].id,
        campaignId: campaign.id,
        serviceOfferingId: website.id,
        channel: 'EMAIL',
        status: 'SENT',
        subject: 'O site da Academia Força Total no celular',
        strategy: 'website_redesign',
        generatedByModel: 'demo-seed',
        body:
          'Olá! Abri o site da Academia Força Total pelo celular e ele não se ajusta à tela, além de aparecer como "não seguro". ' +
          'Fazemos sites rápidos com matrícula online. Faz sentido conversarmos 15 minutos?',
        evidenceQuotes: ['Página servida em http://', 'Sem meta viewport para celular'],
        approvedByUserId: user.id,
        approvedAt: daysFromNow(-3),
        sentAt: daysFromNow(-3),
      },
      {
        ...base,
        ...actor,
        leadId: leads[3].id,
        campaignId: campaign.id,
        serviceOfferingId: whatsapp.id,
        channel: 'WHATSAPP',
        status: 'REPLIED',
        strategy: 'whatsapp_automation',
        generatedByModel: 'demo-seed',
        body:
          'Oi! Vi que o Salão Bem Me Quer agenda tudo pelo WhatsApp. Um assistente pode confirmar horários e lembrar as clientes automaticamente. ' +
          'Quer ver como funcionaria no seu salão?',
        evidenceQuotes: ['Link de WhatsApp no perfil do Google'],
        approvedByUserId: user.id,
        approvedAt: daysFromNow(-6),
        sentAt: daysFromNow(-6),
        repliedAt: daysFromNow(-5),
      },
    ],
  });

  // ── Finances: six months of income and expenses ───────────────────────
  const entries: Prisma.FinancialEntryCreateManyInput[] = [];
  for (let m = 5; m >= 0; m--) {
    const issue = monthsAgo(m, 5);
    const due = monthsAgo(m, 15);
    const paid = m > 0;
    entries.push(
      {
        ...base,
        ...actor,
        direction: 'INCOME',
        category: 'MONTHLY_FEE',
        description: 'Mensalidade do assistente de WhatsApp',
        customerId: customers[0].id,
        amountCents: 89_000,
        paidCents: paid ? 89_000 : 0,
        status: paid ? 'PAID' : 'PENDING',
        issueDate: dateOnly(issue),
        dueDate: dateOnly(due),
        settledAt: paid ? dateOnly(due) : null,
        referenceMonth: refMonth(issue),
      },
      {
        ...base,
        ...actor,
        direction: 'EXPENSE',
        category: 'AI',
        description: 'Uso de API de IA',
        supplierName: 'Provedor de IA',
        amountCents: 12_000 + m * 1_500,
        paidCents: paid ? 12_000 + m * 1_500 : 0,
        status: paid ? 'PAID' : 'PENDING',
        issueDate: dateOnly(issue),
        dueDate: dateOnly(due),
        settledAt: paid ? dateOnly(due) : null,
        referenceMonth: refMonth(issue),
      },
      {
        ...base,
        ...actor,
        direction: 'EXPENSE',
        category: 'INFRASTRUCTURE',
        description: 'Hospedagem e banco de dados',
        supplierName: 'Provedor de nuvem',
        amountCents: 9_500,
        paidCents: paid ? 9_500 : 0,
        status: paid ? 'PAID' : 'PENDING',
        issueDate: dateOnly(issue),
        dueDate: dateOnly(due),
        settledAt: paid ? dateOnly(due) : null,
        referenceMonth: refMonth(issue),
      },
    );
  }
  for (const [i, d] of deals.entries()) {
    if (d.stage !== 'WON') continue;
    const issue = dateOnly(d.actualCloseDate ?? now);
    entries.push({
      ...base,
      ...actor,
      direction: 'INCOME',
      category: 'PROJECT',
      description: `Projeto: ${d.title}`,
      customerId: d.customerId,
      amountCents: Number(d.value) * 100,
      paidCents: Number(d.value) * 100,
      status: 'PAID',
      issueDate: issue,
      dueDate: issue,
      settledAt: issue,
      referenceMonth: refMonth(issue),
      notes: i === 0 ? 'Pago em duas parcelas.' : null,
    });
  }
  entries.push({
    ...base,
    ...actor,
    direction: 'INCOME',
    category: 'PROJECT',
    description: 'Entrada do projeto de matrícula online',
    customerId: customers[1].id,
    amountCents: 325_000,
    status: 'PLANNED',
    issueDate: dateOnly(daysFromNow(10)),
    dueDate: dateOnly(daysFromNow(15)),
    referenceMonth: refMonth(daysFromNow(10)),
  });
  await prisma.financialEntry.createMany({ data: entries });

  await prisma.auditLog.create({
    data: {
      organizationId: org.id,
      actorType: 'SYSTEM',
      action: 'seed.demo_applied',
      resource: `Organization:${org.id}`,
      metadata: { customers: customers.length, deals: deals.length, leads: leads.length },
    },
  });

  console.log(`Demo ready: "${org.name}" (${org.slug}), login ${DEMO_EMAIL}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
