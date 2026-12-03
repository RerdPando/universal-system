# Encaminhamentos das falhas da suíte completa do servidor

Módulo Shows e Eventos, rodada final (26/11/2026). Documento de classificação e encaminhamento. Nenhum código foi alterado para produzi-lo.

## 1. Escopo, fontes e SHAs

| Item | Valor |
|---|---|
| Suíte | `apps/restaurant/server`, executor serial (`tsx --test --test-concurrency=1`), um processo por arquivo |
| SHA da execução | `11fa14a3` (cadeia validada, equivalente em conteúdo aos commits publicados `cd4ea72a`, `a5cca840`, ..., `b4e74067` sobre `3b188944`), worktree `wt-shows-validacao5` |
| SHA da base (baseline) | `3b188944`, sem a rodada 4 de Shows; só os 24 arquivos que falharam foram repetidos (banco `shows_base5_teste`) |
| Correções posteriores à execução | `a0002fdc` (teste da migração de Shows) e `d2461add` (cópia do openapi e sha256 dos contratos). Nenhum dos dois é ancestral de `11fa14a3`: foram feitos depois da execução |
| Fonte por arquivo | `scratchpad/v5/servidor.jsonl` e `scratchpad/v5/logs-servidor/<caminho com __>.log` |
| Fonte da base | `scratchpad/v5/base.jsonl` e `scratchpad/v5/logs-base/` |

O `scratchpad` é `C:/Users/Usuario/AppData/Local/Temp/claude/35fd4325b70e4ebd/c23823d2-327a-4759-88c7-242e745adeb1/scratchpad`.

## 2. Números da execução (arquivos x testes)

| Grandeza | Valor |
|---|---|
| Arquivos de teste executados | 609 |
| Testes que passaram | 6.594 |
| Testes que falharam | 17 |
| Testes ignorados | 1 (`site-instancia/promocao-virada-real.e2e.test.ts`) |
| Total de testes contados | 6.612 (6.594 + 17 + 1) |
| Testes cancelados, fora dessa soma | 98, todos em 11 arquivos do Fluxo de Caixa (ver seção 5) |
| Arquivos com saída não-zero | 25 |
| Desses, com `fail > 0` | 14 arquivos (17 testes) |
| Desses, com `fail = 0` e saída 1 | 11 arquivos `previsao.*` (98 testes cancelados) |

Atenção: "25" é número de arquivos; "17" é número de testes. Os 17 testes estão em 14 arquivos. Os outros 11 arquivos não têm teste falho: eles caem antes de rodar qualquer teste.

## 3. Totais por classificação

| Classificação | Arquivos | Testes falhos | Testes cancelados |
|---|---|---|---|
| REGRESSÃO DE SHOWS (corrigida) | 2 | 4 | 0 |
| PRÉ-EXISTENTE | 10 | 10 | 0 |
| AMBIENTE | 13 | 3 | 98 |
| A CONFIRMAR (como classe própria) | 0 | 0 | 0 |
| **Total** | **25** | **17** | **98** |

Falhas externas a Shows (PRÉ-EXISTENTE + AMBIENTE): 23 arquivos e 13 testes falhos (mais 98 cancelados).

Dentro de PRÉ-EXISTENTE há 2 arquivos com causa raiz ainda a confirmar (não muda a classe, porque falharam igual na base): `fase8c2.aceite.test.ts` e `tributacao-v2.banco.test.ts`. Ver seção 7.

## 4. Quadro por arquivo

Colunas de contagem: passou / falhou / cancelado, na execução `11fa14a3`. "Base" é o resultado em `3b188944`.

