# Contrato — Shows e Eventos (Fase 1 + Resultados; cobrança DESLIGADA)

Fonte: `docs/plano-modulo-shows-eventos`. Adaptado ao código real (servidor `apps/restaurant/server/src`).

## Dados (PostgreSQL, bigint identity, `empresa_id` + `filial_id`, `timestamptz(0)`, dinheiro `numeric(14,2)`)
- `show_artista(id, empresa_id, nome, genero, contato, ativo, criado_em, atualizado_em)` — contato é PII: nunca em log/evento.
- `show_evento(id, empresa_id, filial_id, titulo, data_comercial date, inicio_previsto, fim_previsto, inicio_efetivo, fim_efetivo, status, revision int, observacoes, cache_previsto, criado_por, criado_em, atualizado_em)`; CHECKs: fim_previsto > inicio_previsto; fim_efetivo exige inicio_efetivo; status em RASCUNHO|AGENDADO|EM_EXECUCAO|SUSPENSO|ENCERRADO|CANCELADO.
- `show_participante(show_id, artista_id, papel, cache_previsto)` PK composta.
- `show_area(show_id, ambiente_id)` — localizar a tabela real de ambientes/áreas do salão; se não houver, texto livre `area_nome`.
- `show_regra_couvert(id, show_id, versao, modo POR_CONTA|POR_PESSOA, preco_unitario, aviso_confirmado_em, aviso_confirmado_por)` — **somente cadastro**; nada lê isso no PDV nesta fase. UNIQUE(show_id, versao); imutável após publicar.
- `show_custo(id, show_id, categoria, previsto, realizado, financeiro_titulo_id NULL)`.
- `show_auditoria(id, empresa_id, filial_id, show_id, evento, situacao_antes, situacao_depois, motivo, usuario_id, correlacao_id, criado_em)` — gravada na transação (modelo `promocao-historico.servico.ts`).
- `shows_filial(filial_id PK, habilitado bool, cobranca_habilitada bool default false)` — sem linha = desligado. `cobranca_habilitada` fica false e NÃO pode ser ligada nesta fase: `PUT /shows/configuracao` com `cobranca_habilitada:true` responde 409 `COBRANCA_BLOQUEADA_FASE2` (campo `cobranca_habilitada`, nada é gravado); `false` é aceito e inofensivo. Habilitar a filial (ou ter a licença `shows`) nunca liga a cobrança; nada no PDV/venda lê `show_*`.
- `GET /shows/configuracao` devolve, por filial, `cobranca_prontidao: { permitido, motivos[] }` (aditivo, somente leitura, informativo): resultado do portão estrito `avaliarPortaoCobrancaCouvert` (`modulos/shows/shows-cobranca-portao.ts`). Negação por padrão; só `LICENCIADO` em `shows` E `shows_couvert` com licença em modo aplicar, filial ligada, `cobranca_habilitada`, aprovação jurídica e fiscal liberam. Hoje `permitido=false` sempre. Motivos: LICENCA_SHOWS_AUSENTE, LICENCA_SHOWS_COUVERT_AUSENTE, LICENCA_MODO_OBSERVAR, LICENCA_NAO_VERIFICAVEL, SHOWS_FILIAL_DESLIGADO, COBRANCA_NAO_HABILITADA, APROVACAO_JURIDICA_PENDENTE, APROVACAO_FISCAL_PENDENTE. Nada no PDV/venda o consulta; `PUT cobranca_habilitada:true` segue 409 COBRANCA_BLOQUEADA_FASE2.
- Outbox: `registrarEvento` do Core (`core_outbox`) para `show.agendado|iniciado|suspenso|retomado|encerrado|cancelado` (arquivo `compartilhado/eventos/show-*.v1.ts`), sem PII.

## Estados e transições (revision incrementa a cada mudança)
RASCUNHO→AGENDADO (publicar; blockers: título, janela, ≥1 área, ≥1 artista, regra com aviso confirmado se houver regra, sem conflito) | RASCUNHO/AGENDADO→CANCELADO (motivo) | AGENDADO→EM_EXECUCAO (iniciar; grava inicio_efetivo do servidor) | EM_EXECUCAO↔SUSPENSO | EM_EXECUCAO/SUSPENSO→ENCERRADO (grava fim_efetivo) | EM_EXECUCAO→CANCELADO (motivo obrigatório). Demais: 409 `TRANSICAO_INVALIDA`.
Conflito: mesma filial + área em janelas [inicio_previsto, fim_previsto) sobrepostas com status AGENDADO|EM_EXECUCAO|SUSPENSO → 409 `CONFLITO_AGENDA`. Validar no serviço sob lock transacional (advisory por filial). Só shows da MESMA filial entram (filtro por `filial_id`; áreas são da filial).
`error.details` = `{ show_ids:[id,...], conflitos:[{ show_id, titulo, data_comercial, inicio_previsto, fim_previsto, status, areas:[{salao_area_id,nome}] }] }`. `show_ids` fica por compatibilidade; `conflitos[].areas` traz SÓ as áreas em conflito (interseção das áreas do show consultado com as do show conflitante); instantes em ISO UTC; `data_comercial` AAAA-MM-DD. Vale em `POST /shows/:id/publicar` e `PUT /shows/:id` (show AGENDADO). `GET /shows/:id/previa` segue devolvendo só a lista de ids em `conflitos`.

