# Contrato — Resultados de Shows (somente leitura)

Complementa `contrato.md`. Sem tabela nova; a migração 20270107 (coluna `venda_item.natureza`) e a 20270108 (índices de custo) são as únicas dependências de banco. Rotas planas, `exigirAutenticacao` + `exigirRecurso('shows')`.
Permissão: `shows.resultados.visualizar` (`shows.visualizar` não basta). Erros no formato do módulo
`{error:{code,message,correlation_id,retryable}}`: 401 sem token, 403 `SEM_PERMISSAO`, 404 `NAO_ENCONTRADO`, 400 `VALIDACAO`.
Dinheiro sempre string decimal com 2 casas; percentuais string com 1 casa; contagens number. `Cache-Control: no-store`.
Código: `apps/restaurant/server/src/modulos/shows/shows-resultados.{repositorio,servico}.ts`. Revisão de 19/11/2026 (decisões do usuário); atualizada em 23/11/2026 (Fase 2, tarefa B: couvert separado do consumo, conferência com as vendas e margem por linha de custo).
Os JSON abaixo foram CAPTURADOS das respostas de `shows-resultados.api.test.ts` (executado com `CAPTURAR_EXEMPLOS_SHOWS=<pasta>`); só as strings longas de `regras` e `limitacoes` foram abreviadas.

## Regras

1. **Show**: só ENCERRADO (com `inicio_efetivo` e `fim_efetivo`). Outro status, inexistente ou de filial sem vínculo: 404.
2. **Vínculo conta-show** (campos `venda.criado_em` = abertura e `venda.finalizado_em` = fechamento). Janela efetiva do show = [`inicio_efetivo`, `fim_efetivo`], limites inclusivos. A conta (venda da filial do show, canal de consumo local) pertence ao show se é **FINALIZADA** e foi aberta **ou** finalizada dentro da janela. Conta aberta no show e fechada depois entra pela abertura; conta aberta antes e fechada durante entra pelo fechamento. Cancelada nunca entra. Conta **em aberto** (ABERTA) na hora da consulta não entra em valor nenhum: só é contada em `contas_em_aberto` quando foi aberta dentro da janela (o número muda quando a conta fecha).
3. **Canais**: só consumo presencial `BALCAO, MESA, COMANDA, AUTOATENDIMENTO` (enum `ck_venda_canal_enum` do baseline do banco). Ficam fora `DELIVERY, RETIRADA, IFOOD, SITE, WHATSAPP, APP, ADMINISTRATIVO`.
4. **Área**: se o show tem áreas, a conta de MESA cuja mesa tem área e ela não é de nenhuma área do show sai; conta sem mesa (balcão, comanda, autoatendimento) e de mesa sem área não permitem distinguir área e entram. Mesma regra no show e no baseline (`base.filtro_area`).
5. **Shows sobrepostos**: cada show conta as suas contas. No `resumo` cada conta entra **uma vez** (contas distintas); `contas_em_varios_shows` informa quantas pertencem a mais de um show. Custos diretos são por show e somam. Por isso o resumo pode ser menor que a soma das linhas.
6. **Natureza da linha** (`venda_item.natureza`: `PRODUTO` padrão, `SERVICO`, `COUVERT`, `OUTRO`). **Só `COUVERT` é separado do consumo.** `PRODUTO`, `SERVICO` e `OUTRO` são consumo (entram em faturamento, itens, categorias e CMV, como toda linha entrava antes da coluna). Linhas `COUVERT` ativas nunca entram em `faturamento_associado`, `ticket_medio`, `itens`, `categorias`, `cmv` nem no baseline e nunca são classificadas como alimentos ou bebidas.
7. **Campos financeiros** (nenhum é "receita gerada pelo artista"; sem texto causal; os aliases `receita`, `custo`, `custo_mascarado` e `baseline.receita` foram REMOVIDOS):
   - `faturamento_associado` = CONSUMO das contas vinculadas = Σ (subtotal − desconto + acréscimo) − couvert líquido; sem taxa de serviço, entrega nem embalagem. `ticket_medio` = faturamento ÷ contas (null sem contas).
   - **Couvert**: por conta, `couvert_liquido = ROUND(couvert_bruto × total ÷ subtotal, 2)` com `total = subtotal − desconto + acréscimo` (desconto e acréscimo rateados em proporção); `consumo = total − couvert_liquido` (resto exato: consumo + couvert = total, sem perder nem duplicar centavo). `couvert_lancado` = Σ couvert_liquido das contas FINALIZADAS vinculadas (hoje `'0.00'`: nada cria linhas COUVERT). `couvert_status` = `'COBRANCA_DESLIGADA'` enquanto a cobrança estiver bloqueada (a configuração recusa `cobranca_habilitada=true`: `COBRANCA_BLOQUEADA_FASE2`). `couvert_recebido` = `null` com `couvert_recebido_motivo`: `SEM_COUVERT_LANCADO` (nada lançado) ou `DERIVACAO_PELO_PAGAMENTO_NAO_IMPLEMENTADA` (há couvert lançado e o rateio dos pagamentos ainda não foi feito: não se inventa). Contas em aberto e canceladas nunca contribuem.
   - **`conferencia`** (lista, resumo e detalhe): `total_vendas_vinculadas` = Σ (subtotal − desconto + acréscimo) lido DIRETO da venda; `total_operacao` = `faturamento_associado` + `couvert_lancado`; `diferenca` = operação − vendas; `contas_subtotal_diferente_itens` = contas cujo subtotal não é a soma das linhas ativas; `conciliado` = `diferenca == 0` e nenhuma conta com subtotal diferente. Não inclui taxa de serviço, entrega nem embalagem (estão no `valor_total` da venda, fora desta base).
   - `cmv` = Σ quantidade × `venda_item.custo_unitario` (custo congelado na linha), SEM linhas COUVERT. Qualquer linha de consumo sem custo: `cmv:null`, `cmv_status:'INDISPONIVEL'`, `cmv_linhas_sem_custo:n`. Sem linhas de consumo: `'0.00'`/DISPONIVEL.
   - `custos_diretos` = Σ `show_custo` (`previsto` e `realizado` separados, `realizado_completo` = todas as linhas têm realizado). `null` quando `custos_status` é `MASCARADO` (sem `shows.custos.gerenciar`) ou `NAO_CADASTRADO` (nenhuma linha).
   - **Margem por linha de custo** (decisão do usuário): em cada linha de `show_custo` vale o REALIZADO quando existe e o PREVISTO nas demais; linha sem realizado e com previsto 0 é custo DESCONHECIDO (nunca vira zero). `custos_realizados_total` = Σ realizado; `custos_previstos_usados_total` = Σ previsto das linhas sem realizado; `cobertura_realizado_pct` = realizados ÷ (realizados + previstos usados), string com 1 casa, `'100.0'` se nenhuma linha usou previsto, `'0.0'` se só há previsto; `custo_base` = `REALIZADO` (todas as linhas com realizado) | `PREVISTO` (nenhuma) | `MISTO`. `itens_sem_custo`: `show_custo_linhas` e `show_custo_categorias` (linhas sem previsto nem realizado), `cmv_linhas` (linhas de consumo sem custo congelado), `custos_nao_cadastrados` (show sem nenhuma linha de custo; no resumo também `shows_sem_custos_cadastrados`). Sem `shows.custos.gerenciar` todos os campos de custo de show saem `null` (inclusive `itens_sem_custo.show_custo_*`); `cmv_linhas` segue visível.
   - `margem_contribuicao_estimada` = faturamento_associado + couvert_lancado − cmv − (realizados + previstos usados). `margem_tipo`: `'REALIZADA'` só quando todas as linhas têm realizado (nada foi substituído por previsto); `'ESTIMADA'` sempre que qualquer previsto tenha substituído um realizado; `null` quando a margem é `null`. `margem_realizada` = o mesmo valor, **somente** quando `margem_tipo = 'REALIZADA'` (senão `null`). Não é lucro contábil: não inclui impostos, taxas nem custos gerais. No resumo o mesmo vale somando os shows do filtro.
   - **Completude**: `resultado_financeiro_status` = `COMPLETO` só com CMV disponível e custos cadastrados, visíveis e sem linha desconhecida; senão `INCOMPLETO`, `margem_contribuicao_estimada:null` e `motivos_incompleto` contido em {`CMV_INDISPONIVEL`, `CUSTOS_SEM_PERMISSAO`, `CUSTOS_NAO_CADASTRADOS`, `CUSTOS_SEM_VALOR`}. No resumo, basta um show incompleto.
   - `resultado_incremental_estimado` (só no detalhe) = diferença contra a mediana do baseline: `delta_faturamento` (consumo contra consumo) e `delta_margem` (margem do show SEM o couvert menos a margem da noite sem show = faturamento − CMV). `delta_couvert` é sempre `null` com `delta_couvert_motivo:'SEM_BASE_PARA_COUVERT'` (a noite sem show não tem couvert). Só com baseline confiável; senão `null` com `resultado_incremental_motivo:'AMOSTRA_INSUFICIENTE'`. `delta_margem` é null com `delta_margem_motivo` `MARGEM_DO_SHOW_INCOMPLETA` ou `CMV_BASELINE_INDISPONIVEL`.
