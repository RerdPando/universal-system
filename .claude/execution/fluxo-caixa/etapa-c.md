# Fluxo de Caixa: Etapa C (conciliacao), 16/11/2026, SEM commit

Autorizado: implementar e testar sem commit/push/deploy/migracao em `restaurante`. Nenhuma migracao nova (usa a 20261231 so em banco `_teste`).

## Decisoes
- Ganchos de estorno/cancelamento ligados nos 2 repositorios de outras frentes com 1 import + 1 linha cada (ver lista exata no relatorio): chamam `invalidarVinculosDoPagamentoTolerante` na MESMA transacao, em savepoint, sem efeito com `FLUXO_CAIXA_LEDGER=0`. `alterarStatus` so dispara em CANCELADO/ESTORNADO.
- Rotina nova `fluxo-caixa-rotina.ts` (`executarRotinaFluxoCaixa`): integridade + varredura de vinculos. Trava consultiva de sessao `7800000001` (unica execucao entre instancias/CLI/agendador), idempotente por vinculo (so desfaz ATIVO, relido sob trava), retomavel (erro de um pagamento = rollback so dele, fica na fila), ate 10 lotes de 200 e para sem progresso.
- Agendador: a cada 10 min, 60 s apos o boot (`rotinaFluxoCaixa` com guarda e log so quando ha efeito). Script `npm run fluxo-caixa:integridade`; o CLI antigo passou a usar a mesma rotina (com a trava).
- Invalidar nunca apaga dinheiro: reversao tecnica do journal do vinculo, linha do extrato intacta, volta a Nao classificado, sem saida.

## Evidencias
Ver o relatorio da sessao (resultados dos comandos). Teste novo: `fluxo-caixa-conciliacao.test.ts` (TC-07 x2, TC-11, ganchos reais, rollback, falha injetada, ledger desligado, 2 estornos, estorno x varredura, trava, falha no meio, reprocessar 2x).

## Nao validado / pendente
Preencher conforme o relatorio final. Sem teste de volume (200 filiais), sem execucao do agendador em processo real, sem importacao de arquivo de adquirente para o TC-07.

## Resultados (banco fluxo_caixa_etc_teste, um arquivo por vez, --test-concurrency=1; o harness apaga o banco ao fim)
tsc --noEmit sem erros. conciliacao 11/11 (novo), vinculo-invalidacao 6/6, integridade 13/13, extrato 21/21, fluxo-caixa.api 19/19, consolidacao 17/17, cartao.fluxo 19/19, boleto.api 25/25, venda-pagamento.servico 24/24, venda-pagamento.status 4/4, venda.servico 24/24, crediario.servico 22/22, crediario.api 13/13, crediario-venda 11/11, caixa/venda-caixa 9/10 (falha em "parcelado com juros...snapshot": o retrato do pagamento ganhou `cancelamento_modulo` vindo de situacaoNosModulos, outra frente; nao relacionada aos ganchos).
