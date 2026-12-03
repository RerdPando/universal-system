# Contrato — Conciliação do couvert (Tarefa D, Fase 2 preparatória)

Estado: implementado em 23/11/2026, **somente leitura**, cobrança de couvert **DESLIGADA**. Nenhuma tabela, migração, gravação ou cobrança foi criada. Código: `apps/restaurant/server/src/modulos/shows/shows-conciliacao.{repositorio,servico,esquema,controlador}.ts`; testes: `shows-conciliacao.api.test.ts` (14) e `shows-rotas-matriz.api.test.ts` (as duas rotas novas).

## Rotas (registradas em `shows.rotas.ts` antes de `/:id`)
- `GET /shows/conciliacao?de&ate[&filial_id][&show_id][&pagina&limite]` — `de` e `ate` (data_comercial do show) obrigatórios, até 366 dias; `limite` até 100 (padrão 20).
- `GET /shows/:id/conciliacao` — um show (qualquer status; rascunho devolve `sem_janela_efetiva: true` e zeros).
- Permissão: `shows.resultados.visualizar` (sensível; **não foi criada permissão nova**, então catálogo e `shows.permissoes.ts` não mudaram). Se o produto quiser separar, `shows.conciliacao.visualizar` (doc 17 §4.4) entra depois.
- Escopo: `filial_id` ou `show_id` de outra filial, show de outra filial e show inexistente = 404 NAO_ENCONTRADO (antes da permissão no `/:id`). Entrada inválida = 400 VALIDACAO. Sem token = 401. Erros no formato `{error:{code,message,correlation_id,retryable}}`. `Cache-Control: no-store`.
- Dinheiro sempre string decimal; contagens são inteiros.

## Vínculo conta <-> show
O mesmo de `shows-resultados.repositorio.ts` (janela efetiva `[inicio_efetivo, fim_efetivo]`, abertura ou fechamento dentro da janela para FINALIZADA; canais de consumo local; filtro de área), estendido às contas ABERTA e CANCELADA (pela abertura) porque a conciliação precisa ver couvert em conta cancelada ou aberta. Só entram shows EM_EXECUCAO, SUSPENSO ou ENCERRADO com `inicio_efetivo`; show em execução/suspenso usa o instante da consulta como fim (o relatório dele muda enquanto durar). Show que cruza a meia-noite usa a janela, não o dia (testado).

## Corpo
Cabeçalho (lista e detalhe): `cobranca:'DESLIGADA'`, `estrutura:'PREPARATORIA'`, `somente_leitura:true`, `texto`, `fonte_cobranca` (`INDISPONIVEL_FASE2` hoje; `FASE2` quando `show_couvert_cobranca` existir, detectado por `to_regclass`), `fonte_cobranca_motivo` (`TABELAS_DA_FASE2_NAO_EXISTEM` | `ESQUEMA_DA_FASE2_INCOMPATIVEL` | null) e `checagens` C01–C10 com `estado` (`AVALIADA` | `NAO_AVALIAVEL` | `GARANTIDA_PELO_BANCO`) e `motivo`.

Por show: `show`, `previstas` (informativo: contas de MESA abertas na janela em mesa de área do show; valor estimado pela última versão da regra; POR_PESSOA soma `venda.pessoas`), `aplicadas` (linhas `venda_item.natureza='COUVERT'` ATIVAS de contas não canceladas), `isencoes` (só com a Fase 2: `ajuste.tipo='ISENCAO'`; senão `status:'INDISPONIVEL_FASE2'`, valores null), `cancelamentos_estornos` (linhas COUVERT canceladas ou em conta cancelada; pagamentos ESTORNADO/CANCELADO das contas com couvert, valor do pagamento inteiro), `recebidos` (**estimativa** proporcional: Σ pagamentos PAGO × couvert ÷ valor_total da conta, por conta, limitada ao couvert; `exato:false`; não cria lançamento), `diferencas` (venda/PDV x financeiro x Resultados), `pendencias[]` e `pendencias_total`.

Lista: `dados` (página), `pagina`, `limite`, `total`, `consolidado` (soma de todos os shows do filtro, independente da página; `pendencias_por_codigo`), `base`, `filtro`.

