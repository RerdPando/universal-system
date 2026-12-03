# Checkpoint — Fluxo de Caixa P0 (Fases 1–3)

Plano aprovado: C:\Users\Usuario\.claude\plans\precisamos-agora-implementar-uma-starry-robin.md
Doc técnico: docs/plano_fluxo_caixa_multifilial/
Escopo: banco único do servelocal; tela nova /financeiro/fluxo-caixa; sem previsão/conciliação/DFC/nuvem.

## Estado
- [x] F1a migração + ledger (database-sonnet) — feita e validada em banco isolado (15/11/2026), sem commit
- [x] F1b posting/serviço + adaptadores + backfill (backend-sonnet) — feita e testada (15/11/2026), sem commit
- [ ] F1c testes de invariante (test-deep-sonnet)
- [x] F2 consolidação/agregados/qualidade (backend-sonnet) — feita e testada (15/11/2026), sem commit
- [x] F3 API de leitura + permissões (backend-sonnet) — feita e testada (15/11/2026), sem commit
- [ ] F3 frontend

## Arquivos / evidências
F1a: apps/restaurant/server/src/banco/migracoes/20261216_fluxo_caixa_ledger.sql e .down.sql
- Tabelas: fluxo_conta, fluxo_saldo_abertura, fluxo_journal, fluxo_journal_linha, fluxo_atribuicao, fluxo_agregado_dia, fluxo_qualidade_filial.
- Regras no banco: journal nasce POSTED, só vira REVERSED pela reversão (reverses_id único); linha/atribuição/abertura imutáveis; linhas/atribuições só na transação (tx_postagem) que criou o journal; constraint triggers deferidos: >=2 linhas e soma 0 por moeda, soma das atribuições = linha; empresa consistente (conta, filial, conta_bancaria, centro de custo); source_key único por tipo.
- Contrapartida = linha sem conta (conta_id NULL + contrapartida); saldo de caixa soma só eh_caixa=1; data_efetiva (America/Sao_Paulo) gerada.
- Evidência: banco fluxo_caixa_f1_teste (nome precisa de _teste no harness): up, down, down idempotente, re-up e 22 checagens de invariantes passaram; banco apagado ao fim. Script temporário removido.
- Pendente: npm test completo do servidor não rodado; F1b (posting/adaptadores) usa a função de postagem sobre estas tabelas (insert journal+linhas numa transação).

F1b: apps/restaurant/server/src/modulos/fluxo-caixa/ (tipos, repositorio, servico = contas/abertura/saldo, postagem.servico = postar/reverter/transferirEntreContas, adaptadores, backfill + .cli, 2 arquivos de teste)
- Script: npm run fluxo-caixa:backfill [-- --aplicar] [--empresa=<id>] (sem --aplicar = simulação; idempotente)
- Ganchos (1-2 linhas, tolerantes a falha, interruptor FLUXO_CAIXA_LEDGER=0): caixa/caixa-movimento.repositorio.inserir, cartao/cartao-transacao.repositorio.registrarCreditoBancario, cartao/cartao-antecipacao.servico (criação já creditada), boleto/boleto-liquidacao.repositorio.inserir+marcarEstorno, cheque/cheque-banco.repositorio.inserirMovimento
- source_keys: caixa_movimento:<id>, cartao_recebivel:<id>, cartao_antecipacao:<id>, boleto_liquidacao:<id>, conta_bancaria_movimento:<id>, transferencia:<grupo>, reversao:<journal>
- Decisões: dinheiro físico entra na venda, PIX/cartão só na liquidação; cartão entra pelo líquido no crédito bancário do recebível; sangria/suprimento = contrapartida TRASLADO_* (CONTRAPARTIDAS_INTERNAS); transferência entre contas = journal sem contrapartida; falha do ledger => savepoint + log + fluxo_qualidade_filial PARTIAL
- Pendências para decisão: ver relatório da F1b (sangria sem depósito, PIX/crediário não-dinheiro, antecipação PROCESSANDO->CREDITADA, estorno de cartão, boleto sem conta bancária)
- Testes: DB_NAME_TESTE=fluxo_caixa_f1b_teste (servico.test 16 ok, adaptadores.test 11 ok)

