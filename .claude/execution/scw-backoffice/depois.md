# DEPOIS (P7) - progresso
- typecheck (working tree): exit 0
- npm test: 1219 testes, 1219 pass, 0 fail (log %TEMP%\scw-npmtest.log)
- subir.mjs DEPOIS ok (build dev-local 5,5 s); capturar.mjs: 154 PNG, capturadas=84 falhas=0 externas=1
- bundle DEPOIS: JS 20 arq 6.546.837 B / gzip 1.751.567; CSS 9 arq 1.056.405 B / gzip 148.791

## Comandos
`npm run typecheck` e `npm test` (cwd apps/restaurant/backoffice, working tree); subir.mjs, capturar.mjs, tamanho.mjs, a11y.mjs (harness em scratchpad\scw\harness), parar.mjs. Saidas: scratchpad\scw\depois\ (shots 154 PNG, relatorio-tudo.json, a11y.json, a11y.log, a11y-zoom-*.png).

## Bundle (antes x depois)
| | antes | depois | var |
|---|---|---|---|
| JS bytes | 6.541.699 | 6.546.837 | +0,08% |
| JS gzip | 1.750.178 | 1.751.567 | +0,08% |
| CSS bytes | 1.046.363 | 1.056.405 | +0,96% |
| CSS gzip | 147.136 | 148.791 | +1,12% |
backdrop-filter: antes 10, depois 8. filter: blur: antes 10, depois 8 (todos pares backdrop-filter:blur).

## Rede
Nenhuma requisicao a siittools.com.br (relatorio-tudo.json); 1 externa bloqueada (fonts.googleapis.com).

## Axe (1440x900, serious/critical; baseline NAO medido)
- Unica violacao em todas as telas exceto login/novo-1-erros/categorias: color-contrast em `.company-switcher__info > strong` ("Filial 28092-5") e `> span` ("Administrador") (2 nos). Aparece tambem com dialog e drawer abertos. Arquivo provavel: componentes/layout/CompanySwitcher.css (alterado no redesign).
- login, novo-1-erros, categorias: 0 violacoes. Nenhuma de label/button-name/link-name/aria-*/nested-interactive.
## Teclado (Tab ate 40x)
- Foco visivel em todos os controles, exceto categorias: `button.categorias-workspace__link-acao` ("Expandir tudo", "Recolher tudo") sem outline nem box-shadow.
- Dialog descartar: foco entra ("Continuar editando"), aria-modal=true, Tab preso, Esc fecha, foco volta ao "Cancelar". OK.
- Drawer "Novo grupo principal": foco entra, Tab preso, Esc fecha, foco volta a "Adicionar grupo principal". OK.
- Sidebar: primeiro foco no `.sidebar__toggle`, outline 2px solid rgb(250,250,248) offset 2px sobre fundo rgb(37,36,35): contraste 14,83. OK.
## Reduced motion
.botao e .sidebar__link: transition/animation 1e-05s (~0). Spinner: CSS (Botao.css:212) mantem botao-girar 1.6s infinito sob reduce (por inspecao); estado carregando NAO provocado em runtime (clique em "Salvar alteracoes" com API atrasada 6 s nao produziu animacao em botoes; nao investigado).
## Zoom 200% (720x450 @2x)
- Lista de produtos: sem rolagem horizontal, "Novo..." e menu alcancaveis.
- Novo produto: ROLAGEM HORIZONTAL DA PAGINA (scrollWidth 780 > 720). Causa: `.page-header__texto` / `h1.page-header__titulo` com right=780 (titulo nao quebra). Continuar clicavel e na janela. Capturas: a11y-zoom-*.png.
## G0 (isolamento)
Fora do backoffice: modificados `apps/restaurant/pdv/src/paginas/pdv/PdvPage.css` e `pdv/.../componentes/CabecalhoContexto.tsx` (20+/30-): ORIGEM A CONFIRMAR (pode ser de outra sessao ou do redesign). Pre-existentes de outras sessoes: docs/ e engenhariaReversa/ apagados, packages/nativo/tef-elgin e tef-sitef (.rs), infra/bootstrap/node-installer (novos), apps/restaurant/server/.chk-tmp.ts e atualizacao-continuidade*.json, .claude/execution/* untracked.
## Ambiente
parar.mjs executado; 3611/5611 sem LISTENING (so TIME_WAIT).