8. **Baseline** (só no detalhe): as 8 semanas anteriores, mesmo dia da semana, mesma janela horária deslocada de 7 em 7 dias, mesma filial, mesmos canais e mesmo vínculo/área; faturamento e CMV das noites seguem a mesma regra de natureza (sem linhas COUVERT: consumo contra consumo). **Amostra mínima = 4** noites; abaixo disso `baseline:null`, `baseline_motivo:'AMOSTRA_INSUFICIENTE'`, nenhum percentual (nem `variacao_pct`) e a `base` (método, janelas, n, datas, descartadas com motivo) continua vindo. Noites descartadas, nesta precedência: `FERIADO` (nacionais calculados por `cartao/dominio/dias-uteis` + `calendario_feriado` da filial ou global), `COM_SHOW` (outro show EM_EXECUCAO, SUSPENSO ou ENCERRADO na filial, por janela efetiva ou dia comercial), `SEM_VENDAS`. Estatística: mediana (par = média das duas centrais, meio para cima); `variacao_pct` = (show − mediana) ÷ mediana, null se mediana <= 0. **Limitações** (`base.limitacoes`): feriados municipais/estaduais não cadastrados e eventos excepcionais (clima, obras, reserva de evento, fechamento de filial) não são identificados; não existe tabela de fechamento nem de evento excepcional. Balcão, comanda e autoatendimento não têm área.
9. **Ranking de artistas** (só na lista): por artista distinto sobre todos os shows do filtro; show com vários artistas aparece para cada um, mas o resumo conta o show uma vez. Mediana por show; `amostra_suficiente = shows_n >= 3`.
10. **Desempenho**: tudo em SQL agregado, sem consulta por show: um SELECT de agregados por show para TODOS os shows do filtro (CTE de pares show x conta + itens por venda), um SELECT do conjunto distinto de contas (resumo), um de custos, um de artistas; a página só fatia a lista em memória. Índices usados: `idx_venda_filial_criado`, `idx_venda_filial_finalizado`, `idx_venda_item_venda` e, nos custos, `ix_show_custo_show_categoria` (migração 20270108; o `uq_show_custo_titulo` impede um título em duas linhas de custo). O custo cresce com (shows no filtro x vendas da filial na janela de cada um); por isso `de`/`ate` são **obrigatórios** e o intervalo é de no máximo **366 dias** (`ate − de + 1`); sem materialização.

