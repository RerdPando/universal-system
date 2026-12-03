# Pendências de backend da entrada (R1, R2, flag por filial) — 16/11/2026

Sem commit, sem migration aplicada em dev/produção. Banco de teste próprio: `restaurante_teste_entrada_pend` (+ `_fiscal`), apagado pelo nome ao fim.

## R1 — mesmo evento_id com payload diferente

### O que o T03 já entregava
- Mesma ORIGEM (entrada) com outro payload: `recebimento.servico.ts` compara o fingerprint sha-256 do payload canônico (`fiscal-entrada-fingerprint.ts`), grava `estoque_recebimento_incidente` (PAYLOAD_DIVERGENTE, ORIGEM_DE_OUTRA_FILIAL, SEM_BASE_DE_COMPARACAO), devolve `INCIDENTE_*`, o outbox manda à letra morta sem retentar, e o read model mostra PRECISA_RECONCILIACAO / INCIDENTE_NO_CORE. Recebimento antigo sem fingerprint: recalcula pelo payload guardado no `core_inbox`.
- LACUNA: o mesmo `evento_id` com payload diferente. O `inbox-core.servico.ts` devolvia o resultado guardado (`duplicado: true`) SEM comparar o payload: o payload adulterado passava como repetição silenciosa.

### O que mudou
- `inbox-core.servico.ts`: ao achar o `evento_id` no inbox, para `FISCAL_ENTRADA_CONFIRMADA` compara o fingerprint do payload guardado com o recebido (`conferirReentregaDoMesmoEvento`, em `recebimento.servico.ts`). Igual: repetição normal. Diferente: incidente `EVENTO_ID_PAYLOAD_DIVERGENTE` (durável, único por evento_id, com fingerprint aplicado/recebido e o recebimento), nada reaplicado, resultado `INCIDENTE_EVENTO_ID_PAYLOAD_DIVERGENTE` (duplicado: true). O inbox original não muda (é imutável por gatilho).
- `fiscal-entrada-fingerprint.ts`: `fingerprintTolerante` (compara até payload que o esquema não aceita).
- `outbox-fiscal.servico.ts`: o código entra em `CODIGOS_SEM_REPROCESSO` (só tratar/escalar).
- Core: `20261217_estoque_recebimento_integridade.sql` (ainda não aplicada em lugar nenhum) ganhou o código novo no CHECK do incidente. Se alguém já a aplicou, é preciso um ALTER separado (a .down já derruba a tabela inteira).

### Provas
- `recebimento.test.ts` (describe R1): mesmo evento + mesmo payload (inclusive chaves em outra ordem) = idempotente sem incidente; mesmo evento + outro payload = incidente, nada reaplicado, original e inbox intactos, repetição idempotente (1 linha); recebimento sem fingerprint = confere pelo inbox (igual JA_RECEBIDO, diferente incidente); sem fingerprint e sem inbox = SEM_BASE_DE_COMPARACAO (o inbox não se apaga, então o teste aponta o recebimento para um evento inexistente).
- `integracao-entrada.test.ts` (describe R1): pelo fluxo da entrada, o incidente aparece no read model como PRECISA_RECONCILIACAO / INCIDENTE_NO_CORE, nunca concluída.
- Observação: o payload do `fiscal_outbox` é imutável (gatilho), então a divergência de mesmo evento_id só ocorre se algo entregar ao Core fora do outbox (replay, bug, adulteração); por isso o teste entrega direto ao Core.

## R2 — reprocesso manual com política própria

### O que existia
`reprocessarEntrega` reabria a letra morta (`reabrirLetraMorta`) sem limite nem espera; `tentativas` já não era diminuído (o gatilho proíbe, e o código só somava). Faltava contador próprio, limite, espera entre tentativas e o "quem" da última reabertura na própria linha.

### O que mudou
- Migration fiscal aditiva `20261225_fiscal_entrada_reprocesso_manual` (+down): `fiscal_outbox.reprocessos_manuais` (int, default 0), `ultimo_reprocesso_em`, `ultimo_reprocesso_por`, CHECK de coerência. `tentativas` não é tocada.
- `outbox.repositorio.ts`: `reabrirLetraMorta(c, id, usuarioId)` soma o contador e grava a janela (e continua sem mexer em `tentativas`).
- `integracao-entrada.servico.ts`: política lida a cada chamada de `FISCAL_REPROCESSO_MANUAL_MAX` (padrão 5) e `FISCAL_REPROCESSO_MANUAL_ESPERA_MS` (padrão 60 000). Dentro da transação, com a linha travada: limite atingido = 409 campo `limite_reprocessos`; dentro da espera = 429 campo `espera_reprocesso` com `detalhes.proximo_permitido_em`. Auditoria `INTEGRACAO_REPROCESSADA` agora leva `reprocessos_manuais` antes/depois e o limite.
- Read model: `reprocesso { manuais, limite, restantes, esgotado, ultimo_em, ultimo_por, proximo_permitido_em }`; `reprocessavel` fica falso com o limite esgotado (tratar e escalar seguem).
- Permissão inalterada: `fiscal.entrada.integracao.operar` nas rotas.

