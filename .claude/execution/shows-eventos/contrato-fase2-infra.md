# Contrato da infraestrutura da Fase 2 (sem cobrança) — 25/11/2026, frente W1

A cobrança automática de couvert **continua proibida**: nenhuma rota/serviço cria linha `COUVERT`, `cobranca_habilitada` não é ligável (409 `COBRANCA_BLOQUEADA_FASE2`), o portão estrito nega (`observar` não autoriza, licença isolada nunca habilita). Tudo abaixo é aditivo e não toca PDV, venda, fiscal nem snapshots.

## 1. Prorrogação do término (D02)

### Rota
`POST /shows/:id/prorrogar` · permissão **`shows.prorrogar`** (nova; sensível; distinta de `shows.gerenciar`/`shows.operar`; `suporte-remoto` já proíbe o prefixo `shows.`) · `If-Match: "<revision>"` obrigatório · corpo `{ "novo_fim": "<ISO 8601 com fuso>", "motivo": "<3 a 255 caracteres>" }` · resposta 200 = detalhe do show (com `ETag` novo).
Sem `Idempotency-Key`: o padrão do módulo só a usa na criação; aqui a repetição de um pedido já aplicado recebe 409 `REVISION_CONFLICT` (a revision subiu) e o cliente recarrega. Duas prorrogações simultâneas: o show é travado (`FOR UPDATE`); a perdedora recebe `REVISION_CONFLICT`.

### Regras
- Status: só **AGENDADO, EM_EXECUCAO, SUSPENSO**. RASCUNHO, ENCERRADO e CANCELADO: **409 `PRORROGACAO_NAO_PERMITIDA`** (`details.status_atual`).
- `novo_fim` deve ser: (1) **depois do término autorizado atual** (`fim_autorizado` ou, se nunca houve, `fim_previsto`); (2) **no futuro** pelo relógio do banco (`clock_timestamp()` lido depois do lock): **nunca retroativa**; (3) **até `fim_previsto` + 12 h** (teto total, todas as prorrogações somadas; constante `PRORROGACAO_TETO_HORAS` em `shows-prorrogacao.ts`). Violação: 400 `VALIDACAO` (campo `novo_fim`; `details.motivo_recusa` = `NAO_POSTERIOR_AO_ATUAL|RETROATIVA|ACIMA_DO_TETO`, `fim_autorizado`, `fim_autorizado_maximo`, `teto_horas`).
- Justificativa do teto: cobre a noite que estoura e vira a madrugada (atravessa a meia-noite) sem deixar uma autorização aberta; além disso o gerente edita/cria outro show. É decisão técnica provisória do produto (ajustável numa constante).
- **Sem conflito de agenda**: o trecho [início previsto, `novo_fim`) não pode se sobrepor a outro show AGENDADO/EM_EXECUCAO/SUSPENSO nas mesmas áreas (409 `CONFLITO_AGENDA`, mesmos `details.conflitos`). As consultas de conflito passam a usar o término **autorizado** dos outros shows (`COALESCE(fim_autorizado, fim_previsto)`).
- `fim_previsto` **nunca é reescrito**. Um show **prorrogado não pode ter o `fim_previsto` editado** (409 `TRANSICAO_INVALIDA`, `field=fim_previsto`); os demais campos editáveis seguem.
- **Não altera** `inicio_efetivo`/`fim_efetivo` nem a janela de consumo dos Resultados: só amplia o limite em que uma cobrança FUTURA poderia ser avaliada. **Não liga cobrança.**
- **Nunca retroativa também no efeito**: o vão entre o término anterior e o instante da prorrogação (`prorrogado_em`) **não é autorizado**. A função pura `autorizadoEm(t, show, prorrogacoes)` (shows-prorrogacao.ts) é o contrato para a cobrança futura: só EM_EXECUCAO; base [início previsto, fim previsto) ∪, por prorrogação, [max(fim anterior, `prorrogado_em`), `fim_novo`). Suspenso, encerrado e cancelado nunca estão autorizados. Nada hoje chama essa função para cobrar.
- `fim_efetivo`/`inicio_efetivo` passaram a ser gravados com `clock_timestamp()` (antes `CURRENT_TIMESTAMP`, o início da transação): o fim efetivo nunca fica anterior a uma prorrogação já commitada na mesma corrida.

### Dados (migração `20270130_shows_prorrogacao` + `.down`)
- `show_evento.fim_autorizado timestamptz(0) NULL` (NULL = `fim_previsto`; CHECK `fim_autorizado > fim_previsto`).
- `show_prorrogacao(id, show_id, empresa_id, filial_id, fim_anterior, fim_novo, motivo, usuario_id, prorrogado_em, correlacao_id)` append-only (gatilho recusa UPDATE/DELETE, `55000`); FK composta (show, filial); `fim_novo > fim_anterior`.
- Down: recusa (`P0001`) se houver prorrogação ou `fim_autorizado`; idempotente.

