# Relatório final: estabilização e encerramento do módulo Shows e Eventos (26/11/2026)

Escrito para o dono do produto. Rodada de ENCERRAMENTO (sem funcionalidade nova). Nada de push, merge, deploy, migração em produção, reprocessamento histórico nem ativação de cobrança foi feito. Todos os commits são locais, em `dev`.

## Classificação final

| | Situação | Estado |
|---|---|---|
| A | Gestão de Shows (agenda, artistas, áreas, ciclo de vida, custos, resultados, recorrência, planejamento, prorrogação) | **PRONTA PARA HOMOLOGAÇÃO** |
| B | Cobrança de couvert (Fase 2) | **PREPARADA E BLOQUEADA** |
| C | Integração geral (suíte completa do servidor) | **PENDÊNCIAS ENCAMINHADAS** (a suíte não pode ser declarada aprovada: há falhas de outras frentes) |
| D | Comercial | **DEFINIDO** (`shows` licença própria e separada; `shows_couvert` indisponível; nenhum plano inclui) |
| E | Produção | **NÃO AUTORIZADA** |

## 1. Funcionalidades finalizadas

Fase 1 (agenda, artistas, áreas, ciclo AGENDADO → EM_EXECUÇÃO ↔ SUSPENSO → ENCERRADO/CANCELADO, custos, auditoria), Fase 3 (Resultados com janelas A e B, conciliação, consumo por item, margem realizada/estimada/incompleta, CSV, vínculo de custo a título existente) e Fase 4 (recorrência semanal/quinzenal/mensal, planejamento e simulação, prorrogação do término). Contratos em `contrato*.md` desta pasta.

## 2. Pendências próprias corrigidas nesta rodada

| Pendência | Correção | Commit |
|---|---|---|
| Toast cobria o diálogo no celular (390) | Com Dialog/Drawer aberto o toast sobe ao topo (`--sobre-camada`); medido em 390, 390 toque, 768 e 1280; sem camada, fica embaixo | `7462d577` |
| Divergência cliente × servidor na recorrência mensal (4ª que é a última) | Servidor passa a tratar como "última" (D02); testes novos | `93764e25` |
| Mensagem do 409 de conflito na prorrogação não nomeava o show | Passa a nomear | `93764e25` |
| Foco escapava do diálogo "Repetir este show" depois de "Ver prévia" | Efeito devolve o foco ao diálogo na troca de etapa (achado no navegador) | `21ec36f6` |
| Tabela da Conciliação cortada e página alargada entre 768 e 1199 px | `overflow-x: auto` dentro do cartão (achado no navegador) | `21ec36f6` |
| Contorno de foco de Shows em 2,87:1 | `--primary-action` (4,66 a 5,18:1) | `21ec36f6` |
| Rótulos do planejamento (orçamento temporário, previsto/realizado, simulado/apurado, estoque estimado) | Ajustados (D05/D06) | `21ec36f6` |
| Matriz de licença e permissões; planejamento e resultados com histórico maior | 4 arquivos de teste novos: 23, 24, 24 e 19 testes | `93764e25` |
| Varredura de `shows.api.test.ts` pegava a semente de teste (achado na reexecução) | Ignora só `*.semente.ts` | `c5973605` |

## 3. Decisões de produto aplicadas (D01 a D09)

D01 prorrogação máx. 12 h, só `shows.prorrogar`, motivo obrigatório, auditoria anterior/novo, conflito de agenda impede e informa, nunca automática, não autoriza couvert. D02 mensal = posição do dia da semana, "última" preservada, teto 52, regra exibida no assistente. D03 suspender ≠ cancelar; suspensão fora da janela B. D04 licenciamento: `shows` independente, `shows_couvert` indisponível (`ativo=0`, `MODULO_INDISPONIVEL`). D05 simulação não grava e a tela diz isso. D06 estoque só estimativa ("saldo atual não consultado"). D07 e D08 documentados como evolução futura (visão por período, estender série, vários dias, publicar em lote, janela de montagem). D09 custos realizados vêm de títulos financeiros existentes; nenhum título é criado. Texto completo no doc 14 (bloco "Decisões DEFINITIVAS", 26/11/2026).