## GET /shows/resultados?de&ate&filial_id&pagina&limite

`de`/`ate` = `data_comercial` (AAAA-MM-DD, inclusivos) **obrigatórios**, `de <= ate`, máximo 366 dias (400 `VALIDACAO` com `field:'ate'`). `pagina` (>=1, padrão 1), `limite` (1..100, padrão 20). Ordem: data desc, id desc. `resumo`, `total` e `ranking_artistas` NÃO dependem de `pagina`/`limite`. Exemplo (página 3 de 3, limite 2; 5 shows no filtro, só 1 com custos cadastrados):

```json
{
  "dados": [
    {
      "id": 1,
      "filial_id": 1,
      "titulo": "Noite API",
      "data_comercial": "2026-03-06",
      "inicio_efetivo": "2026-03-07T01:00:00.000Z",
      "fim_efetivo": "2026-03-07T02:59:00.000Z",
      "duracao_minutos": 119,
      "artistas": [
        {
          "artista_id": 1,
          "nome": "Banda API",
          "papel": "Voz"
        }
      ],
      "contas": 1,
      "contas_em_aberto": 0,
      "faturamento_associado": "120.50",
      "ticket_medio": "120.50",
      "couvert_lancado": "0.00",
      "couvert_status": "COBRANCA_DESLIGADA",
      "couvert_recebido": null,
      "couvert_recebido_motivo": "SEM_COUVERT_LANCADO",
      "conferencia": {
        "total_vendas_vinculadas": "120.50",
        "faturamento_associado": "120.50",
        "couvert_lancado": "0.00",
        "total_operacao": "120.50",
        "diferenca": "0.00",
        "contas_subtotal_diferente_itens": 0,
        "conciliado": true
      },
      "cmv": "40.00",
      "cmv_status": "DISPONIVEL",
      "cmv_linhas_sem_custo": 0,
      "custos_diretos": {
        "previsto": "500.00",
        "realizado": "450.50",
        "realizado_completo": true,
        "linhas": 1
      },
      "custos_status": "DISPONIVEL",
      "custo_base": "REALIZADO",
      "custos_realizados_total": "450.50",
      "custos_previstos_usados_total": "0.00",
      "cobertura_realizado_pct": "100.0",
      "itens_sem_custo": {
        "show_custo_linhas": 0,
        "show_custo_categorias": [],
        "cmv_linhas": 0,
        "custos_nao_cadastrados": false
      },
      "margem_contribuicao_estimada": "-370.00",
      "margem_tipo": "REALIZADA",
      "margem_realizada": "-370.00",
      "resultado_financeiro_status": "COMPLETO",
      "motivos_incompleto": []
    }
  ],
  "pagina": 3,
  "limite": 2,
  "total": 5,
  "resumo": {
    "shows": 5,
    "contas": 1,
    "contas_em_aberto": 0,
    "contas_em_varios_shows": 0,
    "faturamento_associado": "120.50",
    "ticket_medio": "120.50",
    "couvert_lancado": "0.00",
    "couvert_status": "COBRANCA_DESLIGADA",
    "couvert_recebido": null,
    "couvert_recebido_motivo": "SEM_COUVERT_LANCADO",
    "conferencia": {
      "total_vendas_vinculadas": "120.50",
      "faturamento_associado": "120.50",
      "couvert_lancado": "0.00",
      "total_operacao": "120.50",
      "diferenca": "0.00",
      "contas_subtotal_diferente_itens": 0,
      "conciliado": true
    },
    "cmv": "40.00",
    "cmv_status": "DISPONIVEL",
    "cmv_linhas_sem_custo": 0,
    "custos_diretos": {
      "previsto": "500.00",
      "realizado": "450.50",
      "realizado_completo": false,
      "shows_sem_custo": 4
    },
    "custos_status": "PARCIAL",
    "custo_base": "REALIZADO",
    "custos_realizados_total": "450.50",
    "custos_previstos_usados_total": "0.00",
    "cobertura_realizado_pct": "100.0",
    "itens_sem_custo": {
      "show_custo_linhas": 0,
      "show_custo_categorias": [],
      "cmv_linhas": 0,
      "custos_nao_cadastrados": true,
      "shows_sem_custos_cadastrados": 4
    },
    "margem_contribuicao_estimada": null,
    "margem_tipo": null,
    "margem_realizada": null,
    "resultado_financeiro_status": "INCOMPLETO",
    "motivos_incompleto": [
      "CUSTOS_NAO_CADASTRADOS"
    ]
  },
  "ranking_artistas": [
    {
      "artista_id": 1,
      "nome": "Banda API",
      "shows_n": 1,
      "amostra_suficiente": false,
      "mediana_receita": "120.50",
      "mediana_contas": 1,
      "mediana_ticket_medio": "120.50"
    }
  ],
  "base": {
    "janela": "A",
    "criterio_tempo": "venda.criado_em OU venda.finalizado_em dentro da janela efetiva",
    "canais": [
      "BALCAO",
      "MESA",
      "COMANDA",
      "AUTOATENDIMENTO"
    ],
    "amostra_minima_ranking": 3,
    "estatistica": "MEDIANA_POR_SHOW",
    "regras": {
      "vinculo": "(texto das regras 2, 4 e 5 deste documento)",
      "sobreposicao": "(texto das regras 2, 4 e 5 deste documento)",
      "area": "(texto das regras 2, 4 e 5 deste documento)"
    }
  },
  "aviso": "Comparação descritiva de noites parecidas; a diferença observada não indica causa."
}
```

