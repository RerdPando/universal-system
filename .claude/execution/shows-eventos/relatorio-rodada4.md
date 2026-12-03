# Relatório da rodada 4 — Shows e Eventos (25/11/2026)

Índice do que foi entregue na rodada 4, organizado em três blocos. Fonte: contratos desta pasta (`contrato.md`, `contrato-resultados.md`, `contrato-fase2-infra.md`, `contrato-licenciamento.md`, `contrato-fase4-recorrencia.md`, `contrato-fase4-planejamento.md`), `checkpoint.md` e o código em `apps/restaurant/server/src/modulos/shows/`. Escrito pela frente W7 (documentação) por leitura; **nenhum teste foi executado para este relatório** (ver a seção "Evidências").

**A cobrança automática de couvert continua desligada e proibida**: nenhuma rota ou serviço cria linha `COUVERT` (provado por `shows-cobranca-protecao.api.test.ts`), `PUT /shows/configuracao` com `cobranca_habilitada=true` responde 409 `COBRANCA_BLOQUEADA_FASE2`, o portão estrito nega por padrão (`observar` não autoriza), `cobranca_prontidao.permitido` é sempre `false` e licença isolada nunca habilita a cobrança. Nada de push, merge, deploy, migração produtiva ou reprocessamento histórico foi feito pela frente de documentação.

## A. Gestão concluída (independente de aprovação fiscal ou jurídica)

| Frente | Entrega | Onde (contrato) |
|---|---|---|
| W1 | **Prorrogação do término (D02)**: `POST /shows/:id/prorrogar` com `If-Match`, permissão `shows.prorrogar`, `fim_autorizado` + histórico imutável `show_prorrogacao`, evento `SHOW_PRORROGADO`, nunca retroativa, teto de 12 h (provisório); não altera horário efetivo nem a janela de consumo | `contrato-fase2-infra.md` §1 |
| W1 | **Janela B conforme o doc 22**: suspensão excluída (`janela_b.periodos_excluidos`), devolução a cliente confirmada abate a B (não a A), cancelados fora, fim exclusivo na B; `fim_efetivo`/`inicio_efetivo` gravados com `clock_timestamp()` | `contrato-resultados.md` (seção "Janela B (W1...)"); doc 22 |
| W1 | **Revisão do cancelamento** coberta por teste (RASCUNHO/AGENDADO com motivo opcional; EM_EXECUCAO com motivo obrigatório; SUSPENSO não cancela); suspender/retomar/encerrar com módulo desligado permitidos | `contrato-fase2-infra.md` §3; `contrato.md` (última seção) |
| W2 | **Consumo por item** (janelas A e B, top 20 + "outros", hora de pico, CMV indisponível sem custo); a B respeita suspensão e é líquida de devolução confirmada | `contrato-resultados.md` (F3-02) |
| W2 | **Vínculo do custo do show a título EXISTENTE do Financeiro** (competência e caixa separadas; não cria título) | `contrato-resultados.md` (F3-03) |
| W2 | **F3-01 decidido: cálculo direto reconciliável** + teste de reconciliação com consultas independentes; **CSV verificado de verdade** (bytes, BOM, CRLF, 105 shows, teto 400, injeção de fórmula, leitura por SheetJS e fast-csv); correção da exportação vazia (margem `null`, não `0.00`) | `contrato-resultados.md` |
| W3a | **Recorrência** (`/shows/series`: prévia, criar idempotente, editar esta/esta e as futuras, cancelar série/esta/futuras), semanal, quinzenal, mensal | `contrato-fase4-recorrencia.md`; `fase4-recorrencia.md` |
| W3b | **Planejamento** somente leitura: ponto de equilíbrio, cenários P25/mediana/P75, alertas de orçamento (orçamento = parâmetro), estoque por categoria, preferências agregadas, mensagens de preparação, confiança | `contrato-fase4-planejamento.md`; `fase4-planejamento.md` |
| W4 | **Retaguarda/design system**: contraste WCAG AA por tokens e Esc em camadas (pilha global) nas telas do módulo | `checkpoint.md` (linha W4) |
| U2 e demais frentes de tela | Retaguarda: término/prorrogação (`TerminoShow`), série (`SerieCriar`, `BlocoSerie`, `SerieAcoes`), consumo por item, custos x financeiro, planejamento (`PlanejamentoShow`) | `checkpoint.md` (linhas de frontend) |
| W5 | **Licenciamento**: `shows` adicional independente; `shows_couvert` desabilitado e indisponível; testes de liberação, SOMENTE_LEITURA, isolamento e histórico | `contrato-licenciamento.md` |
| W7 | **Documentação**: docs 11, 12, 14, 18 §5b, 22, `README.md`; docs 21 e 23 (de outras frentes) indexados; este relatório | `docs/plano-modulo-shows-eventos/` |

