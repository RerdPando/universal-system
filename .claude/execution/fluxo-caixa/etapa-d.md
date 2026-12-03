# Fluxo de Caixa: Etapa D (tela de conciliacao), 16/11/2026, SEM commit

Backoffice apenas; servidor intocado. Aba "Conciliacao" (substitui "Extrato pendente"; `aba=extrato` vira alias) com sub-abas Linhas do extrato, Aprovacoes, Saldo por conta, Alcadas (`sub=` na URL).

## Decisoes de UX
- Linha em 3 colunas (Banco / Sistema / Resultado); celular empilha. Estado = rotulo + icone + cor. Evidencias (forca, duplicidade, historico) em `<details>`.
- Confirmar abre dialogo (nada automatico); Dividir exige valor < restante; Vincular manualmente quando nao ha sugestao. Rejeitar/Investigar/Reabrir/Desfazer/Recusar/Cancelar: motivo >= 10 em dialogo (Esc, foco).
- Comandos sem permissao ficam desabilitados com a explicacao (alcada configurada exige `conciliar`).
- 202 PENDING_APPROVAL: aviso "enviada para aprovacao" + atalho. Lote so com alcada de lote (checkbox so em sugestao unica); mostra total BRUTO e limite; mistura de empresas bloqueada.
- Alcadas: formulario com checkbox "responsavel financeiro aprovou" (nada semeado). Saldo: 3 saldos separados, decomposicao banco-sistema = transito + nao importado + residual, itens em transito com idade/atraso, saldo manual com fuso -03:00 e justificativa.
- Qualidade: estados por conta (no lugar do numero solto), motivos por filial com rotulos novos.

## Arquivos
Novos (backoffice/src): tipos/conciliacao.ts, servicos/conciliacao.ts(+test), utilidades/conciliacao.ts(+test), hooks/fluxoCaixa/useAlcadas.ts, paginas/fluxo-caixa/conciliacao/{Conciliacao.tsx,.css,LinhaTresColunas,DialogoVinculo,DialogoMotivo,Aprovacoes,Alcadas,SaldosContas,Selos}.tsx.
Editados (so fluxo de caixa): paginas/fluxo-caixa/{ExtratoPendente (reescrito como lista), FluxoCaixa, AvisoQualidade, VisaoGeral, EmpresasFiliais, DrawerMovimento}.tsx, servicos/fluxoCaixa.ts, tipos/fluxoCaixa.ts, utilidades/fluxoCaixa.ts, hooks/fluxoCaixa/usePermissoesFluxoCaixa.ts.

## Evidencias
tsc sem erros; npm test 806/806; npm run build ok. Roteiro no navegador (Chrome, build estatico, API real, banco fluxo_caixa_etd_teste apagado ao fim): 124/126 (R.1/R.3: GET repetidos so quando o roteiro encadeia acoes na mesma carga; experimento isolado = 1 refetch por acao). Capturas em scratchpad/etd/shots.

## Nao validado / achados
- Lista /reconciliation so devolve vinculos ATIVOS: `undone_by_system` nao aparece na linha (so na resposta do DELETE). Lacuna de contrato.
- Sem aparelho celular real (so viewport 390); sem teste de volume; dev `restaurante` nao tocado.

## Passo final do frontend (19/11/2026), SEM commit
Contrato da secao 11 ligado: last_undone_link (aviso visivel na linha, historico no detalhe), POLICY_CHANGED / BATCH_ITEM_NOT_ELIGIBLE / PERIOD_LOCKED tratados, policy_version (confirmar e lote) e expected_version (PUT), rejeitar/investigar/reabrir com gerenciar OU conciliar, lote so com linha elegivel (STRONG, credito, valor cheio, fora de REJECTED/INVESTIGATION) e barra fixa do lote. Dividir so onde o servidor aceita parcial (cartao, antecipacao, boleto, cheque, manual); PIX/crediario exigem valor cheio (422 AMOUNT_MISMATCH, so pela API). Desfazer por vinculo ativo tambem em linha parcial. A Conciliacao nao remonta ao atualizar (prop `recarga` + hooks): filtros, rascunhos e selecao ficam; 1 lista + 1 data-quality + 1 policy por acao.
Evidencias: tsc ok; npm test 916/916; vite build ok (saida no scratchpad); roteiro no navegador com API real (banco fluxo_caixa_fe_teste, apagado): 3 scripts funcionais + passada visual 4 larguras + API derrubada, ver relatorio da sessao. Nao feito: fade/rolagem das abas em 390 (componente Abas e compartilhado).

