# Dívida de acessibilidade: contraste de `--primary` fora de Shows

Registro de 26/11/2026, HEAD `56f19465`, retaguarda `apps/restaurant/backoffice/src`. Contagem estática por busca no código; nenhuma tela foi renderizada para este registro.

## 1. Declaração de escopo

- Shows e Eventos está conforme: 0 falhas AA em 10 telas, nos dois tamanhos de texto (verificação feita pela frente de Shows). Na varredura de código, `paginas/shows` não tem nenhum `color: var(--primary)`.
- NADA foi alterado fora de Shows. Este registro e `encaminhamentos-falhas-suite.md` são os únicos arquivos criados; nenhum `.css`, `.tsx` ou `.ts` foi tocado.
- A dívida abaixo é de outros módulos da retaguarda e não bloqueia a entrega de Shows.

## 2. Contagem real

A estimativa de "~450 usos de `color: var(--primary)`" não se reproduziu. Os números medidos:

| Medida | Valor |
|---|---|
| Ocorrências de `var(--primary)` no total | 698 (687 em CSS, 11 em TSX) |
| `color: var(--primary)` como cor de texto em CSS | **251**, em 88 arquivos |
| Variantes já escurecidas (`color-mix(in srgb, var(--primary) 62% a 70%, #000)`) | 3, já conformes (`fiscal/configuracoes/comum/configuracoes.css`, `fiscal/entrada/caixa/CaixaEntrada.css`, `fiscal/entrada/conferencia/ConferenciaPagina.css`) |
| Cor de texto inline em TSX | 1 (`paginas/producao/ProducaoSimulacao.tsx:428`) |
| `background: var(--primary)` | 80 declarações, dentro de 60 blocos; 27 desses blocos têm texto branco (`#fff`/`var(--surface)`), 33 não têm cor de texto explícita (barras, indicadores, chaves) |
| `border`, `outline`, `box-shadow` com `--primary` | 328 |
| `accent-color`, `fill`, `text-decoration-color` | 24 |
| Gráficos em TSX (`fill`/`stroke`/`stopColor`) | 10, são elementos gráficos (limite de 3:1) e não texto |

Contagem por propriedade nas declarações classificadas: 688 (color 255 = 251 + 3 + 1 inline, background 80, border/outline/sombra 328, outras 25).

Contraste de `--primary` e vizinhos, calculado com a fórmula WCAG (mínimo 4,5:1 para texto pequeno; 3:1 para texto grande e componentes):

| Cor | Sobre branco | Sobre `--background` | Sobre `--primary-light` |
|---|---|---|---|
| `--primary` `#ff5a00` | 3,13 | 2,87 | 2,83 |
| `--primary-hover` `#ff7a00` | 2,61 | 2,40 | 2,36 |
| `--primary-text` `#c2410c` | 5,18 | 4,75 | 4,69 |
| `--success` `#1f9d55` | 3,49 | 3,20 | 3,16 |
| `--warning` `#d97706` | 3,19 | 2,92 | 2,88 |
| `--danger` `#dc2626` | 4,83 | 4,43 | 4,37 |
| `--info` `#2563eb` | 5,17 | 4,74 | 4,68 |

Branco sobre `--primary` também dá 3,13: botão ou selo com fundo `--primary` e texto branco pequeno falha. `--primary-action` (`#c43f00`, 5,2:1) é o token certo para esse caso.

Cores semânticas usadas como texto no restante da retaguarda (mesma família de dívida, fora do pedido original): `color: var(--danger)` 131, `var(--warning)` 67, `var(--success)` 61, `var(--info)` 28. Sobre branco, `--warning` e `--success` falham; `--danger` passa no branco, mas falha sobre `--danger-light` (4,24:1).

Adoção atual dos tokens novos: `--text-secondary` 1.028 usos e `--text-muted` 491 usos (corrigidos de forma central, pois o valor do token foi alterado); `--primary-text` 7, `--primary-action` 5, `--success-text` 2, `--warning-text` 2, `--danger-text` 2, `--info-text` 1, `--border-control` 4. A correção do `--primary` não pôde ser central porque `--primary` também é cor de preenchimento, em 80 fundos.

## 3. Por módulo e por tipo de propriedade

Colunas: texto = `color`; fundo = `background`; borda = `border`/`outline`/`box-shadow`; outros = `accent-color`, `fill`, `text-decoration-color`, inline TSX. A coluna "texto" é a que importa para o AA de texto pequeno.