## B. Cobrança tecnicamente preparada (sem ativar)

| Preparação | Estado | Onde |
|---|---|---|
| Natureza da linha de venda e dos eventos (`venda_item.natureza`, padrão `PRODUTO`) | Feita em 23/11 (migração `20270107`); nada grava `COUVERT`; snapshot fiscal intocado | `checkpoint.md` (23/11) |
| Portão estrito fail-closed (`avaliarPortaoCobrancaCouvert`, `prontidaoCobrancaCouvert`) | Feito; tabela de verdade exaustiva (102.912 combinações, só 1 permite); leitor real com e sem licença e com exceção | `contrato-licenciamento.md` |
| Prorrogação do término como contrato da cobrança | `autorizadoEm(t, show, prorrogacoes)` (função pura) define o intervalo autorizado; **nada a chama para cobrar** | `contrato-fase2-infra.md` §1 |
| Infraestrutura de isenções (D04) | Só contrato (`shows-isencoes.ts`, permissão `shows.isencoes.registrar`, catálogo de motivos, valor devido e dispensado); **sem rota, sem tabela, sem efeito** | `contrato-fase2-infra.md` §2 |
| Proteção da cobrança | Testes de API: 409 com show prorrogado, 0 linhas `COUVERT` após ciclo completo, rotas de cobrança/isenção inexistentes, varredura do código (3 escritores de `venda_item`, nenhum de Shows) | `contrato-fase2-infra.md` §4 |
| Conciliação (F2-09 sem cobrança real) | Feita em 23/11; C05–C08 dependem do evento fiscal (T-F10) | `contrato-conciliacao.md` |
| Mapeamento do PDV para divisão, união e reabertura | Somente documentação | doc 23 |
| Encaminhamento ao contador e ao advogado | Procedimento e checklist de suficiência | doc 21 |
| Roteiro de ativação futura de `shows_couvert` | Cinco passos registrados | `contrato-licenciamento.md` ("Ativação futura") |

## C. Pendências externas formalmente bloqueadas

Nenhuma é resolvida por código. O silêncio de um profissional não é aprovação.

