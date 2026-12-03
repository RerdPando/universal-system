# Relatório — Retificação do Structured Command Workspace no Backoffice (especificação corrigida v2.0)

Data: 26/11/2026. Branch `dev`, **commits locais, sem push**. Referência mandatória: `docs/SCW-BACKOFFICE-ESPECIFICACAO-CORRIGIDA/` (imagem oficial + 00–07). A spec anterior foi marcada `SUPERADO-NAO-UTILIZAR.md`, sem apagar.

**Estado: retificação técnica concluída e validada; não homologada com usuário real.** Ajuste posterior (27/11, pedido do usuário): a sidebar passou a ocupar toda a lateral, na mesma superfície grafite da moldura, com o workspace encaixado nela e os 4 cantos arredondados mantidos (desktop >= 901 px; o drawer móvel não mudou). Em seguida, o workspace passou a ter a altura da tela e a rolagem fica dentro dele (o documento não rola mais em >= 901 px; `position: relative` evita que absolutos como `.sr-only` estiquem o documento; voltas ao topo dos assistentes e do formulário de produto usam `utilidades/rolagem.ts`). O Backoffice saiu do "verde como ação + cards planos". Agora tem moldura grafite, pílula ativa cinza elevada, superfícies com material perceptível, tiles táteis, campos recuados, botões neutros e verde só semântico. Funções, permissões, regras e contratos foram preservados.

## Decisões do usuário nesta rodada
1. **Hero escuro sem foto:** nome da filial da sessão, uma frase fixa e CTA claro para Relatórios, só com permissão e licença.
2. **Primário no workspace:** grafite preenchido.
3. **Atalhos em tile:** até 6 destinos reais, filtrados como a sidebar.
4. **Commits:** checkpoint da rodada 1, depois um commit por fase.

## Commits (só `apps/restaurant/backoffice/**`)
| Hash | Conteúdo |
|---|---|
| `21043800` | Checkpoint da rodada 1 (direção visual superada), 100 arquivos |
| `d988724f` | F1: tokens neutros/materiais, globais, tipo `Botao 'claro'` |
| `c11297fa` | F2: shell (moldura, sidebar, topbar, PageHeader) + componentes base |
| `9d417036` | F3: Visão geral (KPI, hero, módulos, Atenção, Atalhos) + piloto Produtos + `TileAcao`/`BotaoSeta` |
| `5ac51b8d` | F4: famílias de telas (foco, links, gradientes laranja, materiais, gráficos, tokens locais) |
| `b3c3a076` | Correções da 1ª revisão visual (responsividade <1280, rodapé sticky, stepper, desabilitado, erro × vazio, Precificação, Boletos, Cheques, Lançamentos, Estoque, Fiscal 403, Relatórios, login…) |
| `efad7694` | Correções da 2ª revisão + polimento (KPIs, Precificação cabendo em 1440, legenda/segmento de Boletos, Máquinas, Estoque atual, checkbox) + LEIAME |
| `b899c114` | Alinhamento final dos KPIs (Fiscal, Lançamentos) e grade de Relatórios |

Retificação v2 sobre o checkpoint: **133 arquivos, +2313/−813**. Nenhum arquivo fora do backoffice. O PDV (alterado por outra sessão) e os demais caminhos de outras frentes ficaram intocados. O diff foi conferido sem ruído de EOL: `alinhar-eol.cjs` e o novo `eol-misto.cjs` cuidam dos arquivos com LF/CRLF misturados.

