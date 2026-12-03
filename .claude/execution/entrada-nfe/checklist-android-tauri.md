# Checklist Android e Tauri da tela fiscal de entrada (16/11/2026)

Escopo: `apps/restaurant/backoffice` (a Retaguarda). Resultado da busca: **a tela fiscal de entrada É usada pelos apps nativos**. O mesmo código React da Retaguarda é empacotado no Tauri 2, nos dois alvos. Este arquivo só lista pontos de verificação; **nada foi testado em WebView nativo, em aparelho Android ou no executável do Windows** (nenhum APK ou instalador foi gerado ou aberto nesta rodada).

## Evidência (busca no repositório)

- `apps/restaurant/backoffice/src-tauri/tauri.conf.json`: `productName` "FoodSystem Retaguarda", `frontendDist` = `build/nativo/backoffice`, `beforeBuildCommand` = `npm run build:nativo` (que roda `vite build --mode nativo`), janela de 1440x900 maximizada, mínimo 1024x640, alvo de pacote `nsis` (Windows).
- `apps/restaurant/backoffice/src-tauri/tauri.android.conf.json` e `src-tauri/gen/android/` existem: o backoffice **tem projeto Android** (`infra/scripts/build/nativo-todos.mjs` só pula quem não tem `gen/android`, e o backoffice está na lista `APPS`).
- `apps/restaurant/backoffice/src/App.tsx` (linhas 356-363): as rotas `fiscal/entrada`, `fiscal/entrada/conferir/:entradaId`, `fiscal/entrada/acompanhamento` e `fiscal/entrada/prontidao-conferencia` são registradas sem condição de plataforma. Não há ramificação por `nativo` nas telas de entrada.
- `src/main.tsx` usa `@foodsystem/nativo` (`prepararServidor`, `instalarLinks`, `instalarAvisoDeAtualizacao`); `src/servicos/api.ts` usa `salvarArquivo`/`urlBase` do mesmo pacote: no app a base da API é o servidor da loja salvo (não o `/api` do proxy).
- `src-tauri/capabilities/*.json`: permissões `dialog:allow-save` e `fs:allow-write-file` (exportações salvas), `opener:default`; `connect-src` do CSP permite `http:` e `https:`.
- A entrada usa: campo `<input type="file">` para importar XML (`caixa/CaixaEntrada.tsx:227`, `EntradasFiscais.tsx:162`); `baixarArquivo`/`baixarXml` (`servicos/fiscalEntrada.ts:107`, via `salvarArquivo` no app); `localStorage` apenas para a filial (`servicos/armazenamento.ts:71`, chave `foodsystem.filial`) — o localStorage do seletor de caixa nova foi removido, o servidor manda; `Drawer`/`Dialog` próprios; grade de itens com coluna Ações `position: sticky` a partir de 901 px; `100vh` em `conferencia/ConferenciaPagina.css:186`; sem `safe-area-inset`, sem `@media print` e sem `window.print` na pasta da entrada.

## Pontos de verificação (cada um a conferir no alvo real)

### WebView (WebView2 no Windows, Android System WebView no Android)
- [ ] O build `--mode nativo` carrega as quatro rotas da entrada e as três gaveta/diálogos sem erro de console (`HashRouter`: os links `#/fiscal/entrada/...` funcionam dentro do app e ao reabrir o app).
- [ ] CSP: nenhuma requisição da entrada é bloqueada (a base da API vem do servidor salvo; `connect-src` já libera http/https).
- [ ] Fontes e `color-mix(...)` (usado no link `.cfg-fiscal__link`) renderizam no WebView mais antigo suportado pelo Android alvo (conferir a versão mínima do System WebView do aparelho de teste; `color-mix` exige Chrome 111+).
- [ ] `position: sticky` da coluna Ações (>= 901 px; tablet em paisagem e janela do Windows) funciona dentro de `overflow: auto`: o botão fica no mesmo `x` com a região rolada.

### Teclado e foco
- [ ] Windows: Tab, Shift+Tab, Esc, setas e Ctrl+Home/End na grade; o foco entra no título (H2) da gaveta ao abrir e volta ao botão abridor ao fechar; Esc com diálogo sobre a gaveta fecha só o diálogo.
- [ ] Android: o teclado virtual abre ao tocar no campo de fator, no filtro de busca e nos campos de justificativa; o campo focado não fica escondido atrás do teclado (a página rola até ele; conferir `visualViewport`/`resize` do WebView); fechar o teclado não deixa a gaveta ou o diálogo cortados.
- [ ] Android com teclado físico/Bluetooth (se houver uso): ordem de Tab e Esc iguais às do Windows.
- [ ] Leitor de tela (TalkBack no Android; Narrador/NVDA no Windows): `role="region"` com `aria-label` nas tabelas rolantes, nomes dos botões "Abrir lotes, ajuste e custo do item N", "Ver detalhe da nota N", diálogo anunciado ao abrir.