No `resumo`: `custos_diretos` soma só os shows que têm custos (`shows_sem_custo` conta os demais; `realizado_completo` só se nenhum falta); `custos_status` DISPONIVEL|PARCIAL|NAO_CADASTRADO|MASCARADO. Sem `shows.custos.gerenciar`: `custos_diretos:null`, `custos_status:'MASCARADO'` e motivo `CUSTOS_SEM_PERMISSAO`. A lista não traz baseline nem categorias. O exemplo acima (página 3) tem 5 shows no filtro, só 1 com custos cadastrados e o realizado dele completo.

## GET /shows/resultados/:id

Exemplo (3 contas vinculadas, 1 em aberto, baseline de 4 noites, custos com realizado parcial):

```json
{
  "id": 4,
  "filial_id": 1,
  "titulo": "Sexta com Banda Exemplo",
  "data_comercial": "2025-06-13",
  "status": "ENCERRADO",
  "inicio_efetivo": "2025-06-14T01:00:00.000Z",
  "fim_efetivo": "2025-06-14T05:00:00.000Z",
  "duracao_minutos": 240,
  "artistas": [
    {
      "artista_id": 2,
      "nome": "Banda Exemplo",
      "papel": "Voz"
    }
  ],
  "areas": [],
  "compartilhado": false,
  "janela": {
    "tipo": "A",
    "inicio": "2025-06-14T01:00:00.000Z",
    "fim": "2025-06-14T05:00:00.000Z",
    "criterio_tempo": "venda.criado_em OU venda.finalizado_em dentro da janela",
    "limites": "inclusivos",
    "canais": [
      "BALCAO",
      "MESA",
      "COMANDA",
      "AUTOATENDIMENTO"
    ],
    "regras": {
      "vinculo": "(texto das regras 2, 4 e 5 deste documento)",
      "sobreposicao": "(texto das regras 2, 4 e 5 deste documento)",
      "area": "(texto das regras 2, 4 e 5 deste documento)"
    }
  },
  "contas": 3,
  "contas_em_aberto": 1,
  "faturamento_associado": "515.50",
  "ticket_medio": "171.83",
  "itens": {
    "linhas": 3,
    "unidades": "3"
  },
  "categorias": [
    {
      "categoria_id": null,
      "categoria": "Sem categoria",
      "unidades": "3",
      "receita": "515.50",
      "participacao_pct": "100.0",
      "cmv": "170.00"
    }
  ],
  "couvert_lancado": "0.00",
  "couvert_status": "COBRANCA_DESLIGADA",
  "couvert_recebido": null,
  "couvert_recebido_motivo": "SEM_COUVERT_LANCADO",
  "conferencia": {
    "total_vendas_vinculadas": "515.50",
    "faturamento_associado": "515.50",
    "couvert_lancado": "0.00",
    "total_operacao": "515.50",
    "diferenca": "0.00",
    "contas_subtotal_diferente_itens": 0,
    "conciliado": true
  },
  "cmv": "170.00",
  "cmv_status": "DISPONIVEL",
  "cmv_linhas_sem_custo": 0,
  "custos_diretos": {
    "previsto": "1800.00",
    "realizado": "1400.00",
    "realizado_completo": false,
    "linhas": 2
  },
  "custos_status": "DISPONIVEL",
  "custo_base": "MISTO",
  "custos_realizados_total": "1400.00",
  "custos_previstos_usados_total": "300.00",
  "cobertura_realizado_pct": "82.4",
  "itens_sem_custo": {
    "show_custo_linhas": 0,
    "show_custo_categorias": [],
    "cmv_linhas": 0,
    "custos_nao_cadastrados": false
  },
  "margem_contribuicao_estimada": "-1354.50",
  "margem_tipo": "ESTIMADA",
  "margem_realizada": null,
  "resultado_financeiro_status": "COMPLETO",
  "motivos_incompleto": [],
  "baseline": {
    "contas": {
      "show": 3,
      "mediana": 1,
      "variacao_pct": "200.0"
    },
    "faturamento_associado": {
      "show": "515.50",
      "mediana": "260.00",
      "variacao_pct": "98.3"
    },
    "ticket_medio": {
      "show": "171.83",
      "mediana": "260.00",
      "variacao_pct": "-33.9"
    }
  },
  "baseline_motivo": null,
  "resultado_incremental_estimado": {
    "delta_faturamento": "255.50",
    "delta_margem": "-1564.50",
    "delta_margem_motivo": null,
    "delta_couvert": null,
    "delta_couvert_motivo": "SEM_BASE_PARA_COUVERT",
    "mediana_faturamento_baseline": "260.00",
    "mediana_margem_baseline": "210.00",
    "baseline_n": 4
  },
  "resultado_incremental_motivo": null,
  "base": {
    "metodo": "MEDIANA_NOITES_MESMO_DIA_SEMANA",
    "dia_semana": "sexta",
    "janela_horaria": {
      "deslocamento_dias": 7,
      "inicio": "2025-06-14T01:00:00.000Z",
      "fim": "2025-06-14T05:00:00.000Z",
      "observacao": "mesma janela horária do show, deslocada de 7 em 7 dias"
    },
    "semanas_consideradas": 8,
    "amostra_minima": 4,
    "n": 4,
    "datas": [
      "2025-06-06",
      "2025-05-30",
      "2025-05-23",
      "2025-05-16"
    ],
    "descartadas": [
      {
        "data": "2025-05-09",
        "motivo": "COM_SHOW"
      },
      {
        "data": "2025-05-02",
        "motivo": "SEM_VENDAS"
      },
      {
        "data": "2025-04-25",
        "motivo": "SEM_VENDAS"
      },
      {
        "data": "2025-04-18",
        "motivo": "FERIADO"
      }
    ],
    "criterios_descarte": [
      "FERIADO",
      "COM_SHOW (outro show EM_EXECUCAO, SUSPENSO ou ENCERRADO na filial, na janela ou no dia comercial)",
      "SEM_VENDAS"
    ],
    "canais": [
      "BALCAO",
      "MESA",
      "COMANDA",
      "AUTOATENDIMENTO"
    ],
    "mesma_filial": true,
    "filtro_area": "NAO_APLICADO_SHOW_SEM_AREAS",
    "limitacoes": [
      "Feriados nacionais (calculados) e os cadastrados em calendar...",
      "Conta de balcão, comanda e autoatendimento não tem área: o f..."
    ]
  },
  "aviso": "Comparação descritiva de noites parecidas; a diferença observada não indica causa."
}
```

