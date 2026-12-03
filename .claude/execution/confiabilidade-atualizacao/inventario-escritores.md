# Inventário de escritores x fence (S1, 15/11/2026)

Caminhos relativos a `apps/restaurant/server/src/`. "Fence" = `modulos/manutencao/fence.ts` (`fenceAtivo`, `exigirSemFence`, `sinalDoFence`). Duas camadas: (1) a **parada do segundo plano** (`servidor/segundo-plano.nucleo.ts`) cancela relógios e drena; (2) cada escritor confere o fence por conta própria, para cobrir a janela entre ligar o fence e a parada terminar, e o caso do fence ligado sem parada.

## Escritores em segundo plano
| Escritor | Local | Camada 1 (parada) | Camada 2 (guarda própria) |
|---|---|---|---|
| Fila fiscal: varredura, vagas, registro do worker | `modulos/fiscal/aplicacao/fila/varredura-fiscal.ts` | `pararFilaFiscal` | `fenceAtivo()` na varredura (:72), em cada vaga (:121) e no registro do worker (:142) |
| Rotinas (entregas, agendados, totens, mesa, cartões, boletos, crediários, mídia, acessos negados, IBGE) | `rotinas/agendador.ts` | `pararRotinas` | `fenceAtivo()` em `repetir` e `depoisDe` (:50, :62) |
| Etiquetas (lote) e relatórios (fila) | `modulos/etiqueta/lote/processador.ts`, `modulos/relatorio/relatorio-fila.ts` | via rotinas | guardas em :314/:354 e :24/:93 |
| Impressão: varredura, executor, drivers, aviso ao entregador | `modulos/impressao/varredura.ts`, `executor/executor-servidor.ts`, `drivers/drivers.servico.ts`, `modulos/entrega/avisos/entregador-aviso.servico.ts` | `pararImpressao`, `pararExecutor` | guardas próprias |
| Agente de impressão (`registrarContato`/`reivindicar`) | `modulos/impressao/agente/agente.servico.ts` | n/a (rota) | `fenceAtivo()` + sinal de aborto na busca longa: responde `{ jobs: [] }` |
| Sync Site Instance | `modulos/site-instancia/sync/trabalhador.ts` | `pararTrabalhadorSyncEsperando` | guarda :50 |
| Delivery Platform (outbox/feed) | `modulos/delivery-platform/eventos.servico.ts` | `pararDeliveryPlatform` | guarda :384 |
| Heartbeat do painel | `modulos/control-plane/heartbeat.ts` | `pararControlPlane` | guarda :265 (só deixa terminar a volta em andamento) |
| Caixa de correio do atualizador | `modulos/atualizacoes/atualizacoes.servico.ts` | `pararAtualizacoes` | guarda :152 |
| Suporte remoto (expira concessões) | `modulos/suporte-remoto/rotina.ts` | `pararSuporteRemoto` | guarda :22 |
| Backup físico/WAL (ligar, ciclo) | `modulos/backup/aplicacao/gerenciador-backup.ts` (+ `backup/index.ts` passa `pausado: fenceAtivo`) | `pararBackup` | `pausado()` em `ligar` e no ciclo |
| TEF: fila/emissor, relay remoto, vigia de abandono | `modulos/tef/tef-fila.ts`, `tef-remoto-relay.ts`, `tef-transacao.servico.ts` | n/a | guardas + sinal de aborto em `reservar` |
| Webhook de cartão (processamento assíncrono) | `modulos/cartao/cartao.controlador.ts:274` | n/a | `!fenceAtivo()` antes do `setImmediate` |
| Túnel | `tunel/*` | `pararTunel` | repassa pedidos à API local, onde a barreira devolve 503 |

## Escritores em requisição / identidade / tempo real
| Escritor | Tratamento |
|---|---|
| API inteira | `barreiraDoFence` (aplicacao.ts): 503 `ATUALIZACAO_EM_CURSO`, exceto `/saude` (e `/saude/verificacao`), `/descoberta`, `/instalador/v1/descoberta`, preflight |
| Geração da identidade do servidor (`terminais/identidade.ts`) | `exigirSemFence()` antes de gravar. A descoberta do Setup passa pela barreira e é a primeira a pedir a identidade; numa loja instalada a linha já existe |
| SSE (`tempo-real`, `mesa-cliente`) | recusam abrir sob fence (`exigirSemFence`) e fecham ao ligar (sinal de aborto) |
| Boot sob fence | `servidor/subida.ts`: não migra, não semeia, não sobe segundo plano; reconfere o fence entre as fases |
| Sementes/migrações da atualização | saíram do boot para a CLI `atualizar` (`instalacao.servico.ts`: migrações, permissões, impressoras dos setores, conteúdo tributário registrado em `servidor/sementes-da-atualizacao.ts`) |
| Marca de continuidade (L2) | `modulos/manutencao/continuidade.ts`, gravada a cada boot e mudança de fence |
| `/saude` | traz `fence{...}`, `segundoPlano{rodando,falhas}`, `capacidades` (inclui `boot-quieto`, `verificacao`) |
| `/saude/verificacao` | só loopback, transação `READ ONLY` (PostgreSQL recusa escrita, 25006), `detalhe` sem caminho/segredo |

## Cobertura por teste (com o fence ligado: não grava e não reivindica)
Os testes de `escritores-fence*.test.ts` não usam banco: os pools do Core e do fiscal viram espiões (`src/testes/espiao-bancos.ts`) que contam toda consulta e toda conexão pedida. Com o fence tem de dar ZERO; o controle sem fence prova que o espião enxerga o escritor. Rodar com `DB_PORT=1` basta.