### Provas
`integracao-entrada.test.ts` (describe R2): após esgotar as automáticas (tentativas = 10), o UPDATE direto que diminui é recusado pelo gatilho, o reprocesso soma 1 (nunca zera), contador = 1, `ultimo_por` correto, auditoria com quem e justificativa; limite 2: o 3º dá 409 sem mexer em nada, `reprocessavel` falso, escalar funciona, novo reprocesso 409; espera: 429 e depois da janela passa; 403 para leitor e sem permissão, 404 para outra filial, nada contado nem auditado. Os testes antigos (20) passam com `FISCAL_REPROCESSO_MANUAL_ESPERA_MS=0` definido no topo do arquivo de teste (reprocessam em sequência).

## Flag por filial da caixa nova

### Decisão de lugar e rota
Tabela nova `fiscal_entrada_caixa_flag` no banco fiscal (migration `20261226_fiscal_entrada_caixa_flag` + down), porque `fiscal_config_entrada` só tem linha depois da configuração da distribuição (exige estabelecimento e a PUT dela é completa, com versão); a flag precisa existir sem isso. Rota separada, porque `/fiscal/entrada/configuracao` já existe com outra semântica: `GET/PUT /fiscal/entrada/caixa-nova`.

### Contrato
- `GET /fiscal/entrada/caixa-nova?filial_id=N` (permissão `fiscal.entrada.visualizar`; 404 se a filial não está no escopo do usuário; 400 sem filial_id): `200 { filial_id, caixa_nova: boolean, versao: number, atualizado_em: string|null, atualizado_por: number|null }`. Sem decisão: `caixa_nova:false, versao:0, atualizado_*: null` (leitura não cria linha). DEFAULT DESLIGADO.
- `PUT /fiscal/entrada/caixa-nova` (permissão `fiscal.entrada.configurar`): corpo estrito `{ filial_id: int>0, caixa_nova: boolean, versao?: int>=0 }`; mesma resposta do GET. Repetir o mesmo valor é idempotente (não sobe versão, não audita). `versao` informada e diferente da atual: `409` com `campo:"versao"` e `detalhes.versao_atual`. Erros: 400 corpo inválido/campo extra, 401 sem token, 403 sem permissão, 404 filial fora do escopo. Cada mudança é auditada (`CONFIG_ENTRADA_CAIXA`, `CAIXA_NOVA_LIGADA|DESLIGADA`).
- Zod em `packages/contratos-fiscal-entrada/src/integracao.ts`: `esquemaFlagCaixaEntrada`, `esquemaCorpoFlagCaixaEntrada` (+ tipos); `reprocesso` (opcional) em `esquemaIntegracaoDaEntrada`. Fixtures e testes de contrato no pacote (88/88).

### Para o frontend
Trocar `flagCaixa.ts` (localStorage) pela leitura do GET; o localStorage pode ficar só como override local de teste, a decisão é do dono do frontend.

## Comandos e resultados
Ver o relatório final (seção "o que rodou"). Arquivos: migrations fiscais `20261225_*`, `20261226_*` (+ .down), `20261217_estoque_recebimento_integridade.sql` (CHECK), `src/banco/migracoes.test.ts` (as duas registradas e revertidas no teste), serviços/rotas/controlador citados acima, `api/entrada-caixa-flag.api.test.ts`.

## Riscos
- O contador `reprocessos_manuais` não tem gatilho de "só cresce" (o CHECK só garante coerência); quem mexer direto no banco pode zerar. A auditoria guarda cada reprocesso.
- O limite não tem "liberação extra" (só tratar/escalar); se o negócio quiser que o admin ganhe mais tentativas, é decisão de produto.
- Se `20261217` já tiver sido aplicada em algum banco, o CHECK novo não chegou lá.
- A espera usa o relógio da aplicação contra `ultimo_reprocesso_em` (relógio do banco): na mesma máquina, sem problema; em hosts separados com relógios muito diferentes, a janela se desloca.
- A flag não impede ninguém de usar a caixa nova por URL; é só o gatilho de exibição (o backend segue sendo a autoridade das ações).