### Auditoria e evento
- `show_auditoria`: `evento='PRORROGADO'`, `situacao_antes` = término autorizado anterior (ISO), `situacao_depois` = novo (ISO), `motivo`, `usuario_id`, `correlacao_id`; mesma transação.
- Outbox: **`SHOW_PRORROGADO`** (v1, aditivo; `status_anterior` = status atual; campos opcionais novos `fim_autorizado_anterior` e `fim_autorizado`; sem texto do motivo, `com_motivo:true`). `chave_deduplicacao = SHOW_PRORROGADO:<id>:<revision>`.

### Detalhe do show (aditivo)
`fim_autorizado` (sempre presente: o prorrogado ou o previsto), `prorrogado` (bool); no detalhe completo também `fim_autorizado_maximo` e `prorrogacoes[] {id, fim_anterior, fim_novo, motivo, usuario_id, usuario_nome, prorrogado_em}` (`usuario_nome` aditivo, rodada 4/F1: `usuarios.nome` por LEFT JOIN, nulo se o cadastro não for achado; sem e-mail).

## 2. Infraestrutura de isenções (D04) — somente contrato

Arquivo `shows-isencoes.ts` (puro, sem banco): nada é gravado, nenhuma linha COUVERT, nenhum lançamento.
- Permissão **`shows.isencoes.registrar`** (nova; sensível): gerente/supervisor; `gerenciar`/`operar` não bastam.
- Catálogo fechado de motivos: `CORTESIA_GERENCIA`, `ARTISTA_OU_EQUIPE`, `ACORDO_COMERCIAL`, `FALHA_DO_SHOW`, `RECLAMACAO_CLIENTE`, `ERRO_OPERACIONAL`, `OUTRO` (exige descrição ≥ 5 caracteres). Sem isenção silenciosa.
- Contrato do registro: `{ show_id, venda_id, identificador_operacao (8-64, [A-Za-z0-9._:-]), motivo_codigo, descricao?, valor_devido, valor_dispensado }` com `0 < valor_dispensado <= valor_devido` (centavos, string decimal, sem float). Usuário e instante: do servidor.
- Auditoria padronizada (`prepararRegistroIsencao`): `evento='ISENCAO_REGISTRADA'`, `antes='DEVIDO:<valor>'`, `depois='DISPENSADO:<valor>'`, `motivo='<CODIGO>[: descrição]'`, `identificador_operacao`, `venda_id`.
- D08 (conta já aberta isenta) e a efetivação (tabela, UNIQUE por conta/linha, lançamentos) ficam para a ativação da Fase 2, com aprovação fiscal/jurídica. Sem rota, sem tabela: **não existe rota de isenção** (provado em shows-cobranca-protecao.api.test.ts).

## 3. Cancelamento (revisão)
Comportamento vigente conferido por testes (shows-cancelamento.test.ts):
- RASCUNHO/AGENDADO cancelam com motivo opcional; EM_EXECUCAO exige motivo (3-255, trim). Auditoria: quem, antes→depois, motivo; evento `SHOW_CANCELADO` com `com_motivo` e sem o texto.
- Cancelar **não** grava `fim_efetivo` (só `encerrar` grava), não apaga custos, não apaga o histórico de prorrogações e **não toca vendas** nem cria COUVERT. Cancelado não tem Resultados (404) e não aceita prorrogação (`PRORROGACAO_NAO_PERMITIDA`).
- Cancelar x encerrar/prorrogar/suspender simultâneos: show travado + revision; a perdedora recebe `REVISION_CONFLICT`.
- **Decidido (25/11/2026):** SUSPENSO continua sem cancelar (retomar antes). Com o módulo desligado na filial, suspender/retomar/encerrar um show em curso passam; criar, editar, publicar, iniciar, cancelar e prorrogar respondem 409 SHOWS_DESLIGADO. Teto de 12 h da prorrogação: provisório.

## 4. Proteção da cobrança
`shows-cobranca-protecao.api.test.ts` (API real, licença `shows`+`shows_couvert` LICENCIADA em modo aplicar): PUT `cobranca_habilitada=true` = 409 `COBRANCA_BLOQUEADA_FASE2` com show EM_EXECUCAO e prorrogado e nada gravado; GET configuração `cobranca_habilitada=false`, `cobranca_prontidao.permitido=false`; ciclo completo do show pela API (criar..cancelar, resultados, conciliação) com contas abertas deixa 0 linhas `COUVERT`; rotas de cobrança/couvert/isenção inexistentes; varredura do código: só 3 arquivos escrevem em `venda_item` (venda-item.repositorio, cozinha-fila.repositorio, venda-entrega-mesa.repositorio), nenhum do módulo shows, e nada atribui `natureza: 'COUVERT'`.

## 5. Janela B (definição aprovada, doc 22) — ver contrato-resultados.md, seção "Janela B (W1, 25/11/2026)".
