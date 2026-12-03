# Fase 4 (conciliação) — Etapa A: conciliação de saldos (16/11/2026)

SEM commit, sem push, sem deploy. Migração `20270102_fluxo_conciliacao_saldo` aplicada SÓ em bancos `_teste` isolados (`fluxo_caixa_sal_teste`, apagado pelo harness). Nada rodou em `restaurante` nem em produção; sem backfill.
Contrato: `apps/restaurant/server/src/modulos/fluxo-caixa/CONTRATOS-LIQUIDACAO.md` seção 9; README (seção "Etapa A"); `docs/plano_fluxo_caixa_multifilial/07` seção 8.

## Decisões de produto aplicadas (usuário) e como ficaram
1. Origem do saldo: AMBAS. OFX (LEDGERBAL/AVAILBAL, prioridade 1) gravado pela própria importação; manual (`fluxo_caixa.saldo_conferir`, `as_of` com fuso, justificativa >= 10, usuário, auditoria = a própria linha imutável). Dois saldos no mesmo corte: ambos guardados; divergência exposta (`SALDOS_DIVERGENTES_ENTRE_FONTES`, `sources[].role`); nada sobrescreve. Idempotência por conteúdo (conta + origem + corte + valores): o mesmo OFX 10x = 1 saldo (TC-16).
2. Três saldos separados: `balances.ledger` (contábil do sistema), `balances.bank` (LEDGERBAL/informado), `balances.available` (AVAILBAL/informado, fora da conta).
3. Tolerância zero; diferença = trânsito identificado + não importado + residual (fecha em centavos); estados explícitos; `CONFERIDO_COM_TRANSITO` != `CONCILIADA`. Prazo de trânsito (2 dias úteis, env) só alerta. Nenhuma correção automática, nenhum journal.
4. `reconciled_through` e `unreconciled_accounts` reais; `reconciliation` por conta; PARTIAL só com diferença provada.
5. Escopo/permissões da API existente (403 SCOPE_FORBIDDEN com auditoria), idempotência, sem journal.

## Escolhas minhas (a confirmar)
- Sinal do trânsito: o item em trânsito é um lançamento que JÁ está no ledger e o banco ainda não mostra; `adjustment_to_bank` é o oposto do valor no ledger. Assim o exemplo 15.000 / -2.000 / 13.000 vale com ledger 15.000 incluindo um +2.000 que o banco não mostra (e o espelho: ledger 13.000, banco 15.000, ajuste +2.000 para um pagamento já registrado e ainda não debitado).
- "Não importado" é ATRIBUÍDO (não provado) só para saldo DIGITADO com o extrato atrasado (sem linha, ou última linha > 3 dias corridos do corte): nesse caso a diferença sobra em `not_imported` e o estado é `EXTRATO_DESATUALIZADO`. Saldo do OFX nunca é "atrasado".
- Estado extra `CONFERIDO_COM_PENDENCIAS` (diferença zero, sem trânsito, mas há linha do extrato sem classificar até o corte) e `NAO_COMPARAVEL` (sem saldo de abertura até o corte). Investigação/SUGGESTED/REJECTED ficam para a Etapa B.
- Qualidade: `SALDO_NAO_INFORMADO` NÃO rebaixa (comportamento homologado). `DIVERGENTE` e `EXTRATO_DESATUALIZADO` rebaixam a PARTIAL. O estado segue o corte mais recente.
- `unreconciled_accounts` mudou de "contas sem nenhum extrato" para "contas cujo estado mais recente não é CONCILIADA" (superconjunto; o frontend só exibe o número).
- Corte do OFX: só data, ou hora 000000, = fim do dia em America/Sao_Paulo; OFX sem deslocamento = GMT. Comparação com o ledger é por DIA (o ledger tem data efetiva, não hora): saldo no meio do dia compara com o ledger do dia inteiro.
- Dias úteis = segunda a sexta (sem feriados). Prazo por ambiente, não por empresa.

## Arquivos
Novos: banco/migracoes/20270102_fluxo_conciliacao_saldo(.down).sql; fluxo-caixa/fluxo-caixa-saldo-conferido.{servico,repositorio,test}.ts; este arquivo.
Editados (fluxo de caixa): fluxo-caixa.{permissoes,esquema,controlador,rotas}.ts, fluxo-caixa-consolidacao.servico.ts (QualidadeDados, alertas), README.md, CONTRATOS-LIQUIDACAO.md, docs/plano_fluxo_caixa_multifilial/07, checkpoint.md.
Editados em outra frente (cirúrgico): conta-bancaria/conta-bancaria.extrato.ts (+`lerSaldosOfx`, só acrescenta), conta-bancaria/conta-bancaria.servico.ts (importar grava o saldo do OFX, em savepoint), banco/migracoes.test.ts (1 linha na lista + 1 teste), backoffice/src/dados/permissoes.ts (+1 chave `fluxoCaixa.conferirSaldo`).

## Evidências (banco fluxo_caixa_sal_teste, um arquivo por vez, --test-concurrency=1)
tsc --noEmit (servidor): sem erros. migracoes.test 21/21 (inclui ida/volta, down idempotente, recusa com saldo gravado, imutabilidade e CHECK). Novo fluxo-caixa-saldo-conferido 25/25. Regressão: conciliacao 11, extrato 21, fluxo-caixa.api 19, consolidacao 17, integridade 13, vinculo-invalidacao 6, resumo 8, servico 17, usuario.permissoes 8, suporte-remoto 8, cartao.api 20, cartao.fluxo 19, cheque.api 9.

## Não validado
- Cobertura do trânsito por vínculo/conciliação de cartão, antecipação, boleto e cheque (o SQL `sqlCobertoPeloExtrato`) não tem teste próprio com essas origens reais; o teste usa uma origem sem ligação possível (sempre em trânsito) e as linhas do extrato/NC/vínculo PIX.
- Volume (200 filiais): o resumo faz ~4 consultas por conta bancária a cada overview/branches/data-quality; não medido.
- Navegador/tela (Etapa D), dados reais, OFX de banco real (só OFX sintético), migração no dev.
- Transferência para o banco (COFRE -> BANCO) fica em trânsito até haver vínculo: não existe tipo de vínculo para ela.

## Perguntas de regra
1. Trânsito por empresa: o prazo deve ser configurável por empresa (hoje só ambiente)?
2. Saldo digitado sem extrato: atribuir a diferença a "não importado" (EXTRATO_DESATUALIZADO) está certo, ou deve ser DIVERGENTE puro?
3. Comparar por dia está aceitável ou o ledger precisa de hora (journal tem `effective_at`; o ledger poderia ser cortado por instante)?
4. OFX antigo (importado antes da migração) não pode ser reimportado: aceitar saldo digitado ou criar um comando de reprocessar o saldo do arquivo?
5. Depósito (COFRE -> BANCO) precisa de vínculo próprio no extrato para sair do trânsito?
