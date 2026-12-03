# T - tabela responsiva, acessibilidade e testes da flag (16/11/2026)

Sem commit/push. So `apps/restaurant/backoffice/src` (mais 3 arquivos compartilhados listados abaixo). Nao toquei em `vite.config*`, scripts do `package.json`, `deploy/` nem envs.

## Arquivos

Novos:
- `caixa/flagCaixaControle.ts` (logica pura: `criarCarregadorFlag`, `alternarFlag`, `controleVisivel`) e `caixa/flagCaixaControle.test.ts` (14 testes).

Alterados (entrada): `caixa/useFlagCaixa.ts` (agora so liga o carregador ao React), `caixa/ControleCaixaNova.tsx` (usa `alternarFlag`), `conferencia/GradeItens.tsx`, `conferencia/ConferenciaPagina.css`, `caixa/CaixaEntrada.tsx`/`.css`, `AcompanhamentoEntradaPage.tsx`, `ConferenciaEntrada.tsx`, `EntradasFiscais.tsx`, `EscrituracaoEntrada.tsx`, `DeParaEscrituracao.tsx`, `VinculosFornecedor.tsx`, `conferencia/DetalheLinha.tsx`, `EtapaEscrituracaoCusto.tsx`, `LoteConferencia.tsx` (regioes rolaveis com `role="region"`, `aria-label`, `tabIndex={0}`).

Compartilhados (pedidos no item 3):
- `configuracoes/comum/configuracoes.css`: `.cfg-fiscal__link` agora `color-mix(in srgb, var(--primary) 62%, #000)` + sublinhado no hover.
- `Fiscal.css`: `.fiscal__tabela-scroll[tabindex]:focus-visible` (anel de foco; so vale onde ha tabindex).
- `componentes/ui/Drawer.tsx`: devolve o foco ao abridor ao fechar, prende o Tab dentro da gaveta e ignora Esc/Tab quando ha um `.dialog-overlay` aberto por cima.

## Item 2 - grade de itens (medidas)

Metodo: Chrome headless (playwright-core 1.56.1), build local servido sobre API real em `restaurante_teste_entrada_fe3`, admin da filial A, nota aberta na conferencia (passo 2, Itens). A grade pagina 25 linhas: as notas de 30 e 100 itens mostram a mesma 1a pagina (25 linhas), por isso as medidas coincidem. "Acoes fora" = linhas cujo botao "Lotes e custo" fica fora da area visivel sem rolar. "Fator cortado" = `input.scrollWidth > clientWidth` nas linhas da pagina. Pagina rola H = `documentElement.scrollWidth - clientWidth` (sempre 0).

| Largura | Itens | ANTES: regiao scroll/client, acoes fora, fator cortado (largura do campo) | DEPOIS: regiao scroll/client, acoes fora, fator cortado (largura) |
|---|---|---|---|
| 390 | 5/30/100 | cartoes, 324/324, 0, 0 (campo 298 px) | cartoes, 324/324, 0, 0 (campo 120 px) |
| 768 | 5/30/100 | cartoes, 702/702, 0, 0 (campo 676 px) | cartoes, 702/702, 0, 0 (campo 120 px) |
| 1366 | 5 | 1193/1024, **5 de 5**, **5 de 5** (41 px) | 1171/1024, 0, 0 (88 px) |
| 1366 | 30 e 100 | 1223/1024, **25 de 25**, **24 de 24** (41 px) | 1201/1024, 0, 0 (88 px) |
| 1920 | 5 | 1218/1218, 0, **5 de 5** (47 px) | 1218/1218, 0, 0 (88 px) |
| 1920 | 30 e 100 | 1223/1218, 0, **24 de 24** (41 px) | 1218/1218, 0, 0 (88 px) |