| # | Arquivo (`src/...`) | Frente | Exec. | Base | Classe |
|---|---|---|---|---|---|
| 1 | `banco/shows-eventos.migracao.test.ts` | Shows e Eventos | 14 / 3 / 0 | não repetida | REGRESSÃO DE SHOWS (corrigida em `a0002fdc`) |
| 2 | `testes/contratos-compartilhados.test.ts` | Contratos (Control Plane) | 282 / 1 / 0 | 283 / 0 / 0 | REGRESSÃO DE SHOWS (corrigida em `d2461add`) |
| 3 | `modulos/atualizacoes/atividade.test.ts` | Instalação/Atualizações | 0 / 1 / 0 | 0 / 1 / 0 | PRÉ-EXISTENTE |
| 4 | `modulos/caixa/venda-caixa.test.ts` | Caixa/Venda | 9 / 1 / 0 | 9 / 1 / 0 | PRÉ-EXISTENTE |
| 5 | `modulos/fiscal/dominio/snapshot.test.ts` | Fiscal | 5 / 1 / 0 | 5 / 1 / 0 | PRÉ-EXISTENTE |
| 6 | `modulos/fiscal/fase8c2.aceite.test.ts` | Fiscal (EFD) | 16 / 1 / 0 | 16 / 1 / 0 | PRÉ-EXISTENTE (causa a confirmar) |
| 7 | `modulos/fiscal/fiscal.arquitetura.test.ts` | Fiscal (fronteira com o Core) | 40 / 1 / 0 | 40 / 1 / 0 | PRÉ-EXISTENTE |
| 8 | `modulos/fiscal/persistencia/tributacao-v2.banco.test.ts` | Fiscal (tributação V2) | 28 / 1 / 0 | 28 / 1 / 0 | PRÉ-EXISTENTE (causa a confirmar) |
| 9 | `modulos/impressao/render/legado.snapshot.test.ts` | Impressão | 0 / 1 / 0 | 0 / 1 / 0 | PRÉ-EXISTENTE |
| 10 | `modulos/instalacao/instalacao.test.ts` | Instalação/Atualizações | 4 / 1 / 0 | 4 / 1 / 0 | PRÉ-EXISTENTE |
| 11 | `modulos/licenca/mapa-recursos.test.ts` | Licenciamento (mapa-recursos) | 6 / 1 / 0 | 6 / 1 / 0 | PRÉ-EXISTENTE |
| 12 | `modulos/manutencao/timers-conhecidos.test.ts` | Manutenção | 3 / 1 / 0 | 3 / 1 / 0 | PRÉ-EXISTENTE |
| 13 | `modulos/fiscal/aplicacao/migracao-legado.test.ts` | Fiscal (migração SIIT) | 3 / 2 / 0 | 3 / 2 / 0 | AMBIENTE |
| 14 | `modulos/relatorio/relatorio.api.test.ts` | Relatórios | 26 / 1 / 0 | 26 / 1 / 0 | AMBIENTE |
| 15 a 25 | 11 arquivos `modulos/fluxo-caixa/previsao/previsao.*.test.ts` | Fluxo de Caixa (previsão) | 0 / 0 / 98 | 0 / 0 / 98 | AMBIENTE |

Todos os 25 arquivos saíram com código 1. Autoria dos commits: todos os commits recentes dos arquivos listados têm o mesmo autor, então o nome não ajuda a separar responsáveis; vale a frente/módulo.

## 5. Os 11 arquivos `previsao.*` (Fluxo de Caixa): falha fora de teste

### Causa real

O JSON registra `exit=1`, `pass=0`, `fail=0`. Não há teste falho porque o erro ocorre no gancho `before()` de cada arquivo, antes de qualquer teste. O runner cancela todos os testes do arquivo ("test did not finish before its parent and was cancelled"), e eles aparecem como `cancelled`, não como `fail`.

A asserção que falha está no `before()` do próprio arquivo (exemplo, `previsao.agregado.test.ts:57`):

```
assert.ok(Number(process.env.DB_CONNECTION_LIMIT) >= 16, 'rode com DB_CONNECTION_LIMIT_TESTE=16');
```

O stack do log mostra `AssertionError [ERR_ASSERTION]: rode com DB_CONNECTION_LIMIT_TESTE=16`, `actual: false`, `expected: true`, `operator: '=='`, chamado por `Module._compile` -> `tsx ... register-B1c7OH6V.cjs`. Ou seja: o módulo é carregado pelo tsx, o `before()` roda e a asserção de pré-requisito de ambiente falha.

