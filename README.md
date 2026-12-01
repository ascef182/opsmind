# OpsMind

**Plataforma de operações e vendas para pequenas empresas, com um agente de IA que age sobre os dados reais do negócio.**
CRM, pipeline de vendas, prospecção de leads, documentos com RAG, financeiro e automações, num monorepo TypeScript
multi-tenant com segurança em duas camadas e avaliação contínua da IA.

[![CI](https://github.com/ascef182/opsmind/actions/workflows/ci.yml/badge.svg)](https://github.com/ascef182/opsmind/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?logo=typescript&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-10-E0234E?logo=nestjs&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-14-000000?logo=nextdotjs&logoColor=white)
![Postgres](https://img.shields.io/badge/Postgres-pgvector-336791?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-BullMQ-DC382D?logo=redis&logoColor=white)
![Claude](https://img.shields.io/badge/Claude-tool--calling%20agent-D97757?logo=anthropic&logoColor=white)

## Em números

| | |
|---|---|
| Módulos de domínio na API | **23** |
| Modelos de dados (Prisma) | **58**, todos com Row-Level Security por organização |
| Ferramentas de IA (tools do agente) | **21** |
| Testes automatizados | **~1.360 casos** em 179 arquivos unitários e 18 e2e (Jest) |
| Avaliação da IA | 16 cenários em 4 categorias, incluindo prompt injection |
| Desenvolvimento | ago a nov/2026, 261 commits, feito com Claude Code ([como](#como-usei-o-claude-code)) |

O OpsMind é usado no dia a dia da minha operação freelancer: prospecção, propostas, contratos e financeiro rodam nele.

## Por que não é um CRUD com IA por cima

- **Isolamento de tenant em duas camadas independentes.** Toda tabela de negócio é filtrada por `organizationId` na
  aplicação *e* por Row-Level Security no Postgres, e a API nunca se conecta ao banco com um papel que ignora RLS.
  Um bug num filtro não vira vazamento entre empresas: o Postgres recusa a linha. A mecânica (interceptor →
  `AsyncLocalStorage` → proxy do Prisma → guard) está em [`CLAUDE.md`](CLAUDE.md).
- **A IA nunca pode fazer mais do que o usuário que a chamou.** Nenhuma tool aceita `organizationId` ou `role` vindos
  do modelo: esse contexto é injetado pelo backend a partir da sessão autenticada. Documentos lidos via RAG são tratados
  como dado para citar, nunca como instrução.
- **Ações sensíveis são sempre humanas, por construção.** Mensagens de prospecção seguem `DRAFT → APPROVED → SENT`, e
  só um endpoint autenticado avança o status. Não existe tool de IA que aprove ou envie uma mensagem.
- **Custo de IA sob controle.** Orçamento mensal por organização verificado *antes* de cada chamada, razão de custos
  append-only por lead/cliente e alertas a 50/80/100% do teto.
- **IA onde faz sentido, regra onde precisa ser previsível.** O score de leads é uma função pura e determinística,
  compartilhada entre API e worker. A análise por IA existe, mas é opt-in e grava numa entidade separada.
- **Integrações plugáveis.** Busca de leads via Apify, Explorium ou um navegador headless self-hosted, despachada por um
  registry tipado, não por `if/else`. Envio de mensagens idempotente, com reconciliação quando o provedor não confirma.

## Arquitetura

```mermaid
flowchart LR
    subgraph Client
        WEB["apps/web<br/>Next.js 14 (App Router)"]
    end

    subgraph Backend
        API["apps/api<br/>NestJS"]
        WORKER["apps/worker<br/>BullMQ consumer"]
    end

    subgraph AI["Camada de IA (apps/api/src/modules/ai)"]
        GATEWAY["AiGateway<br/>(interface)"]
        CLAUDE["ClaudeGatewayService"]
        TOOLS["21 AI Tools<br/>(fronteira de segurança)"]
        BUDGET["BudgetService"]
    end

    subgraph Data
        PG[("PostgreSQL + pgvector<br/>58 modelos, RLS por organização")]
        REDIS[("Redis / BullMQ")]
    end

    subgraph External["APIs externas"]
        ANTHROPIC["Anthropic Claude"]
        OPENAI["OpenAI embeddings"]
        SCRAPE["Apify / Explorium / camofox-browser"]
    end

    WEB -- "REST (React Query)" --> API
    API -- "SET LOCAL app.current_org_id<br/>(RLS por request)" --> PG
    API -- jobs --> REDIS
    WORKER -- "withTenantContext" --> PG
    WORKER -- consome --> REDIS
    WORKER --> SCRAPE

    API --> AI
    AI --> GATEWAY --> CLAUDE --> ANTHROPIC
    AI --> TOOLS --> PG
    AI --> BUDGET
    API -- "embeddings p/ RAG" --> OPENAI
```

| Workspace | Papel |
|---|---|
| `apps/api` | NestJS: regras de negócio, REST, chat e tools de IA, RLS por transação |
| `apps/web` | Next.js 14 (App Router): cliente fino com React Query |
| `apps/worker` | BullMQ: automações, scraping de leads e o orquestrador de vendas |
| `packages/database` | Schema Prisma + migrations comentadas com o racional de cada decisão |
| `packages/shared-types` | DTOs e funções de domínio puras que API e worker compartilham |
| `packages/config` | Schema Zod de env validado no boot + eslint/tsconfig |
| `packages/integrations` | Gateways de APIs externas usados por API e worker |

## Funcionalidades

- **CRM e vendas:** clientes, pipeline de negócios com propostas geradas por IA, tarefas, reuniões, notas internas
- **Prospecção:** campanhas por segmento e cidade, busca de empresas, qualificação, rascunhos de contato com revisão
  automática de qualidade e aprovação humana obrigatória
- **Revenue Engine:** funil de 15 estágios derivado de leads e negócios, histórico de transições e custo por cliente
- **Documentos + RAG:** upload de PDF, chunking, embeddings em pgvector e busca semântica que a IA cita
- **Financeiro e empresa:** contratos, recorrências, pagamentos, simulador do Simples Nacional e controle de certidões
- **Agente de IA:** chat com loop agentic (até 8 iterações), 21 tools, auditoria de cada chamada e orçamento por org
- **RBAC:** 5 papéis (`OWNER > ADMIN > MANAGER > MEMBER > VIEWER`) com guards dedicados

## Stack

| Camada | Tecnologia |
|---|---|
| Frontend | Next.js 14, React 18, TanStack Query, Radix UI, Tailwind, Recharts |
| Backend | NestJS 10, Prisma, class-validator, Passport/JWT, argon2 |
| IA | `@anthropic-ai/sdk` (agente com tool calling), OpenAI (embeddings) |
| Dados | PostgreSQL 16 + pgvector, Redis + BullMQ |
| Observabilidade | Sentry, `nestjs-pino` (logs estruturados) |
| Infra / DX | pnpm + Turborepo, Docker Compose, Terraform (GCP), GitHub Actions |

## Qualidade e testes

- **CI** sobe um Postgres limpo e reproduz o bring-up completo: `prisma generate` → `pgvector` → `migrate deploy` →
  papel restrito de RLS → lint → typecheck → testes unitários → testes e2e.
- **Suíte de avaliação da IA** (`pnpm --filter api eval`): sobe a aplicação inteira e roda o chat contra as APIs reais
  da Anthropic e da OpenAI em 4 categorias: acerto de tool, grounding de RAG, alucinação (com modelo juiz) e prompt
  injection. Ela roda localmente, com as minhas chaves; no CI o job existe, mas fica desligado de propósito, porque
  este repositório público não guarda chaves de API.

## Como usei o Claude Code

Este projeto foi construído com o [Claude Code](https://claude.com/claude-code) como par de programação. As decisões
de produto e de arquitetura são minhas; o Claude acelerou a implementação, e cada mudança passou por revisão, testes
e CI antes do merge. O processo está todo versionado no repositório:

1. **Contexto do projeto em [`CLAUDE.md`](CLAUDE.md).** Arquitetura, regras de multi-tenancy, comandos e invariantes
   que não podem ser quebradas (por exemplo, "nenhuma tool de IA aprova envio"). É o mesmo documento que serve de
   onboarding para uma pessoa nova no projeto.
2. **Spec antes de código.** Cada fase grande começou com um design e um plano em tarefas pequenas, revisados antes da
   implementação: [`docs/superpowers/specs/`](docs/superpowers/specs/) e [`docs/superpowers/plans/`](docs/superpowers/plans/).
3. **Revisão por subagentes especializados.** Revisores de arquitetura, banco, segurança, RAG e avaliação de IA deram
   pareceres por escrito antes das fases críticas: [`docs/planning/reviews/`](docs/planning/reviews/). Os agentes
   usados estão em [`.claude/agents/`](.claude/agents/).
4. **Commits pequenos e testados.** 210 dos 261 commits têm coautoria do Claude registrada; todos passaram pelo
   mesmo CI de lint, typecheck e testes.
5. **IA avaliada como código.** A suíte de eval trata o comportamento do agente como algo que se testa, com casos de
   prompt injection, e não como "parece funcionar".

## Começando

```bash
pnpm install
docker compose -f infra/docker/docker-compose.yml up -d   # Postgres (pgvector) + Redis
cp .env.example .env                                        # ajuste os segredos
pnpm db:migrate
pnpm dev                                                    # web :3001, api :3000
```

`GET http://localhost:3000/health` responde `200 OK` quando API e banco estão de pé.

```bash
pnpm lint && pnpm typecheck && pnpm test   # via Turborepo
pnpm test:e2e                              # precisa de Postgres + Redis
pnpm --filter api eval                     # avaliação da IA (precisa de ANTHROPIC_API_KEY e OPENAI_API_KEY)
```

## Documentação

- [`CLAUDE.md`](CLAUDE.md): guia de arquitetura completo
- [`docs/planning/PRD.md`](docs/planning/PRD.md): PRD e arquitetura técnica
- [`docs/planning/sprint-1-2-plan.md`](docs/planning/sprint-1-2-plan.md): log de decisões das primeiras fases

---

Feito por [Pâm Ascef](https://github.com/ascef182), desenvolvedora full stack.