- 1366: a regiao ainda rola 147 a 177 px (decisao: nao comprimir). O botao de acoes fica no mesmo `x=1209` com a regiao rolada ou nao (sticky confirmado; antes ia de 1342 para 1173, isto e, fora da tela ate rolar).
- Fator: amostras "1.000000", "12.000000", "0.500000", "1.250000" aparecem inteiras; digitado "12.345678" cabe. Valores de 11+ caracteres ainda rolam dentro do campo (nao tratado).
- Mudancas: coluna Acoes `position: sticky; right: 0` (>= 901 px) com fundo (acompanha a linha alterada, `--warning-light`) e sombra; cabecalho "Acoes" visivel; botoes em `.conf-acoes__grupo` (flex, quebra em linhas); Fator `88..120 px` (antes `max-width` 110 sem minimo, 41 px na pratica); Item na NF-e `min-width: 220px` (antes 100 px, 8 linhas de nome); cabecalhos quebram em duas linhas; padding das celulas `--space-2`; `scroll-padding-inline-end: 140px` (o foco por Tab nao fica sob a coluna fixa); colunas **Custo unitario antes de Qtd. em estoque** (produto, quantidade, fator e custo ficam a esquerda da coluna fixa a 1366; Qtd. em estoque e Situacao e que ficam sob ela ate rolar); frase na ajuda de teclado explicando a rolagem; regiao rolavel focavel.
- Teclado a 1366 (nota de 30): Tab pela linha 1 (movimenta, Trocar, Fator, Lotes e custo) e linha 2: todos visiveis (`elementFromPoint` = o proprio elemento), nenhum sob a coluna fixa. Foco na regiao + ArrowRight rola (0 para 80 px, max 177). Linha alterada: Salvar, Desfazer e Lotes e custo dentro da area visivel, Esc desfaz ("12.345678" volta a "1.000000").
- Tabela da caixa e do acompanhamento: nao rolam a 1366/1920; o acompanhamento rola a 390 (`rolavel: true`) e agora e focavel por teclado. Nao alterei o layout delas.