O pool de teste vem de `src/testes/ambiente.ts:19`: `process.env.DB_CONNECTION_LIMIT = process.env.DB_CONNECTION_LIMIT_TESTE || '5'`. O executor não definiu `DB_CONNECTION_LIMIT_TESTE`, então o limite foi 5. O README do módulo (`modulos/fluxo-caixa/previsao/README.md`) documenta a exigência (a concorrência pede 24).

Conclusão: pré-requisito de ambiente do runner (variável de teste), não defeito de código. Também falhou igual na base (mesma asserção, mesmos cancelados).

### Quadro dos 11 arquivos

| Arquivo (`modulos/fluxo-caixa/previsao/`) | Cancelados | Mensagem da asserção | Linha da asserção |
|---|---|---|---|
| `previsao.agregado.test.ts` | 13 | `rode com DB_CONNECTION_LIMIT_TESTE=16` | 57 (`before`) |
| `previsao.alertas.marcador.test.ts` | 9 | idem (16) | 42 |
| `previsao.alertas.resumo.test.ts` | 8 | idem (16) | 46 |
| `previsao.cobertura.test.ts` | 9 | idem (16) | 31 |
| `previsao.concorrencia.test.ts` | 11 | `rode com DB_CONNECTION_LIMIT_TESTE=24 (conexões distintas para a concorrência)` | 31 |
| `previsao.conta-encerrada.test.ts` | 5 | idem (16) | 36 |
| `previsao.ops.test.ts` | 15 | idem (16) | 34 |
| `previsao.refresh.correcoes.test.ts` | 7 | idem (16) | 33 |
| `previsao.refresh.idempotencia.test.ts` | 11 | idem (16) | 70 |
| `previsao.refresh.test.ts` | 5 | idem (16) | 32 |
| `previsao.sondas-lote.test.ts` | 5 | idem (16) | 34 |
| **Total** | **98** | | |

A coluna "Linha da asserção" é a do `assert` no `before()`, tirada do stack do log (coluna 10).

### Fichas (a)-(h) do grupo

- (a) Frente: Fluxo de Caixa, previsão.
- (b) Testes falhos: 0. Cancelados: 98 (quadro acima). Falha de carga/asserção fora de teste.
- (c) Erro: `AssertionError: rode com DB_CONNECTION_LIMIT_TESTE=16` (24 na concorrência).
- (d) Base: igual, nos 11 arquivos (mesmos cancelados, mesma asserção).
- (e) Classe: AMBIENTE.
- (f) SHAs: execução `11fa14a3`, base `3b188944`.
- (g) Responsável: frente Fluxo de Caixa (previsão) e o dono do executor da suíte (quem define as variáveis de ambiente do processo).
- (h) Resolução: executar esses 11 arquivos com `DB_CONNECTION_LIMIT_TESTE=24` (cobre o 16 e o 24) e o banco de teste dedicado, e registrar pass/fail reais. Critério: 0 cancelados e 0 falhos. Sugestão ao dono do executor: exportar a variável por padrão para a pasta `previsao`. Os 98 testes ainda não foram exercitados nesta execução; sem a reexecução, nada se pode afirmar sobre eles.

## 6. Fichas por arquivo

Cada ficha traz: (a) frente, (b) testes falhos, (c) erro, (d) base, (e) classe, (f) SHAs, (g) responsável, (h) resolução. Os SHAs (f) são iguais em todas: execução `11fa14a3`, base `3b188944`; só se repete onde há diferença.

### 6.1 `banco/shows-eventos.migracao.test.ts`: REGRESSÃO DE SHOWS (corrigida)

- (a) Shows e Eventos (banco).
- (b) 3 falhos (14 passaram):
  1. `as oito tabelas existem; as principais têm comentário`
  2. `o down recusa com dados (P0001), funciona vazio, e o up reaplica (transação desfeita)`
  3. `reaplicar o up sem desfazer falha por objeto existente (42P07), sem alterar nada`