## Rodada visual 2 (19/11/2026), SEM commit
Origem: conferencia visual independente (61 capturas). So backoffice; servidor, Abas, Botao e ui-v2.css intocados (sobreposicoes em Conciliacao.css/FluxoCaixa.css e wrapper proprio).
- A2: `AbasRolaveis` (novo) envolve o `Abas` compartilhado: aba ativa rola para o centro ao entrar/trocar e quando a largura muda (contador chega depois), degrade + seta nas bordas com abas fora da tela (principal e sub-abas, 390).
- M1: alvos de toque 44 px em <=480 (Atualizar, Salvar alcada, Registrar saldo, abas, selects/inputs dos filtros e da alcada, dialogos, checkbox da linha e da alcada = caixa de 44 px com quadrado desenhado, candidatos). Medicao no navegador: 0 alvos < 44 px em 390.
- M2: filtros em 390 = botao tonal com chevron, aria-expanded, "Filtros (N)"; "Aplicar valores" fica primario enquanto ha valor digitado nao aplicado, com dica (Enter tambem aplica; os demais filtros valem na hora).
- M3: grid da alcada 3+2 (2 colunas <=720, 1 <=480), saldo 4 / 2+2 / 1, `align-items:end`, inputs com a mesma altura.
- M4: alertas de transito agrupados ("4 itens em transito alem do prazo (maior atraso: 7 dias uteis)").
- M5: evidencia fraca: botao "Confirmar mesmo assim" secundario; dialogo exige "Conferi os candidatos e este e o certo" para habilitar; texto "Diferenca: R$ 0,00 (o valor e igual, mas ha mais de um candidato)".
- M6: conteudo da aba max 1400 px alinhado a esquerda; texto corrido 80ch.
- B1 gap entre KPIs/lote e icone em "Em investigacao"; B2 erro sem repetir o titulo, HTTP em "Detalhes tecnicos", filtros desabilitados com a lista fora; B3 sinal "+" consistente (saldos com algum negativo, decomposicao sempre); B4 placeholders com contraste; B5 icone Ban no cancelar e AlertTriangle no aviso "Alcada alterada". Foco por teclado nao fica sob a barra do lote (scroll-margin).
- Logica nova testada em utilidades/conciliacao.test.ts (bordas/centralizacao das abas, contador e rotulo dos filtros, valores pendentes, agrupamento de alertas, sinal dos saldos, evidencia fraca e rotulo, erro sem repeticao).
- Evidencias: tsc ok; npm test 930/930; vite build ok (saida no scratchpad). Roteiro no navegador (Chrome, build estatico, API real, banco fluxo_caixa_fe2_teste): 1920/1366/1024/390 sem rolagem horizontal, sem GET repetido (segmentos por navegacao/acao), sem 4xx inesperado; capturas em scratchpad/fe2/shots (183) e montagens em fe2/mont.
- Nao validado: celular real, leitor de tela, volume; erro 502 simulado por interceptacao do navegador (nao derrubei a API).

## Rodada final de acabamento visual (19/11/2026), SEM commit
Origem: conferencia independente da rodada visual 2 (M-A e B-1..B-10). So backoffice; servidor, Abas, Botao e ui-v2.css intocados.
- M-A: setas do `AbasRolaveis` sao botoes com fundo solido + degrade (70%), largura 48 px, `scroll-padding-inline`, clique rola a fileira; sem mascara no texto; aba ativa fora da zona das setas (medido nas 2 fileiras em 390).
- B-1 padding-bottom da lista e scroll-margin = altura medida da barra do lote (ResizeObserver). B-2 "Limpar selecao/filtros" tonais (borda+fundo), 44 px em 390. B-3 folga de 4 px no contêiner dos filtros (anel de foco inteiro). B-4 margin-top no aviso laranja dos dialogos. B-6 erro: "Tente de novo em instantes." sem repetir o titulo. B-7 aviso de contas sem acesso/erro junto do filtro de conta (icone, "Tentar de novo" ativo: filtros ficam `inert`, nao `fieldset disabled`). B-8 `.fluxo--conciliacao` max-width 1400 (cabecalho no mesmo limite). "Alcada alterada" com icone grande em linha propria.
- B-5: `normalizarDecimal` (utilidades/fluxoCaixa.ts) aceita "97,50" e "1.234,56" (formato inequivoco; resto volta como esta e a validacao recusa); usado em filtros, vinculo, divisao, alcada, saldo manual; sem Number; rotulos/placeholders sem "use ponto".
- Evidencias: tsc ok; npm test 932/932 (+2 testes novos, 2 antigos ajustados: virgula agora e aceita); vite build --mode dev-local no scratchpad; roteiro no navegador com API real (banco fluxo_caixa_fe3_teste, apagado ao fim) em 1920/1366/1024/390: sem rolagem horizontal, sem GET repetido, 0 alvos < 44 px em 390, 4xx so os esperados do 403, unico host externo tentado = fonts.googleapis.com (bloqueado). Capturas em scratchpad/fe3/shots.
- Nao validado: celular real, leitor de tela, fontes do Google (bloqueadas no roteiro: capturas com fonte de reserva).
- Observacao: com a barra do lote de 3 linhas (390) sobra um vazio acima de "Carregar mais" no fim da lista (a reserva do padding).