Capturas (todas em `C:\rerd\foodsystem\foodsystem\.claude\execution\entrada-nfe\t-fe3\shots\`): `antes-grade-{5,30,100}itens-{390,768,1366,1920}.png` e `depois-grade-{5,30,100}itens-{390,768,1366,1920}.png` (24 arquivos, viewport apos rolar ate a grade); `depois-regiao-focada-1366.png`; `depois-linha-alterada-1366.png` (mostra Situacao e Acoes com a linha alterada); `depois-rolado-ao-fim-1366.png`; `depois-sugestoes-1366.png`. Olhei `depois-grade-30itens-1366`, `depois-grade-100itens-1366` e `depois-linha-alterada-1366` (as duas primeiras de uma versao anterior do CSS na primeira passada, e a de 100 itens na versao final); as demais foram conferidas por medida, nao por inspecao visual. Medidas brutas: `medidas-antes.json`, `medidas-depois.json`, `teclado-depois.json` na mesma pasta pai (`t-fe3\`).

## Item 3 - acessibilidade

axe-core 4.10.2, WCAG A/AA, mesmos dados. ANTES = build reconstruido a partir de uma copia do `src` com as minhas edicoes revertidas (o build "antes" da rodada anterior foi apagado junto com o scratchpad, ver incidente); DEPOIS = codigo atual. "Entrada" = violacoes fora do shell global (sidebar, topbar, avatar, selos, breadcrumb).

| Tela | ANTES (entrada) | DEPOIS (entrada) |
|---|---|---|
| caixa 1366 | color-contrast 10 | color-contrast 1 (botao primario) |
| caixa 390 | color-contrast 10 + **scrollable-region-focusable 1** | color-contrast 1 |
| dialogo ligar/desligar | 11 | 2 (botao primario) |
| caixa com gaveta aberta | 13 | 4 (botao primario) |
| acompanhamento 1366 / 390 / gaveta | nenhuma | nenhuma |
| acompanhamento, dialogo reprocessar | 1 (botao primario) | 1 (botao primario) |
| conferencia cabecalho | 4 | 2 (placeholder dos selects) |
| conferencia itens / escrituracao / revisao / itens 390 / detalhe da linha / sugestoes | 1 a 2 cada (link) | nenhuma |

(a) Link `.cfg-fiscal__link`: 2,86:1 (laranja sobre `#f4f5f8`) para >= 6,1:1 em todos os fundos do tema (calculado: background, surface, surface-secondary, primary-light, warning-light, danger-light, info-light; axe no navegador: 0 reprovados). Consumidores da classe (grep): `ApuracaoIcms`, `BeneficiosFiscaisCentrais`, `AlertasConfiguracao`, `CenariosTributarios`, `comum.tsx` (pendencias), `ResultadoTributario`, `ConversaoV2`, `PerfisOperacao`, `ProdutosFiscais`, `EditorVersaoRegra` (botao), `LinhaDoTempoRegra`, e na entrada `CaixaEntrada`, `ConferenciaPagina`, `EtapaCabecalho`, `EtapaEscrituracaoCusto`. Verificado no navegador so onde o banco de teste desenha o link: `/fiscal` (3 links), `/fiscal/entrada` (8), `/fiscal/produtos` (9): antes 20 reprovados, depois 0 reprovados e 20 aprovados. As demais telas (rotas sem dados no banco isolado, ou que nao abriram) ficaram so pela conta de contraste e por serem a mesma classe: nao vi essas telas.
(b) Regioes rolaveis: `role="region"`, `aria-label` descritivo (+ "tabela rolavel") e `tabIndex={0}` na grade, caixa, acompanhamento, e nas tabelas de `EntradasFiscais`, `ConferenciaEntrada`, `EscrituracaoEntrada` (2), `DeParaEscrituracao`, `VinculosFornecedor`, `DetalheLinha` (2), `EtapaEscrituracaoCusto`, `LoteConferencia` (`RevisaoConfirmacao` ja tinha). Por Tab, a regiao da caixa recebe foco com anel `solid 2px rgb(255, 90, 0)`. O achado `scrollable-region-focusable` de 390 px era na tabela de importacoes (`EntradasFiscais.tsx`), tambem corrigida: zero depois.
(c) Foco em gavetas e dialogos (medido por teclado):
- `Dialog` ja prendia o Tab e devolvia o foco (confirmado: ligar/desligar fecha com foco em `alternar-caixa-nova`; reprocessar fecha com foco em "Reprocessar entrega: nota 31043").
- `Drawer` ANTES: ao fechar, o foco ia para o `body` (acompanhamento) ou para um link do menu (caixa); com a gaveta aberta 18 de 25 Tabs saiam dela; **Esc com um dialogo aberto sobre a gaveta fechava os dois** (bug real). DEPOIS: foco volta ao botao que abriu (caixa: "Abrir a NF-e 31050/1..." ; acompanhamento: "Ver detalhe da nota 31045"); 25 de 25 Tabs ficam dentro; Shift+Tab ok; Ciencia da operacao (dialogo sobre a gaveta da caixa): Esc fecha so o dialogo, a gaveta continua aberta e o foco volta ao botao "Ciencia da operacao". Ao abrir, o foco entra no titulo da gaveta (H2).
(d) Componentes alterados nas rodadas anteriores (ControleCaixaNova, acompanhamento, historico, sugestoes, grade): axe sem violacao propria depois, exceto os dois itens globais abaixo. Dialogo do controle: foco inicial em "Cancelar", Esc fecha. Rotulos aria da grade ja existiam e foram mantidos.

Nao corrigido (global, fora de escopo; precisa de decisao de design):
- `.botao--primary` (texto branco sobre `#ff5a00`, 3,12:1) - `Botao` compartilhado, afeta todas as telas.
- Placeholder dos `SelectPesquisavel` (`#8b929e` sobre branco, 3,13:1) - componente compartilhado.
- Shell: contraste de sidebar, cartao de suporte, avatar e selos; a 390 px `button-name` (critico) no botao de usuario do topo.
- "Qtd. em estoque" e "Situacao" ficam sob a coluna Acoes ate rolar a 1366 (ha a frase de ajuda e a sombra; nao ha indicador visual extra).

## Item 7 - testes de ControleCaixaNova e useFlagCaixa

Abordagem: sem jsdom/happy-dom (o `tsx --test` nao carrega os `.css` que `Dialog`/`Botao` importam, entao `react-dom/server` do componente tambem nao serve). A logica saiu para `flagCaixaControle.ts`, pura, com dependencias injetadas; o hook e o componente so a ligam ao React (por isso o JSX do componente e o `useEffect` do hook nao rodam nos testes; seguem cobertos pelo passe no navegador da rodada anterior e pelo desta).

`caixa/flagCaixaControle.test.ts` (14) cobre: flag desativada; ativada para a filial correta e sem vazar para outra (cache por filial); resposta de OUTRA filial = erro (tela antiga, nada gravado no cache); falha na consulta e sem mensagem; falha apos filial ligada limpa o cache; resposta invalida (parse lanca); mudanca de filial descarta resposta e falha atrasadas da anterior (mesmo ignorando o abort), recarga na mesma filial invalida a consulta anterior, `null` nao consulta, `cancelar` (desmontar) nao altera nada; resposta do PUT aplica so se for a filial exibida; desligar volta a interface anterior; ligar manda a versao lida; sem permissao nao ha controle nem PUT; controle so com permissao E fase ok; 409 pede recarga (com a versao atual) e a recarga traz o valor novo; 403/404/400/500/rede/valor estranho ficam no dialogo. `flagCaixa.test.ts` (6, ja existia) continua. A interface antiga segue como reversao (`decidirCaixaNova` so liga com `ok` + `caixa_nova === true`).

## Validacao (rodou)

- `npx tsc --noEmit` (backoffice): 0 erros.
- `npm test` (backoffice): 728 passam, 0 falham (rodado depois da ultima edicao).
- `vite build` com `--mode development`, config propria (`t-fe3\vite.build.mjs`: `envDir` = `backoffice/` (o `.env` do dev), nunca `deploy/`), `outDir` no scratchpad: ok. Grep do bundle: 0 ocorrencias de `siittools`/`controlepainel`; so URLs de placeholder/bibliotecas.
- Passe no navegador: API real em `restaurante_teste_entrada_fe3` (+ `_fiscal`), todas as migrations atuais so nele, AN simulado, cenario do `t12-roteiro` mais 3 notas (5, 30, 100 itens com fatores 1, 12, 0,5 e 1,25). Banco apagado pelo nome exato; API, servidores estaticos e Chrome do roteiro encerrados; pasta de trabalho `antes-fonte` removida (a juncao de `node_modules` foi desfeita com `rmdir`, o `node_modules` do backoffice esta intacto). Console/HTTP do passe: `achados` vazio no `a11y-depois.json`.

## Nao rodou / nao verificado

- Nenhum teste de renderizacao do componente (so a logica); Android/Tauri; navegadores alem do Chrome; larguras intermediarias (1024-1365 e 1367-1919) alem das 4 pedidas.
- Telas consumidoras de `.cfg-fiscal__link` alem de `/fiscal`, `/fiscal/entrada` e `/fiscal/produtos`.
- Revisao visual de todas as 24 capturas (ver acima).
- O "antes" nao e o build real da rodada anterior (perdido): foi reconstruido revertendo as minhas edicoes numa copia; o ajuste do painel de pendencias a 1499 px (rodada anterior) esta nos dois.
- Valores de fator com 11+ caracteres.

## Incidente de processo

O scratchpad inteiro da sessao (`fe2/`, `dist-fe2`, meus scripts, `pw/`, capturas) foi apagado no meio do trabalho, por outro processo (nao fui eu). Recriei tudo e movi scripts, medidas e capturas para a pasta durável `.claude\execution\entrada-nfe\t-fe3\` (so o `pw/` e os builds ficam no scratchpad). As capturas (4 MB, 29 arquivos) podem ser apagadas do repositorio se nao quiserem versionar PNG. `t-fe3\eol.py` restaura o fim de linha original nas linhas nao alteradas: os arquivos rastreados tem CRLF/LF misturado e o Python no Windows gravava tudo em CRLF (diff de 1000+ linhas); apliquei nos 8 arquivos rastreados que editei.