| Pasta | Texto | Fundo | Borda | Outros | Total | Frente provável |
|---|---|---|---|---|---|---|
| `componentes/editorSite` | 20 | 14 | 31 | 2 | 67 | Studio de Sites |
| `paginas/promocoes` | 18 | 6 | 18 | 2 | 44 | Promoções |
| `paginas/relatorios` | 16 | 4 | 23 | 1 | 44 | Relatórios |
| `paginas/site` | 25 | 7 | 10 | 1 | 43 | Studio de Sites |
| `paginas/fiscal` | 10 | 1 | 26 | 3 | 40 | Fiscal |
| `paginas/estoque` | 10 | 4 | 21 | 0 | 35 | Estoque |
| `paginas/impressao` | 13 | 5 | 14 | 2 | 34 | Impressão |
| `paginas/totens` | 8 | 2 | 18 | 1 | 29 | Totem |
| `paginas/item` | 16 | 2 | 8 | 1 | 27 | Catálogo/Itens |
| `paginas/fluxo-caixa` | 2 | 2 | 21 | 0 | 25 | Fluxo de Caixa |
| `paginas/crediarios` | 5 | 1 | 16 | 2 | 24 | Financeiro (crediário) |
| `componentes/ui` | 9 | 2 | 10 | 0 | 21 | Design system da retaguarda |
| `paginas/formasPagamento` | 8 | 3 | 8 | 0 | 19 | Financeiro (pagamentos) |
| `paginas/devolucoes` | 7 | 0 | 9 | 1 | 17 | Devolução a cliente |
| `paginas/precificacao` | 7 | 0 | 9 | 1 | 17 | Catálogo/Precificação |
| `paginas/boletos` | 4 | 4 | 8 | 0 | 16 | Financeiro (boletos) |
| `paginas/caixa` | 5 | 5 | 5 | 0 | 15 | Caixa/Venda |
| `paginas/cheques` | 5 | 1 | 7 | 2 | 15 | Financeiro (cheques) |
| `paginas/entregas` | 5 | 2 | 7 | 1 | 15 | Delivery |
| `paginas/vendas` | 6 | 3 | 6 | 0 | 15 | Caixa/Venda (análise) |
| `paginas/categoria` | 5 | 0 | 6 | 2 | 13 | Catálogo |
| `componentes/dashboard` | 5 | 2 | 2 | 0 | 9 | Design system (painel) |
| `paginas/cartoes` | 3 | 2 | 4 | 0 | 9 | Financeiro (cartões) |
| `paginas/etiquetas` | 3 | 1 | 5 | 0 | 9 | Impressão (etiquetas) |
| `componentes/relatorio` | 3 | 0 | 5 | 0 | 8 | Relatórios |
| `paginas/dfc` | 4 | 2 | 2 | 0 | 8 | Fluxo de Caixa |
| `paginas/sistema` | 5 | 1 | 1 | 1 | 8 | Administração |
| `paginas/participante` | 6 | 0 | 1 | 0 | 7 | Cadastros |
| `paginas/categoriaVenda` | 2 | 1 | 3 | 0 | 6 | Catálogo |
| `paginas/cozinhas` | 1 | 1 | 3 | 1 | 6 | Produção/Cozinha |
| `paginas/dre` | 2 | 1 | 2 | 0 | 5 | Fluxo de Caixa |
| `paginas/maquinas` | 1 | 1 | 3 | 0 | 5 | Financeiro (cartões) |
| `paginas/producao` | 2 | 0 | 2 | 1 | 5 | Produção/Cozinha |
| `paginas/tef` | 2 | 0 | 3 | 0 | 5 | TEF |
| `componentes/layout` | 4 | 0 | 0 | 0 | 4 | Design system (casca) |
| `paginas/empresa` | 3 | 0 | 0 | 0 | 3 | Cadastros |
| `paginas/lancamentos` | 1 | 0 | 2 | 0 | 3 | Lançamentos financeiros |
| `paginas/usuario` | 2 | 0 | 0 | 0 | 2 | Administração |
| `paginas/marca`, `paginas/tipo-item` | 1 + 1 | 0 | 0 | 0 | 2 | Catálogo |
| `estilos/` | 0 | 0 | 1 | 0 | 1 | Design system |
| `paginas/shows` | **0** | 0 | 8 | 0 | 8 | Shows (conforme) |
| **Total** | **255** | **80** | **328** | **25** | **688** | |