| # | Pendência | Responsável | Condição objetiva de desbloqueio |
|---|---|---|---|
| C1 | Parecer do contador: natureza tributária do couvert, documento fiscal, classificação (NCM/CST/CFOP/PIS/COFINS/cClassTrib), taxa de serviço, cancelamento e devolução parcial (docs 19 e 21) | Contador (CRC) | Documento assinado, com CRC, data e assinatura, entregue à engenharia e aprovado no checklist de suficiência do doc 21 §5 |
| C2 | Validação jurídica: unidade (por conta ou por pessoa), informação prévia, isenções, contestação, LGPD (docs 20 e 21) | Advogado (OAB) | Documento assinado, com OAB, data e assinatura, aprovado no checklist do doc 21 §5 |
| C3 | Homologação fiscal e funcional (NFC-e com o item de couvert na SEFAZ-GO de homologação) | Contador + Fiscal, com autorização expressa do usuário | Roteiro de homologação aprovado por responsável nominal e registrado; ensaio autorizado pelo usuário |
| C4 | PDV: dividir, unir e reabrir conta **não existem**; decidir se serão criados e como (contratos do doc 23) | Produto / PDV (módulo `venda`) | Decisão registrada de criar (ou não) as operações e implementação com os testes de divisão, transferência, cancelamento e estorno |
| C5 | Validação offline e de sincronização (ADR-008) | Infra / PDV | Fluxo de perda e reconexão definido e testado |
| C6 | Testes de integração PDV e Financeiro | Engenharia, depois de C1 a C5 | Suíte aprovada em banco isolado; sem divergência na conciliação |
| C7 | Ativação técnica de `shows_couvert`: armazenar as aprovações jurídica e fiscal como dado, tirar o módulo de `MODULOS_INDISPONIVEIS`, migração CP `ativo = 1`, montar `/couvert` com `exigirRecurso('shows_couvert')`, tornar `cobranca_habilitada` ligável, ligar o portão ao `abrirVendaEm` | Engenharia | C1 a C6 cumpridos e autorização expressa de implantação |
| C8 | Autorização expressa de implantação (critério 9 do README) | Usuário | Mensagem do usuário autorizando; sem ela nada é ligado |
| C9 | Preço, contrato comercial e planos do `shows` e do `shows_couvert` | Produto / Comercial | Decisão comercial (hoje: nenhum plano, concessão por exceção `MAIS` por empresa; `shows_couvert` indisponível) |
| C10 | Aplicar as migrações novas no dev e, depois, na produção (pelo fluxo normal de deploy) | Coordenador (dev); usuário (produção) | Aplicação autorizada; cópia do banco antes; produção só com autorização expressa |
| C11 | Commit e push da rodada | Coordenador / usuário | Ordem do usuário; commits isolados por frente (git sujo por outras frentes) |

## Arquivos novos por área (não commitados; conferência de `git status` em 25/11/2026)

**Servidor** (`apps/restaurant/server/src/`), em `modulos/shows/`: `shows-prorrogacao.ts`, `shows-isencoes.ts`, `shows-janela-b.ts`, `shows-resultados-itens.{repositorio,servico}.ts`, `shows-custos-financeiro.{controlador,repositorio,servico}.ts`, `shows-planejamento.{calculo,controlador,esquema,repositorio,servico}.ts`, `shows-recorrencia.{calendario,controlador,esquema,repositorio,rotas,servico}.ts`; testes `shows-prorrogacao`, `shows-isencoes`, `shows-cancelamento`, `shows-cobranca-protecao.api`, `shows-cobranca-portao.combinatorio`, `shows-licenca.api`, `shows-resultados-janela-b`, `shows-resultados-reconciliacao.api`, `shows-resultados-csv.api`, `shows-custos-financeiro.api`, `shows-planejamento.{api,calculo}`, `shows-recorrencia.{api,calendario}`; em `banco/`: `migracoes/20270130_shows_prorrogacao.{sql,down.sql}`, `migracoes/20270132_shows_recorrencia.{sql,down.sql}`, `shows-prorrogacao.migracao.test.ts`, `shows-recorrencia.migracao.test.ts`. Editados (compartilhados): `shows.{rotas,controlador,servico,repositorio,esquema,erros,permissoes}.ts`, `shows-resultados.{repositorio,servico}.ts`, `shows-resultados-exportacao.ts`, `shows-rotas-matriz.api.test.ts`, `compartilhado/eventos/show-eventos.v1.ts`, `banco/migracoes.test.ts` (uma linha por migração).

