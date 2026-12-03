# DEPOIS-2 (rodada final) - progresso
- passo 1: api.ts agora semeia os 9 tipos de item padrao (ON CONFLICT DO NOTHING) para o passo 1 do formulario poder escolher tipo.
- passo 1: capturar.mjs corrigido (tipo 'Produto para revenda', unidade+estoque por teclado, preco 29,90 + Gerar codigo + categoria Pizzas; cada captura confere aria-current do stepper em relatorio.etapas). Tipo ALIMENTO PREPARADO barra no passo 4 (ficha tecnica exige >=1 ingrediente), por isso revenda. dialog-descartar agora limpa rascunho e passa por '/' antes. Prova 1440+zoom200: 14 telas, 0 falhas.
- passo 2: subir.mjs ok (build dev-local 3,9 s); capturar.mjs completo: capturadas=84 falhas=0, 168 PNG (shots/), externas=1 (fonts.googleapis, bloqueada), nada para siittools (grep relatorio/api.log/web.log = 0)
- bundle DEPOIS-2: JS 20 arq 6.546.881 B / gzip 1.751.697; CSS 9 arq 1.058.366 B / gzip 149.115
- passo 3 telas (a11y2.mjs BLOCO=telas, 1440): axe 0 em dashboard, lista, novo-1-erros, novo-2/4/5, editar, categorias, usuarios; company-switcher SUMIU; sobrou 1: color-contrast .item-form__forma-selo (novo-3 Venda). Teclado: 0 sem indicador em todas (44-45 Tabs).
- passo 3c rodape sticky (a11y2 BLOCO=rodape): etapas 1-5 em 1440 e 768: folga ultimo campo focavel -> topo do rodape = 65/66/94/69/317 px (1440) e 69/69/98/69/320 px (768), todas > 0 (nenhum campo coberto); folga do ultimo card >= 32 px. Em 1440 rodape sticky em 818-884 (viewport 900); em 768 o rodape fica no fim da coluna (lateral empilha abaixo).
- passo 3d zoom 200% (720x450 @2x): /cadastros/produtos/novo scrollWidth 780 > 720 (so 2 elementos excedem: div.page-header__texto e h1.page-header__titulo, left~84 right=780, largura 696, min-width 0, white-space normal). Ancestral: div.page-header__titulo-bloco (flex, scrollWidth 768 > client 696). CAUSA: PageHeader.css linhas ~103-107 (@media max-width 720px) `.page-header__texto, .page-header__titulo-bloco { flex: 0 0 auto; width: 100% }`: dentro do titulo-bloco o texto fica com 100% (696) ao lado do icone (page-header--com-icone) e transborda ~84 px (icone + gap). Correcao sugerida (nao aplicada): no media, `.page-header__titulo-bloco .page-header__texto { flex: 1 1 0; width: auto }`. Lista de produtos: sem rolagem da pagina (720/720); a tabela (min-width 720px) rola dentro de .tabela-dados__rolagem (overflow-x auto, scrollWidth 720 > client 692) - esperado. Captura: depois2/a11y2-zoom-novo-produto.png.
- passo 3e spinner (reduced-motion, POST /itens atrasado 4 s, Criar item etapa 5): botao aria-busy 'botao--carregando', .botao__spinner animationName=botao-girar, duracao 1.6s, infinite; transform muda entre 2 leituras (gira = true). Largura do botao 120.3 -> 117.9 px (-2.4 px; rotulo Criar item -> Criando...), altura 40 igual; nao e identica mas quase (captura a11y2-spinner.png).
- passo 3f sidebar (a11y2 BLOCO=sidebar, reduced motion): FILIAL: seletor dentro do painel grafite (sim); contraste `.company-switcher__info strong` rgb(250,250,248) sobre rgb(37,36,35) = 14,83; `span` rgb(180,177,171) = 7,24. ITEM ATIVO NA CARGA DIRETA (page.goto da URL): FORA da area visivel em /fiscal/configuracoes/catalogos e /estoque/movimentacoes (navScrollTop=0, item top 1336 / 831 com nav 93-705), nos dois tamanhos 1440x900 e 1280x720; so /vendas/abc ficou dentro (453-489, nav 93-705/525). Diagnostico (ex9.mjs): scrollIntoView manual funciona (navScrollTop 346, item visivel) e a navegacao SPA por clique tambem; causa provavel: Sidebar.tsx ~l.133-139, o efeito do scrollIntoView (rAF) depende so de [location.pathname, recolhida] e roda antes de o grupo expandir (gruposAbertos muda depois, em outro efeito/apos o menu filtrado por permissao); sugestao: incluir gruposAbertos/menuFiltrado nas dependencias. DEFEITO (a barra rola, mas nao ate o ativo na recarga/deep link).
- 3b teclado: categorias "Expandir tudo" e "Recolher tudo" agora com outline 3px solid rgb(45,112,57) (ex10.mjs); nenhum controle sem indicador em 11 telas (44-45 Tabs cada).

