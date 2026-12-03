# Fluxo de Caixa: rodada de integridade (16/11/2026)

Sem commit, sem push, sem migração/backfill em dev ou produção. Migração nova `20261231_fluxo_integridade` (+ `.down`) aplicada SÓ em bancos `_teste`.
Contrato dos novos campos: `apps/restaurant/server/src/modulos/fluxo-caixa/CONTRATOS-LIQUIDACAO.md` (seção 7) e `README.md`.

## Antes x depois

| Item | Antes | Depois |
|---|---|---|
| Venda em dinheiro com `FLUXO_CAIXA_LEDGER=0` | `espelhar()` voltava `null` antes de marcar a origem; filial seguia COMPLETE | marca a origem faltante (PARTIAL), registra pendência `LEDGER_DESLIGADO` e a verificação do caixa a acha mesmo sem o gancho |
| Movimento físico sem journal | nada comparava `caixa_movimento` x journal | verificação incremental por filial (`fluxo_verificacao_filial`), pendências em `fluxo_pendencia`, PARTIAL `LEDGER_MOVEMENTS_MISSING` com ids; `data_quality.ledger_sources` |
| STALE | só por 72 h sem journal ou estado gravado; sem chamador de produção | evento pendente além do prazo (6 h, `FLUXO_CAIXA_SYNC_PRAZO_HORAS`) ou marca da integração; chamadores reais; filial fechada nunca é STALE |
| Recuperação do STALE | só `declararFiliaisCompletas` | automática por comprovação (journal achado, reprocesso, backfill, `reconciliarFiliais`); venda nova não limpa |
| Vínculo de pagamento estornado | só sinalizado (`VINCULO_ORIGEM_INVALIDADA`) | desfeito pelo sistema (autoria SISTEMA), journal revertido, linha volta a Não classificado; sem saída de dinheiro |
| Fundo de troco | invisível no ledger (sem explicação para a gaveta) | `cash_drawer` na conta CAIXA: fundo, gaveta esperada e conferência com o ledger (sem movimento falso) |

## Decisões (e por quê)

1. **Pendência persistida + checkpoint** (uma migração): sem tabela não há como saber "o que já foi conferido" nem manter o histórico do que está pendente. Checkpoint só avança até o que foi criado há mais de 300 s (`FLUXO_CAIXA_VERIFICACAO_ATRASO_SEG`) porque um id menor pode confirmar depois de um maior; o recente é relido.
2. **Precedência PARTIAL > STALE > COMPLETE** (a mesma de antes, agora documentada): PARTIAL = números incompletos (mais forte); STALE = números possivelmente atrasados. `reasons[]` guarda todos os motivos com `category` COVERAGE|SYNC; `sync_issue_branches` mostra o SYNC mesmo quando o estado é PARTIAL. Consequência: hoje, com `ORIGENS_SEM_ADAPTADOR_PADRAO` não vazia, toda filial é PARTIAL; o STALE aparece em `reasons`/`sync_issue_branches`, não como estado principal. Ver pergunta 1.
3. **Marca x evento**: `marcarFilialDefasada(filialId)` = marca (STALE na hora, uma por filial); com `evento` = pendência de um fato (STALE só depois do prazo). A marca só fecha em `reconciliarFiliais` (rotina/CLI, `declararFiliaisCompletas`, fim de backfill sem erro) quando não há evento pendente e a verificação do caixa está limpa.
4. **Autoria de sistema no vínculo**: `fluxo_extrato_vinculo.desfeito_automatico` (boolean) + `desfeito_por_id` nulo (a tabela exigia usuário; CHECK e função do gatilho trocados na migração). API: `undone_by_system`. O `.down` recusa com vínculo desfeito pelo sistema (perderia a autoria).
5. **Cancelamento x estorno financeiro**: desfazer o vínculo nunca cria saída. O PIX creditado continua no saldo como Não classificado (a devolver). O débito do banco depois é outra linha de extrato, classificada normalmente (testado).
6. **PIX/crediário continuam na lista**. Não removi nada (ver "Critérios do PIX").
7. **Fundo de troco**: nenhum movimento/journal novo. Consulta de conferência em `/accounts` (conta CAIXA de filial): `opening_cash_float`, `expected_drawer` (= fundo + movimentos físicos das sessões abertas), `ledger_journals_net` e `difference` (0.00 = ledger fecha com a gaveta). O saldo do ledger da conta CAIXA continua sem o fundo (por decisão: é saldo inicial físico, não receita nem recebimento).
8. `NO_RECENT_EVENTS` e `FLUXO_CAIXA_STALE_HORAS` removidos (a regra de 72 h deixou de existir). O backoffice ainda tem o rótulo `NO_RECENT_EVENTS` (inofensivo).

## Critérios do PIX (item 4): provado x falta

Mantido na lista (PARTIAL). Provado com banco: recebimento bancário sem identificação (Não classificado), liquidação parcial (vínculo de 100 em linha de 150), cancelamento de venda após vínculo, estorno, devolução (débito posterior como outra linha), reprocessamento/idempotência, duplicidade extrato x origem (candidatos, rodada anterior), falha de integração (ledger desligado/adaptador). Falta para retirar SÓ o PIX (separando voucher/transferência):
- ligar o evento de estorno/cancelamento (`invalidarVinculosDoPagamentoTolerante`) nos módulos de venda e crediário e registrar a rotina no `rotinas/agendador.ts` (arquivos de outras frentes; hoje só CLI/varredura);
- atraso de pagamento: o diagnóstico `*_PAGAMENTO_SEM_EXTRATO` existe e o prazo é configurável, mas não há política de baixa/cobrança nem teste com dados reais;
- prova de volume (200 filiais) e comparação com dados reais.

## Testes (bancos `_teste` próprios; um arquivo por vez, `--test-concurrency=1`)

Novos: `fluxo-caixa-integridade.test.ts` (13) e `fluxo-caixa-vinculo-invalidacao.test.ts` (6); `banco/migracoes.test.ts` ganhou o teste de ida/volta/recusa da 20261231 e a linha da lista. `fluxo-caixa-consolidacao.test.ts`: o teste da regra de 72 h foi reescrito para a regra nova (era a regra antiga, removida por decisão do usuário). Resultado final no relatório da sessão.

## O que não foi validado
- Backoffice não visto no navegador; aplicação da 20261231 em dev/produção (não autorizada).
- Cargas de 200 filiais: a verificação lê só acima do checkpoint, mas a primeira execução em base com histórico varre uma vez todos os movimentos físicos sem journal (esperado: o backfill pendente aparece).
- Agendamento da rotina e ganchos de estorno nos módulos de venda/crediário.

## Perguntas de regra
1. STALE como estado principal: manter PARTIAL > STALE (como está) ou STALE > PARTIAL para a filial com os dois? Hoje o STALE só vira estado principal depois que a lista de origens sem adaptador esvaziar.
2. Prazo padrão de 6 h para evento pendente está certo? E 300 s de atraso do checkpoint?
3. Fundo de troco: o saldo do ledger da conta CAIXA deve passar a incluir o fundo (exigiria um saldo de abertura por sessão, o que hoje a imutabilidade da abertura não permite) ou fica como está (fundo só em `cash_drawer`)?
4. Quem liga o evento de estorno no módulo de venda/crediário e o agendador (1 a 3 linhas cada)?