- (c) `deepStrictEqual`: o teste esperava 8 tabelas `show_*`/`shows_filial`; o banco tinha 11. Sobraram `show_prorrogacao`, `show_serie` e `show_serie_excecao`, criadas pelas migrações posteriores da rodada 4 (20270130 e 20270132). O teste da migração 20270104 não convivia com elas.
- (d) A base não repetiu esse arquivo (não está em `alvos-base.txt`); o arquivo existe em `3b188944` e lá só havia as 8 tabelas. Não há comparação direta; a causa é da rodada 4 de Shows.
- (e) REGRESSÃO DE SHOWS, corrigida em `a0002fdc` ("a migração 20270104 convive com as posteriores"), posterior à execução.
- (g) Frente Shows e Eventos.
- (h) Reexecutar o arquivo no SHA final: 17 testes, 0 falhos. Critério: `fail 0`.

### 6.2 `testes/contratos-compartilhados.test.ts`: REGRESSÃO DE SHOWS (corrigida)

- (a) Contratos compartilhados / Control Plane.
- (b) 1 falho: `a cópia em controlPlane/docs/openapi.json é igual` (dentro de `openapi-control-plane`).
- (c) `Copie docs/contratos/externos/control-plane/openapi.json para controlPlane/docs/openapi.json (ou o contrário, se a mudança foi lá)`. O diff está na descrição da tag `frota` do OpenAPI: o contrato foi atualizado (erro `MODULO_INDISPONIVEL`, commit `a5cca840`) sem a cópia e sem o sha256 da lista.
- (d) Base: 283 passaram, 0 falharam. Execução: 282 passaram e 1 falhou. O total é 283 nos dois lados; não há divergência de contagem, só o teste que passou a falhar.
- (e) REGRESSÃO DE SHOWS, corrigida em `d2461add` ("cópia do openapi no servidor e sha256 dos contratos compartilhados com o erro MODULO_INDISPONIVEL"), posterior à execução.
- (g) Frente Contratos (Control Plane), alterado por Shows.
- (h) Reexecutar o arquivo no SHA final. Critério: 283 / 0.

### 6.3 `modulos/atualizacoes/atividade.test.ts`: PRÉ-EXISTENTE

- (a) Instalação/Atualizações.
- (b) 1 falho: `as consultas da vez são as 'bloqueiam' do ajudante, no Core e no fiscal`.
- (c) `deepStrictEqual` entre `CONSULTAS_QUE_BLOQUEIAM` (servidor, `modulos/atualizacoes/atividade.ts`) e as consultas `bloqueiam` do ajudante (`infra/instalador/servidor/ajudante/ajudante.mjs`). Faltam no servidor `tefEmAndamento` (`SELECT count(*) FROM tef_transacao WHERE estado IN (...)`) e `tefComandosPendentes` (`SELECT count(*) FROM tef_comando WHERE estado IN ('PENDENTE','ENTREGUE')`), que já estão no ajudante (linhas 1022-1023).
- (d) Igual na base (0 / 1).
- (e) PRÉ-EXISTENTE.
- (g) Frente Instalação/Atualizações (ADR 045, confiabilidade da atualização), com o TEF como origem das consultas.
- (h) Espelhar as duas consultas TEF em `atividade.ts` (ou retirá-las do ajudante, por decisão da frente). Critério: o teste passa.

### 6.4 `modulos/caixa/venda-caixa.test.ts`: PRÉ-EXISTENTE

- (a) Caixa/Venda.
- (b) 1 falho: `parcelado com juros entra pelo valor cobrado; o estorno preserva o pagamento com o snapshot`.
- (c) `deepStrictEqual` do pagamento após o estorno: o retorno traz o campo `cancelamento_modulo` (`{ cancelados: 1, modulo: 'CARTAO', motivo: 'Devolução', status: 'CANCELADO', total: 1, em: ... }`), que o esperado do teste não tem. O campo é produzido por `modulos/venda/venda.servico.ts`.
- (d) Igual na base; só mudam os instantes do log.
- (e) PRÉ-EXISTENTE.
- (g) Frente Caixa/Venda (com o módulo de cartões, origem do cancelamento).
- (h) Incluir `cancelamento_modulo` no esperado do teste, se o campo é legítimo (ou restringir o que o teste compara). Critério: o teste passa sem afrouxar as demais asserções.

### 6.5 `modulos/fiscal/dominio/snapshot.test.ts`: PRÉ-EXISTENTE

