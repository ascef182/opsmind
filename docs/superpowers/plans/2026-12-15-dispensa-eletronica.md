# Dispensa eletrônica — radar no PNCP, margem e ciclo até o pagamento

Objetivo: achar dispensas eletrônicas que um MEI de varejo consegue ganhar, decidir rápido se vale (margem e caixa),
cotar com fornecedor que fatura a prazo e acompanhar até o dinheiro entrar. Só dispensa (Lei 14.133, art. 75), por
enquanto.

## Já feito (branch `claude/project-thread-pwbqtp`)

- `PncpGatewayService` (`packages/integrations/src/pncp-gateway.ts`): API pública do PNCP, modalidade 8 com proposta
  aberta e itens por compra. Sem chave. Parâmetros que entram na URL são validados.
- `evaluateDispensaMargin` (`packages/shared-types/src/dispensa-margin.ts`): receita, custo (fornecedor + frete + outros +
  taxa do cartão), margem em bp, menor lance que mantém a margem mínima, dias de caixa descoberto e motivos de descarte.

## Próximos passos

1. **Política da organização** (`DispensaPolicy` gravada por org): UFs, palavras-chave por CNAE, faixa de valor, margem
   mínima, caixa e crédito disponíveis. Leitura MANAGER+ (dado financeiro), edição ADMIN+.
2. **Radar no worker** (`pncp-dispensa-scan`, a cada 2h em horário comercial): pagina o PNCP, filtra por palavra-chave e
   prazo, busca itens e grava cada compra como `ProcurementOpportunity` em `RADAR` com `modality = DISPENSA`.
   Migration: `source = 'PNCP'` + `source_ref` (número de controle) com UNIQUE `(organization_id, source_ref)`;
   `proposal_closes_at timestamptz` (o prazo de dispensa é hora, não dia). Itens em `procurement_items`
   (quantidade, unidade, valor estimado, ME/EPP). Rede fora da transação, como `lead-scrape-processor`.
   Nunca regride status de uma oportunidade que alguém já moveu.
3. **Fornecedores e cotações**: `Supplier` + `SupplierQuote` por item (custo unitário, frete, prazo de faturamento,
   validade, link). Cotação sem prazo de faturamento nunca torna a oportunidade viável. A busca de fornecedor reusa as
   fontes de leads (Apify/Explorium) com segmento "distribuidor/atacado" + produto.
4. **Ciclo da dispensa**: depois de `GANHA`, etapas `EMPENHO → PEDIDO_FORNECEDOR → ENTREGA → NOTA_FISCAL → ATESTE → PAGO`,
   cada uma com data e histórico (mesmo padrão de `ProcurementStatusChange`), alertas de prazo de entrega e de pagamento
   atrasado.
5. **MCP / tools de IA** (só leitura e sugestão, como o resto do OpsGov): `search_dispensas`, `evaluate_dispensa_margin`,
   `list_dispensa_pipeline`. Enviar proposta e dar lance ficam com a pessoa, no portal de compras, com login gov.br.

## Fora do escopo

Automatizar lance ou envio de proposta nos portais (exige login gov.br da pessoa e é ato jurídico dela).