Amostra insuficiente (n < 4): `"baseline": null, "baseline_motivo": "AMOSTRA_INSUFICIENTE", "resultado_incremental_estimado": null, "resultado_incremental_motivo": "AMOSTRA_INSUFICIENTE"`; `base` segue completa.

## Exemplo com couvert (capturado de `shows-resultados.api.test.ts`, abril/2026)

Conta de 100,00 de consumo + linha `COUVERT` de 15,00 (fixture; nada cria essas linhas com a cobrança desligada). Recorte do detalhe, sem baseline nem custos cadastrados:

```json
{
  "contas": 1,
  "faturamento_associado": "100.00",
  "ticket_medio": "100.00",
  "itens": {
    "linhas": 1,
    "unidades": "1"
  },
  "categorias": [
    {
      "categoria_id": null,
      "categoria": "Sem categoria",
      "unidades": "1",
      "receita": "100.00",
      "participacao_pct": "100.0",
      "cmv": "10.00"
    }
  ],
  "couvert_lancado": "15.00",
  "couvert_status": "COBRANCA_DESLIGADA",
  "couvert_recebido": null,
  "couvert_recebido_motivo": "DERIVACAO_PELO_PAGAMENTO_NAO_IMPLEMENTADA",
  "conferencia": {
    "total_vendas_vinculadas": "115.00",
    "faturamento_associado": "100.00",
    "couvert_lancado": "15.00",
    "total_operacao": "115.00",
    "diferenca": "0.00",
    "contas_subtotal_diferente_itens": 0,
    "conciliado": true
  },
  "cmv": "10.00",
  "cmv_status": "DISPONIVEL",
  "custos_status": "NAO_CADASTRADO",
  "custos_realizados_total": null,
  "itens_sem_custo": {
    "show_custo_linhas": 0,
    "show_custo_categorias": [],
    "cmv_linhas": 0,
    "custos_nao_cadastrados": true
  },
  "margem_contribuicao_estimada": null,
  "margem_tipo": null,
  "margem_realizada": null,
  "resultado_financeiro_status": "INCOMPLETO",
  "motivos_incompleto": [
    "CUSTOS_NAO_CADASTRADOS"
  ]
}
```

## Mudanças de contrato desde a versão anterior (impacto na tela)

- **Removidos** (obsoletos): `receita`, `custo`, `custo_mascarado` (lista, resumo e detalhe) e `baseline.receita`. A tela já não os lia (`backoffice/src/tipos/showsResultados.ts`).
- **Novos**: `couvert_recebido` e `couvert_recebido_motivo`; `conferencia`; `custos_realizados_total`, `custos_previstos_usados_total`, `cobertura_realizado_pct`, `itens_sem_custo`; `margem_tipo` e `margem_realizada`; `delta_couvert` e `delta_couvert_motivo` (no resultado incremental); motivo `CUSTOS_SEM_VALOR`.
- **Mudaram de significado**: `faturamento_associado`, `ticket_medio`, `cmv`, `itens`, `categorias` e o baseline passam a EXCLUIR linhas `COUVERT`; `custo_base` agora descreve a mistura por linha (`REALIZADO`, `PREVISTO` ou `MISTO`) e antes usava o realizado só se TODAS as linhas o tivessem (um show com realizado parcial passa de margem sobre o previsto total para margem sobre realizado + previsto das demais, sempre `ESTIMADA`); `margem_contribuicao_estimada` inclui `couvert_lancado`.
- Da revisão de 19/11/2026 (mantidos): `de`/`ate` obrigatórios (máx. 366 dias); `janela.criterio_tempo` (abertura OU fechamento); `base.amostra_minima` 4; conta aberta no show e fechada depois entra.

## Fase 3 (24/11/2026): janela B, exportação CSV e feriados (aditivo; nenhum campo anterior mudou)