### Rolagem e layout
- [ ] Android em retrato (cerca de 360 a 412 px): grade de itens em modo cartão (as medidas de 16/11 mostram cartões a 390 e a 768 px; a coluna fixa só vale a partir de 901 px), sem rolagem horizontal da página; tabelas da caixa/acompanhamento rolam por dentro da região (toque e arrastar) e a região é alcançável.
- [ ] Android em paisagem e tablets (768 a 1024 px): coluna Ações; "Qtd. em estoque" e "Situação" ficam sob a coluna fixa até rolar a 1366 px (limitação conhecida).
- [ ] Rolagem com inércia dentro de `Drawer` e `Dialog` não rola a página por trás (scroll chaining no WebView).
- [ ] `100vh` (`ConferenciaPagina.css:186`): em Android a altura inclui a barra de endereço/barra de navegação do sistema? Conferir se o painel lateral da conferência não fica cortado; se cortar, usar `dvh`.
- [ ] Safe areas: o app não declara `safe-area-inset-*` nem `viewport-fit=cover` (`index.html` tem só `width=device-width, initial-scale=1.0`). Em aparelhos com recorte (notch) ou barra de gestos, verificar se o rodapé da conferência (barra de ações/botão "Confirmar lançamento da compra") fica totalmente visível e tocável; decidir com o design se entra `env(safe-area-inset-bottom)`.
- [ ] Alvos de toque de no mínimo 44 px nos botões de linha (Trocar, Lotes e custo, Reprocessar) no modo cartão.

### Importar XML e baixar XML
- [ ] Android: o seletor de arquivos (`<input type="file">`) abre o seletor do sistema, aceita `.xml` de Downloads e de drive, e devolve o arquivo (conferir o `accept` e o tipo MIME `text/xml`/`application/xml`; o System WebView depende do `onShowFileChooser` do app Tauri).
- [ ] Windows: o seletor do sistema abre e não trava com XML de 1 a 2 MB.
- [ ] Baixar XML e "Baixar pela chave": `salvarArquivo` usa `dialog:allow-save` + `fs:allow-write-file`; testar no Windows (diálogo "Salvar como") e no Android (o caminho de salvamento e a permissão de armazenamento; no Android pode falhar sem o plugin/permissão: confirmar).

### Impressão
- [ ] A entrada não tem `@media print` nem `window.print` próprios. Conferir se alguma ação da entrada abre impressão (DANFE/resumo) e, se abrir, como o WebView se comporta (Windows: caixa de impressão do WebView2; Android: normalmente sem `window.print`). Se for requisito, decidir pelo caminho de exportação em PDF do servidor.

### Armazenamento e filial
- [ ] `localStorage` (`foodsystem.filial`) persiste entre aberturas do app no Windows e no Android; limpar dados do app reseta a filial (a tela pede a escolha de novo). A entrada passa a filial escolhida em todas as chamadas (`filial_id`).
- [ ] Trocar de filial no meio da conferência não mistura dados (a caixa nova descarta respostas atrasadas da filial anterior; conferir no WebView real).

### Flag do servidor (caixa nova)
- [ ] O app lê `GET /fiscal/entrada/caixa-nova?filial_id=...` do servidor da loja salvo: com a flag desligada abre a tela anterior; ligada, a caixa nova. Sem `localStorage` de override. Conferir com o servidor real da loja (e com um servidor ainda sem a rota: 404 deve cair na tela anterior, nunca em erro).
- [ ] Sem a permissão `fiscal.entrada.configurar` o botão "Ligar a nova caixa de entrada" / "Voltar à tela anterior" não aparece; o PUT é recusado (403).
- [ ] App com a versão antiga do pacote falando com servidor novo e o contrário: o campo opcional `reprocesso.motivo` (e o contador) não pode quebrar a tela.

### Rede e atualização
- [ ] Servidor da loja descoberto pela rede local (ADR 027) e túnel: a conferência de 100 itens (resposta grande) e a confirmação (pode levar alguns segundos) não estouram o tempo limite do app; o aviso de atualização pendente (`instalarAvisoDeAtualizacao`) não interrompe uma conferência em andamento (rascunho preservado).
- [ ] Reprocesso manual: o horário de "Aguarde até ..." usa o relógio do aparelho; Android com relógio desajustado pode liberar/bloquear o botão fora do horário (o servidor continua a autoridade e devolve 429).

### Como montar o ambiente de verificação
- Windows: `npm run nativo:backoffice -- build` (gera o NSIS em `build-apps/backoffice/`) ou `npm run nativo:backoffice -- dev`, apontando o app para um servelocal de teste com banco isolado (nunca o de produção).
- Android: `npm run nativo:backoffice -- android build --debug --apk --target aarch64` e instalar o APK em um aparelho ou emulador; o servidor de teste precisa estar alcançável pela rede (no Android 17 o IP do PC exige a permissão de rede local; ver nota da equipe sobre `dev:celular`).
