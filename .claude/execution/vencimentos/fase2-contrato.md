# Fase 2 — contrato (quarentena, perda, modo por filial) — 15/11/2026

Escopo: quarentena e perda por vencimento sobre o lote legado (item_estoquelote). SEM segmentos/abertura/FEFO novo (ficam para depois). Aditivo; modo padrão por filial = DESLIGADO; EXIGIR nunca é ligado por código/seed.

## Banco (migração 20261226_lote_quarentena_perda.sql + .down.sql, em apps/restaurant/server/src/banco/migracoes; estilo 20261221_estoque_minimo; SQL sem acentos)
- `lote_validade_modo` (filial_id PK/FK empresa_filial, modo ∈ DESLIGADO|OBSERVAR|EXIGIR, atualizado_em, atualizado_por FK usuarios; sem linha = DESLIGADO).
- `lote_quarentena` (id identity, lote_id FK item_estoquelote, estado ∈ ATIVA|LIBERADA, motivo text NOT NULL len 10..500, criado_por, criado_em, liberado_por, liberado_em, motivo_liberacao, versao int>=1; CHECK coerencia LIBERADA⇒liberado_*; índice único parcial (lote_id) WHERE estado='ATIVA').
- `lote_validade_evento` (id identity, lote_id FK, tipo ∈ QUARENTENA|LIBERACAO|PERDA|BLOQUEIO_OBSERVADO|MODO, antes jsonb, depois jsonb, motivo, usuario_id FK, correlacao text, chave_idempotencia text NULL, ajuste_id bigint NULL, criado_em; append-only via trigger *_bloqueia_update como no baseline; UNIQUE (usuario_id, chave_idempotencia) WHERE chave_idempotencia IS NOT NULL).
- down: recusa se houver dados, depois DROP em ordem inversa. Incluir o arquivo nas listas de apps/restaurant/server/src/banco/migracoes.test.ts (core).

## Permissões (modulos/estoque/vencimentos/vencimentos.permissoes.ts + agregar em usuario/permissoes.catalogo.ts; sensíveis: bloquear, liberar, registrar_perda, configurar)
estoque.vencimentos.visualizar | bloquear (quarentena) | liberar | registrar_perda | configurar (modo).
Rotas de leitura continuam em estoque.lote.visualizar (Fase 1); só as novas usam as acima.

## API (Express, módulo apps/restaurant/server/src/modulos/estoque/lote/, escopo por filial do usuário como na Fase 1; lote de outra filial = 404)
Mutáveis exigem header `Idempotency-Key` (8..100 chars); mesma chave + mesmo corpo = devolve o resultado anterior (200 com `repetido:true`); mesma chave + corpo diferente = 409 `IDEMPOTENCY_KEY_REUSED`.
- `POST /lotes/:id/quarentena` body `{motivo}` → 201 `{lote:LoteCompleto, quarentena:{id,estado,versao,...}}`. 409 `JA_EM_QUARENTENA`. Lote sem saldo → 422 `LOTE_INDISPONIVEL`.
- `POST /lotes/:id/quarentena/liberar` body `{versao, motivo}` → 200. 409 `VERSAO_DESATUALIZADA` / `SEM_QUARENTENA`. Se o lote estiver vencido → 422 `LOTE_VENCIDO` (liberar nunca torna vencido consumível; o caminho é a perda).
- `POST /lotes/:id/perda` body `{quantidade (string decimal >0), motivo ('VENCIMENTO'|'AVARIA'|'CONDICAO_INADEQUADA'|'OUTRO'), observacao (10..500)}` → 201 `{ajusteId, lote, saldoAnterior, saldoPosterior}`. Usa o serviço de ajuste existente (motivo PERDA, mesma transação, sem criar saldo novo); quantidade > saldo → 422 `SALDO_INSUFICIENTE`. Registra evento PERDA.
- `GET /lotes/:id/eventos?pagina&limite` → eventos do lote (mais novos primeiro).
- `GET /lotes/validade/modo` (filial_id opcional, padrão: filial do usuário) → `{filial_id, modo}`; `PUT /lotes/validade/modo` body `{filial_id, modo, motivo(10..500)}` (estoque.vencimentos.configurar) → registra evento MODO. (rotas antes de /:id)
- Leituras já existentes ganham `em_quarentena: boolean` e `quarentena_desde: string|null` em Lote; filtro `GET /lotes?quarentena=true|false`; `ResumoLotes.em_quarentena` (lotes com saldo>0 em quarentena ativa).

## Guarda no ponto único (estoque.servico.ts aplicarMovimentacao — edição cirúrgica; arquivo tem alterações de outra sessão)
Uma chamada a `avaliarGuardaValidade(c, {lote, operacao, origem, filialId})` (função nova em modulos/estoque/lote/guarda-validade.ts). Regra: SAIDA com origem fora da lista permitida {PERDA, AJUSTE, INVENTARIO, DEVOLUCAO_FORNECEDOR, ESTORNO, CONVERSAO_LOTE, CONVERSAO_UNIDADE} em lote em quarentena ativa (ou vencido, para saídas com lote explícito): modo DESLIGADO = nada; OBSERVAR = grava evento BLOQUEIO_OBSERVADO (sem lançar) e segue; EXIGIR = lança ErroAplicacao 422 `LOTE_INDISPONIVEL`. FEFO (`bloquearLotesValidos`, estoque.repositorio.ts) passa a ignorar lote em quarentena SOMENTE quando o modo da filial for EXIGIR (um EXISTS/JOIN com o modo). Falha na leitura do modo ⇒ não bloqueia em DESLIGADO/OBSERVAR, e em EXIGIR falha fechada.

## Frontend (backoffice, tela Controle de Vencimentos)
Badge “Em quarentena” (texto), filtro/cartão “Em quarentena”, no painel do lote: botões “Colocar em quarentena”, “Liberar da quarentena”, “Registrar perda” (diálogos com motivo/quantidade/observação obrigatórios, confirmação, mensagens do servidor, Idempotency-Key gerado por ação e reaproveitado no retry, botão travado durante a requisição), linha do tempo de eventos, indicador do modo da filial (DESLIGADO/OBSERVAR/EXIGIR) com aviso “sem proteção efetiva” em OBSERVAR/DESLIGADO e, com `configurar`, seletor do modo com motivo. Ações só aparecem com a permissão. Nunca oferecer “consumir vencido”.
