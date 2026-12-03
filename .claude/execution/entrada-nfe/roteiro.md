# Roteiro de execução — entrada-nfe

- Fonte: `docs/plano-melhoria-entrada-nfe/` (01 visão e decisões, 02 backend, 03 frontend, 04 backlog e testes). Retrato do sistema: `docs/NFE-entrada-backend-frontend.md` (14/11/2026).
- Escopo/objetivo: evoluir `/fiscal/entrada` (NF-e 55 de compra) em fases: 0 segurança (ENF-001..004), 1 usabilidade (ENF-005..012), 2 governança (ENF-013; ENF-014/015 só com ADR), 3 expansão fora do escopo.
- Estado: planejado
- Responsável por contratos compartilhados: sessão da entrada fiscal (API `/fiscal/entrada`, evento `FISCAL_ENTRADA_CONFIRMADA` v1, permissões `fiscal.entrada.*`). Mudança de payload do evento = versão nova (v2), nunca editar a v1.
- Restrições/assunções:
  - Plano é proposta; endpoints "NOVO" são hipóteses. Os fatos do retrato **não foram reexecutados**: o T00 confirma antes de qualquer código.
  - Muitos arquivos modificados por outras sessões na árvore: commits só com os meus trechos; sem push.
  - Testes com `DB_NAME_TESTE=restaurante_teste_entrada` (nome da frente), um por vez, com timeout; nunca apagar banco de outra sessão.
  - Mudança de schema só por migration nova (o dev já aplicou as antigas). Feature flag por filial para a lista e a conferência novas; telas antigas ficam até o canary.
  - Regras inegociáveis do plano 01 §1 valem em toda tarefa (backend autoridade; sem custo publicado não confirma; manifestação conclusiva manual).
  - Sem ação fiscal real, sem homologação no AN e sem migração destrutiva sem autorização na hora.
- Comandos de validação existentes (a confirmar no T00): em `apps/restaurant/server`: `npx tsc --noEmit -p .` e `npx tsx --test --test-concurrency=1 <arquivos>`; no `apps/restaurant/backoffice`: `npx tsc --noEmit` e build do Vite. Falha conhecida de outras frentes: guarda "o Core não importa o módulo fiscal" (checar se atinge o recebimento).

## Decisões do usuário necessárias (plano 04, última seção)

| # | Pergunta | Bloqueia |
|---|---|---|
| D1 | Item sem saldo aberto: o Core cria o saldo zero sozinho no estoque escolhido, o operador autoriza, ou só bloqueia a confirmação? | T03 (ENF-001) |
| D2 | Diferença entre quantidade física e NF-e: bloqueio, recebimento parcial ou ocorrência? | só a parte "quantidade física" do T08; fora do primeiro corte |
| D4 | Manifestação: obrigatoriedade, alerta de prazo e retificação | parte do T02 (a contagem de 90 dias é feita; a retificação espera o fiscal) |
| D3, D5, D6 | Compensação de estoque, período fechado, momento de gerar contas a pagar | ENF-014/015, fora deste roteiro até existir ADR |

## Matriz de tarefas