## Mapa de tokens e migração dos consumidores (fonte única: `estilos/tokens.css`)
| Token (nome preservado) | Antes (rodada 1) | Agora | Consumidores e efeito |
|---|---|---|---|
| `--primary`, `--primary-action(-hover/-pressed)` | verde #2D7039 | grafite #343232 / #252424 / #1C1B1B | 700 usos de `--primary` (276 color, 163 border, 91 outline, 84 background). Seleção, aba, progresso e indicador viram grafite (coerente com o segmento escuro da imagem). Foco de página migrado para `--focus-ring`. Links de texto ganharam sublinhado. "Positivo" foi para `--success*`. |
| `--primary-light`, `--primary-text` | verde-claro / verde | cinza #ECEAE8 / grafite | fundo de seleção suave neutro |
| **novos** `--action-light(-hover/-text)` | — | #F7F6F5 | CTA claro sobre hero e sidebar (`Botao variante="claro"`) |
| `--shell`, `--sidebar-bg(-deep)`, `--sidebar-active-bg/-shadow` | #1F1E1D, #252423, rgba 14% | #202020, #292727/#1C1B1B, gradiente #6F6C6A→#585554 + sombra tátil | moldura, painel e pílula ativa elevada |
| `--background` | #F5F4F2 | #EEEDEB | workspace (um tom abaixo da base do card) |
| **novos** `--surface-raised/-tactile(-hover)/-hero/-inset`, `--border-highlight` | — | gradientes e #F6F5F4 | card elevado, tile/botão claro, hero, campo recuado |
| `--shadow-card` | 2 camadas leves | borda de luz + contato (2) + ambiente | todos os cards existentes ganharam relevo sem mexer nos CSS de página |
| **novos** `--shadow-tactile(-hover/-pressed)`, `--shadow-tactile-dark(-pressed)` | — | — | botões, tiles, ícones em base elevada |
| `--radius-md/lg/xl/2xl`, **novos** `--radius-workspace`, `--frame-gap` | 12/16/20/24 | 14/18/22/26, 28, 14 px | controles, tiles, painéis, sidebar, workspace |
| semânticas | v1 | v2 (sucesso #23653A/#E0EEDD, atenção #85531E/#FFF0E0, erro #9A3332/#FBE5E4) | chips e alertas |
| `--focus-ring`/`--focus-halo` | verde | azul #2D658C; `--focus-ring-on-dark` claro | foco em fundo claro e escuro |

Os tokens de gradiente só valem em `background`. Um uso como cor invalidou as sombras de rolagem da Precificação: foi achado na validação, corrigido e registrado no LEIAME. Uma varredura não encontrou outro caso.

## O que mudou (estilo) × o que preserva comportamento
- **Só estilo:**
  - tokens, shell, todos os componentes base (Botao, Campo/Select/Textarea, Cartao, Abas como segmento, StatusBadge, IconButton, WizardStepper, Switch, SelectableCard, Dialog/Drawer, Toast, Tooltip, Tabela, EmptyState);
  - CSS das páginas (financeiro, estoque, vendas, preços, fiscal, relatórios, impressão, cadastros, login, editor do site só nos tokens);
  - checkbox e radio crus via `:where()`.
- **Novo na apresentação, com dados e regras reais:**
  - hero da Visão geral: nome da filial, CTA conforme `usuarioPodeAcessarCaminho && caminhoLiberado`;
  - Atalhos: 6 destinos filtrados pela mesma regra da sidebar;
  - estado "Acesso restrito" na Visão fiscal quando a resposta 403 traz "Sem permissão…", sem "Tentar de novo";
  - `EmptyState tom="erro"` (`role="alert"`) no erro de carga da listagem;
  - `title`/`aria-label` completos no stepper;
  - `aria-pressed` no segmento de Boletos.
- **Preservado:** as 5 decisões funcionais do piloto aprovadas pela v2 (CTA único e Cancelar no rodapé, erro de carga ≠ vazio com "Tentar novamente", resumo de erros, erro em `descricao_detalhada`, criação conforme permissão), hooks, validação, serviços, rascunho, rotas, permissões e licenciamento. Nada de API, banco, fiscal ou migração.
- **Não inventado:** sem "Operando", ocupação de mesas, números do mockup, foto ou "Trocar de loja". Logo e nome Dapurku mantidos. O login segue com a marca "FoodSystem" atual.

## Validação
- **Typecheck:** `npm run typecheck` passa (exit 0) após cada lote de TSX.
- **Testes:** `npm test -- --test-concurrency=1` dá **1219/1219**, rodado após as correções e o polimento. As últimas mudanças foram só CSS. Esses testes são de lógica e não protegem estilo.
- **Navegador:** Chrome + playwright-core, API real no banco isolado `restaurante_teste_scw`, build `--mode dev-local`.
  - **Cobertura:** 84 telas por rodada em 1920, 1440, 1280, 1024, 768 e zoom 200%, sem falhas, em 3 rodadas completas (v2b, v2c, v2e) e um smoke final (v2f).
  - **Rede:** a única requisição externa foi `fonts.googleapis.com`, bloqueada de propósito. Nada foi para `siittools`. Os 401 são do teste de senha errada.
- **Revisão visual independente:** 2 rodadas de 3 revisores e 1 final, contra a imagem oficial, sem as minhas conclusões.
  - **Achados corrigidos:**
    - colapso do Dashboard abaixo de 1280 px (crítico);
    - conteúdo sob o rodapé sticky;
    - desabilitado mais recuado que o editável;
    - erro de carga igual ao vazio;
    - stepper truncado;
    - Precificação com coluna cortada (regressão do shell);
    - séries de Boletos indistinguíveis e segmento sem estado ativo (bug de especificidade);
    - KPIs desalinhados e órfãos;
    - filtros do Estoque atual;
    - chips de baixo contraste;
    - estado de 403 apresentado como falha de rede;
    - "controle" ilegível no login em 768.
  - **Veredito final:** shell e Dashboard APROVADOS em todas as larguras, piloto APROVADO, 12 telas de família coerentes, sem defeito crítico.
- **Acessibilidade:** axe sem violações sérias/críticas em 10 telas (login, dashboard, lista, novo passos 1–3 com erros, editar, categorias, usuários, lançamentos). Foco visível em 100% dos controles tabulados. Contraste: todos os pares de `contraste.mjs` passam, inclusive sobre as bases dos gradientes, a pílula ativa e o hero.
- **Rodapé sticky** (`rodape.mjs`): no fim real da rolagem das etapas 2 e 3 com erros em 1440, 0 px de conteúdo coberto e sem rolagem horizontal.
- **Precificação** (`diag-preco.mjs`): a tabela cabe em 1440 (largura útil 1084 = visível; "Novo preço" com 132 px). Em 768 rola com sombra lateral.
- **Bundle** (comparado ao estado anterior às duas rodadas): JS +0,14%, CSS +3,4% (gzip +4,3%). `backdrop-filter`/`blur`: 10 → 6, nenhum novo. Sem dependência nova.

## Evidências (antes = implementação verde da rodada 1; depois = v2)
- **Duráveis** (`.claude/execution/scw-backoffice/evidencias/v2/`, PNG não versionado, como nas outras frentes):
  - `referencia-oficial.png`;
  - `antes/` (21 capturas);
  - `depois/` (mesmos nomes + dashboard 1920/zoom200, restrito, erro de API, fiscal 403, telas polidas finais).
- **Áreas do doc 06 §5:** tela geral (`dashboard__1440/1920`), sidebar com item ativo e filial, hero e botões, card e tile, alerta e chip, listagem (`produtos-lista`), cadastro em todas as etapas (`produto-novo-1..5`), modal e drawer (`dialog-descartar`, `drawer-grupo`).
- **Conjunto completo** (scratchpad, pode sumir): `…\scratchpad\scw\v2b`, `v2c`, `v2e` e `v2f` (shots, a11y.json, rodape.json, relatorio-tudo.json). Harness em `…\scratchpad\scw\harness\` (subir/capturar/a11y/rodape/diag-preco/parar).

## Pendências e limites (declarados)
- **Homologação com usuário real:** não feita (spec 06 §6). Também não testados notebook de baixa capacidade, tabelas grandes com dados reais nem hover/pressão em captura estática.
- **Detecção do 403 na Visão fiscal:** é feita pelo texto "Sem permissão…", porque o hook só entrega a mensagem. Outra mensagem de 403 cai no estado genérico de falha.
- **Itens baixos remanescentes da revisão final:**
  - card órfão em largura total em 768, quando há número ímpar de KPIs (intencional);
  - "Mais filtros" do Estoque atual é botão ghost (terciário);
  - filtros de Estoque mínimo e Lançamentos fora de card;
  - chips de Crediários tingidos com valor 0;
  - "Saldo projetado" de Boletos alto e vazio;
  - cabeçalho da tabela de Produtos sem fundo cinza.
- **Telas não cobertas pelo smoke** (editores visuais de Site, Etiqueta, Impressão e Relatórios, telas profundas do fiscal, configurações): recebem o efeito dos tokens e as trocas de cor da F4, mas não tiveram revisão visual tela a tela.
- **Login:** marca "FoodSystem" e arte laranja de fundo; manter ou alinhar ao Dapurku/grafite é decisão sua. O Inter continua vindo do Google Fonts (sem self-host).
- **Rodada 1 (verde):** está em `21043800` como ponto de restauração rastreável. Reverter a v2 = `git revert` dos commits `d988724f..b899c114`.
