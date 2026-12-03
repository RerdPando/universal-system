# Contrato — Planejamento de Shows (Fase 4, somente leitura)

Complementa `contrato.md` e `contrato-resultados.md`. Sem tabela nova e sem migração (20270133 não usada): tudo é calculado sob demanda.
Código: `apps/restaurant/server/src/modulos/shows/shows-planejamento.{calculo,esquema,repositorio,servico,controlador}.ts`. Plano e suposições: `fase4-planejamento.md`.

## Rotas (planas, `exigirAutenticacao` + `exigirRecurso('shows')`)
| Rota | Permissão | Resposta |
|---|---|---|
| `GET /shows/:id/planejamento` | `shows.resultados.visualizar` | detalhe completo |
| `GET /shows/planejamento?de&ate[&filial_id&pagina&limite]` | `shows.resultados.visualizar` | agregado por show do período |

Nenhuma permissão nova (catálogo e perfis de suporte inalterados: `shows.` continua proibido ao suporte). Show de outra filial/empresa e show CANCELADO: 404 `NAO_ENCONTRADO`; sem token 401; só `shows.visualizar` 403 `SEM_PERMISSAO`; query inválida 400 `VALIDACAO`. `Cache-Control: no-store`. Nada é gravado, nada vai ao outbox. Funciona para qualquer status não cancelado (RASCUNHO, AGENDADO, EM_EXECUCAO, SUSPENSO, ENCERRADO); show sem janela efetiva usa a janela prevista.
Valores de custo exigem também `shows.custos.gerenciar`; sem ela, `custos.status = MASCARADO`, nada de valor sai, `parametros.orcamento = null`, `alertas = []` e o ponto de equilíbrio fica `INDISPONIVEL/CUSTOS_SEM_PERMISSAO`.

## Parâmetros opcionais (query; hipóteses do usuário, nunca gravadas)
`ticket_esperado` (decimal, 2 casas), `margem_contribuicao_pct` (0 a 100, 1 casa), `couvert_simulado_por_conta` (decimal; SIMULAÇÃO, não lê nem lança couvert), `orcamento` (decimal), `contas_esperadas` (inteiro 1..100000). Sem eles: ticket = mediana das noites comparáveis; margem = histórica das noites com CMV completo (mínimo 4 noites com CMV); sem orçamento não há alerta de orçamento; contas esperadas = mediana das contas das noites.