## Bundle (antes x depois-2)
| | antes | depois-2 | var | (depois-1) |
|---|---|---|---|---|
| JS bytes | 6.541.699 | 6.546.881 | +0,08% | 6.546.837 |
| JS gzip | 1.750.178 | 1.751.697 | +0,09% | 1.751.567 |
| CSS bytes | 1.046.363 | 1.058.366 | +1,15% | 1.056.405 |
| CSS gzip | 147.136 | 149.115 | +1,35% | 148.791 |
backdrop-filter no CSS do build: 8 (4x blur(6px), 4x blur(8px)); `filter: blur` isolado: 0 (antes 10 e depois-1 8 contavam os pares backdrop). Rede: so fonts.googleapis (bloqueada); 0 ocorrencias de siittools em relatorio/api.log/web.log.

## Axe serious/critical (1440x900) - o que sobrou
- company-switcher: SUMIU (0 em todas as telas).
- Unica sobra: novo-3 (Venda): color-contrast em `.item-form__forma-selo` ("● Unidade principal"): rgb(31,157,85) sobre branco, 13px/500 (~3,5:1 < 4,5). Token --success em texto pequeno. dashboard, lista, novo-1-erros, novo-2/4/5, editar, categorias, usuarios: 0.

## Isolamento G0 (git diff --stat fora do backoffice)
427 arquivos: 421 sao delecoes de docs/ e engenhariaReversa/ (pre-existente, apagado de proposito); fora disso apenas PdvPage.css e CabecalhoContexto.tsx (OUTRA sessao, pdv) - confirmado que continuam so esses dois em apps/ - mais packages/nativo/tef-elgin (laco.rs, testes.rs, passivo.rs) e tef-sitef (troca.rs), pre-existentes. Untracked pre-existentes: docs/*, server/.chk-tmp.ts, atualizacao-continuidade*.json. Nenhum arquivo de apps/restaurant fora do backoffice e meu.

## Capturas passos 2-5 (tipo "Produto para revenda"; etapa conferida por aria-current do stepper em relatorio-tudo.json -> etapas; abri a imagem de 3-venda-erros 1440 e 5-revisar 768)
- produto-novo-2-detalhes__{1920,1440,1280,1024,768,zoom200}(+-full 1440/zoom200): etapa 2 Detalhes - CORRETA em todas.
- produto-novo-2-detalhes-erros__{idem}: etapa 2 Detalhes com erros (unidade/estoque) - CORRETA.
- produto-novo-3-venda__{idem}: etapa 3 Venda - CORRETA.
- produto-novo-3-venda-erros__{idem}: etapa 3 Venda com erros (codigo de barras, categoria, preco) - CORRETA (vista).
- produto-novo-4-composicao__{idem}: etapa 4 Composicao - CORRETA (alimento preparado barra aqui: ficha tecnica exige >=1 ingrediente; por isso o fluxo usa revenda).
- produto-novo-5-revisar__{idem}: etapa 5 Revisar - CORRETA (vista a 768).
Em 1024/768/zoom200 o stepper mostra so o rotulo da etapa atual ("2 Detalhes" etc.), como previsto. Falta: 4-composicao-erros (so existe com tipo que exige ingrediente).

## Comandos e ambiente
a11y2.mjs (BLOCO=telas|rodape|zoom|spinner|sidebar) novo em harness; ex9/ex10/ex11 diagnosticos. parar.mjs executado; 3611/5611 livres (netstat sem LISTENING). npm test NAO rodado (RAM livre 1,6-1,7 GB < 2 GB; ja verde 1219/1219 na rodada anterior; mudancas posteriores so CSS/1 linha JSX). RAM nunca < 1,2 GB; sem quedas.

## Defeitos para correcao (nao corrigidos)
1. Zoom200/mobile <=720px: PageHeader.css ~103-107, texto 100% ao lado do icone => scrollWidth 780 > 720 em /cadastros/produtos/novo (e provavelmente toda pagina com page-header--com-icone).
2. Sidebar: item ativo fora da area visivel em carga direta de /fiscal/configuracoes/* e /estoque/* (efeito scrollIntoView roda antes de o grupo abrir).
3. `.item-form__forma-selo` contraste ~3,5:1.
4. Spinner: botao encolhe 2,4 px ao trocar rotulo para "Criando..." (nao e erro grave).