## 4. Hashes finais

Rodada 5 (esta): `93764e25` (servidor), `7462d577` (toast), `21ec36f6` (retaguarda), `c5973605` (varredura). Mais o commit de documentação desta rodada (hash no `checkpoint.md`).
Rodada 4 e fechamentos: `a5cca840` (CP), `cd4ea72a` (servidor), `c1ee5896` (contraste/Esc), `90f5895a` (retaguarda), `b4e74067` (docs), `a0002fdc` (teste da migração), `d2461add` (contratos/sha256), `56f19465` (evidências). Nenhum push.

## 5. Testes no SHA final (`c5973605`; worktree isolado em detached)

| Verificação | Resultado |
|---|---|
| Typecheck da retaguarda | 0 erros (em `21ec36f6`; a retaguarda é idêntica em `c5973605`) |
| `npm test` da retaguarda | 1.219 / 1.219 |
| Build da retaguarda (`vite build --mode dev-local`) | ok; o bundle não contém `siittools` (não aponta para produção) |
| Typecheck do servidor | 0 erros em `c5973605` |
| Servidor, 61 arquivos selecionados (25 falhas anteriores + todos de Shows + licenciamento + migrações) | 1.010 passaram, 14 falharam e 23 cancelados, todos externos a Shows, exceto 1 falha nova de Shows corrigida em `c5973605` (`shows.api` 26/26); detalhe na seção 9 de `encaminhamentos-falhas-suite.md` |
| Control Plane | não alterado nesta rodada; 643 / 643 na rodada 4 (`a5cca840`) |

Limite honesto: a reexecução do servidor foi seletiva, não a suíte completa de 609 arquivos.

## 6. Evidências de navegador (API real em banco isolado, Vite `--mode dev-local`, Chrome em 1280, 768, 390 e 390 com toque emulado)

Nenhuma requisição saiu para fora de 127.0.0.1. Toast (a), mensal D02 (b), planejamento (c), prorrogação com conflito e sem permissão (d): passaram nos 4 tamanhos. Teclado completo para criar série, Esc em camadas, X/Esc/Voltar/clique fora, confirmar e cancelar ações, erros 500/422/409/403 e carregamento: passaram. Permissões (leitor, analista, sem `shows.prorrogar`) e isolamento entre empresas/filiais (404): passaram. Contraste AA de texto: 0 falhas em 10 telas. Rodada funcional: gestão 26/26, recorrência 30/30, planejamento 24/15/15, resultados 71/72 (a falha é erro do oráculo do script, não do sistema), CSV 23/23 e baixado pela tela, conciliação e permissões 36/36; no fim, 0 linhas COUVERT e `cobranca_habilitada = 0`. Defeitos achados: 2 de Shows (corrigidos, seção 2) e 1 global (seção 11). Capturas e logs no scratchpad da sessão (288 PNG). **Emulação de toque não é aparelho real.**

## 7. Resultado da suíte completa do servidor

Última execução completa (anterior a esta rodada, `11fa14a3`): 609 arquivos, 6.594 passaram, 17 falharam (14 arquivos), 98 cancelados (11 arquivos), 1 ignorado. **A suíte completa NÃO é declarada aprovada.**

## 8. Falhas externas e encaminhamentos