## Decisão aplicada (15/11): sangria/suprimento = transferência CAIXA<->COFRE
- garantirContaCofre(filialId): conta tipo CARTEIRA, elegível a caixa, uma por filial (nome "Cofre <filial> (#id)"). Sangria = CAIXA -> COFRE; suprimento = COFRE -> CAIXA; depósito = COFRE -> BANCO via transferirEntreContas (que agora atribui cada ponta à filial da própria conta, ou à da outra ponta se a conta não tem filial; filial_id opcional explícito).
- Journal sem linha de contrapartida = transferência: nunca entra em cash_in/cash_out (vai em internal_transfers_*). CONTRAPARTIDAS_INTERNAS/TRASLADO_* removidos. Journals de sangria já gravados com TRASLADO_* (só dev) darão 409 no replay: reverter e refazer, ou recriar o banco do dev.

## F2 (consolidação) — arquivos em modulos/fluxo-caixa/
- fluxo-caixa-escopo.servico.ts (autorização de escopo), fluxo-caixa-consolidacao.repositorio.ts/.servico.ts (leitura direto do ledger), fluxo-caixa-agregados.servico.ts (fluxo_agregado_dia), fluxo-caixa-qualidade.servico.ts, fluxo-caixa.datas.ts
- Agregados: RECOMPUTAR por empresa sob demanda (apaga+regrava, trava consultiva, revision+1, ultimo_journal_id); sem atualização incremental ao postar. A API NÃO lê a tabela (lê o ledger), então projeção defasada nunca vira número errado. CLI: npm run fluxo-caixa:recomputar [-- --empresa=<id>].
- Qualidade: filial sem registro = PARTIAL (NO_QUALITY_RECORD); marcarOrigemFaltante = PARTIAL; STALE por estado gravado ou, se o período alcança hoje, último lançamento > FLUXO_CAIXA_STALE_HORAS (padrão 72). COMPLETE só por declararFiliaisCompletas (CLI: fluxo-caixa:backfill -- --aplicar --declarar-completa, só se não houve erro nem pendência).
- Reversão é lançamento próprio (entrada revertida aparece como saída no dia da reversão). Abertura com corte no meio do período aparece em opening_adjustments (closing = opening + net + internal_transfers_net + opening_adjustments, sempre).
- "Não alocado" = linhas sem fluxo_atribuicao + aberturas de contas sem filial (banco da empresa).
- Regra de escopo: filial = só as dele; empresa/grupo = só se trabalha em TODAS as filiais da empresa; conta de filial = se tem a filial; conta sem filial (banco) = regra da empresa. Negado = 403 SCOPE_FORBIDDEN (igual para o inexistente) + auditoria de acessos negados (ADR 054). Movimento de fora do alcance = 404.

## F3 (API) — /financeiro/fluxo-caixa (GET): overview, timeline, movements, movements/:id, scopes, accounts, branches, data-quality
- aplicacao.ts (após /contas-bancarias): exigirAutenticacao + exigirRecurso('financeiro'); mapa-recursos.ts ('/financeiro/fluxo-caixa' no módulo financeiro); permissões fluxo_caixa.visualizar|gerenciar no catálogo (usuario/permissoes.catalogo.ts = onde são semeadas; sementes.servico.ts o lê; admin recebe todas); suporte-remoto/perfis.ts proíbe 'fluxo_caixa.'.
- Erros {error:{code,message,correlation_id,retryable[,field]}}; 401 e 403 de licença continuam no formato antigo {erro} (middleware compartilhado).
- Sem openapi do servelocal no repo (docs/ do server só tem contratos externos do control-plane) e sem pasta de ADR: decisões registradas aqui.
- Testes (DB_NAME_TESTE=fluxo_caixa_f2_teste): fluxo-caixa-consolidacao.test.ts (15), fluxo-caixa.api.test.ts (19), adaptadores (TC-05 reescrito) e servico.
- Pendente: tela (frontend); permissão gerenciar ainda sem rota; conciliação (reconciled_through=null, unreconciled_accounts = bancos sem extrato); alerts=[]; gate P0 pede comparação paralela com dados reais.