Pendência: `{codigo, severidade (ALTA|MEDIA|BAIXA), show_id, filial_id, venda_id, venda_item_id, identificador_operacao, mensagem}`. `identificador_operacao` = `codigo:show_id:venda_id|alvo:venda_item_id` (alvo `total`/`couvert` no C09, `-` quando não há), estável entre consultas.

## Checagens (doc 17 §4.4)
| Código | Hoje (sem tabelas da Fase 2) | Com as tabelas da Fase 2 |
|---|---|---|
| C01 cobrança sem linha COUVERT | NAO_AVALIAVEL | AVALIADA (cobrança cujo item não existe ou não é COUVERT) |
| C02 linha COUVERT sem cobrança | AVALIADA: toda linha ATIVA é divergência (não deveria existir) | AVALIADA: linha ATIVA sem cobrança |
| C03 cobrança duplicada | NAO_AVALIAVEL | GARANTIDA_PELO_BANCO (UNIQUE(venda_id)) |
| C04 valor da cobrança + ajustes x linha | NAO_AVALIAVEL | AVALIADA (exige cobrança e ajuste) |
| C05, C06 fiscal | NAO_AVALIAVEL (o Core não lê o banco fiscal; depende do evento `FISCAL_DOCUMENTO_VENDA_SITUACAO`, T-F10) | idem |
| C07, C08 estorno/ajuste fiscal | NAO_AVALIAVEL | NAO_AVALIAVEL (depende do fluxo de estorno da Fase 2) |
| C09 Resultados x venda | AVALIADA (só show ENCERRADO): total das vendas ≠ faturamento_associado + couvert_lancado; couvert nas vendas ≠ couvert_lancado | idem |
| C10 recebido > liquidado | AVALIADA (estimado): pagamentos PAGO da conta com couvert acima do total da conta | idem |

Quando as tabelas existirem o relatório as lê (colunas do doc 16 §4.3/4.4: `show_couvert_cobranca(id, show_id, venda_id, venda_item_id, situacao, valor_total_original)`, `show_couvert_ajuste(cobranca_id, tipo, valor_delta, motivo, reflexo)`); esquema diferente cai em `ESQUEMA_DA_FASE2_INCOMPATIVEL` sem derrubar a consulta. Esse caminho foi exercitado no teste com tabelas mínimas criadas e apagadas só no banco de teste.

## JSON real (detalhe `GET /shows/:id/conciliacao`, capturado do teste `filtro por show_id e a rota /:id/conciliacao`)
Cenário: show 22:00 do dia 06 às 02:00 do dia 07; v1 FINALIZADA (aberta 23:30, fechada 01:30) com produto 90 + COUVERT 10 por SQL, paga 100; v2 FINALIZADA 50; v3 ABERTA; v4 de outra área e v5 após o fim ficam de fora; v6 CANCELADA com couvert.

