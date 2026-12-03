# Contrato de licenciamento: `shows` e `shows_couvert` (rodada 4, frente W5, 25/11/2026)

Decisão comercial aprovada (encerrada): `shows` é módulo adicional independente (agenda, artistas, gestão e resultados),
sem plano que o inclua, habilitado por empresa/contrato mediante licenciamento específico, funcionando sem cobrança.
`shows_couvert` é capacidade adicional separada, desabilitada, NÃO disponível para contratação nem ativação operacional
enquanto faltar homologação fiscal e jurídica; `observar` nunca autoriza; licença isolada nunca habilita a cobrança.
Nada de plano novo, preço, contrato ou habilitação automática de cliente existente.

## Control Plane (apps/cloud/control-plane)
- Catálogo `modulo`: `shows` (24, ativo, SOMENTE_LEITURA, `/shows`) e `shows_couvert` (25, **ativo = 0**, SOMENTE_LEITURA,
  `/couvert`). Migração `DBsystem/migracoes/control-plane/20271120_modulo_shows_couvert_indisponivel` (+ `.down`): só
  `UPDATE modulo SET ativo = 0` + descrição "INDISPONIVEL"; idempotente; o down reativa e RECUSA (P0001) se houver
  `plano_modulo` ou `entitlement` do módulo. Nenhum plano/entitlement/preço criado ou alterado.
- Mecanismo existente reaproveitado: `modulo.ativo = 0` (o inativo não entra em plano, exceção nem licença). Como esse
  campo é editável pelo painel (`PATCH /admin/v1/modulos/:codigo`), há uma segunda trava no código:
  `src/licenciamento/modulo.indisponivel.ts` (`MODULOS_INDISPONIVEIS = {shows_couvert}`) responde
  `409 MODULO_INDISPONIVEL` (details.modulo, issues[field]) a: exceção (`POST /empresas/:id/excecoes`), plano
  (`POST/PATCH /planos` com o módulo) e `PATCH ativo:true` do módulo; o cálculo da licença
  (`entitlement.calculo.ts`) também o descarta mesmo se a linha for reativada por SQL. Código novo em `erros.ts` e
  `docs/openapi.json` (enum de erros).
- `shows` contratado por empresa = exceção `MAIS` (como os demais adicionais; chega à loja pelo heartbeat). Remover a
  exceção desliga; criar de novo religa.
- Compatibilidade módulo x plano e dependência entre módulos: o CP NÃO tem esses mecanismos (plano_modulo é só uma lista;
  não há coluna de dependência/compatibilidade). Não foi inventado. "Compatível com planos que suportam Backoffice e
  operação de restaurante" fica como regra comercial/operacional (nenhum plano inclui `shows`); a dependência
  `shows_couvert` exige `shows` vale na loja pelo portão estrito (AND dos dois), e `shows` nunca depende de `shows_couvert`.

## Servidor da loja (apps/restaurant/server)
Sem alteração de código de produção. Desenho confirmado por testes (`shows-licenca.api.test.ts`):
- `aplicacao.ts`: `/shows` = `exigirAutenticacao` + `exigirRecurso('shows')`. Licença antes da permissão de usuário.
- Estados: LICENCIADO libera tudo; sem `shows` na licença (NAO_CONTRATADO), licença EXPIRADA, SUSPENSA ou REVOGADA em
  modo aplicar: GET/HEAD/OPTIONS passam, escrita = `403 RECURSO_NAO_LICENCIADO` (SOMENTE_LEITURA). Rotas livres
  (continuidade): `POST /shows/:id/suspender|retomar|encerrar`.
- Modo observar só registra `licenca.negaria`. **Loja sem nenhuma licença (AUSENTE) nunca bloqueia** (desenho global do
  servelocal: "AUSENTE nunca bloqueia"); portanto o módulo só é "escondido/negado" depois que a loja tem licença. Isso é
  decisão global de licenciamento, não alterada aqui.