## Rotas (planas, sem /api/v1; `exigirAutenticacao` + `exigirRecurso('shows')`; filial pelo escopo do usuário; outra filial = 404)
- `GET /shows?de&ate&status&filial_id&artista_id&pagina&limite` → `{dados,pagina,limite,total}`; `GET /shows/hoje`
- `POST /shows` (header `Idempotency-Key`) | `GET /shows/:id` | `PUT /shows/:id` (header `If-Match: <revision>`, só RASCUNHO/AGENDADO)
- `POST /shows/:id/{publicar|iniciar|suspender|retomar|encerrar|cancelar}` (If-Match; cancelar/suspender aceitam `motivo`)
- `GET /shows/:id/previa` → frase-resumo + blockers `[{codigo,mensagem}]`
- `GET|POST /shows/artistas`, `GET|PUT /shows/artistas/:id` (busca `q`, `ativo`)
- `GET /shows/resultados?de&ate&filial_id&pagina&limite` (`de` e `ate` OBRIGATÓRIOS, até 366 dias) e `GET /shows/resultados/:id` (read-only; regras em contrato-resultados.md)
- `GET|PUT /shows/configuracao` (flag da filial)
- `GET /shows/areas?filial_id=` (obrigatório; `shows.visualizar`; outra filial = 404; registrada antes de `/:id`) → `{dados:[{salao_area_id,nome,salao_id,salao_nome}]}` ordenada por salão (ordem, nome) e área; `salao_area` não tem coluna de situação, então lista todas; somente leitura, sem migração
Erros: `{error:{code,message,correlation_id,retryable}}`, padrão `fluxo-caixa.erros.ts`. Códigos: VALIDACAO, NAO_ENCONTRADO, SEM_PERMISSAO, REVISION_CONFLICT(409), TRANSICAO_INVALIDA(409), CONFLITO_AGENDA(409), PUBLICACAO_BLOQUEADA(422), IDEMPOTENCIA_CONFLITANTE(409), SHOWS_DESLIGADO(409), COBRANCA_BLOQUEADA_FASE2(409).
Dinheiro sempre string decimal.
Custos x Financeiro (F3-03, `shows.custos.gerenciar`; detalhe em `contrato-resultados.md`): `GET /shows/:id/custos/financeiro`, `PUT /shows/:id/custos/:custoId/titulo` `{financeiro_titulo_id, usar_valor_como_realizado?}`, `DELETE /shows/:id/custos/:custoId/titulo`; erros 409 novos `TITULO_JA_VINCULADO`, `CUSTO_JA_VINCULADO`, `TITULO_INVALIDO`.

## Permissões
`shows.visualizar`, `shows.gerenciar` (criar/editar/publicar/cancelar), `shows.operar` (iniciar/suspender/retomar/encerrar), `shows.artistas.gerenciar`, `shows.custos.gerenciar`, `shows.resultados.visualizar`. Sensíveis: `shows.custos.gerenciar`, `shows.resultados.visualizar`.

## Resultados (somente leitura)
Detalhe completo, regras e JSON real em `contrato-resultados.md` (fonte única). Resumo: só shows ENCERRADOS; conta vinculada pela janela efetiva por ABERTURA ou FECHAMENTO (venda.criado_em / finalizado_em), só FINALIZADAS de consumo local; `faturamento_associado` (nunca "receita do artista"), `couvert_lancado` 0.00/COBRANCA_DESLIGADA, `cmv`, `custos_diretos` (previsto e realizado separados), `margem_contribuicao_estimada` e `resultado_incremental_estimado` só com dados completos (custo desconhecido nunca vira zero; `resultado_financeiro_status` COMPLETO|INCOMPLETO + `motivos_incompleto`); baseline de 8 semanas com amostra mínima 4; `resumo` calculado no servidor sobre todos os shows do filtro, independente da paginação; `de`/`ate` obrigatórios (máx. 366 dias). Resposta traz `base` e nunca texto causal.

## Fora de escopo
Qualquer toque em `abrirVendaEm`, itens de venda, fiscal/NFC-e, taxa de serviço, estoque. Sem cobrança.

## Módulo desligado na filial x show em curso (decisão de 25/11/2026)
Com `shows_filial.habilitado=false`, **suspender, retomar e encerrar** um show que já existe passam (para não ficar preso em EM_EXECUCAO; espelham as rotas livres da licença; mesma auditoria, escopo de filial e ACL). **Criar, editar, publicar, iniciar, cancelar e prorrogar** continuam respondendo 409 `SHOWS_DESLIGADO`. **SUSPENSO continua sem cancelar** (retomar antes). Teto de prorrogação de 12 h = provisório (constante `PRORROGACAO_TETO_HORAS`).