- (a) Fiscal.
- (b) 1 falho: `copia itens, pagamentos e totais da origem, sem classificação fiscal`.
- (c) O snapshot do pagamento traz `cnpj_credenciadora: null` e `codigo_bandeira: null`, que o esperado (`snapshot.test.ts:38`) não lista.
- (d) Igual na base (5 / 1).
- (e) PRÉ-EXISTENTE.
- (g) Frente Fiscal (domínio do snapshot).
- (h) Atualizar o esperado com os dois campos (valores `null` nesse cenário), confirmando antes que o domínio deve mesmo emiti-los. Critério: o teste passa.

### 6.6 `modulos/fiscal/fase8c2.aceite.test.ts`: PRÉ-EXISTENTE (causa a confirmar)

- (a) Fiscal (EFD ICMS/IPI, Fase 8C-2).
- (b) 1 falho: `§15 várias filiais: a EFD é da filial; a outra filial sem a configuração não gera (422)`. Os outros 16 passaram.
- (c) `strictEqual`: `'ERRO' !== 'AUTORIZADO'` em `fase8c2.aceite.test.ts:271`: a emissão pela fila (`emitirPelaFila`) do documento da outra filial devolveu ERRO. O log não traz o motivo do ERRO.
- (d) Igual na base (16 / 1).
- (e) PRÉ-EXISTENTE; a causa do ERRO de emissão fica A CONFIRMAR.
- (g) Frente Fiscal.
- (h) Rodar o arquivo isolado, ler o erro gravado no documento (fixture `prepararOutraFilialEmissao`/`documentoComPerfil`) e corrigir fixture ou emissão. Critério: `AUTORIZADO` e 17 / 0.

### 6.7 `modulos/fiscal/fiscal.arquitetura.test.ts`: PRÉ-EXISTENTE

- (a) Fiscal (fronteira entre Core e fiscal).
- (b) 1 falho: `o Core não importa o módulo fiscal (só o registro das rotas e o catálogo de permissões)`.
- (c) `deepStrictEqual`: cinco arquivos do Core importam o fiscal fora do permitido: `modulos/dashboard/dashboard.servico.ts`, `modulos/impressao/documento/danfe-na-fila.ts`, `modulos/impressao/documento/impressao-pdv.servico.ts`, `modulos/tef/tef-impressao.servico.ts`, `modulos/totem/totem-comprovante.servico.ts`. O esperado é lista vazia.
- (d) Igual na base (40 / 1).
- (e) PRÉ-EXISTENTE. Nenhum desses arquivos é de Shows.
- (g) Frente Fiscal, com Impressão, TEF, Totem e Dashboard como donos dos arquivos.
- (h) Mover cada acesso para `integracoes/` do fiscal, ou registrar a exceção com justificativa (ADR) na lista do teste. Critério: lista vazia.

### 6.8 `modulos/fiscal/persistencia/tributacao-v2.banco.test.ts`: PRÉ-EXISTENTE (causa a confirmar)

- (a) Fiscal (tributação V2, ida e volta das migrações).
- (b) 1 falho: `as .down voltam ao esquema anterior (nomes, colunas e funções da baseline) e a ida de novo dá o mesmo esquema`.
- (c) `strictEqual` de dois dumps do esquema (cerca de 681 mil caracteres cada); o log trunca ambos. O esperado é 848 caracteres maior que o obtido; o último trecho visível está em `fiscal_cancelamento_venda.documento_id`. O objeto divergente não aparece no log.
- (d) Igual na base (28 / 1).
- (e) PRÉ-EXISTENTE; o objeto divergente é A CONFIRMAR.
- (g) Frente Fiscal (migrações da tributação V2 e das tabelas fiscais posteriores).
- (h) Rodar o teste isolado gravando os dois dumps e comparar linha a linha; corrigir a `.down` da migração que não restaura o objeto, ou atualizar a baseline se a mudança for intencional. Critério: o teste passa.

### 6.9 `modulos/impressao/render/legado.snapshot.test.ts`: PRÉ-EXISTENTE