Todos os 13 arquivos restantes têm ficha com teste, erro, evidência na base `3b188944`, SHA, responsável e condição de resolução em `encaminhamentos-falhas-suite.md`: 12 falham igual na base (10 pré-existentes de Fiscal, Caixa, Impressão, Instalação, Manutenção, Licenciamento/mapa e 2 de ambiente) e `licenca.e2e` (ambiente: o link do workspace `@foodsystem/cloud-contracts` não está no `node_modules`, veio com a Nuvem v3; falha igual na árvore principal). Os 11 `previsao.*` do Fluxo de Caixa passam (98 testes) com `DB_CONNECTION_LIMIT_TESTE=24`. Nenhuma frente alheia foi alterada para deixar a suíte verde.

## 9. Situação comercial

`shows` é adicional independente, fora de todos os planos, com licença específica. `shows_couvert` existe só no catálogo, `ativo=0`, indisponível. Sem inclusão automática em planos. Com licença ausente, o servidor local não bloqueia (política global de módulos opcionais; ver risco 1); licença vencida vira somente leitura para operações de gestão; sem a feature, escrita dá 403 `RECURSO_NAO_LICENCIADO` e leitura continua 200.

## 10. Bloqueios da cobrança

Parecer do contador e validação jurídica (docs 19, 20, 21) não existem; ausência de parecer não é autorização. `PUT /shows/configuracao` com `cobranca_habilitada=true` responde 409 `COBRANCA_BLOQUEADA_FASE2`; o portão estrito nega por padrão (`observar` não autoriza); nada cria linha COUVERT (0 após ciclo completo no navegador e nos testes); `abrirVendaEm` não foi tocado; nenhuma classificação fiscal foi inventada. Pendências C1 a C11 em `relatorio-rodada4.md`.

## 11. Riscos residuais

1. **Licença AUSENTE não bloqueia `shows`** (política global do servidor local para módulos opcionais). Não é liberação indevida específica de Shows; mudar exige decisão de produto (política global nova ou atributo `exigeLicenca` só para `shows`). Documentado em `contrato-licenciamento.md`.
2. **Contraste global:** o contorno de foco global (`globais.css:61`, `--primary` = `#ff5a00`) dá 2,82 a 2,94:1 em cerca de 30 controles por tela (Botao, Abas, paginação, busca, menu). Dívida de design system, registrada em `divida-acessibilidade-contraste.md` (contagem real: 698 usos de `var(--primary)`, não 450). Sugestão: `--primary-action` em `globais.css:61` e `Abas.css:30`. Não alterei fora de Shows.
3. Em 768 e 1280 o toast embaixo à direita cobre por cerca de 3 s os botões do rodapé do drawer; em 390 o toast no topo pode cobrir o X do diálogo por cerca de 3,2 s.
4. Clique ou toque fora do diálogo "Repetir este show" com campo alterado fecha sem confirmar (comportamento do Dialog compartilhado). Depois de criar a série o foco cai no `body` (o botão gatilho some).
5. Testes de toque são emulados; o drawer em 390 é tela cheia (toque fora não testado); teste do toast fora de Shows só sem camada; 403 de licença na tela foi simulado (a licença real é coberta pela matriz de API e por `p-lic`).
6. Motivo vazio da prorrogação responde 400 (padrão do módulo); exportação usa `shows.resultados.visualizar` (sem permissão própria); `origem_margem` não vem nos cenários e há um caso previsto 0 × realizado > 0 sem alerta (menores).
7. O ZIP `docs/plano-tecnico-modulo-shows-eventos.zip` não foi incorporado (propriedade não verificada). A árvore de trabalho tem mudanças de outras sessões (docs apagados, TEF nativo) que não foram tocadas.
8. Migrações: nenhuma migração nova nesta rodada; dev já tinha 20270130/32 e CP 20271120. Produção: não aplicada.

## 12. Declaração

**A Gestão de Shows e Eventos (Fases 1, 3 e 4: gestão, resultados, recorrência, planejamento e prorrogação) está PRONTA PARA HOMOLOGAÇÃO**, com os riscos da seção 11. A cobrança de couvert está preparada e bloqueada. A integração geral tem pendências encaminhadas a outras frentes, e a produção não está autorizada.