## Detalhe `GET /shows/:id/planejamento`
```json
{
  "show_id": 1, "filial_id": 1, "titulo": "...", "status": "AGENDADO", "data_comercial": "2027-03-06",
  "inicio_previsto": "...Z", "fim_previsto": "...Z",
  "rotulo": "SIMULACAO",
  "parametros": { "ticket_esperado": null, "margem_contribuicao_pct": null, "couvert_simulado_por_conta": null, "orcamento": "900.00", "contas_esperadas": 200 },
  "baseline": { "metodo": "MEDIANA_NOITES_MESMO_DIA_SEMANA", "semanas_consideradas": 8, "amostra_minima": 4, "n": 4, "status": "OK|AMOSTRA_INSUFICIENTE", "datas": ["2027-02-27"], "descartadas": [{"data":"..","motivo":"FERIADO|COM_SHOW|SEM_VENDAS"}], "margem_historica_pct": "60.0", "noites_com_cmv_completo": 4 },
  "custos": { "status": "DISPONIVEL|NAO_CADASTRADO|MASCARADO", "linhas": [{"categoria":"Cachê","previsto":"1000.00","realizado":null,"base":"REALIZADO|PREVISTO|SEM_VALOR","origem":"SHOW_CUSTO|CADASTRO_DO_SHOW"}], "previsto_total": "1000.00", "realizado_total": null, "custo_considerado": "1000.00", "categorias_sem_valor": ["Som"], "diferenca_realizado_menos_previsto": null },
  "orcamento": { "definido": true, "origem": "PARAMETRO_DA_REQUISICAO", "valor": "900.00", "custo_considerado": "1000.00", "diferenca": "100.00" },
  "alertas": [{ "codigo": "CUSTO_SEM_VALOR|PREVISTO_ACIMA_ORCAMENTO|ORCAMENTO_INCERTO|REALIZADO_ACIMA_PREVISTO|CUSTOS_NAO_CADASTRADOS", "severidade": "ALERTA|INFO", "mensagem": "..." }],
  "ponto_equilibrio": { "status": "CALCULADO", "custo": "660.00", "ticket": "110.00", "margem_pct": "60.0", "couvert_simulado_por_conta": "0.00", "contribuicao_por_conta": "66.00", "contas_necessarias": 10, "faturamento_consumo_necessario": "1100.00", "origem_ticket": "INFORMADO|MEDIANA_NOITES", "origem_margem": "INFORMADA|HISTORICA" },
  "cenarios": [{ "nome": "CONSERVADOR|BASE|OTIMISTA", "percentil": 25, "ticket": "100.00", "contas_tipicas": 18, "ponto_equilibrio": { }, "contas_necessarias_pct_das_tipicas": "55.6" }],
  "cenarios_motivo": null,
  "confianca": { "noites_comparaveis_n": 4, "amostra_minima": 4, "amostra_suficiente": true, "cmv_status": "DISPONIVEL|PARCIAL|INDISPONIVEL", "noites_com_cmv_completo": 4, "cobertura_custos": { "linhas": 2, "com_valor": 1, "sem_valor": 1, "pct": "50.0" }, "nivel": "INSUFICIENTE|BAIXA|MEDIA|ALTA", "motivos": ["..."] },
  "areas": [{ "salao_area_id": 1, "nome": "Palco" }],
  "artistas": [{ "artista_id": 1, "nome": "Banda", "genero": "Rock" }],
  "estoque": {
    "status": "SUGESTAO|AMOSTRA_INSUFICIENTE", "medida": "UNIDADES_VENDIDAS_POR_CATEGORIA", "observacao": "...",
    "contas_esperadas": 200, "contas_esperadas_origem": "INFORMADO|MEDIANA_NOITES|null",
    "categorias": [{ "categoria_id": 1, "categoria": "Cervejas", "noites_com_consumo": 4, "por_100_contas": {"p25":"175","mediana":"250","p75":"325"}, "sugerido": {"minimo":"350","base":"500","maximo":"650"} }],
    "preferencias_agregadas": [{ "escopo": "ARTISTA|GENERO", "rotulo": "Banda", "shows_n": 4, "amostra": "INSUFICIENTE|POUCOS_SHOWS|SUFICIENTE", "categorias": [{"categoria_id":1,"categoria":"Cervejas","por_100_contas_mediana":"250"}] }],
    "estoque_atual": { "status": "NAO_DISPONIVEL", "motivo": "..." }
  },
  "preparacao": { "mensagens": [{ "codigo": "...", "nivel": "ALERTA|INFO", "texto": "..." }] },
  "aviso": "Simulação e estimativa a partir de noites comparáveis e de custos cadastrados; descreve o que se observou antes e não indica causa nem garante resultado."
}
```
Quando `status = AMOSTRA_INSUFICIENTE` (menos de 4 noites comparáveis): `cenarios = null`, `cenarios_motivo = AMOSTRA_INSUFICIENTE`, `estoque.categorias = []`, `contas_esperadas = null` (a menos que informado), e o ponto de equilíbrio só existe com `ticket_esperado` E `margem_contribuicao_pct` informados (hipótese do usuário, `origem_*` informa). Nenhum número é inventado.
Unidades do estoque: soma das quantidades vendidas por categoria do cadastro (conta não equivale a cliente); é referência de consumo, não ordem de compra.

