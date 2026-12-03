# Contrato - Recorrência de show com ocorrências independentes (Fase 4, W3a)

Fonte da verdade para a interface (outro agente). Servidor: `apps/restaurant/server/src/modulos/shows/shows-recorrencia.*`. Requisitos e suposições: `fase4-recorrencia.md`. Padrões do módulo: `contrato.md` (JSON snake_case, dinheiro string, erro `{error:{code,message,correlation_id,retryable,field?,details?}}`).

Base: `/shows/series` (licença `shows`, auth, escopo de filial). Permissões reutilizadas: leitura = `shows.visualizar`; criar, prévia, editar, cancelar = `shows.gerenciar`; cachê (informar/ver) = `shows.custos.gerenciar` (sem ela o cachê vem `null` e informar dá 403 SEM_PERMISSAO). Série de outra filial/empresa = 404 NAO_ENCONTRADO (antes da permissão). Módulo desligado na filial = 409 SHOWS_DESLIGADO.

Modelo: a série guarda a regra + um modelo (título, observações, cachê, áreas, artistas; NUNCA couvert). Cada ocorrência é um show comum (RASCUNHO, revision 1) e continua editável/cancelável sozinha por `PUT /shows/:id` e `POST /shows/:id/cancelar`, publicável por `POST /shows/:id/publicar` (aí o conflito é conferido de novo). Nada cria cobrança.

## Regra de datas
- `frequencia`: `SEMANAL` (7 dias), `QUINZENAL` (14), `MENSAL` (mesma posição do dia da semana no mês; 5ª ocorrência vira "última"). Dia da semana = o de `data_inicial`.
- Término: `data_final` (inclusiva) e/ou `quantidade` (1..52); vale o que vier primeiro. Teto 52 ocorrências (acima = 400, nunca trunca). `data_inicial` não pode ser passada.
- `excecoes`: datas (dia comercial) puladas; precisam ser datas da série (senão 400 `excecoes`); não contam na quantidade.
- Janela: `data` + `hora_inicio` (HH:MM) + `duracao_minutos` (1..2880), fuso America/Sao_Paulo (-03:00 fixo, sem horário de verão). Cruzar a meia-noite não muda `data_comercial` (dia do início).

## Rotas
| Método e rota | Permissão | Corpo | Resposta |
|---|---|---|---|
| `GET /shows/series?filial_id&show_id&status&pagina&limite` | visualizar | - | 200 `{dados:[Serie+total_ocorrencias+ocorrencias_por_status], pagina, limite, total}`; `show_id` acha a série de uma ocorrência |
| `POST /shows/series/previa` | gerenciar | SerieEntrada | 200 prévia (não grava) |
| `POST /shows/series` (`Idempotency-Key` opcional, até 64 `[A-Za-z0-9._:-]`) | gerenciar | SerieEntrada | 201 criada / 200 `repetido:true` (mesma chave+corpo) |
| `GET /shows/series/:serieId` | visualizar | - | 200 Detalhe |
| `PATCH /shows/series/:serieId` (`If-Match` = revision da OCORRÊNCIA `show_id`) | gerenciar | EdicaoEntrada | 200 Detalhe + `alteradas`, `ignoradas` |
| `POST /shows/series/:serieId/cancelar` | gerenciar | CancelamentoEntrada | 200 Detalhe + `canceladas`, `ignoradas` |

### SerieEntrada
```json
{ "filial_id": 1, "titulo": "Roda de samba", "frequencia": "SEMANAL", "data_inicial": "2027-03-06",
  "data_final": null, "quantidade": 4, "excecoes": ["2027-03-13"], "hora_inicio": "21:00", "duracao_minutos": 240,
  "observacoes": null, "cache_previsto": "1500.00", "areas": [10], "artistas": [{"artista_id": 3, "papel": "Voz", "cache_previsto": null}],
  "modo_conflito": "TUDO_OU_NADA" }
```
`modo_conflito`: `TUDO_OU_NADA` (padrão) ou `PARCIAL`. `areas`/`artistas` podem ir vazios (rascunho), mas a publicação de cada ocorrência exige ao menos uma área e um artista.

### Prévia (200)
```json
{ "limite_ocorrencias": 52, "fuso": "America/Sao_Paulo", "total": 4, "com_conflito": 1, "criaveis": 0,
  "puladas_por_excecao": [],
  "ocorrencias": [ { "data_comercial": "2027-03-06", "inicio_previsto": "...Z", "fim_previsto": "...Z", "situacao": "LIVRE", "conflitos": [] },
                   { "data_comercial": "2027-03-13", "situacao": "CONFLITO", "conflitos": [ { "show_id": 9, "titulo": "...", "data_comercial": "...", "inicio_previsto": "...", "fim_previsto": "...", "status": "AGENDADO", "areas": [ {"salao_area_id": 10, "nome": "Palco"} ] } ] } ] }
```
`criaveis`: nº de ocorrências que a criação gravaria no `modo_conflito` enviado (TUDO_OU_NADA com conflito = 0).