### Janela B — `janela_b` (só no detalhe `GET /shows/resultados/:id`; a lista não muda)
Definição (APROVADA em 25/11/2026; conceito e conferência no doc 22; antes era uma suposição a validar do doc 07 §2): janela B = linhas (`venda_item.criado_em`) registradas em **[inicio_efetivo, fim_efetivo)** (fim EXCLUSIVO), inclusive de contas abertas antes ou fechadas depois; mesmos canais e filtro de área da janela A; só linhas ATIVAS; linhas COUVERT nunca entram. Só contas FINALIZADAS dão valor; linhas de contas ainda ABERTAS só são contadas em `linhas_em_contas_abertas`. `valor_itens` = Σ `valor_total` das linhas (sem desconto/acréscimo da conta nem taxa de serviço): NÃO é o `faturamento_associado` e **nunca é somada à janela A**.
Campos: `tipo:'B'`, `rotulo`, `intervalo`, `criterio_tempo`, `canais`, `contas_distintas`, `linhas`, `unidades`, `valor_itens`, `cmv` (null + `cmv_status:'INDISPONIVEL'` se alguma linha sem custo; nunca zero), `cmv_linhas_sem_custo`, `linhas_em_contas_abertas`, `baseline` (null sem amostra: `{valor_itens:{show,mediana,variacao_pct}, linhas:{show,mediana,variacao_pct}}`), `baseline_motivo` (`'AMOSTRA_INSUFICIENTE'` ou null), `base` (`n`, `datas`, `descartadas[{data,motivo,feriado?}]`, `amostra_minima:4`, 8 semanas, `filtro_area`), `limitacoes`, `aviso`. Descartes da B: `FERIADO`, `COM_SHOW` (as mesmas noites da A) e `SEM_VENDAS_NA_JANELA`. Com n < 4: `baseline:null` e nenhum `variacao_pct`.
Exemplo: `"janela_b":{"tipo":"B","contas_distintas":2,"linhas":2,"valor_itens":"70.00","cmv":"2.00","cmv_status":"DISPONIVEL","linhas_em_contas_abertas":1,"baseline":null,"baseline_motivo":"AMOSTRA_INSUFICIENTE", ...}`.

### Feriados (`shows-feriados.ts`, puro, sem rede nem tabela)
Nacionais fixos (9) e móveis por Páscoa (Carnaval seg/ter, Sexta-feira Santa, Corpus Christi), mesmo conjunto de `cartao/dominio/dias-uteis`; testado em 2026–2028. O baseline soma a eles o `calendario_feriado` (da filial ou geral), que JÁ existia: é por onde entram feriados estaduais/municipais (nada foi inventado). Aditivo: `base.descartadas[]` ganha `feriado` (nome) quando `motivo:'FERIADO'`. Limitação: Carnaval e Corpus Christi são pontos facultativos e 20/11 vale como feriado em qualquer ano (conservador); feriado local não cadastrado não é detectado.