Os testes foram divididos pelo grafo de importações (conferido com `git ls-files`): `escritores-fence.test.ts` só importa o que já está no HEAD; `escritores-fence-pendentes.test.ts` depende de módulos ainda não commitados (TEF, relatórios, mesa-cliente, promoção, Device Hub, entrada fiscal) e só pode ser commitado junto com eles. `src/testes/espiao-bancos.ts` vai com o primeiro.

| Escritor | Onde está o teste |
|---|---|
| Avisos push aos entregadores | `modulos/manutencao/escritores-fence.test.ts` |
| Delivery Platform (outbox e feed) | `modulos/manutencao/escritores-fence.test.ts` |
| Identidade do servidor (nenhum INSERT) | `modulos/manutencao/escritores-fence.test.ts` |
| Acessos negados (retém, não grava; grava ao liberar) | `modulos/autenticacao/acesso-negado.fence.test.ts` (grafo no HEAD) |
| Backup físico (não liga nem roda o ciclo; liga ao liberar) | `modulos/backup/aplicacao/gerenciador-backup.test.ts` (grafo no HEAD) |
| Fence, continuidade, boot quieto, verificação, núcleo do segundo plano | `fence.test.ts`, `continuidade.test.ts`, `subida.test.ts`, `verificacao.test.ts`, `segundo-plano.nucleo.test.ts` |
| Varredura da fila de impressão | `modulos/manutencao/escritores-fence-pendentes.test.ts` |
| Agente de impressão (`buscarTrabalhos`) | `escritores-fence-pendentes.test.ts` |
| Agente TEF: `proximoComando` e `esperarComando` | `escritores-fence-pendentes.test.ts` |
| Trabalhador do sync do site | `escritores-fence-pendentes.test.ts` |
| Heartbeat do painel | `escritores-fence-pendentes.test.ts` |
| Rotinas do agendador (2 dias de relógio simulado) | `escritores-fence-pendentes.test.ts` |
| Suporte remoto, drivers (demandas e alertas), etiquetas (lotes e limpeza), executor de impressão, fila de relatórios, varredura da fila fiscal | `escritores-fence-pendentes.test.ts` |
| Relay TEF (vigia do abandono) | `modulos/tef/tef.remoto-relay.test.ts` (PostgreSQL; depende do TEF fora do HEAD) |

### Sem teste automático (e por quê)
- **Vagas e registro do worker da fila fiscal** (`varredura-fiscal.ts` :121 e :142): laço interno não exportado, entrelaçado a temporizadores de módulo; só a `varrerFila` está testada. Guarda conferida por leitura.
- **Caixa de correio do atualizador** (`atualizacoes.servico.ts` `rodada`): sem `PASTA_ATUALIZADOR` o guarda nunca é alcançado, e montar a caixa exige o atualizador; guarda conferida por leitura.
- **SSE** (`tempo-real`, `mesa-cliente`): `exigirSemFence` depois da checagem de acesso à filial/sessão; precisa de usuário autenticado com banco real. Não há teste de API; conferido por leitura.
- **Aborto do long-poll do agente de impressão ao ligar o fence**: precisa da reivindicação real (banco); o do TEF (`esperarComando`) está testado.
- **Webhook de cartão** (`cartao.controlador.ts:274`): `setImmediate` dentro do controlador, sem teste.
- **Receptor de WAL e agendador do backup** (fora do `ligar`/ciclo do gerenciador): o gerenciador não liga sob fence, então eles nem sobem; não testado isoladamente.
- **Parada do segundo plano**: testada no núcleo (`segundo-plano.nucleo.test.ts`) com partes falsas, não com as partes reais.

## Lacunas explícitas (nenhuma garantia além do que está acima)
1. **Escrita em voo no instante de ligar o fence.** Requisição já aceita, vaga fiscal com documento em transmissão, ciclo de rotina em execução e `batimento` da fila fiscal (`fila-fiscal.servico.ts:182`) terminam o que começaram; a garantia de quietude vem da parada graciosa (drena) + evidência no banco (0 sessões do servidor ativas) que o Setup/ajudante (A1/N1/M1) deve conferir. S1 não substitui essa evidência.
2. **Acessos negados (resolvido):** `acesso-negado.servico.ts` não grava com o fence ligado. O que está na fila fica retido em memória, com o limite de sempre (1000 combinações / 20 000 eventos; acima disso descarta e conta, como já fazia); a retomada confere o fence a cada segundo e grava quando ele sai. Se o processo cair com o fence ligado, a fila retida se perde (como em qualquer queda). Teste: `acesso-negado.fence.test.ts`.
3. **Cobertura por teste** agora existe para quase todos os guardas (seção acima); o que ficou sem teste está listado ali com o motivo.
4. **Fence não é barreira de banco.** Qualquer processo com o `DB_USER` (ajudante, `psql`, outro serviço) escreve; o plano deixou o fence no banco (`CONNECT`) de fora de propósito.
5. **Outros serviços** (control plane na nuvem, device-hub, apps nativos) não foram inspecionados; só o servidor da loja.
6. **Instalações sem as capacidades** (`fence`, `boot-quieto`, `verificacao`) seguem o fluxo antigo; o Setup/M1 deve recusar `observar`/`exigir` sem elas (decisão do M1, fora desta etapa).
7. Se o **M1 não tiver garantia de que todos os escritores respeitam o fence**, a restauração automática de dados não deve ser habilitada (condição do usuário); esta lista é a evidência de partida, não uma prova.