| ID | Entrega e aceite | Complexidade | Risco | Modelo / esforço | Executor | Dependências | Arquivos-alvo | Testes | Status |
|---|---|---|---|---|---|---|---|---|---|
| T00 | Reconhecimento: confirmar no código os fatos do plano 02 §0 (lista sem paginação, saldo só aviso, falha do Core sem saldo, 409 por versão, idempotência por origem_id); baseline dos testes da entrada; achar o mecanismo de contrato/tipos existente (OpenAPI/zod) e o padrão de paginação do projeto. Entrega: nota curta no checkpoint, sem código | simples | baixo | sonnet/medium | principal | — | fiscal/aplicacao/entrada, estoque/recebimento, testes | suíte da entrada + tsc (resultado real) | concluído (15/11/2026) |
| T01 | ENF-003 backend: `GET /documentos` com filtros no SQL (`q`, período, status, fornecedor, origem), ordenação determinística, paginação no padrão do projeto, índices em migration nova, contadores por aba; escopo de filial obrigatório. Aceite: testes 22 e 24, EXPLAIN em volume sintético | moderada | médio | sonnet/medium | backend-sonnet (migration incluída; sem agente de banco à parte) | T00 | documento-recebido.repositorio, entrada.controlador/rotas, migration fiscal nova | testes novos + suíte da entrada | concluído (15/11/2026) |
| T02 | ENF-004: prazo da conclusiva = 90 dias desde 01/06/2026 (documentos antigos mantêm a regra anterior), `prazosDaManifestacao` e textos; mostrar a data da última consulta de situação (risco D). Aceite: fronteiras 89/90/91 dias e 31/05–01/06 (teste 7). **A norma deve ser conferida no documento oficial linkado no plano 01 §3 antes de codar; a retificação fica como pergunta ao usuário (D4)** | moderada | alto (fiscal) | sonnet/medium | fiscal-sonnet | T00 | dominio/entrada/manifestacao.ts (+ teste), manifestacao.servico (textos) | testes do domínio | concluído (15/11/2026); D4 aberta |
| T03 | ENF-001/002 backend: preparação/recebimento idempotente no Core com `fingerprint`, bloqueio prévio de saldo (ou preparo conforme D1), read model de integração por entrada (status, tentativas, erro, datas), DLQ operacional com permissão e justificativa, mesmo `origem_id` com payload diferente = incidente. Evento v2 se o payload mudar. Aceite: testes 16–20 | difícil | crítico | sonnet/high | principal; `architect-opus` só se o desenho preparação x corrida ficar ambíguo após o T00 (1 pergunta restrita) | T00, **D1** | confirmacao.servico, conferencia.servico, estoque/recebimento, outbox, migration | testes 16–20 + suíte da entrada + tsc | bloqueado (D1) |
| T04 | ENF-005 backend: pendências estruturadas (`codigo`, `nivel`, `escopo`, `item_id`, `acao_sugerida`) em `avaliarConferencia`, mantendo `pendencias: string[]` por compatibilidade; 422 com a lista estruturada; `/acoes` expandido. Aceite: toda pendência existente mapeada | moderada | médio | sonnet/medium | backend-sonnet | T00 (depois do T03 se mexer nas pendências de saldo) | conferencia.servico, confirmacao.servico, entrada.controlador | testes da conferência | pendente |
| T05 | ENF-006/007 backend: `POST .../sugestoes` (leitura) e `PATCH .../itens/lote` com PREVISUALIZAR e VALIDAR_E_APLICAR atômico, `versao`, `operacao_id` idempotente, auditoria. Aceite: testes 9, 13, 14 | difícil | médio | sonnet/high | backend-sonnet | T04 | conferencia.servico, vinculo-fornecedor.servico, rotas/controlador | testes novos (40 e 100 itens) | pendente |
| T06 | ENF-011: tipos do frontend gerados/compartilhados e verificação de drift. O mecanismo vem do T00 (usar o que o repositório já tem) | moderada | médio | sonnet/medium | principal | T00, T01 | tipos/fiscalEntrada.ts, servicos/fiscalEntrada.ts, teste de drift | tsc + teste de drift | pendente |
| T07 | Frontend caixa de entrada: abas com contadores, busca, filtros na URL, paginação, linha com eixos separados, ação principal vinda de `/acoes`, estados vazio/erro, importação com feedback por arquivo. Atrás de flag por filial | moderada | médio | sonnet/medium | frontend-sonnet | T01, T06 | paginas/fiscal/entrada/EntradasFiscais.tsx (+ componentes/) | tsc + build + testes de interação | pendente |
| T08 | Frontend conferência em página inteira: grade inline, painel de pendências com "ir para", barra de lote com preview, stepper, revisão com o texto "Confirmar lançamento da compra" e aviso de não ser manifestação (ENF-008), memória de custo. Atrás de flag | difícil | médio | sonnet/high | frontend-sonnet | T04, T05, T06 | paginas/fiscal/entrada/ConferenciaEntrada.tsx (+ componentes/, hooks/) | tsc + build + testes de interação | pendente |
| T09 | ENF-009: tela de acompanhamento pós-confirmação (fiscal x estoque x financeiro "não integrado"), ação "Reprocessar entrega" com permissão | moderada | médio | sonnet/medium | frontend-sonnet | T03, T06 | AcompanhamentoEntradaPage + rota | tsc + build | pendente |
| T10 | ENF-010: `GET /prontidao` da conferência (separado da prontidão da distribuição) + página "Pronto para receber notas?" + modelo de custo como rascunho sugerido (nunca publicado sozinho) | moderada | médio | sonnet/medium | backend-sonnet e depois frontend-sonnet (sequencial no lote) | T06 | prontidao-entrada.servico, regra-custo.servico, nova página | testes + tsc + build | pendente |
| T11 | ENF-012: medir p50/p95 de `avaliarConferencia` em 1/40/100/500 itens (baseline), carregar itens/saldos em lote, sem divergência de cálculo (sha256 do rastro igual antes e depois). Aceite: baseline registrado e ganho comprovado, ou "sem ganho, mantido" | moderada | médio | sonnet/medium | principal | T05 | conferencia.servico, core-cadastro | teste de equivalência + medição | pendente |
| T12 | Roteiro no navegador (1920/1366/1024/390), API em banco isolado e AN simulado: cenários 1, 2, 3, 4 e 7 do plano 04 + acessibilidade por teclado | moderada | médio | sonnet/medium | principal (+ `test-deep-sonnet` só se o volume compensar) | T07–T09 | — | roteiro verde com evidências no scratchpad | pendente |
| T13 | ENF-013: caso operacional de exceção para cancelamento/CC-e após confirmar (alerta, responsável, trilha, sem estorno automático) | moderada | alto (fiscal) | sonnet/medium | fiscal-sonnet | T03 | processamento-dfe.servico, linha-do-tempo, alertas | teste 21 | pendente |