- (a) Impressão (comprovantes legados).
- (b) 1 falho: `cada modelo × exemplo × papel × modo gera o mesmo documento e os mesmos bytes`.
- (c) `2 caso(s) mudaram`: `fechamento-caixa/cega/58` e `fechamento-caixa/cega/80` (conferência cega do caixa, bobinas de 58 e 80 mm). O documento mostra "Dinheiro na gaveta: Valor oculto" e "Demais formas: Valor oculto".
- (d) Igual na base (0 / 1).
- (e) PRÉ-EXISTENTE.
- (g) Frente Impressão (com o fechamento/conferência de caixa).
- (h) Se a mudança do layout de conferência cega foi aprovada, regravar os dois snapshots; se não, reverter a alteração. Critério: o teste passa com diferença explicada.

### 6.10 `modulos/instalacao/instalacao.test.ts`: PRÉ-EXISTENTE

- (a) Instalação/Atualizações.
- (b) 1 falho: `de novo, com código novo: nada duplica e a prévia traz os ids já ligados; a atualização só migra e semeia`.
- (c) `deepStrictEqual`: o resultado traz `sementes: ['impressoras-dos-setores']`; o esperado era só `{ migracoes: 0 }`. A semente é adicionada em `modulos/instalacao/instalacao.servico.ts:159` (frente da confiabilidade da atualização, commit `fe7afdcb`).
- (d) Igual na base (4 / 1).
- (e) PRÉ-EXISTENTE.
- (g) Frente Instalação/Atualizações.
- (h) Incluir `sementes: ['impressoras-dos-setores']` no esperado do teste. Critério: o teste passa.

### 6.11 `modulos/licenca/mapa-recursos.test.ts`: PRÉ-EXISTENTE

- (a) Licenciamento (mapa-recursos).
- (b) 1 falho: `toda montagem de aplicacao.ts é de um módulo do catálogo ou do sistema`.
- (c) `montagem nova sem módulo: inclua no mapa de recursos (e na semente do Control Plane)`. Rotas sem módulo: `/tef`, `/estoque-minimos`, `/estoque/simulador-vencimentos`, `/alertas-estoque-minimo`, `/devolucoes-fornecedor-estoque`, `/devolucoes`. Nenhuma é de Shows: as montagens de Shows estão mapeadas.
- (d) Igual na base (6 / 1).
- (e) PRÉ-EXISTENTE.
- (g) Frente Licenciamento, com os donos de TEF, Estoque (mínimo, vencimentos) e Devoluções.
- (h) Incluir as seis montagens no mapa de recursos e na semente do Control Plane (ou classificá-las como sistema). Critério: lista vazia.

### 6.12 `modulos/manutencao/timers-conhecidos.test.ts`: PRÉ-EXISTENTE

- (a) Manutenção.
- (b) 1 falho: `todo setInterval/setTimeout/assinar do código está na lista, com a mesma quantidade`.
- (c) Temporizadores sem classificação: `modulos/backup/aplicacao/guarda-disco.ts` (1 `setInterval`), `modulos/fluxo-caixa/previsao/previsao.cache.ts` (2 `setTimeout`), `modulos/totem/totem-cobranca.servico.ts` (1 `setTimeout`) e `servidor/servidor.ts` (`setTimeout` tem 3, a lista diz 2).
- (d) Igual na base (3 / 1).
- (e) PRÉ-EXISTENTE. Nenhum arquivo é de Shows.
- (g) Frente Manutenção (a lista), com Backup, Fluxo de Caixa, Totem e servidor como donos dos temporizadores.
- (h) Classificar os quatro itens em `CONHECIDOS` com a classe e a nota de segurança. Critério: o teste passa.

### 6.13 `modulos/fiscal/aplicacao/migracao-legado.test.ts`: AMBIENTE

- (a) Fiscal (migração do SIIT, análise sem gravação).
- (b) 2 falhos (3 passaram):
  1. `o dump de referência do SIIT, com a filial do sistema novo: o relatório esperado e nenhuma linha gravada`
  2. `analisar de novo dá o mesmo relatório`
