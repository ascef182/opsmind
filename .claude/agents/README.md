# Subagentes do Claude Code usados neste projeto

**Fonte:** [github.com/affaan-m/ECC](https://github.com/affaan-m/ECC) (licença MIT, © 2026 Affaan Mustafa).
O ECC traz 68 subagentes para várias linguagens. Aqui ficaram só os 18 que fazem sentido para a stack do
OpsMind (TypeScript, Next.js, NestJS, Prisma, Postgres + pgvector). Nenhum roda como hook automático: cada um é
chamado de forma explícita durante o desenvolvimento.

## Como eles entram no fluxo

Antes de cada fase grande, os revisores especializados leram o plano e o código e deram um parecer por escrito.
Esses pareceres estão em [`docs/planning/reviews/`](../../docs/planning/reviews/) e as decisões que saíram deles
estão registradas nos planos de cada fase.

| Agente | Para que foi usado |
|---|---|
| `architect`, `code-architect`, `planner` | Desenho dos módulos e quebra de cada fase em passos pequenos |
| `database-reviewer` | Schema Prisma, Row-Level Security e isolamento entre organizações |
| `security-reviewer` | RBAC, autenticação e fronteira de segurança das tools de IA |
| `rag-pipeline-reviewer` | Chunking, embeddings e qualidade da busca semântica |
| `agent-evaluator` | Desenho da suíte de avaliação da IA (tool-accuracy, grounding, prompt injection) |
| `typescript-reviewer`, `react-reviewer`, `code-reviewer` | Revisão de código antes de cada merge |
| `tdd-guide`, `e2e-runner`, `pr-test-analyzer` | Testes primeiro e cobertura dos fluxos ponta a ponta |
| `code-simplifier`, `refactor-cleaner`, `performance-optimizer` | Limpeza e performance |
| `build-error-resolver`, `a11y-architect` | Erros de build e acessibilidade da UI |

## Nota de segurança

Cada agente traz um bloco de defesa contra prompt injection (não seguir instruções vindas de conteúdo de
terceiros e tratar dados externos como não confiáveis). Isso é coerente com a seção 14 do PRD do OpsMind.