Fora deste roteiro: ENF-014 (contas a pagar), ENF-015 (reversão) e ENF-016 (novos perfis). Exigem ADR e as decisões D3, D5, D6; criar roteiro próprio depois.

## Lotes e transições

| Lote | IDs | Pode paralelizar? | Modelo principal | Critério de encerramento | Próxima transição |
|---|---|---|---|---|---|
| L01 | T00 | não | sonnet/medium | fatos confirmados, baseline real registrado | manter; **perguntar D1 ao usuário** |
| L02 | T01, T02 | sim, 2 subagentes (arquivos disjuntos: repositório/controlador x domínio de manifestação) | sonnet/medium | testes verdes, tsc 0, migration só no banco de teste | manter |
| L03 | T03 | não | sonnet/high | testes 16–20 verdes; D1 respondida | **aviso manual para sonnet/high** antes do lote; voltar a medium depois |
| L04 | T04, T06 | não (T06 usa o contrato de T01/T04) | sonnet/medium | pendências estruturadas + tipos gerados e drift verde | manter |
| L05 | T07, T10 | sim: T07 (frontend-sonnet) e T10 backend (backend-sonnet), arquivos disjuntos | sonnet/medium | build + tsc | manter |
| L06 | T05, T08 | não (T08 usa o contrato de T05) | sonnet/high | testes 9/13/14 e roteiro parcial | sonnet/high |
| L07 | T09, T11, T13 | T11 e T13 em paralelo; T09 depois do T03 | sonnet/medium | aceites | manter |
| L08 | T12 | não | sonnet/medium | roteiro verde em todas as larguras | fim da fase 1; pedir canary numa filial |

## Escalonamento justificado

- Parar após duas tentativas substanciais sem progresso; registrar diagnóstico no checkpoint e reclassificar.
- Chamadas Opus previstas: nenhuma por rotina. `architect-opus` apenas no T03 se o desenho de preparação x corrida ficar ambíguo. `critical-review-opus` apenas se, depois do T03, restar risco de duplicidade de estoque não coberto pelos testes 16–20.
- Revisões obrigatórias por risco (critério objetivo, não modelo): T03 e T13 com testes de concorrência/duplicidade verdes e escopo de filial conferido; T02 com a norma conferida e fronteiras testadas; migration testada em banco isolado. `reviewer-sonnet` só se T05 ou T08 tocarem permissões ou invariantes de custo.
- Alterações de contrato: a v1 do evento é imutável; payload novo exige v2 e consumidor idempotente nos dois formatos. Acrescentar campos à API `/fiscal/entrada` é permitido; remover ou renomear exige aprovação do usuário.

## Métricas

Usar `.claude/templates/METRICAS.md`. Registrar só o observado (tempo por avaliação no T11, resultado dos testes). Sem estimativa de tokens.