- Isolamento: a licença só entra se a assinatura, a empresa (`companyId`) e a instalação conferem; documento de outra
  empresa/instalação ou chave desconhecida é recusado e a vigente não muda. Escopo de filial segue (404).
- Ativar/desativar licença ou a flag da filial (`shows_filial.habilitado`) não apaga dados: contagens de `show_evento`,
  `show_auditoria`, `show_artista` e o detalhe do show são idênticos desligado e religado.
- `shows_couvert` sozinho nunca libera `/shows`; `/shows` funciona com `shows` e sem `shows_couvert`.
- Visibilidade na retaguarda: `dados/navegacao.ts::modulosDoCaminho('/shows...') = ['shows']` (teste
  `navegacao-shows-licenca.test.ts`); o menu só esconde quando o servidor aplica a licença e há licença (LicencaContext).
- Portão estrito (`shows-cobranca-portao.ts`, `shows-cobranca-prontidao.ts`): tabela de verdade exaustiva
  (`shows-cobranca-portao.combinatorio.test.ts`: (10x10x4+2)x256 = 102.912 combinações; só 1 permite) e leitor real com
  licença completa, sem licença e com exceção na leitura (fail-closed). `cobranca_prontidao` continua false;
  `PUT cobranca_habilitada=true` continua 409 `COBRANCA_BLOQUEADA_FASE2`. Nada ligado.

## Ativação futura de `shows_couvert` (NÃO feita)
1. Homologação fiscal + aprovação jurídica registradas; armazenar as duas aprovações como dado (hoje constantes false).
2. Tirar `shows_couvert` de `MODULOS_INDISPONIVEIS` e nova migração CP `ativo = 1` (e tirar `SEM_MONTAGEM_AINDA` em
   `mapa-recursos.test.ts` ao montar a rota).
3. Montar rota real `/couvert` com `exigirRecurso('shows_couvert')` (prefixo já reservado em `mapa-recursos.ts`).
4. Tornar `cobranca_habilitada` ligável e ligar `prontidaoCobrancaCouvert` ao `abrirVendaEm`/PDV (fora do escopo).
5. Contratação por exceção `MAIS` em empresa que já tem `shows`; licenças existentes não são reemitidas sozinhas.

## Decisões abertas (outro responsável)
- `POST /shows/:id/prorrogar` NÃO é rota livre: com a licença vencida/sem `shows`, um show em curso pode ser
  suspenso/retomado/encerrado, mas não prorrogado (testado como estado atual). Incluir em `livres` é decisão do produto
  (W1 é dono da prorrogação); mudaria `mapa-recursos.ts`.
- Loja sem licença (AUSENTE) acessa `/shows` sem restrição: veredito e risco residual na seção "Veredito AUSENTE" abaixo
  (política global; decisão futura de produto, nada alterado).
- `mapa-recursos.test.ts` 6/7 pré-existente (causa fora de `/shows` e de `shows_couvert`) não foi tocado.

## Testes (bancos próprios: servidor `shows_w5_teste`, CP `shows_w5_cp_teste`)
CP: `src/licenciamento/shows-modulos.api.test.ts`, `src/testes/shows-couvert-indisponivel.migracao.test.ts`,
`licenca.api.test.ts` (ajuste: `ativo` do shows_couvert). Servidor: `shows-licenca.api.test.ts`,
`shows-cobranca-portao.combinatorio.test.ts`. Retaguarda: `src/dados/navegacao-shows-licenca.test.ts`.

## Matriz de política testada (rodada final, 26/11/2026)
Teste: `shows-licenca-matriz.api.test.ts` (API real, 23 cenários; DB_NAME_TESTE=shows_wa_teste). `/shows` = SOMENTE_LEITURA;
a licença é conferida ANTES da permissão de usuário na escrita; leitura e exportação passam sempre e então caem na permissão.