## Ajustes do roteiro final (19/11/2026), SEM commit
- Alcadas: a empresa do escopo abre selecionada (`empresaDoEscopo` em utilidades/conciliacao.ts: empresa -> ela; filial -> empresa da filial; sem escopo -> padrao; grupo -> escolha). `emp` entra na URL com `replace` (atualizar ganhou `opcoes.substituir`), sem GET extra e sem armadilha no Voltar. Teste: utilidades/empresaDoEscopo.test.ts.
- Alvos de toque (CSS local do fluxo): `summary` de "Detalhes tecnicos" e `.fluxo__link` dentro de `.fluxo__erro-inline`/`.concil__erro-campo` com min-height 44 px.
- Evidencias: tsc ok; npm test 937/937; vite build --mode dev-local (scratchpad); roteiro 390/1366 com API real (banco fluxo_caixa_fe4_teste, removido): Alcadas por escopo empresa/filial/grupo, 403 de contas, API derrubada de verdade com a pagina aberta; sem GET repetido nem rolagem horizontal.
- Nao validado: "Tentar novamente" (Botao compartilhado) tem 40 px em 1366 (so 390 e exigido); Google Fonts bloqueada pelo roteiro; celular real.

## Rastro de autoria e voto repetido (19/11/2026), SEM commit
Origem: contrato 11.8 (CONTRATOS-LIQUIDACAO.md). So backoffice; servidor, Abas, Botao e ui-v2.css intocados.
- Tipos/mapeadores tolerantes a ausencia e a name null: `VinculoExtrato.sugeridoPor/confirmadoPor/aprovadoPor` (tipos/fluxoCaixa.ts, servicos/fluxoCaixa.ts), `HistoricoConciliacao.usuarioNome/aprovadores`, `Aprovacao.solicitanteNome/aprovadores[].nome` (opcionais; o servidor ainda NAO envia nome nas Aprovacoes, entao la continua "usuario n. N" ate ele enviar).
- Texto (utilidades/conciliacao.ts: `frasesDeAutoria`, `resumoDeAutoria`, `autorDoHistorico`, `nomeDaPessoa`): "Sugerido pelo sistema|por <nome>", "Confirmado por <nome>", "Aprovado por A e B"; sem nome so cai para "usuario n. N" quando ha id. Linha curta na coluna Sistema (1 vinculo ativo), por vinculo em "Ja ligado" e no historico ("Vinculo confirmado · solic2 · aprovado por gerente e sup2").
- Voto repetido: `mapearResultadoAprovacao` expoe `votoRepetido`; DialogoAprovar mostra o aviso "Voce ja votou nesta solicitacao; falta outra pessoa aprovar.", desabilita Aprovar (botao vira Fechar) e NAO recarrega a lista (a lista atras continua com o contador antigo ate o proximo Atualizar).
- CSS local: `overflow-wrap:anywhere` em `.concil__autoria` e `.concil__detalhes li` (codigos longos do motivo estouravam em 390).
- Evidencias: tsc ok; npm test 952/952 (utilidades/autoriaVinculo.test.ts, 15 testes novos); vite build --mode dev-local no scratchpad (fe5/dist); roteiro com API real (banco fluxo_caixa_fe5_teste) 1366 = 23/23 e 390 = 18/18 (DIRETO sistema e usuario, SUPERVISOR, DUPLA, voto repetido a 1366), sem rolagem horizontal, 0 alvos < 44 px em 390, sem GET repetido, so fonts.googleapis tentada e bloqueada.
- Nao validado: voto repetido a 390 (so a 1366; a 390 so as linhas ja decididas e a lista vazia de Aprovacoes), celular real, leitor de tela, nomes nas Aprovacoes (dependem do servidor), banco isolado apagado pelo harness (encerrar) mas nao conferido por consulta.