```json
{
  "cobranca": "DESLIGADA",
  "estrutura": "PREPARATORIA",
  "somente_leitura": true,
  "texto": "A cobrança automática de couvert está DESLIGADA nesta fase. Este relatório é preparatório e somente leitura: não cobra, não corrige e não grava. Hoje não deve existir linha COUVERT em venda; se existir, é divergência.",
  "fonte_cobranca": "INDISPONIVEL_FASE2",
  "fonte_cobranca_motivo": "TABELAS_DA_FASE2_NAO_EXISTEM",
  "checagens": [
    {
      "codigo": "C01",
      "descricao": "Cobrança sem linha COUVERT na venda",
      "estado": "NAO_AVALIAVEL",
      "motivo": "As tabelas de cobrança da Fase 2 não existem (cobrança desligada)."
    },
    {
      "codigo": "C02",
      "descricao": "Linha COUVERT sem cobrança correspondente",
      "estado": "AVALIADA",
      "motivo": "Sem as tabelas da Fase 2, toda linha COUVERT ativa é reportada como sem cobrança."
    },
    {
      "codigo": "C03",
      "descricao": "Mais de uma cobrança original por conta/show",
      "estado": "NAO_AVALIAVEL",
      "motivo": "As tabelas de cobrança da Fase 2 não existem (cobrança desligada)."
    },
    {
      "codigo": "C04",
      "descricao": "Valor da cobrança (com ajustes) diferente do valor líquido da linha",
      "estado": "NAO_AVALIAVEL",
      "motivo": "Exige show_couvert_cobranca e show_couvert_ajuste (Fase 2)."
    },
    {
      "codigo": "C05",
      "descricao": "Venda finalizada com couvert sem documento fiscal no prazo",
      "estado": "NAO_AVALIAVEL",
      "motivo": "O Core não lê o banco fiscal; depende do evento FISCAL_DOCUMENTO_VENDA_SITUACAO (T-F10 da Fase 2), que ainda não existe."
    },
    {
      "codigo": "C06",
      "descricao": "Documento autorizado de venda cancelada, ou o inverso",
      "estado": "NAO_AVALIAVEL",
      "motivo": "O Core não lê o banco fiscal; depende do evento FISCAL_DOCUMENTO_VENDA_SITUACAO (T-F10 da Fase 2), que ainda não existe."
    },
    {
      "codigo": "C07",
      "descricao": "Estorno de couvert sem reembolso efetivado",
      "estado": "NAO_AVALIAVEL",
      "motivo": "Depende do fluxo de estorno/ajuste fiscal do couvert (Fase 2)."
    },
    {
      "codigo": "C08",
      "descricao": "Estorno de couvert sobre documento autorizado sem ajuste fiscal confirmado",
      "estado": "NAO_AVALIAVEL",
      "motivo": "Depende do fluxo de estorno/ajuste fiscal do couvert (Fase 2)."
    },
    {
      "codigo": "C09",
      "descricao": "Couvert/total de Resultados diferente do que a venda registrou",
      "estado": "AVALIADA",
      "motivo": "Só para show ENCERRADO (os Resultados só existem para eles)."
    },
    {
      "codigo": "C10",
      "descricao": "Recebido maior que o liquidado da conta",
      "estado": "AVALIADA",
      "motivo": "Estimado: pagamentos PAGO da conta acima do valor total da conta."
    }
  ],
  "show": {
    "id": 1,
    "filial_id": 1,
    "titulo": "Noite que cruza",
    "data_comercial": "2027-03-06",
    "status": "ENCERRADO",
    "inicio_efetivo": "2027-03-07T01:00:00.000Z",
    "fim_efetivo": "2027-03-07T05:00:00.000Z",
    "janela_em_aberto": false,
    "sem_janela_efetiva": false
  },
  "previstas": {
    "informativo": true,
    "contas_elegiveis_estimadas": 3,
    "criterio": "Conta de MESA aberta pela equipe dentro da janela efetiva do show, em mesa de uma área do show (balcão e comanda não cobram; mesa sem área não cobra).",
    "regra": {
      "versao": 1,
      "modo": "POR_CONTA",
      "preco_unitario": "10.00"
    },
    "pessoas_informadas": null,
    "contas_sem_numero_de_pessoas": null,
    "valor_estimado": "30.00",
    "valor_estimado_motivo": null
  },
  "aplicadas": {
    "fonte": "VENDA_ITEM_NATUREZA_COUVERT",
    "linhas": 1,
    "contas": 1,
    "valor_liquido": "10.00",
    "desconto": "0.00",
    "cobrancas_registradas": null,
    "cobrancas_motivo": "TABELAS_DA_FASE2_NAO_EXISTEM"
  },
  "isencoes": {
    "status": "INDISPONIVEL_FASE2",
    "quantidade": null,
    "valor_dispensado": null,
    "itens": [],
    "itens_truncados": false,
    "motivo": "Isenção e motivo só existem na Fase 2 (show_couvert_ajuste), que não existe."
  },
  "cancelamentos_estornos": {
    "linhas_canceladas": 1,
    "valor_linhas_canceladas": "10.00",
    "contas_canceladas_com_couvert": 1,
    "pagamentos_estornados_ou_cancelados": 0,
    "valor_pagamentos_estornados_ou_cancelados": "0.00",
    "ajustes_fase2": null,
    "ajustes_fase2_motivo": "INDISPONIVEL_FASE2"
  },
  "recebidos": {
    "couvert_recebido_estimado": "10.00",
    "exato": false,
    "metodo": "PROPORCIONAL_AO_VALOR_TOTAL_DA_CONTA",
    "descricao": "Σ pagamentos PAGO da conta × (couvert líquido ÷ valor total da conta), por conta, em centavos, limitado ao couvert da conta. Não é movimento de caixa e não cria lançamento.",
    "contas_sem_base": 0
  },
  "diferencas": {
    "venda_pdv": {
      "contas_finalizadas": 2,
      "contas_abertas": 1,
      "contas_canceladas": 1,
      "total_vendas": "150.00",
      "couvert_nas_finalizadas": "10.00",
      "consumo_sem_couvert": "140.00"
    },
    "financeiro": {
      "total_das_contas_finalizadas": "150.00",
      "pagamentos_pago": "100.00",
      "diferenca_a_receber": "50.00",
      "observacao": "Informativo: conta finalizada pode ter saldo em crediário, boleto ou cheque; a diferença não é pendência por si só."
    },
    "resultados": {
      "disponivel": true,
      "faturamento_associado": "140.00",
      "couvert_lancado": "10.00",
      "couvert_status": "COBRANCA_DESLIGADA",
      "total": "150.00",
      "motivo": null
    },
    "comparacao": {
      "diferenca_total_venda_menos_resultados": "0.00",
      "diferenca_couvert_venda_menos_resultados": "0.00"
    }
  },
  "pendencias": [
    {
      "codigo": "C02",
      "severidade": "ALTA",
      "show_id": 1,
      "filial_id": 1,
      "venda_id": 1,
      "venda_item_id": 2,
      "identificador_operacao": "C02:1:1:2",
      "mensagem": "Linha de couvert (conta 1, 10.00) sem cobrança: a cobrança está desligada e não deveria haver linha COUVERT."
    }
  ],
  "pendencias_total": 1,
  "base": {
    "identificador_operacao": "codigo:show_id:venda_id|alvo:venda_item_id (estável entre consultas)"
  }
}
```

