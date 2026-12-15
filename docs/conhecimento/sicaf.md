# SICAF — o que é e como o OpsMind usa

O SICAF (Sistema de Cadastramento Unificado de Fornecedores) é o cadastro de quem vende para o governo federal
e para os órgãos que usam o Compras.gov.br. Ele é dividido em 6 níveis, definidos pela IN SEGES/MP nº 3/2018.
No código, este conhecimento vive em `packages/shared-types/src/sicaf.ts` (`SICAF_LEVEL_INFO`).

| Nível | Nome | O que comprova | Certidões que cobre no checklist |
|---|---|---|---|
| 1 | Credenciamento | CNPJ, dados do fornecedor, contato principal e endereço, responsável legal, responsável pelo cadastro, linhas de fornecimento (material ou serviço) | — |
| 2 | Habilitação jurídica | Ato constitutivo (para MEI, o CCMEI) | — |
| 3 | Regularidade fiscal e trabalhista federal | Receita/PGFN, FGTS, Justiça do Trabalho | CND federal, CRF do FGTS, CNDT |
| 4 | Regularidade fiscal estadual, distrital e municipal | Débitos do estado e do município | Estadual, Municipal |
| 5 | Qualificação técnica | Atestados de capacidade técnica | — (atestados são vinculados à parte) |
| 6 | Qualificação econômico-financeira | Balanço e certidão de falência | Falência |

## Regra da CND federal

- As certidões de regularidade perante a Fazenda Nacional passaram a ser emitidas só pela internet.
- Para fornecedor cadastrado no SICAF, a CND federal é obtida automaticamente, por interoperabilidade entre os
  sistemas, desde que o CPF ou CNPJ esteja em situação regular e ativa na Receita Federal.
- A certidão positiva com efeitos de negativa (CPEN) emitida por força de decisão judicial deve ser incluída no
  sistema pelo próprio fornecedor (Portaria Conjunta RFB/PGFN nº 103/2021, que altera a nº 1.751/2014).

## MEI

- O CCMEI substitui o contrato social no nível 2.
- O MEI é dispensado de balanço patrimonial (LC 123/2006, art. 68), mas a certidão de falência pode ser exigida.
- O nível 5 costuma ser dispensável na revenda de bens; preencha quando houver o primeiro atestado.

## Como o OpsMind usa

- `sicaf_levels` guarda a situação de cada nível e a validade que o SICAF mostra. Nível `VALIDADO` exige validade.
- No checklist de habilitação de uma licitação, um requisito do tipo certidão conta como atendido quando o nível
  que o cobre está validado com validade até a data da sessão, mesmo sem a certidão cadastrada à parte
  (`procurementReadiness`, `sicafCoverage`).
- `sicaf_profiles` é a ficha do credenciamento. Tem CPF e conta bancária: fica só no banco local, nunca em seed
  ou arquivo versionado. Leitura MANAGER+, escrita ADMIN+, e a auditoria grava só os nomes dos campos.
