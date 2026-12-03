# Fluxo de Caixa: rodada final do servidor da Fase 4 (19/11/2026, SEM commit, sem migracao nova)

Contrato aditivo: apps/restaurant/server/src/modulos/fluxo-caixa/CONTRATOS-LIQUIDACAO.md secao 11 (JSON, erros, tabela de sinais).

## Decisoes aplicadas
1. GET /reconciliation: last_undone_link por linha (1 consulta por pagina, DISTINCT ON).
2. reject/investigate/reopen: gerenciar OU conciliar; configurar_alcadas e aprovar_conciliacao seguem especificas. Periodo encerrado: o modulo nao tem fechamento; o corte do saldo de abertura e o unico conceito e agora responde 409 PERIOD_LOCKED em confirmar/desfazer/rejeitar/investigar/reabrir (achado documentado).
3. Lote: so STRONG unica, valor inteiro, fora de REJECTED/INVESTIGATION (422 BATCH_ITEM_NOT_ELIGIBLE), revalidada tambem ao executar aprovacao de lote.
4. Politica vigente: FOR SHARE na decisao, policy.version, policy_version (confirmar/lote), expected_version (PUT, lock advisory por empresa), 409 POLICY_CHANGED; aprovacao pendente com politica mudada nao executa e e RECUSADA (selo guardado na evidencia do SOLICITAR; sem migracao).
5. Saldo: convencao de sinais conferida, NAO estava invertida. Defeito achado: dois OFX distintos no mesmo corte: so o ultimo aparecia (o anterior sumia da conferencia). Corrigido em agrupar(): OFX por (corte, valor); MANUAL segue "mais recente corrige".

## Tabela de sinais: ver CONTRATOS-LIQUIDACAO.md 11.7 (testes (i)-(iv) em fluxo-caixa-saldo-conferido.test.ts).

## Evidencias (DB_NAME_TESTE=fluxo_caixa_fin_teste, um arquivo por vez)
conciliacao-b 27/27 (12 novos), saldo-conferido 30/30 (5 novos), conciliacao 11, extrato 21, api 19, consolidacao 17, integridade 13, vinculo-invalidacao 6, resumo 8, servico 17, adaptadores 12, boleto 18, cartao-itens 10, cartao-chargeback 12. Restantes (ajuste-tecnico, usuario.permissoes, cartao.api, cartao.fluxo, caixa.calculo, boleto.api, banco/migracoes) no log scratchpad/resultados.txt. tsc: sem erros fora de modulos/shows (outra frente).
Testes existentes de lote (itemManual) foram reescritos para pares fortes (decisao 3 muda o comportamento); nenhum afrouxado.

## Acrescimo: rastro de autoria dos vinculos (19/11/2026, sem commit, sem migracao)
- Verificado com banco: sugerido_por_*, aprovacao_id, aprovado_por_id/2_id JA eram gravados (SUPERVISOR direto = confirmador e aprovador; aprovacao = solicitante em criado_por_id + votos na ordem; DUPLA = 2). Faltava expor.
- Exposto em GET /reconciliation: links[].approval_id/suggested_by/confirmed_by/approved_by (com nomes, 1 consulta por pagina) e history[].user_name/approvers. evidencia do CONFIRMAR direto do supervisor passou a levar approvers.
- approve: campo duplicate_vote (200 sem efeito para o mesmo aprovador). Contrato: CONTRATOS-LIQUIDACAO.md 11.8.
- Teste novo em fluxo-caixa-conciliacao-b.test.ts (DB fluxo_caixa_aut_teste): 28/28; tsc --noEmit limpo.