### Exportação — `GET /shows/resultados/exportar.csv?de&ate[&filial_id]`
Mesma permissão (`shows.resultados.visualizar`), escopo de filial (outra filial = 404), validação de de/ate (obrigatórios, ≤ 366 dias, 400 `VALIDACAO`); `pagina`/`limite` são ignorados (vai tudo do filtro). Máximo 400 shows (400 `VALIDACAO` acima disso: cada show consulta baseline e janela B). Resposta 200: `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="resultados-shows_<de>_<ate>.csv"`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`. Formato (convenção de `relatorio/render/csv`): BOM UTF-8, `;`, CRLF, vírgula decimal (a string decimal da API, nunca Number), texto iniciado por = + - @ TAB CR ganha apóstrofo, aspas dobradas, quebras entre aspas; célula vazia = indisponível/sem dado (custo desconhecido ou mascarado nunca vira 0); booleano SIM/NAO; listas separadas por " | ". Uma linha por show (`tipo_linha=SHOW`) e a última `RESUMO` (os totais da tela, contas distintas). Colunas: `tipo_linha, show_id, filial_id, titulo, data_comercial, inicio_efetivo, fim_efetivo, duracao_minutos, artistas, janela, contas, contas_em_aberto, faturamento_associado, ticket_medio, couvert_lancado, couvert_status, couvert_recebido_estimado, couvert_recebido_motivo, conferencia_diferenca, conferencia_conciliada, cmv, cmv_status, cmv_linhas_sem_custo, custos_status, custo_base, custos_realizados_total, custos_previstos_usados_total, cobertura_realizado_pct, itens_sem_custo_linhas_custo, itens_sem_custo_categorias, margem_contribuicao_estimada, margem_tipo, margem_realizada, resultado_financeiro_status, motivos_indisponibilidade, baseline_n, baseline_amostra_minima, baseline_status, variacao_faturamento_pct, delta_faturamento, delta_margem, delta_margem_motivo, janela_b_linhas, janela_b_valor_itens, janela_b_cmv, janela_b_cmv_status, janela_b_baseline_n, janela_b_baseline_status, janela_b_variacao_valor_pct`. `baseline_status`/`janela_b_baseline_status` = `SUFICIENTE` ou `AMOSTRA_INSUFICIENTE` (então percentuais e deltas saem vazios). `couvert_recebido_estimado` fica vazio (sem conciliação financeira). Auditoria: uma linha de log com ids, período e contagem (sem valores nem nomes). Permissão: reutiliza `shows.resultados.visualizar` (não existe específica). Código: `shows-resultados-exportacao.ts`.

## Fase 3, rodada 4 (25/11/2026): consumo por item, reconciliação e CSV (aditivo; nenhum campo anterior mudou)

### F3-02 — `consumo_por_item` (detalhe `GET /shows/resultados/:id` e `janela_b.consumo_por_item`; a lista não muda)
Janelas explícitas: `consumo_por_item.janela = 'A'` (linhas das contas FINALIZADAS vinculadas ao show, a mesma regra do faturamento) e `janela_b.consumo_por_item.janela = 'B'` (linhas registradas em `[inicio_efetivo, fim_efetivo)` em contas FINALIZADAS, **fora dos períodos de suspensão e líquidas de devolução confirmada**, igual à `janela_b`; ver a seção da Janela B abaixo). Nunca somadas. Universo = o das `categorias`: linhas ATIVAS (cancelada fora), `natureza <> COUVERT` (couvert fora). Campos: `criterio`, `limite` (20), `total_itens`, `truncado`, `itens[]` (top por receita, desempate descrição e item_id), `outros` (restante agregado, `null` sem excesso), `total` (top + outros; fecha com as categorias da mesma janela), `fuso_horarios`, `aviso`. Cada item: `item_id`, `descricao` (congelada na linha), `categoria`, `linhas`, `unidades`, `receita` (Σ valor_total bruto da linha, como em `categorias`), `participacao_pct`, `cmv`/`cmv_status`/`cmv_linhas_sem_custo` (custo desconhecido = `cmv:null` + `INDISPONIVEL`, nunca zero), `primeira_venda_em`, `ultima_venda_em` (venda_item.criado_em, ISO UTC), `hora_pico` (hora local America/Sao_Paulo com mais unidades). A receita por item é BRUTA da linha: difere do `faturamento_associado` (líquido de desconto/acréscimo da conta, sem couvert). O CSV não ganhou colunas (os itens são uma lista; a exportação não os consulta). Código: `shows-resultados-itens.{repositorio,servico}.ts`.

### F3-03 — vínculo do custo do show a título EXISTENTE do Financeiro (sem migração: usa `show_custo.financeiro_titulo_id` e `uq_show_custo_titulo`)
Permissão `shows.custos.gerenciar`; escopo do show (outra filial/empresa = 404); módulo desligado na filial = 409 `SHOWS_DESLIGADO`; `Cache-Control: no-store` na leitura.
- `GET /shows/:id/custos/financeiro`: por linha de custo `{custo_id, categoria, previsto, realizado, vinculado, titulo:{id, descricao, origem, status}, competencia:{valor, mes, valor_em_aberto}, caixa:{valor_pago, liquidacoes, parcelas, ultima_data, situacao: SEM_PAGAMENTO|PARCIAL|QUITADO}, diferenca_realizado_competencia}` e `totais:{linhas, linhas_vinculadas, linhas_sem_vinculo, previsto, competencia_vinculada, caixa_pago_vinculado}`. COMPETÊNCIA = `financeiro_titulo.valor_total`/`competencia`; CAIXA = Σ `boleto_liquidacao.valor_efetivo` ATIVAS de PAGAMENTO das parcelas (estornada não conta). Nunca somadas entre si.
- `PUT /shows/:id/custos/:custoId/titulo` `{financeiro_titulo_id, usar_valor_como_realizado?}`: título tem de ser da MESMA empresa e filial do show (senão 404 `NAO_ENCONTRADO`, sem revelar existência), tipo PAGAR e não cancelado (409 `TITULO_INVALIDO`). Título já usado em qualquer linha de custo: 409 `TITULO_JA_VINCULADO` (também em corrida: o índice único vira 409, nunca 500). Linha já ligada a OUTRO título: 409 `CUSTO_JA_VINCULADO` (desvincule antes). Mesmo título de novo = 200 idempotente. `usar_valor_como_realizado=true` copia o `valor_total` (competência) para `realizado`; sem ele o realizado não muda (a diferença aparece em `diferenca_realizado_competencia`). Auditoria `CUSTO_VINCULADO_TITULO` (antes/depois `titulo:<id>`, motivo `custo:<id>`) na mesma transação; log só com ids.
- `DELETE /shows/:id/custos/:custoId/titulo`: desfaz a ligação (idempotente; o realizado fica como está). Auditoria `CUSTO_DESVINCULADO_TITULO`.
- `PUT /shows/:id/custos` (lista) segue preservando as linhas vinculadas (não apaga nem duplica).
- Erros novos (409): `TITULO_JA_VINCULADO`, `CUSTO_JA_VINCULADO`, `TITULO_INVALIDO`.
- LIMITAÇÃO documentada: NÃO cria título, parcela nem lançamento no Financeiro, não baixa nem altera nada lá (somente leitura de `financeiro_titulo`, `boleto`, `boleto_liquidacao`); criar a despesa a partir do custo exigiria usar o fluxo de lançamentos (DESPESA_AVULSA) de outra frente. O Resultados continua usando o `realizado` da linha (que, vinculado com `usar_valor_como_realizado`, é a competência do título); o caixa NÃO entra na margem. Sem evento no outbox (não há tipo de evento de show para isso).

### F3-01 — read models: decisão
Mantido o CÁLCULO DIRETO reconciliável (sem materialização): `shows-resultados-reconciliacao.api.test.ts` prova com consultas base independentes (venda, venda_item, financeiro_titulo, boleto_liquidacao) zero divergência em contas, total das vendas, itens, unidades, couvert, CMV, janela B e custos vinculados, com cancelamentos, conta em aberto, canal/filial fora, couvert simulado e custo desconhecido. Não há motivo técnico medido para materializar (os agregados são SQL único por assunto, limitados a 366 dias e 400 shows na exportação). Reavaliar só se a medição em dados reais da produção mostrar custo inaceitável.

### CSV — verificação real
`shows-resultados-csv.api.test.ts` baixa o arquivo pelo servidor Express real e confere status, headers, bytes (BOM, UTF-8 válido, emoji e acentos), CRLF, `;`, vírgula decimal, datas, filtros, permissões, 105 shows (mais de uma página de Resultados), teto de 400 (401 = 400 `VALIDACAO`), arquivo vazio, injeção de fórmula e campos com aspas/quebra de linha; o arquivo é lido por SheetJS (`xlsx`) e por `@fast-csv/parse` com o mesmo número de colunas por linha.

### Correção na exportação vazia (25/11/2026)
`resumo.margem_contribuicao_estimada` (lista e linha RESUMO do CSV) passa a ser `null` quando o filtro não tem nenhum show encerrado (antes saía `0.00` de uma conta sem parcelas, com `margem_tipo:null`): ausência de dado não é margem zero. Com shows, nada mudou.

## Janela B (W1, 25/11/2026): suspensão, devolução e horário efetivo (aditivo; definição aprovada, doc 22)
Definição: janela B = linhas **ATIVAS** (`venda_item.criado_em`) registradas entre o início e o término **efetivos** do show, `[inicio_efetivo, fim_efetivo)`, **fora dos períodos em que o show esteve SUSPENSO**, de contas abertas antes ou fechadas depois (só contas FINALIZADAS dão valor), sem cancelados, sem devolvidos, sem COUVERT (couvert fica à parte; sem dupla contagem).
- **Suspensão (doc 22 §6.4):** `janela_b.periodos_excluidos[] {motivo:'SUSPENSO', inicio, fim}` (ISO, em ordem), derivado de `show_auditoria` (`SUSPENSO`/`RETOMADO`, pela ordem do `id`, show travado em cada transição). Várias suspensões, meia-noite e suspensão ainda aberta no encerramento (vai até `fim_efetivo`) tratadas; recortado em `[inicio_efetivo, fim_efetivo]`. Linhas lançadas na suspensão saem da B e **continuam na janela A** (por conta finalizada). O baseline (noites anteriores) usa a janela horária inteira, sem descontar suspensões daquelas noites (consta em `limitacoes`). Código: `shows-janela-b.ts` (`montarPeriodosSuspensao`, `periodosSuspensaoDoShow`, `sqlForaDosPeriodos`).
- **Devolução (doc 22 §6.2):** existe vínculo seguro **por linha** (`devolucao_item.venda_item_id`, com `quantidade` e `valor_devolucao`). Só devolução a cliente **CONFIRMADA** abate: valor, unidades e CMV da linha (líquidos, nunca negativos); linha toda devolvida sai de `linhas`, `contas_distintas` e do CMV; rascunho, em aprovação e rejeitada não abatem; taxa de entrega devolvida não é linha e fica fora. Campo informativo `janela_b.devolucoes_abatidas {valor, unidades}`. Vale também para o baseline B (mesmo agregado). **A janela A não foi alterada** (limitação conhecida do doc 17 §5.1: devolução ainda não abate a A). SQL: `SQL_QTD_LIQUIDA`/`SQL_VALOR_LIQUIDO` em `shows-janela-b.ts`.
- **Cancelados:** linha cancelada (`status='CANCELADO'`) e venda cancelada nunca entram (teste dedicado).
- **Horário efetivo (doc 22 §6.3):** não existe operação de correção de `inicio_efetivo`/`fim_efetivo`; o resultado é recalculado a cada leitura com o horário **vigente** (teste: mudar `fim_efetivo` muda a B na leitura seguinte). **A prorrogação do término (D02) NÃO altera o horário efetivo nem a janela de consumo; só o limite de cobrança** (teste: linha entre `fim_efetivo` e `fim_autorizado` não entra). Se um dia existir correção do horário efetivo, ela exigirá permissão, motivo e auditoria antes/depois, e o relatório deverá indicar que o horário foi corrigido.
- **Limites (doc 22 §6.5):** fim **exclusivo** na B (item no instante exato do encerramento fica fora) e **inclusivo** na A: convenção mantida e documentada (`limitacoes`).
- **`consumo_por_item` da janela B (integração concluída, 25/11/2026):** `consumoJanelaB` (`shows-resultados-itens.repositorio.ts`) usa os MESMOS filtros da `janela_b`: recebe os `periodos_excluidos` de `periodosSuspensaoDoShow` (a B nunca inclui linhas lançadas com o show SUSPENSO; `sqlForaDosPeriodos`) e usa quantidade e valor LÍQUIDOS de devolução a cliente CONFIRMADA (`SQL_QTD_LIQUIDA`/`SQL_VALOR_LIQUIDO`; linha toda devolvida sai de `linhas`, de `total` e do CMV). Por isso `janela_b.consumo_por_item.total` fecha com `janela_b.valor_itens`, `unidades`, `linhas` e `cmv` (reconciliação provada em `shows-resultados-reconciliacao.api.test.ts`, bloco "janela B com suspensão e devolução confirmada"). **A janela A (e o `consumo_por_item` da A) NÃO é líquida de devolução** (limitação conhecida, doc 17 §5.1): só a B abate.
- Testes: `shows-resultados-janela-b.test.ts`.