## JSON real (fim da lista `GET /shows/conciliacao?...&show_id=`, sem repetir o cabeçalho)

```json
{
  "cobranca": "DESLIGADA",
  "estrutura": "PREPARATORIA",
  "somente_leitura": true,
  "texto": "A cobrança automática de couvert está DESLIGADA nesta fase. Este relatório é preparatório e somente leitura: não cobra, não corrige e não grava. Hoje não deve existir linha COUVERT em venda; se existir, é divergência.",
  "fonte_cobranca": "INDISPONIVEL_FASE2",
  "fonte_cobranca_motivo": "TABELAS_DA_FASE2_NAO_EXISTEM",
  "filtro": {
    "de": "2027-03-01",
    "ate": "2027-04-30",
    "filial_id": null,
    "show_id": 1
  },
  "dados": [
    {
      "show": {
        "id": 1,
        "filial_id": 1,
        "titulo": "Noite que cruza",
        "data_comercial": "2027-03-06",
        "status": "ENCERRADO",
        "inicio_efetivo": "2027-03-07T01:00:00.000Z",
        "fim_efetivo": "2027-03-07T05:00:00.000Z",
        "janela_em_aberto": false,
        "sem_janela_efetiva": false
      },
      "pendencias_total": 1
    }
  ],
  "pagina": 1,
  "limite": 20,
  "total": 1,
  "consolidado": {
    "shows": 1,
    "observacao": "Soma dos shows do filtro; uma conta vinculada a dois shows sobrepostos conta em cada um (como nos Resultados por show).",
    "contas_previstas_estimadas": 3,
    "linhas_aplicadas": 1,
    "valor_aplicado": "10.00",
    "isencoes": null,
    "valor_isencoes": null,
    "linhas_canceladas": 1,
    "couvert_recebido_estimado": "10.00",
    "total_vendas": "150.00",
    "diferenca_total_venda_menos_resultados": "0.00",
    "diferenca_couvert_venda_menos_resultados": "0.00",
    "pendencias_total": 1,
    "pendencias_por_codigo": {
      "C02": 1
    }
  },
  "base": {
    "janela": "Janela efetiva do show [inicio_efetivo, fim_efetivo]; show em execução/suspenso vai até o instante da consulta. Show que cruza a meia-noite usa a janela, não o dia.",
    "vinculo": "Conta de consumo local da filial cuja abertura ou fechamento cai na janela (FINALIZADA); ABERTA/CANCELADA pela abertura; filtro de área do Resultados.",
    "canais": [
      "BALCAO",
      "MESA",
      "COMANDA",
      "AUTOATENDIMENTO"
    ],
    "identificador_operacao": "codigo:show_id:venda_id|alvo:venda_item_id (estável entre consultas)"
  }
}
```