## Regras
- Noites comparáveis: as mesmas do Resultados (8 semanas anteriores, mesmo dia e janela, mesma filial, canais de consumo local, filtro de área do show; descartes por feriado, outro show e sem vendas). Reutiliza `noitesAnteriores`/`feriadosCadastrados`/`categoriasDoShow`/`agregadosPorShow` do repositório de Resultados sem alterá-los.
- Custo por linha: realizado onde existe, previsto onde não; linha sem realizado e previsto 0 = `SEM_VALOR` (desconhecido, fora do total conhecido; derruba o ponto de equilíbrio com `CUSTO_SEM_VALOR`). `show_evento.cache_previsto` só entra como linha "Cachê (cadastro do show)" quando `show_custo` não tem linha de cachê.
- Ponto de equilíbrio (incremental): `contas = ceil(custo / (ticket x margem + couvert simulado))`; faturamento = contas x ticket (consumo, sem couvert). Cenários: ticket e contas típicas em P25/mediana/P75 das noites; contas necessárias em % das típicas é descrição, não previsão.
- Confiança (heurística, rotulada): INSUFICIENTE (< 4 noites); BAIXA (CMV indisponível ou custos não cadastrados); MEDIA (< 6 noites, CMV parcial ou custo sem valor); ALTA (>= 6 noites, CMV completo, custos valorados).
- Preferências: só artista (até 5 do show) e gênero (do cadastro do artista), mediana por show ENCERRADO anterior da filial (até 12), mínimo 2 shows; nenhum dado de cliente, conta, venda ou contato sai.
- Saldo de estoque não é lido (`estoque_atual.status = NAO_DISPONIVEL`).

## Textos das mensagens (`preparacao.mensagens[].texto`, determinísticos)
- `SEM_ARTISTA` (ALERTA): "Nenhum artista vinculado ao show."
- `SEM_AREAS` (INFO): "O show não tem áreas do salão definidas; a comparação usa todas as contas de consumo local da filial."
- `CONFLITO_AGENDA` (ALERTA): "Há N show(s) na agenda ocupando a mesma área no mesmo horário: T1, T2."
- `AREAS_SEM_CONFLITO` (INFO, só RASCUNHO/AGENDADO com áreas): "Nenhum conflito de agenda nas áreas escolhidas."
- `DATA_FERIADO` (INFO): "A data do show é feriado (X). As noites comparáveis descartam feriados, então a comparação pode não representar essa data."
- `CUSTOS_SEM_PERMISSAO` (INFO): "Seu perfil não vê os custos do show; ponto de equilíbrio e alertas de orçamento ficam indisponíveis."
- `CUSTOS_NAO_CADASTRADOS` (ALERTA): "Cadastre os custos do show (cachê, som, equipe); sem eles o custo é desconhecido, não zero."
- `CUSTOS_SEM_VALOR` (ALERTA): "Informe o valor dos custos: A, B."
- `ORCAMENTO_NAO_INFORMADO` (INFO): "Nenhum orçamento foi informado nesta simulação; o alerta de orçamento não foi avaliado."
- `AMOSTRA_INSUFICIENTE` (ALERTA): "Há apenas N noite(s) comparável(is); são necessárias ao menos 4. Nenhuma projeção foi calculada."
- `CMV_INDISPONIVEL` (ALERTA): "O CMV das noites comparáveis não está disponível; a margem histórica não foi calculada (informe a margem para simular)."
- `CMV_PARCIAL` (INFO): "O CMV está disponível em apenas parte das noites comparáveis."
- `ESTOQUE_CONFERIR` (INFO): "Confira o estoque das categorias sugeridas antes do show; o sistema não leu o saldo atual."
- `PREFERENCIAS_POUCOS_SHOWS` (INFO): "As preferências do artista ou do gênero usam poucos shows anteriores; trate como referência fraca."
- `SHOW_JA_INICIADO` (INFO): "Este show já foi iniciado; para o resultado real consulte Resultados."
Textos dos alertas de orçamento: "O custo considerado (R$ X) está acima do orçamento informado (R$ Y) em R$ Z[ (ao menos, pois há custo sem valor)]." / "Custo sem valor informado (previsto zero e sem realizado): A, B. Esse custo é desconhecido, não zero." / "Categoria: realizado R$ X acima do previsto R$ Y."