| Estado da licença (shows) | Modo aplicar: GET/CSV | Modo aplicar: escrita (criar, editar, prorrogar, série) | Modo observar |
|---|---|---|---|
| AUSENTE (sem documento válido) | 200 | liberada (política global) | igual |
| VALIDA / AVISO / GRACE com `shows` | 200 | liberada | igual |
| NAO_CONTRATADO (licença sem `shows`) | 200 | 403 RECURSO_NAO_LICENCIADO / NAO_CONTRATADO | liberada (só registra `licenca.negaria`) |
| RECURSO_EXPIRADO (prazo próprio do `shows`) | 200 | 403 / RECURSO_EXPIRADO | liberada |
| EXPIRADA | 200 | 403 / LICENCA_EXPIRADA | liberada |
| SUSPENSA | 200 | 403 / LICENCA_SUSPENSA | liberada |
| REVOGADA | 200 | 403 / LICENCA_REVOGADA | liberada |

- Rotas livres em todos os estados (continuidade): suspender, retomar, encerrar. Prorrogar NÃO é livre: show SUSPENSO ou em
  curso com licença negada recebe 403 (D03). Nenhuma combinação cria linha COUVERT.
- Consultas históricas e exportação CSV após o vencimento: POLÍTICA EXPLÍCITA = continuam disponíveis (somente leitura), ainda
  sujeitas a `shows.resultados.visualizar`; é o `aoExpirar = SOMENTE_LEITURA` do catálogo. Mudar para bloquear leitura exige
  alterar `mapa-recursos.ts` (decisão de produto, não feita).
- Permissões (licença plena): sem permissão alguma, tudo 403 SEM_PERMISSAO; só `shows.visualizar` lê agenda/detalhe e nada
  mais; só `shows.resultados.visualizar` lê resultados e exporta CSV (NÃO existe permissão de exportação separada: exportar e
  ver resultados são a mesma); sem `shows.prorrogar` a prorrogação é 403 mesmo com gerenciar/operar; sem `shows.gerenciar`
  criar/editar/série são 403 e prorrogar (permissão própria) segue. Usuário de outra filial ou de outra empresa: 404 no show
  alheio (detalhe, editar, prorrogar, suspender, resultados), que também não aparece na agenda nem no CSV.
- Prorrogação (D01), conferida: teto 12 h, motivo obrigatório (400 VALIDACAO; o módulo usa 400 para validação), conflito de
  agenda por área/filial com 409 CONFLITO_AGENDA (mensagem agora nomeia o show conflitante; `details.conflitos` traz título,
  data, horário e áreas), auditoria `PRORROGADO` com situacao_antes/depois (horário anterior e novo), nada automático.

## Veredito AUSENTE (investigado em 26/11/2026)
1. AUSENTE = `licenca_vigente` vazia, OU documento sem chave confiável, OU assinado para outra empresa/instalação, OU loja
   sem vínculo com o painel (nunca ativada ou instalação nova ainda sem heartbeat) (`licenca.servico.ts::carregar/calcularEstado`).
2. É a política GLOBAL do servelocal: `calcularRecurso` devolve `SEM_LICENCA` (liberado) para QUALQUER módulo e `negaria()`
   nunca nega nesse motivo; o teste `exigir-recurso.test.ts` fixa isso. Não é liberação específica de `shows`.
3. NAO_CONTRATADO, EXPIRADA, SUSPENSA, REVOGADA (e RECURSO_EXPIRADO) negam escrita só em modo aplicar; em observar só
   registram `licenca.negaria` (tabela acima, testado).
4. Nenhum código foi alterado (nenhum atributo por módulo criado): mexer em AUSENTE para `shows` mudaria a semântica
   global ou criaria exceção no contrato comum.
5. RISCO RESIDUAL / DECISÃO FUTURA DE PRODUTO: uma loja sem licença válida (nunca ativada, instalação sem chave) usa `shows`
   sem contratá-lo; se o módulo adicional precisar ser exclusivo de quem tem licença, decidir (a) política global nova ou
   (b) atributo opcional `exigeLicenca` em `mapa-recursos.ts` só para `shows`/`shows_couvert`. A cobrança NÃO é afetada: o
   portão estrito trata AUSENTE como não autorizado (fail-closed).