## F3 frontend (15/11/2026) - apps/restaurant/backoffice/src, sem commit
- Arquivos: tipos/fluxoCaixa.ts, servicos/fluxoCaixa.ts, utilidades/fluxoCaixa.ts (+ .test.ts, 16 testes), hooks/fluxoCaixa/{usePermissoesFluxoCaixa,useConsultaFluxoCaixa}.ts, paginas/fluxo-caixa/{FluxoCaixa,VisaoGeral,EmpresasFiliais,Movimentacoes,DrawerMovimento,GraficoSaldo,AvisoQualidade,Estados}.tsx + FluxoCaixa.css; editados App.tsx (rota lazy), dados/navegacao.ts, dados/permissoes.ts.
- Escopo/periodo/aba/filtros na URL (HashRouter, useSearchParams); FilialContext global intacto; sem scope_type = padrao do servidor.
- Dinheiro: string decimal, soma/format via BigInt em centavos; Number so para plotar o grafico.
- Evidencia: npm test (440 ok), tsc --noEmit ok, npm run build ok. Navegador: so contra API MOCK (fixtures no formato do contrato) em 1920/1366/1024/390: sem rolagem horizontal, abas e drawer abrem, PARTIAL sem selo de confirmado. NAO validado contra o servidor real nem estados STALE/empty/error/403 no navegador.
- Pendente: roteiro com API real em banco isolado; aba Abas corta o 3o rotulo em 390 (rola na horizontal, componente compartilhado).

## Roteiro com API real em banco isolado (15/11/2026) - sem commit
- Ambiente: API real (aplicacao.listen, banco restaurante_teste_<pid>, apagado ao fim) + Vite proprio + playwright-core; seed pelos servicos reais (postar/transferirEntreContas/garantirConta*/definirSaldoAbertura/reverter), 1 empresa, filiais A/B/C (C sem registro de qualidade), banco compartilhado, cartao 100/3/97, boleto, estorno, 45 vendas extras (paginacao). Scripts no scratchpad da sessao (fc/).
- Passou (1920/1366/1024/390): Entrou 847/Saiu 270/Disponivel 2.677/Abertura 2.100 batem com a conta a mao, com a soma da aba Movimentacoes e com a API; transferencia fora de Entrou/Saiu; banco contado 1x (550+377+0+1.750 = 2.677); "Nao alocado" visivel; PARTIAL sem selo; sem rolagem horizontal; drawer do cartao 100/3/97; usuario da filial A so ve A (UI e API 403/404); vazio, 403 e erro (API derrubada, 502) ok; paginacao 50+6 sem duplicata; busca/filtros.
- Defeito corrigido: servicos/fluxoCaixa.ts - coluna Conta das transferencias mostrava "[object Object] -> [object Object]" (API manda accounts como objetos, o mock mandava string). tsc e 16 testes ok.
- Pendente (nao e codigo novo do fluxo de caixa): componentes/ui/Drawer nao move o foco para dentro, nao prende o Tab nem devolve o foco ao botao; Abas sem setas do teclado.

## Correções da revisão no frontend (15/11/2026) - sem commit
- Itens 4,5,9,10,11,16,17 + erro 502 amigável: grupo sem id (group: => só scope_type), mapearFiliais exportado + servicos/fluxoCaixa.test.ts, busca sincronizada com a URL, aba Empresas e filiais sem seletor de escopo/período (nota explicativa), datas em America/Sao_Paulo (dataIsoSaoPaulo/somarDiasIso/formatarDataHora), /accounts com escopo, filial sem qualidade = "Não confirmado".
- npm test 447 ok, tsc ok, build ok. Não visto no navegador. Pendente: Drawer (foco/Tab) e Abas (setas) compartilhados, não tocados.

