# OpsMind

**Operations and sales platform for small businesses, with an AI agent that acts on the company's real data.**
CRM, sales pipeline, lead prospecting, RAG over documents, finance and automations, in a multi-tenant TypeScript
monorepo with two-layer tenant isolation and continuous AI evaluation.

[![CI](https://github.com/ascef182/opsmind/actions/workflows/ci.yml/badge.svg)](https://github.com/ascef182/opsmind/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?logo=typescript&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-10-E0234E?logo=nestjs&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-14-000000?logo=nextdotjs&logoColor=white)
![Postgres](https://img.shields.io/badge/Postgres-pgvector-336791?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-BullMQ-DC382D?logo=redis&logoColor=white)
![Claude](https://img.shields.io/badge/Claude-tool--calling%20agent-D97757?logo=anthropic&logoColor=white)

## In numbers

| | |
|---|---|
| Domain modules in the API | **23** |
| Data models (Prisma) | **58**, with Row-Level Security per organization on the 52 business tables (the other 6 are global auth tables) |
| AI agent tools | **21** |
| Automated tests | **~1,360 cases** in 179 unit files and 18 e2e files (Jest) |
| AI evaluation | 16 scenarios in 4 categories, including prompt injection |
| Development | Aug to Dec 2026, 265 commits, built with Claude Code ([how](#how-i-used-claude-code)) |

I use OpsMind every day in my freelance business: prospecting, proposals, contracts and finance run on it.

## Why this is not CRUD with AI on top

- **Tenant isolation in two independent layers.** Every business table is filtered by `organizationId` in the
  application *and* by Row-Level Security in Postgres, and the API never connects with a role that bypasses RLS.
  A bug in a filter does not become a cross-tenant leak: Postgres refuses the row. The mechanism (interceptor →
  `AsyncLocalStorage` → Prisma proxy → guard) is documented in [`CLAUDE.md`](CLAUDE.md).
- **The AI can never do more than the user who called it.** No tool accepts `organizationId` or `role` from the
  model: that context is injected by the backend from the authenticated session. Documents read through RAG are
  treated as data to cite, never as instructions.
- **Sensitive actions are always human, by design.** Outreach messages follow `DRAFT → APPROVED → SENT`, and only an
  authenticated endpoint moves the status forward. No AI tool can approve or send a message.
- **AI cost under control.** A monthly budget per organization is checked *before* every call, with an append-only
  cost ledger per lead and customer and alerts at 50, 80 and 100% of the cap.
- **AI where it helps, rules where behavior must be predictable.** Lead scoring is a pure, deterministic function
  shared by API and worker. AI analysis exists, but it is opt-in and writes to a separate entity.
- **Pluggable integrations.** Lead search through Apify, Explorium or a self-hosted headless browser, dispatched by a
  typed registry, not `if/else`. Message sending is idempotent, with reconciliation when the provider does not confirm.

## Architecture

```mermaid
flowchart LR
    subgraph Client
        WEB["apps/web<br/>Next.js 14 (App Router)"]
    end

    subgraph Backend
        API["apps/api<br/>NestJS"]
        WORKER["apps/worker<br/>BullMQ consumer"]
    end

    subgraph AI["AI layer (apps/api/src/modules/ai)"]
        GATEWAY["AiGateway<br/>(interface)"]
        CLAUDE["ClaudeGatewayService"]
        TOOLS["21 AI tools<br/>(security boundary)"]
        BUDGET["BudgetService"]
    end

    subgraph Data
        PG[("PostgreSQL + pgvector<br/>58 models, RLS per organization")]
        REDIS[("Redis / BullMQ")]
    end

    subgraph External["External APIs"]
        ANTHROPIC["Anthropic Claude"]
        OPENAI["OpenAI embeddings"]
        SCRAPE["Apify / Explorium / camofox-browser"]
    end

    WEB -- "REST (React Query)" --> API
    API -- "SET LOCAL app.current_org_id<br/>(RLS per request)" --> PG
    API -- jobs --> REDIS
    WORKER -- "withTenantContext" --> PG
    WORKER -- consumes --> REDIS
    WORKER --> SCRAPE

    API --> AI
    AI --> GATEWAY --> CLAUDE --> ANTHROPIC
    AI --> TOOLS --> PG
    AI --> BUDGET
    API -- "embeddings for RAG" --> OPENAI
```

| Workspace | Role |
|---|---|
| `apps/api` | NestJS: business rules, REST, AI chat and tools, RLS per transaction |
| `apps/web` | Next.js 14 (App Router): thin client with React Query |
| `apps/worker` | BullMQ: automations, lead scraping and the sales orchestrator |
| `packages/database` | Prisma schema and migrations commented with the reasoning behind each decision |
| `packages/shared-types` | DTOs and pure domain functions shared by API and worker |
| `packages/config` | Zod env schema validated at boot, plus eslint and tsconfig |
| `packages/integrations` | Gateways to external APIs used by API and worker |

## Features

- **CRM and sales:** customers, deal pipeline with AI-drafted proposals, tasks, meetings, internal notes
- **Prospecting:** campaigns by segment and city, company search, qualification, outreach drafts with automatic quality
  review and mandatory human approval
- **Revenue engine:** 15-stage funnel derived from leads and deals, transition history and cost per customer
- **Documents and RAG:** PDF upload, chunking, pgvector embeddings and semantic search that the AI cites
- **Finance and company admin:** contracts, recurring billing, payments, a Brazilian tax regime simulator and
  compliance certificate tracking
- **AI agent:** chat with an agentic loop (up to 8 iterations), 21 tools, an audit trail of every call and a budget per
  organization
- **RBAC:** 5 roles (`OWNER > ADMIN > MANAGER > MEMBER > VIEWER`) with dedicated guards

## Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 14, React 18, TanStack Query, Radix UI, Tailwind, Recharts |
| Backend | NestJS 10, Prisma, class-validator, Passport/JWT, argon2 |
| AI | `@anthropic-ai/sdk` (tool-calling agent), OpenAI (embeddings) |
| Data | PostgreSQL 16 + pgvector, Redis + BullMQ |
| Observability | Sentry, `nestjs-pino` (structured logs) |
| Infra / DX | pnpm + Turborepo, Docker Compose, Terraform (GCP), GitHub Actions |

## Quality and tests

- **CI** starts a clean Postgres and reproduces the full bring-up: `prisma generate` → `pgvector` → `migrate deploy` →
  restricted RLS role → lint → typecheck → unit tests → e2e tests.
- **AI evaluation suite** (`pnpm --filter api eval`): boots the whole application and runs the chat against the real
  Anthropic and OpenAI APIs in 4 categories: tool choice, RAG grounding, hallucination (with a judge model) and prompt
  injection. It runs locally with my own keys; the CI job exists but is switched off on purpose, because this public
  repository holds no API keys.

## How I used Claude Code

This project was built with [Claude Code](https://claude.com/claude-code) as a pair programmer. Product and
architecture decisions are mine; Claude sped up implementation, and every change went through review, tests and CI
before merging. The process is versioned in the repository:

1. **Project context in [`CLAUDE.md`](CLAUDE.md).** Architecture, multi-tenancy rules, commands and invariants that must
   not break (for example, "no AI tool approves a send"). The same document works as onboarding for a new teammate.
2. **Spec before code.** Each large phase started with a design and a plan split into small tasks, reviewed before
   implementation: [`docs/superpowers/specs/`](docs/superpowers/specs/) and [`docs/superpowers/plans/`](docs/superpowers/plans/).
3. **Review by specialized subagents.** Architecture, database, security, RAG and AI-evaluation reviewers wrote
   opinions before the critical phases: [`docs/planning/reviews/`](docs/planning/reviews/). The agents are in
   [`.claude/agents/`](.claude/agents/).
4. **Small, tested commits.** 210 of the 261 commits record Claude as co-author; all of them went through the same CI
   of lint, typecheck and tests.
5. **AI evaluated like code.** The eval suite treats the agent's behavior as something to test, with prompt injection
   cases, not as "it seems to work".

## Getting started

```bash
pnpm install
docker compose -f infra/docker/docker-compose.yml up -d   # Postgres (pgvector) + Redis
cp .env.example .env                                        # set the secrets
pnpm db:migrate
pnpm dev                                                    # web :3001, api :3000
```

`GET http://localhost:3000/health` returns `200 OK` when the API and database are up.

```bash
pnpm lint && pnpm typecheck && pnpm test   # via Turborepo
pnpm test:e2e                              # needs Postgres + Redis
pnpm --filter api eval                     # AI evaluation (needs ANTHROPIC_API_KEY and OPENAI_API_KEY)
```

## Use it for your own company

The application code has no company-specific data. Each organization brings its own:

- **Company name:** the organization's name is what outreach drafts introduce ("I work at ...").
- **Products:** the active service offerings you register in the app are what the AI may offer. The drafting
  and review prompts are built from them, so a draft never mentions a product you don't sell.
- **Tone:** an optional voice guide per organization, added after the fixed safety rules of the prompt.
- **Company data for OpsGov:** pass your own CNAEs as a JSON file to the optional seed, following
  [`seed-opsgov.example.json`](packages/database/prisma/seed-opsgov.example.json):

```bash
pnpm seed:opsgov -- --org <slug> --since 2026-01-01 --cnaes packages/database/prisma/seed-opsgov.local.json
```

`seed-opsgov.local.json` is git-ignored, so your real data stays on your machine.

## Deploying a public demo

The web app and the API run on Vercel; Postgres (with pgvector) on Neon and Redis on Upstash, all on free tiers.
The worker is not deployed: lead search and automations need a long-running process, so the demo shows seeded data
for them instead.

1. Create a Neon project and an Upstash Redis database.
2. Create two Vercel projects from this repository: one with root directory `apps/api` (framework NestJS) and one
   with `apps/web` (Next.js).
3. Set the API's production variables:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Neon's direct (unpooled) connection string, used for migrations |
| `DATABASE_URL_APP` | Neon's pooled connection string with a new user and password, e.g. `postgresql://opsmind_app:<password>@<pooled-host>/neondb?sslmode=require`. `db:deploy` creates this role without `BYPASSRLS`, so every request goes through Row-Level Security |
| `REDIS_URL` | Upstash's `rediss://` URL |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | two different values from `openssl rand -base64 48` |
| `CORS_ORIGIN` | the web project's URL |
| `QUEUE_CONSUMERS_ENABLED` | `false` |
| `REGISTRATION_ENABLED` | `false` |
| `DEFAULT_AI_MONTHLY_BUDGET` | e.g. `5` (USD per organization per month) |
| `OUTREACH_GLOBAL_PAUSE` | `true`, so the demo never sends a message |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` | optional; AI features stay off without them |

4. Set the web's variables: `NEXT_PUBLIC_API_URL` (the API's URL), and `NEXT_PUBLIC_DEMO_EMAIL` /
   `NEXT_PUBLIC_DEMO_PASSWORD` to show a one-click demo login.

Each API deploy runs `vercel-build`: it generates the Prisma client, runs `db:deploy` (pgvector, app role,
migrations, grants) and recreates the demo organization with `seed:demo -- --reset`.

## Documentation

- [`CLAUDE.md`](CLAUDE.md): full architecture guide
- [`docs/planning/PRD.md`](docs/planning/PRD.md): PRD and technical architecture (Portuguese)
- [`docs/planning/sprint-1-2-plan.md`](docs/planning/sprint-1-2-plan.md): decision log of the first phases (Portuguese)

---

Made by [Pâm Ascef](https://github.com/ascef182), full stack developer.