Os 8 usos de `paginas/shows` são `outline: 2px solid var(--primary)` de foco (não é texto). Observação para a frente de Shows: o anel de 3,13:1 sobre branco passa em 3:1, mas sobre `--background` dá 2,87; se algum foco aparece direto sobre o fundo da página, vale conferir. Isso não contradiz o 0 falha AA já medido.

Arquivos com mais texto em `--primary`: `paginas/site/EditorSite.css` (24), `componentes/editorSite/studio/studio.css` (17), `paginas/item/item.css` (13), `paginas/promocoes/Promocoes.css` (11), `paginas/impressao/EditorImpressao.css` (10), `paginas/relatorios/editor/Editor.css` (9), `paginas/relatorios/central/CentralRelatorios.css` (7), `paginas/precificacao/Precificacao.css` (7).

Por tipo de seletor, os 251 `color: var(--primary)` em CSS se dividem assim (classificação por nome do seletor, aproximada): 53 em `:hover`/`:focus`/`:active`; 38 em estado ativo (`aria-pressed`, `aria-selected`, `--ativa`, `is-escolhida`); 48 em ícones/SVG; 49 em links e botões de texto; 63 em demais seletores (títulos, valores, rótulos).

## 4. Onde uma correção central resolve mais

O `--primary` não pode ser redefinido (seria alterar 80 fundos e 328 bordas). A correção central possível é trocar a propriedade de texto por `--primary-text`, de forma mecânica e por escopo.

1. Componentes compartilhados (21 usos de texto; resolve de uma vez todas as telas que os usam): `componentes/ui` (`Drawer.css:56`, `IconButton.css:53`, `Cartao.css:35`, `ui-v2.css:123`, `SeletorPeriodo.css:114`, `SelectPesquisavel.css:215` e `:238`, `SelectableCard.css:60` e `:108`), `componentes/layout` (`Breadcrumb.css:26`, `Topbar.css:221`, `SupportCard.css:29`, `CompanySwitcher.css:114`), `componentes/dashboard` (`DashboardCard.css:28` e `:93`, `SummaryMetricCard.css:48`, `UpcomingEvents.css:66`, `AttentionRequired.css:61`) e `componentes/relatorio/relatorio.css` (`:154`, `:371`, `:412`). O `Botao.css`, `Avatar.css`, `WizardStepper.css`, `StatusBadge.css`, `Sidebar.css` e `PageHeader.css` já usam os tokens novos (commit `c1ee5896`, 25/11).
2. Os dois editores grandes: `paginas/site/EditorSite.css` e `componentes/editorSite/studio/studio.css` têm 41 usos de texto juntos (16% do total) em dois arquivos. `item.css`, `Promocoes.css`, `EditorImpressao.css`, `Editor.css` e `CentralRelatorios.css` somam outros 50.
3. Um único padrão cobre quase tudo: `color: var(--primary)` em seletor sem fundo escuro. Um codemod (substituir por `var(--primary-text)`) resolve os 251 usos, com as exceções da seção 6.
4. Fundos `--primary` com texto branco (27 blocos): trocar o fundo por `--primary-action`, mantendo o texto branco. Cobre os botões que ainda não usam `Botao.css`.

## 5. Ordem de correção em 3 passos

Esforço em dias de uma pessoa (estimativa; o custo dominante é a verificação visual, não a edição).

| Passo | O que fazer | Esforço | Risco | Critério de aceite |
|---|---|---|---|---|
| 1 | Componentes compartilhados (`ui`, `layout`, `dashboard`, `relatorio`): 21 `color` e o fundo branco-sobre-primary de `ui`. Verificar com varredura de contraste nas telas-base (painel, listas, formulário, modal, seletor de período). | 0,5 dia | Baixo. Muda o tom do laranja em links, ícones e itens ativos de toda a retaguarda; o desenho muda de forma uniforme | 0 falhas AA nos componentes; captura antes/depois aprovada |
| 2 | Páginas, por módulo, em lotes: Studio de Sites (`site` + `editorSite`) e `item` primeiro, depois Promoções, Relatórios, Impressão, Fiscal, Estoque, Financeiro, demais. Codemod `color: var(--primary)` para `var(--primary-text)`, mais revisão manual das exceções da seção 6. Cada lote termina com varredura de contraste automatizada por tela. | 2 a 3 dias | Médio. Fundos escuros (`studio.css` usa `--text-primary` e `#1a1d26` em painéis) e ícones grandes podem piorar ou perder o destaque; conflito de merge com as frentes ativas (Studio, Promoções, Fiscal) nos mesmos arquivos CSS | 0 falhas AA de texto pequeno sobre fundo claro por lote; sem regressão visual em fundo escuro |
| 3 | Resíduos: 27 fundos `--primary` com texto branco para `--primary-action`; `--primary-hover` usado como texto (1 uso); `--success` e `--warning` como texto (61 + 67) para `*-text`; `--danger` sobre `--danger-light`; gráficos (10) só se a decisão de design pedir. Depois, uma trava: teste ou verificação no pipeline que reprova `color: var(--primary)`, `color: var(--warning)` e `color: var(--success)` novos em CSS. | 1 a 1,5 dia | Baixo a médio. A trava pode barrar PRs de outras frentes; combinar a data antes | Zero ocorrências na trava; varredura completa das páginas sem falha AA de texto |