- (c) `ENOENT: no such file or directory, open '...\apps\restaurant\server\src\db\database\databaseInspiracao\siitdata.sql'`.
- (d) Igual na base (3 / 2).
- (e) AMBIENTE: o arquivo `siitdata.sql` não é versionado (`apps/restaurant/server/.gitignore` linha 16 ignora `databaseInspiracao/`), então não existe em worktree limpo.
- (g) Frente Fiscal (migração do SIIT, hoje pausada).
- (h) Colocar o dump em `src/db/database/databaseInspiracao/siitdata.sql` na máquina de validação, ou tornar o teste condicional (`skip` explícito quando o arquivo falta). Critério: 5 / 0, ou 2 testes ignorados com motivo registrado.

### 6.14 `modulos/relatorio/relatorio.api.test.ts`: AMBIENTE

- (a) Relatórios.
- (b) 1 falho: `os modelos novos rodam pelo mesmo executor` (26 passaram).
- (c) `delivery: {"code":"RATE_LIMITED","retry_after":57,"erro":"Muitas execuções seguidas: espere um pouco"}`, `429 !== 200`, em `relatorio.api.test.ts:806`.
- (d) Igual na base (`retry_after` 54 na base, 57 aqui; só o tempo muda).
- (e) AMBIENTE: o limitador por usuário e por minuto (`RELATORIO_LIMITE_POR_MINUTO`, padrão 30, em `relatorio.rotas.ts:24`) estourou porque o arquivo executa muitas chamadas dentro da mesma janela de 60 s. Depende do tempo de execução.
- (g) Frente Relatórios.
- (h) Definir `RELATORIO_LIMITE_POR_MINUTO` maior no ambiente de teste (por exemplo 200), ou reiniciar o limitador entre os blocos. Critério: 27 / 0 e repetível em duas execuções seguidas.

## 7. Pontos A CONFIRMAR

1. `fase8c2.aceite.test.ts`: motivo do ERRO na emissão do documento da outra filial (6.6). O log não registra a causa.
2. `tributacao-v2.banco.test.ts`: objeto exato do esquema que diverge (6.8). O log trunca os dumps.
3. Os 98 testes cancelados do Fluxo de Caixa (seção 5) não foram exercitados. A causa de ambiente está provada pela asserção, mas o resultado real dos testes só existe depois de rodar com `DB_CONNECTION_LIMIT_TESTE=24`.
4. `shows-eventos.migracao.test.ts` não foi repetido na base; a causa está na migração da rodada 4 e a correção `a0002fdc` ainda precisa de reexecução.

## 8. Declaração

A suíte completa NÃO pode ser declarada aprovada enquanto as falhas externas persistirem: 23 arquivos e 13 testes falhos (10 pré-existentes e 3 de ambiente), mais 98 testes cancelados por pré-requisito de ambiente. Todas falharam igual na base `3b188944`, sem a rodada 4 de Shows.

Shows, licenciamento e contratos alterados por Shows não têm falha remanescente: os 2 arquivos que dependiam de Shows (`shows-eventos.migracao.test.ts` e `contratos-compartilhados.test.ts`) foram corrigidos em `a0002fdc` e `d2461add`. O arquivo de licenciamento que falha (`mapa-recursos.test.ts`) lista só montagens de outros módulos, não as de Shows. A afirmação sobre Shows vale depois da reexecução da seção 9.

## 9. Reexecução no SHA final (26/11/2026)

Reexecução SELETIVA (61 arquivos), não a suíte completa de 609 arquivos: as 25 que falharam na execução anterior, todos os testes de Shows (`modulos/shows/` e as 5 migrações de Shows em `banco/`), os 5 de licenciamento, `migracoes.test.ts` e `venda-item-natureza.migracao.test.ts`. Os outros 548 arquivos passaram na execução anterior e não foram tocados por esta rodada (só testes e dois trechos de Shows foram alterados no servidor).