**Retaguarda** (`apps/restaurant/backoffice/src/`): `paginas/shows/{TerminoShow,BlocoSerie,SerieCriar,SerieAcoes,BlocoConsumoItens,CustosFinanceiroShow,PlanejamentoShow,BlocosPlanejamento}.tsx` e os CSS `Shows{Prorrogacao,Serie,ResultadosItens,CustosFinanceiro,Planejamento}.css`; `servicos/shows{Prorrogacao,Serie,SerieMock,CustosFinanceiro,CustosFinanceiroMock,Planejamento,PlanejamentoMock}.ts`; `tipos/shows{Serie,CustosFinanceiro,Planejamento}.ts`; `utilidades/shows{Prorrogacao,Serie,CustosFinanceiro,Planejamento}.ts` (+ testes) e `showsResultadosRodada4.test.ts`; `dados/navegacao-shows-licenca.test.ts`; W4: `hooks/useCamadaEsc.ts`, `utilidades/pilhaCamadas.ts` (+ teste) e ajustes de tokens e componentes compartilhados (tokens.css, Botao, Avatar, StatusBadge, StatCard, WizardStepper, Sidebar, PageHeader, Campo, SelectPesquisavel, CompanySwitcher, Dialog, Drawer, MenuAcoes, useFecharFora). Nota: `PeriodSelect.*` aparece modificado no `git status`, mas é de outra frente.

**Control Plane**: `DBsystem/migracoes/control-plane/20271120_modulo_shows_couvert_indisponivel.{sql,down.sql}`; `apps/cloud/control-plane/src/licenciamento/modulo.indisponivel.ts`, `shows-modulos.api.test.ts`; `src/testes/shows-couvert-indisponivel.migracao.test.ts`. Editados: `erros.ts`, `docs/openapi.json`, `entitlement.{calculo,servico}.ts`, `modulo.catalogo.ts`, `plano.servico.ts`, `licenca.api.test.ts`.

**Documentação**: `docs/plano-modulo-shows-eventos/docs/` (novos 21, 22, 23; editados 07, 11, 12, 14, 17, 18) e `README.md`; `.claude/execution/shows-eventos/` (novos `contrato-fase2-infra.md`, `contrato-licenciamento.md`, `contrato-fase4-recorrencia.md`, `contrato-fase4-planejamento.md`, `fase4-recorrencia.md`, `fase4-planejamento.md`, este relatório; editados `contrato.md`, `contrato-resultados.md`, `checkpoint.md`). `docs/plano-tecnico-modulo-shows-eventos.zip` é duplicata antiga, fora do escopo.

## Rotas, permissões, erros e eventos novos

| Item | Detalhe |
|---|---|
| `POST /shows/:id/prorrogar` | `shows.prorrogar` (sensível); `If-Match` |
| `GET /shows/:id/custos/financeiro` · `PUT` e `DELETE /shows/:id/custos/:custoId/titulo` | `shows.custos.gerenciar` |
| `GET /shows/planejamento` · `GET /shows/:id/planejamento` | `shows.resultados.visualizar` (custos só com `shows.custos.gerenciar`) |
| `GET /shows/series` · `POST /shows/series/previa` · `POST /shows/series` · `GET` e `PATCH /shows/series/:serieId` · `POST /shows/series/:serieId/cancelar` | `shows.visualizar` (ler) e `shows.gerenciar` (criar, prévia, editar, cancelar); sem permissão nova |
| `GET /shows/resultados/exportar.csv` | `shows.resultados.visualizar` (já existia desde 24/11; verificado de verdade nesta rodada) |
| Campos novos no detalhe | `fim_autorizado`, `prorrogado`, `fim_autorizado_maximo`, `prorrogacoes[]`; `janela_b.periodos_excluidos[]`, `janela_b.devolucoes_abatidas`, `consumo_por_item` |
| Permissões novas | `shows.prorrogar` e `shows.isencoes.registrar` (sensíveis; o suporte remoto continua proibido de `shows.`). A segunda não tem rota |
| Erros novos (servidor) | `PRORROGACAO_NAO_PERMITIDA`, `TITULO_JA_VINCULADO`, `CUSTO_JA_VINCULADO`, `TITULO_INVALIDO` (409) |
| Erro novo (Control Plane) | `MODULO_INDISPONIVEL` (409) |
| Evento (outbox) | `SHOW_PRORROGADO` v1 (aditivo); `SHOW_CANCELADO` por ocorrência no cancelamento de série |
| Rotas inexistentes de propósito | Qualquer rota de cobrança, couvert ou isenção |