## Agregado `GET /shows/planejamento`
`de`, `ate` obrigatórios (até 366 dias), `filial_id` opcional (sem vínculo = 404), `pagina`, `limite` (1..20, padrão 10). Resposta: `{ dados:[{show_id, filial_id, titulo, status, data_comercial, confianca, ponto_equilibrio_status, ponto_equilibrio_motivo, contas_necessarias_base, alertas_n, alertas:[codigos]}], pagina, limite, total, rotulo:"SIMULACAO", aviso }`. Cada linha usa os parâmetros padrão (sem hipóteses); custo da consulta cresce com o nº de shows da página (por isso o limite 20).

## Não implementado
Couvert/cobrança reais, pessoas registradas, saldo de estoque, janela de montagem (não existe no modelo), persistência de orçamento por show (o plano não define o campo).

## Interface (rodada final, 26/11/2026): rótulos e avisos (D05, D06, D07)
- Aviso fixo: "Orçamento e simulação são temporários. Não são salvos e não criam lançamento financeiro."
- Rótulos: **Orçamento planejado (temporário)** (valor digitado), **Custos previstos** / **Custo realizado** (só custos já lançados e vinculados a título; ausente = "Não informado", nunca R$ 0,00), **Resultado simulado** (ponto de equilíbrio e cenários) e **Resultado apurado** (só existe com dado realizado, na aba Resultados; a tela de planejamento apenas o remete).
- Estoque: "necessidade estimada" e "consumo histórico" são projeções; aviso "Saldo atual do estoque não consultado: isto não garante cobertura."
- D07 (visão por período na tela): NÃO implementada; evolução futura (o agregado `GET /shows/planejamento` existe só na API).

## Casos cobertos pelos testes de estabilização (26/11/2026)
Semente: `apps/restaurant/server/src/testes/shows-historico.semente.ts` (fora de `modulos/shows`: a varredura de `shows-cobranca-protecao` proíbe escrita em `venda_item` no módulo). Valores esperados calculados à mão em cada arquivo.
- `shows-planejamento.limites.test.ts` (24, puro): arredondamento de meio centavo (0,005→0,01; 1,005; 2,675; -0,005→-0,01; 999999,995), divisão por 3/2, somas ~R$ 1.000.000,00 e acima de 2^53 centavos, negativos, `ceil` do ponto de equilíbrio (exato x +1 centavo), n=3 sem conclusão x n=4 com margem, CMV incompleto, confiança INSUFICIENTE/BAIXA/MEDIA/ALTA nas fronteiras de n, cobertura 33,3/66,7, alertas de orçamento (abaixo/igual/+1 centavo/zero/sem valor/realizado), estoque sem campos de saldo.
- `shows-planejamento-historico.api.test.ts` (24, API): 8 semanas com feriado cadastrado e noite de outro show descartados (9ª semana fora), n=3/4/5/6, P25/mediana/P75, margem histórica 59,4%/64,0%/62,8%, parâmetros informados, orçamento (abaixo/igual/acima/ausente/negativo -0,01/R$ 1.000.000,00), custo realizado x previsto, custo sem valor, 4 shows no mesmo sábado (artistas A+B, só B, só C, janela até 02:00), conta após a meia-noite, fuso -03:00, estoque estimado (`estoque_atual.status = NAO_DISPONIVEL`, nenhuma chave de saldo/cobertura), rótulos `SIMULACAO`/`origem_*`, dinheiro string, máscara sem permissão, somente leitura.
- Observações (não alteradas): `cenarios[].ponto_equilibrio` não repete `origem_margem` (só o `ponto_equilibrio` principal); linha com previsto 0 e realizado > 0 não gera `REALIZADO_ACIMA_PREVISTO` (regra `previsto > 0`).