### Criação (201 / 200)
`{ repetido, puladas_por_conflito: ["2027-03-13"], serie: Serie, total_ocorrencias, ocorrencias_por_status, ocorrencias: [Ocorrencia] }`. Conflito no `TUDO_OU_NADA`, ou em todas as datas, = 409 CONFLITO_AGENDA com `details.show_ids` e `details.ocorrencias` (formato da prévia, só as conflitantes) e NADA é criado.

### Serie
`{ id, empresa_id, filial_id, titulo, frequencia, data_inicial, data_final, quantidade, excecoes[], hora_inicio, duracao_minutos, fuso, modelo{titulo,observacoes,cache_previsto|null,areas[],artistas[]}, status: ATIVA|CANCELADA, revision, cancelada_em, motivo_cancelamento, criado_por, criado_em, atualizado_em }` (na lista `excecoes` não vem).
### Ocorrencia
`{ show_id, serie_data, titulo, data_comercial, inicio_previsto, fim_previsto, status, revision }`. Para o detalhe completo, `GET /shows/:show_id`.

### EdicaoEntrada (PATCH)
```json
{ "escopo": "ESTA" | "ESTA_E_FUTURAS", "show_id": 55, "titulo": "...", "observacoes": "...", "cache_previsto": "1.00",
  "hora_inicio": "22:30", "duracao_minutos": 300, "areas": [11], "artistas": [{"artista_id": 3}] }
```
Ao menos um campo além de `escopo`/`show_id`. Só ocorrências RASCUNHO/AGENDADO com início no futuro são alteradas; as demais (cancelada, em execução, encerrada, passada) ficam e voltam em `ignoradas:[{show_id,status}]`. O alvo (`show_id`) inelegível = 409 TRANSICAO_INVALIDA. Hora/duração valem para o dia local de cada ocorrência (mudar a DATA = `PUT /shows/:id`). `ESTA_E_FUTURAS` também atualiza o modelo/regra da série (`serie.revision` sobe). Agendadas conferem conflito: qualquer conflito = 409 CONFLITO_AGENDA (`details.ocorrencias[{show_id,data_comercial,conflitos[]}]`) e nada muda. Todas ou nenhuma.

### CancelamentoEntrada (POST cancelar)
`{ "escopo": "SERIE" | "ESTA" | "ESTA_E_FUTURAS", "show_id": 55 (obrigatório fora de SERIE), "motivo": "3..255 caracteres (obrigatório)" }`. Cancela só RASCUNHO/AGENDADO (SHOW_CANCELADO no outbox + auditoria por ocorrência); em execução/encerradas ficam (`ignoradas`). `ESTA` numa ocorrência não cancelável = 409 TRANSICAO_INVALIDA. A série vira `CANCELADA` no escopo `SERIE` ou quando não sobra ocorrência RASCUNHO/AGENDADO; série já cancelada: cancelar `SERIE` de novo = 409, editar = 409.

## Erros
400 VALIDACAO (campo em `error.field`; sem término, > 52, data passada, exceção alheia, hora/duração, área de outra filial, artista inexistente/inativo, If-Match ausente); 403 SEM_PERMISSAO; 404 NAO_ENCONTRADO (série/ocorrência/filial); 409 CONFLITO_AGENDA, REVISION_CONFLICT (`details.revision_atual`), TRANSICAO_INVALIDA, IDEMPOTENCIA_CONFLITANTE, SHOWS_DESLIGADO; 422 PUBLICACAO_BLOQUEADA (editar agendada deixando-a sem área/artista).

## Fora do escopo desta entrega
Sem campo `serie_id` nas respostas de `/shows` e `/shows/:id` (a tela acha a série por `GET /shows/series?show_id=`); sem "estender série" depois de criada; sem vários dias da semana por série; sem publicar em lote (publicar é por ocorrência); sem couvert, cobrança ou mudança fiscal.

## Interface (rodada final, 26/11/2026): regra mensal (D02)
O assistente (SerieCriar) mostra, com frequência mensal, a regra em texto ("Todo mês na mesma posição do dia da semana: se o dia escolhido é a última sexta-feira, será sempre a última sexta-feira, seja a 4ª ou a 5ª. Cada série tem no máximo 52 ocorrências."), a posição calculada da primeira data ("última sexta-feira", "2ª terça-feira") no formulário e na prévia. O cliente (`posicaoNoMes`) trata como "última" a data sem outra ocorrência do mesmo dia da semana no mês (4ª ou 5ª); o servidor (`ordinalNoMes`) hoje só trata a 5ª como última, então a prévia local pode divergir da API para a 4ª que é última até o servidor adotar a mesma regra (a prévia do servidor continua a fonte da verdade).