## Migrações novas

| Migração | Conteúdo | Aplicada no dev? |
|---|---|---|
| `20270130_shows_prorrogacao` (+down) | `show_evento.fim_autorizado`, tabela imutável `show_prorrogacao`; down recusa com dados | Não aplicada pelas frentes (o coordenador aplica ao final); conferir antes de afirmar |
| `20270132_shows_recorrencia` (+down) | `show_serie`, `show_serie_excecao`, `show_evento.serie_id/serie_data` | **Não** na data do relato da W3a (checkpoint); conferir |
| CP `20271120_modulo_shows_couvert_indisponivel` (+down) | `modulo.ativo = 0` para `shows_couvert`; down recusa com plano ou entitlement | Não aplicada pelas frentes; conferir |
| `20270131` e `20270133` | Reservadas e **não usadas** (planejamento é cálculo sob demanda) | — |

Já aplicadas no dev antes da rodada (conferidas em 25/11): `20270104`, `20270107`, `20270108` e CP `20271118`, `20271119`.

## Decisões a validar com o produto

| Decisão tomada (provisória ou por suposição) | Onde está no código | Responsável pela validação |
|---|---|---|
| Teto de prorrogação de **12 h** sobre o fim previsto (todas as prorrogações somadas) | `PRORROGACAO_TETO_HORAS` em `shows-prorrogacao.ts` | Produto / Operação |
| Recorrência **mensal = mesma posição do dia da semana**; a 5ª ocorrência vira "última" | `shows-recorrencia.calendario.ts` | Produto |
| **Teto de 52** ocorrências por série (acima: 400, nunca trunca) | `shows-recorrencia.esquema.ts` | Produto |
| **Cancelar SUSPENSO** não é permitido (retomar antes) | `shows.servico.ts` (transições) | Produto |
| Loja **sem licença (AUSENTE) nunca bloqueia** `/shows` (desenho global do servelocal) | `exigirRecurso`; `shows-licenca.api.test.ts` | Produto / Comercial (mudança seria transversal) |
| **Prorrogar não é rota livre** com licença vencida (suspender, retomar e encerrar são) | `mapa-recursos.ts` (`livres`) | Produto |
| **Orçamento por show não persistido** (parâmetro da requisição; o plano não define o campo) | `shows-planejamento.*` | Produto |
| **Estoque atual indisponível** no planejamento (só unidades vendidas por categoria) | `shows-planejamento.repositorio.ts` | Produto / Estoque |
| **Edição de série não altera artistas pela retaguarda**: a API `PATCH /shows/series/:serieId` aceita `artistas`, mas o formulário da tela (`EdicaoSerieForm`) não oferece o campo | `shows-recorrencia.servico.ts`; `tipos/showsSerie.ts` | Produto |
| Feriados: Carnaval e Corpus Christi tratados como feriado; 20/11 vale em qualquer ano; feriado local só via `calendario_feriado` | `shows-feriados.ts` | Produto / Operação |
| Visão por período do planejamento existe só no servidor, sem aba | `GET /shows/planejamento` | Produto |

## Limitações que permanecem