| Campo | Valor |
|---|---|
| SHA final (código) | `c5973605` (cadeia desta rodada: `93764e25` servidor, `7462d577` toast, `21ec36f6` retaguarda, `c5973605` correção da varredura). Os 60 arquivos abaixo rodaram em `21ec36f6`; `c5973605` só altera `shows.api.test.ts`, reexecutado nele |
| Comando e ambiente | worktree isolado em detached, executor serial `tsx --test --test-concurrency=1` por arquivo, banco `shows_sha5_teste` (prefixo próprio), `DB_CONNECTION_LIMIT_TESTE=24`, `.env` copiado da árvore principal (o primeiro disparo falhou por falta do `.env` no worktree e foi descartado inteiro) |
| Resultado dos 61 arquivos | 1.010 passaram, 14 falharam, 23 cancelados; depois da correção de `shows.api.test.ts` (26/26): 14 arquivos com saída não-zero, todos de outras frentes (13 listados na seção 4 e o `licenca.e2e`) |
| `shows-eventos.migracao.test.ts` | 17 / 0 (corrigido em `a0002fdc`) |
| `contratos-compartilhados.test.ts` | 283 / 0 (corrigido em `d2461add`) |
| Arquivos de Shows (27 em `modulos/shows/` e 5 de migração) | todos verdes; 1 falha NOVA achada na reexecução (`shows.api.test.ts`, ver abaixo), corrigida em `c5973605`, 26/26 |
| Licenciamento | `canonico` 8/0, `exigir-recurso` 12/0, `licenca.test` 16/0, `shows-licenca.api` 17/0, `shows-licenca-matriz.api` 23/0. `mapa-recursos`: mesma falha da base, só as montagens `/tef`, `/estoque-minimos`, `/estoque/simulador-vencimentos`, `/alertas-estoque-minimo`, `/devolucoes-fornecedor-estoque`, `/devolucoes`, `/financeiro/cofre` (nenhuma de Shows). `licenca.e2e`: ver abaixo |
| Os 11 `previsao.*` com `DB_CONNECTION_LIMIT_TESTE=24` | 11 arquivos verdes, 98 testes passaram, 0 cancelados (13+9+8+9+11+5+15+7+11+5+5). Confirma a classificação AMBIENTE |

### Diferenças em relação à classificação anterior

1. **Falha nova de Shows, corrigida:** `shows.api.test.ts` > "nada fora do módulo lê regra de couvert nem as tabelas de shows". A varredura achou `src/testes/shows-historico.semente.ts`, a semente de histórico criada nesta rodada (grava nas tabelas de Shows por definição). Causa: erro meu; a varredura de `shows-cobranca-protecao` já tinha sido tratada movendo a semente para `src/testes/`, mas esta outra varredura não tinha sido reexecutada. Correção em `c5973605`: a varredura ignora apenas `*.semente.ts` (apoio de teste); todo o código de produção continua varrido. 26/26.
2. **`licenca.e2e.test.ts` (23 cancelados): AMBIENTE, de outra frente.** `Cannot find module '@foodsystem/cloud-contracts'` em `apps/cloud/control-plane/src/nuvem/assinador-cp.ts`. O link do workspace `@foodsystem/cloud-contracts` não existe em `node_modules` (o mesmo arquivo falha igual na árvore principal, 0 / 0 / 23). O pacote veio com o merge da Nuvem v3 em `dev` (`aea6b9ae`), depois da execução anterior (que passou). Responsável: frente Nuvem v3 / quem mantém o `node_modules` do monorepo. Resolução: `npm install` na raiz (criar o link do workspace) e rodar o arquivo; critério: 0 cancelados. Sem relação com Shows nem com os contratos alterados.
3. As 12 outras falhas externas (10 pré-existentes e 2 de ambiente) repetiram igual: mesmos arquivos e mesmos números (`atividade` 0/1, `venda-caixa` 9/1, `migracao-legado` 3/2, `snapshot` 5/1, `fase8c2.aceite` 16/1, `fiscal.arquitetura` 40/1, `tributacao-v2.banco` 28/1, `legado.snapshot` 0/1, `instalacao` 4/1, `mapa-recursos` 6/1, `timers-conhecidos` 3/1, `relatorio.api` 26/1). Nenhuma nova.

### Conclusão da seção 9

Não há falha remanescente de Shows, de licenciamento (quanto a Shows) nem dos contratos alterados. Restam 13 arquivos com saída não-zero, todos de outras frentes (12 que falham igual na base `3b188944` e o `licenca.e2e`, de ambiente). **A suíte completa continua sem poder ser declarada aprovada.** A reexecução foi seletiva; a suíte completa de 609 arquivos não foi repetida (cerca de 2,5 h) porque nenhum arquivo fora desta seleção depende do que foi alterado.