Total estimado: 3,5 a 5 dias. O passo 1 sozinho entrega o maior ganho por esforço (afeta todas as telas), mas sozinho não zera a dívida: as 230 ocorrências em páginas só caem no passo 2.

## 6. Exceções e cuidados do codemod

- Texto grande (a partir de 24 px, ou 18,66 px em negrito) e ícones: 3:1 basta, e `--primary` sobre branco dá 3,13; trocar é opcional, mas sobre `--primary-light` ou `--background` (2,8) falha em qualquer tamanho, então trocar também.
- Fundo escuro: onde o texto laranja está sobre fundo escuro (painéis do Studio, quadros de pré-visualização), `--primary` pode ter contraste melhor que `--primary-text`; nesses seletores manter ou usar token próprio, sem o codemod.
- Hover que escurece: `--primary-text` já é escuro; o hover pode usar `--primary-action-hover` ou sublinhado em vez de outro tom de laranja (`--primary-hover` dá 2,61:1).
- Declarações com `!important` (`EditorImpressao.css:728`, `Precificacao.css:638`, `EditorImpressao.css:372` no fundo): editar mantendo a precedência.
- Estado só por cor: onde o item ativo se diferencia apenas por cor, manter um segundo indicador (peso, sublinhado, ícone) para não depender de contraste.
- A contagem é de código; o que falha de fato em tela depende do tamanho, do fundo e do estado. A varredura por tela do passo 2 é que define a lista final.

## 7. Responsável provável por módulo

Os responsáveis são frentes, inferidas pelo nome da pasta e pelas memórias do projeto; confirmar com o dono de cada frente antes de distribuir. Todos os commits recentes têm o mesmo autor no git, então o histórico não separa pessoas.

| Frente | Pastas |
|---|---|
| Design system da retaguarda (dono do passo 1 e da trava) | `componentes/ui`, `componentes/layout`, `componentes/dashboard`, `estilos/` |
| Studio de Sites | `paginas/site`, `componentes/editorSite` |
| Promoções | `paginas/promocoes` |
| Relatórios | `paginas/relatorios`, `componentes/relatorio` |
| Fiscal | `paginas/fiscal` |
| Estoque | `paginas/estoque` |
| Impressão e etiquetas | `paginas/impressao`, `paginas/etiquetas` |
| Totem e TEF | `paginas/totens`, `paginas/tef` |
| Catálogo | `paginas/item`, `categoria`, `categoriaVenda`, `tipo-item`, `marca`, `precificacao` |
| Financeiro e Fluxo de Caixa | `paginas/fluxo-caixa`, `dfc`, `dre`, `lancamentos`, `crediarios`, `boletos`, `cheques`, `cartoes`, `formasPagamento`, `maquinas` |
| Caixa, venda e devolução | `paginas/caixa`, `vendas`, `devolucoes` |
| Delivery e cozinha | `paginas/entregas`, `cozinhas`, `producao` |
| Cadastros e administração | `paginas/participante`, `empresa`, `usuario`, `sistema` |
| Shows e Eventos | `paginas/shows` (conforme; sem pendência) |

## 8. Pontos A CONFIRMAR

1. Qual fração dos 251 usos é texto pequeno sobre fundo claro (falha real) e qual é ícone, texto grande ou fundo escuro (pode passar ou exigir tratamento próprio). Só a varredura de contraste por tela responde.
2. Os números do pedido ("~450 usos") divergem da contagem medida (251 de texto; 698 usos de `var(--primary)` em todas as propriedades). Se a estimativa original contava outra medida, informar para alinhar.
3. O responsável de cada frente (seção 7) é inferido.
4. Foco de Shows sobre `--background` (observação da seção 3).