Devolução não abate a janela A (só a B); baseline das noites anteriores não desconta suspensões daquelas noites; conta ainda aberta só é contada à parte; janela de montagem não existe no modelo; vínculo custo x título não cria despesa no Financeiro (depende do fluxo de lançamentos de outra frente); `mapa-recursos.test` 6/7 por falha pré-existente de outras frentes (a lista de montagens sem módulo acusa `/tef`, `/estoque-minimos`, `/estoque/simulador-vencimentos`, `/alertas-estoque-minimo`, `/devolucoes-fornecedor-estoque` e `/devolucoes`; `/shows` e `shows_couvert` estão certos, e o mesmo teste falha igual na base 3b188944); tela da Janela B conferida só em mock; contraste fora dos tokens (~450 usos de `color: var(--primary)` em módulos de fora) segue a 3,1:1.

## Evidências

Tudo abaixo foi executado em 25/11/2026 e conferido na saída real.

**Commits locais (dev, sem push):** `a5cca840` Control Plane (shows_couvert indisponível, migração 20271120); `cd4ea72a` servidor (prorrogação, recorrência, planejamento, consumo por item, vínculo de custo, janela B); `c1ee5896` retaguarda, tokens e Esc em camadas (contraste WCAG AA); `90f5895a` retaguarda de Shows; `b4e74067` documentação; `a0002fdc` teste de migração (20270104 convive com as posteriores); `d2461add` cópia do openapi do CP no servidor e sha256 dos contratos compartilhados.

**Suíte completa do servidor** (609 arquivos, um por vez, banco isolado, worktree isolado na cadeia validada): 6.594 testes passaram, 17 falharam, 1 ignorado, em 25 arquivos com problema. Classificação das 25:
- Shows (1 arquivo): `shows-eventos.migracao.test.ts` (3 falhas), consertado por `a0002fdc`; 17/17 depois.
- Minha regressão (1 arquivo): `contratos-compartilhados.test.ts` (copia do openapi e sha256 sem `MODULO_INDISPONIVEL`), consertada por `d2461add`; 283/283 depois.
- Já falhavam na base 3b188944 (23 arquivos), provado rodando de novo os mesmos arquivos nela, um por vez, com banco próprio: 22 falharam igual (atividade, venda-caixa, migracao-legado, snapshot, fase8c2.aceite, fiscal.arquitetura, tributacao-v2.banco, os 11 `previsao.*` do Fluxo de Caixa, legado.snapshot, instalacao, mapa-recursos, timers-conhecidos e relatorio.api) e o 23.º foi o de contratos acima. A frente dona de cada um deve tratá-los; nenhum foi alterado por mim.

**Outros:** typecheck do servidor (exit 0) e do Control Plane (sem erros); retaguarda `npm test` 1.216/1.216 na árvore final, com build e typecheck verdes na cadeia validada; Control Plane `npm test` (sem e2e) 643/643; migração 20271120 do CP e 20270130/20270132 do servidor aplicadas no dev em 25/11 (tabelas `show_prorrogacao`, `show_serie`, `show_serie_excecao` existentes e vazias; `shows_couvert` com `ativo=0` e nenhuma linha em `plano_modulo` ou `entitlement`); migração up/down/up por teste de migração em banco isolado (ver os testes `shows-prorrogacao.migracao`, `shows-recorrencia.migracao` e `shows-couvert-indisponivel.migracao`).

**Navegador com a API real, banco isolado, 1280 e 390 px:** 12 itens passaram (licença com ressalva), 14 capturas abertas; CSV real baixado pela tela e pela HTTP; contraste AA com 0 falhas em 10 telas nos dois tamanhos; Esc fecha só a camada mais alta; margem realizada, estimada e incompleta com a API real. Não verificado no navegador: criação de série por teclado no mobile, clique fora e toque reais, escrita pela tela sem licença no 1280, planejamento com mais de 2 a 3 noites de histórico. Achado cosmético sem correção: o toast cobre o rodapé do diálogo no 390 px.

**Limpeza:** worktree de validação removido (junções de `node_modules` retiradas antes; `node_modules` da árvore principal intactos); 12 bancos de teste `shows_*` removidos (base5, cp5, cp5b, validacao5, w5); nenhum processo de node, Vite ou Chrome desta rodada ficou vivo.