## Correções da revisão (15/11/2026, backend) - sem commit
- Cartão estimado->efetivo: adaptarCartaoRecebivel reverte o journal ativo de outro valor/conta e posta com chave cartao_recebivel:<id>:v<centavos>:n<ordem> (1ª postagem mantém a chave simples); crédito que deixa de valer (liquidação desfeita/antecipado) é revertido. Ganchos novos (1 linha): cartao-transacao.repositorio registrarLiquidacao e desfazerLiquidacao.
- Qualidade: ORIGENS_SEM_ADAPTADOR_PADRAO (fluxo-caixa.tipos.ts) sempre em missing_sources; declararFiliaisCompletas rebaixa a PARTIAL com a lista (devolve 0); COMPLETE só com a lista vazia (definirOrigensSemAdaptadorParaTeste([]) só em teste). Sem migração nova (CHECK existente já exige lista vazia).
- Antecipação CANCELADA e estorno de cartão pós-crédito: sem ponto de código (nada grava CANCELADA; o estorno vira cartao_ajuste descontado numa liquidação futura) => declarados como origens faltantes.
- /branches: seis campos em branches[], totals e unallocated; saldoDaConta respeita o corte; reversão herda effective_at e eh_caixa; ultimo_lancamento_em por GREATEST de dois MAX; revision/unreconciled no escopo filial; movements usa o período resolvido.
- Testes: DB_NAME_TESTE=fluxo_caixa_fix_teste, fluxo-caixa/*.test.ts 65/65, cartao 39/39; tsc só os 2 erros antigos de fiscal/entrada-demais.auditoria.test.ts.

## Roteiro 2 com API real após a rodada de correções (15/11/2026) - sem commit
- Banco isolado fluxo_caixa_rot2_teste (apagado ao fim), API 3721, Vite 5721, 1920/1366/1024/390. Passou: Grupo inteiro sem 400 (847/270/2.677); aba Empresas e filiais com Total e Não alocado preenchidos e nota do escopo; filiais sempre PARTIAL com as 5 origens, sem selo de confirmado; cartão estimado 194 -> efetivo 190: saldo só 190, lista com a reversão; Movimentações sem from/to = últimos 30 dias (17/10 a 15/11), venda de 03/10 aparece ao ampliar; busca voltar/avançar sem regravar; transferência com nomes das contas; usuário da filial A: B 403/404.
- Defeito pequeno corrigido: servicos/fluxoCaixa.ts mostrava códigos crus (PIX_E_FORMAS_NAO_DINHEIRO, SOURCE_MISSING); agora rótulos em português (fallback no código). npm test 447 ok, tsc ok. Servidor: fluxo-caixa 65/65, tsc só os 2 erros antigos de fiscal/entrada-demais.auditoria.test.ts.
- Observação: a reversão do líquido estimado conta em Entrou e Saiu (194 em cada); líquido zero, saldo certo.

## Ajuste tecnico (15/11/2026) - sem commit
- Decisao do usuario: reversoes TECNICAS nao inflam Entrou/Saiu. Migracao nova 20261217_fluxo_caixa_ajuste_tecnico (.sql/.down.sql): fluxo_journal.ajuste_tecnico 0/1, so em reversao, so na insercao. Tecnico = reversao marcada OU o original que ela reverteu (join, sem UPDATE). reverter(..., {tecnico:true}); cartao (valor/conta mudou, liquidacao desfeita, antecipada) marca; reversao generica segue REAL.
- API: technical_adjustments_in/out/net em metrics/by_branch/totals, in/out nos pontos da timeline, technical_adjustments_count na visao geral, technical_adjustment nos itens e no detalhe de /movements. Agregados deixam o ajuste fora de entradas/saidas.
- Frontend: selo "Ajuste tecnico" na lista e no drawer, nota na visao geral so quando ha ajustes; tolera ausencia do campo.
- Testes: fluxo-caixa-ajuste-tecnico.test.ts (11), asserção nova no teste do adaptador de cartao; backoffice 451 ok, tsc ok, build ok.
- Pendente: journals antigos sem marca contam como antes; migracao nao aplicada em dev/producao; tela nao vista no navegador.

## Antecipacao cancelada + itens de caixa do cartao (15/11/2026) - sem commit, sem migrar, sem backfill real
- Arquivos: fluxo-caixa-adaptadores.ts (ramo CANCELADA; adaptarCartaoLiquidacaoItem; espelharCartaoLiquidacaoItem/espelharItensDaLiquidacaoCartao), fluxo-caixa-backfill.ts (cartao_liquidacao_item; antecipacao CANCELADA), fluxo-caixa-qualidade.servico.ts (antecipacoesCanceladasSemReversao, itensCartaoSemLancamento; declararFiliaisCompletas as usa), fluxo-caixa.tipos.ts (CARTAO_LIQUIDACAO_ITEM; ANTECIPACAO_CANCELADA e ESTORNO_CARTAO saem de ORIGENS_SEM_ADAPTADOR_PADRAO), consolidacao.test (lista), novo fluxo-caixa-cartao-itens.test.ts, README.
- Ganchos em arquivo da frente de Cartoes: cartao/cartao-liquidacao.repositorio.ts (import + 1 linha em inserirItem + 1 linha em vincularCredito).
- Pendente de decisao: classificacao da tarifa (despesa vs operacional); PIX/formas nao-dinheiro, crediario nao-dinheiro, boleto sem conta.

## Cancelamento de antecipacao, tarifa, chargeback e criterios da lista (15/11/2026) - sem commit, sem migrar dev/producao, sem backfill real
- Decisoes do usuario aplicadas: (1) ANTECIPACAO_CANCELADA voltou a ORIGENS_SEM_ADAPTADOR_PADRAO e so ESTORNO_CARTAO saiu (6 criterios, prova no README); (2) fluxo completo de cancelamento no modulo cartao; (3) tarifa = PAYMENT_FEE_OPERATIONAL, separada de ANTICIPATION_FINANCE_COST; (4) testes de chargeback/estorno; (5) qualidade pendente/incompleto/desatualizado em data_quality.card_sources.
- Arquivos novos: cartao/cartao-antecipacao-cancelamento.servico.ts (+ .test.ts), banco/migracoes/20261222_cartao_antecipacao_cancelamento(.down).sql (so aplicada em banco _teste), fluxo-caixa/CONTRATOS-LIQUIDACAO.md, fluxo-caixa/fluxo-caixa-cartao-chargeback.test.ts.
- Editados (fluxo-caixa): adaptadores (adaptarCartaoAntecipacaoCancelamento; CANCELADA nao reverte mais o credito), qualidade (diagnosticarOrigensCartao, conferirLedgerCartao, COALESCE no corte), consolidacao.servico (card_sources), consulta.servico (classification), tipos (tipos de journal, classificacao, lista), README, cartao-itens.test.ts.
- Editados em arquivos da frente Cartoes (minimo): cartao.permissoes.ts (+antecipacaoCancelar, 3 linhas), cartao.erros.ts (+2 codigos), cartao.esquema.ts (+esquemaCancelamentoAntecipacao), cartao.controlador.ts (+cancelarAntecipacao e 2 imports), cartao.rotas.ts (+1 rota).
- Pendente de decisao: tarifa de cancelamento como encargo financeiro (e centro de custo); permissao nova precisa ser concedida a perfis; backoffice nao tocado (sem tela de cancelamento nem rotulos de classification); evento de outbox do cancelamento nao criado.

## Estado em 16/11/2026 (sem push, sem migração/backfill em dev ou produção)
- Commits na dev: cartão + boleto f1567aa1; extrato bancário (Não classificado, vínculos, duplicidade manual, Extrato pendente, fluxo_extrato_estado, gatilho, migração 20261225) a321cd9b.
- Pendências fechadas no commit seguinte (hash no relatório da sessão): (P1) migracoes.test.ts ganhou 20261218–20261221 na lista DEPOIS_DA_BASE; (P2) lado do pagamento do extrato; (P3) permissão cartoes.antecipacao.cancelar no espelho do backoffice (dados/permissoes.ts, chave cartoes.cancelarAntecipacao); (P4) este checkpoint.
- P2: data_quality.bank_sources ganhou VINCULO_ORIGEM_INVALIDADA (vínculo ATIVO de pagamento estornado/cancelado: sinalizado, NÃO desfeito sozinho; resolução pelo DELETE do vínculo), VENDA_PAGAMENTO_SEM_EXTRATO e CREDIARIO_PAGAMENTO_SEM_EXTRATO (PIX/transferência/outro sem vínculo após FLUXO_CAIXA_PAGAMENTO_SEM_EXTRATO_HORAS, padrão 72 h, depois do corte da conta bancária). Só diagnóstico: sem journal, sem saldo, PARTIAL, bloqueia declarar COMPLETE. PIX_E_FORMAS_NAO_DINHEIRO e CREDIARIO_NAO_DINHEIRO continuam em ORIGENS_SEM_ADAPTADOR_PADRAO. Docs: README e CONTRATOS-LIQUIDACAO.md seção 6.
- Evidências (banco fluxo_caixa_pend_teste, um arquivo por vez, --test-concurrency=1): fluxo-caixa-extrato 21/21 (4 novos), consolidacao 17, api 19, adaptadores 12, servico 17, boleto 18, cartao-itens 10, cartao-chargeback 12, ajuste-tecnico 11, banco/migracoes.test 18/18; tsc do servidor sem erros.
- Não validado: backoffice sem tela/rótulo para as 3 fontes novas (aparecem em missing_sources com o código cru; o servicos/fluxoCaixa.ts tem alterações de outra frente); custo da consulta de pagamento sem extrato em volume corporativo (200 filiais) não medido; nenhuma migração nova; navegador e dados reais não rodados.
- Perguntas ao usuário: (1) vínculo de pagamento estornado deve ser desfeito automaticamente em vez de só sinalizado? (2) a espera de 72 h e o corte pela conta bancária mais antiga estão certos? (3) retirar PIX/crediário da lista de origens sem adaptador depois de qual prova com dados reais?
- Próxima ordem do usuário: PDV real, STALE, comparação paralela com dados reais, 200 filiais, timeline, conciliação/projeções/DFC.

## Rodada de integridade (16/11/2026) - SEM commit, migracao 20261231 so em banco _teste
- Autorizado: correcao P0; proibido commit/push/deploy/migracao em dev ou producao. Relatorio: .claude/execution/fluxo-caixa/rodada-integridade.md; contrato em CONTRATOS-LIQUIDACAO.md secao 7 e README.
- Feito: (1) verificacao incremental caixa fisico x journal (fluxo_verificacao_filial + fluxo_pendencia), PARTIAL LEDGER_MOVEMENTS_MISSING, data_quality.ledger_sources; ledger desligado agora marca a filial; (2) STALE redesenhado (prazo FLUXO_CAIXA_SYNC_PRAZO_HORAS=6, marca da integracao, motivos por categoria em reasons[], sync_issue_branches; regra de 72 h removida; marcarFilialDefasada com chamadores reais; recuperacao por comprovacao); (3) vinculo de pagamento estornado/cancelado desfeito pelo sistema (desfeito_automatico, varredura + gancho tolerante), duas situacoes testadas; (4) PIX/crediario continuam na lista; (5) cash_drawer em /accounts (fundo de troco sem movimento falso); backoffice com rotulos novos.
- Arquivos novos: fluxo-caixa-integridade.servico.ts, fluxo-caixa-integridade.cli.ts, fluxo-caixa-vinculo-invalidacao.servico.ts, fluxo-caixa-integridade.test.ts, fluxo-caixa-vinculo-invalidacao.test.ts, migracoes/20261231_fluxo_integridade(.down).sql.
- Pendente (arquivos de outras frentes, nao tocados): ligar invalidarVinculosDoPagamentoTolerante no estorno/cancelamento de venda_pagamento e crediario_pagamento; registrar a rotina no rotinas/agendador.ts; package.json (script). ATENCAO: subir a API/migrador a partir desta arvore aplica a 20261231 no banco restaurante (o migrador roda no boot).


## Etapa C: conciliacao (16/11/2026) - SEM commit, sem migracao nova
- Ganchos de estorno ligados (venda alterarStatus, crediario marcarEstornado), rotina fluxo-caixa-rotina.ts com trava consultiva 7800000001 no agendador (10 min) e npm run fluxo-caixa:integridade; TC-07/TC-11 e concorrencia/falha no meio em fluxo-caixa-conciliacao.test.ts (11/11). Detalhes e evidencias: .claude/execution/fluxo-caixa/etapa-c.md, CONTRATOS-LIQUIDACAO.md secao 8.


## Etapa A da Fase 4: conciliacao de saldos (16/11/2026) - SEM commit, migracao 20270102 so em banco _teste
- Saldo conferido (OFX na importacao + manual com fluxo_caixa.saldo_conferir) contra o ledger no mesmo corte: tres saldos, tolerancia zero, trânsito identificado (alerta por prazo, sem baixa), nao importado, residual; reconciled_through/unreconciled_accounts reais; PARTIAL so com diferenca provada. Detalhes, escolhas, evidencias e perguntas: .claude/execution/fluxo-caixa/etapa-a.md; contrato: CONTRATOS-LIQUIDACAO.md secao 9.
- Testes (fluxo_caixa_sal_teste): saldo-conferido 25/25, migracoes 21/21, regressao fluxo-caixa e cartao/cheque verdes; tsc ok. Nao validado: cobertura do transito por origens reais de cartao/boleto/cheque, volume, tela.


## Etapa B da Fase 4: correspondencias, excecoes e alcadas (16/11/2026) - SEM commit, migracao 20270103 so em banco _teste
- Estados SUGGESTED/REJECTED/INVESTIGATION/MATCHED/UNMATCHED sobre o extrato, historico imutavel, qualidade PARTIAL com motivo proprio, alcadas por empresa (nada fixo; sem configuracao o lote e recusado), lote, aprovacao do supervisor e dupla aprovacao (solicitante nunca aprova), trilha sugeriu/confirmou/aprovou no vinculo. Detalhes, escolhas, evidencias e perguntas: .claude/execution/fluxo-caixa/etapa-b.md; contrato: CONTRATOS-LIQUIDACAO.md secao 10.
- Testes (fluxo_caixa_etb_teste): conciliacao-b 17/17, migracoes 22/22, regressao fluxo-caixa e usuario.permissoes verdes; tsc servidor e backoffice ok. Nao validado: tela (Etapa D), volume, dev/producao. COFRE->BANCO nao implementado (pergunta 1).


## Etapa D da Fase 4: tela de conciliacao (16/11/2026) - SEM commit, servidor intocado
- Aba Conciliacao no backoffice (linhas em 3 colunas, aprovacoes, saldo por conta, alcadas). tsc ok, npm test 806/806, build ok, roteiro no navegador 124/126. Detalhes: .claude/execution/fluxo-caixa/etapa-d.md.


## Rodada final do servidor da Fase 4 (19/11/2026) - SEM commit, sem migracao
- last_undone_link, conciliar OU gerenciar, PERIOD_LOCKED (corte do saldo de abertura), lote so STRONG, POLICY_CHANGED/policy.version, fontes OFX divergentes. Detalhes: rodada-final-servidor.md; contrato: CONTRATOS-LIQUIDACAO.md secao 11.


## Passo final de frontend da Fase 4 (19/11/2026) - SEM commit
Backoffice: contrato 11 (desfeito, erros tipados, policy_version/expected_version, permissoes, lote elegivel), Dividir so em origem parcial, Desfazer em parciais, sem remontar ao atualizar, ajustes da conferencia visual (alvos 44 px, barra fixa do lote, "Enviar para aprovacao", filtros recolhiveis em 390). tsc ok, npm test 916/916, roteiro no navegador com API real. Detalhes em etapa-d.md. Pendente: abas em 390 (componente compartilhado), celular real, volume.


## Rodada visual 2 da tela de Conciliacao (19/11/2026) - SEM commit
Backoffice apenas: AbasRolaveis (novo), alvos 44 px, filtros em 390, grids, alertas agrupados, evidencia fraca com ciencia, erro sem detalhe tecnico, max-width. tsc ok, npm test 930/930, vite build ok, roteiro nas 4 larguras com API real. Detalhes: etapa-d.md. Pendente: celular real, leitor de tela, volume.


## Rodada final de acabamento visual da Conciliacao (19/11/2026) - SEM commit
Backoffice apenas: setas das abas com fundo solido, barra do lote medida, botoes tonais, aviso de contas junto do filtro, max-width do cabecalho, virgula nos campos de valor (normalizarDecimal), erro sem repeticao. tsc ok, npm test 932/932, vite build dev-local ok, roteiro 4 larguras com API real. Detalhes: etapa-d.md.
