# T - achados menores da validação final (F-1, F-3, F-4, F0-1 e menores) - 16/11/2026
Escopo: só `apps/restaurant/backoffice/src/paginas/fiscal/entrada/**`. Sem commit/push. Sem backend, sem contrato novo.

## Mudanças
- F-1: `caixa/CaixaEntrada.tsx` - o `<ul role="status">` anulava a semântica de lista; agora `<div role="status"><ul>`.
- F-3: `entradaAcompanhamento.css` - a tabela do acompanhamento vira cartões até 900 px (antes 720), igual à caixa; 768 deixa de esconder a coluna Ações.
- F-4: `logicaAcompanhamento.ts` nova `motivoEsperaVisivel` (null se concluída ou não reprocessável); usada em `AcompanhamentoEntradaPage.tsx`. O contador (histórico) continua, o "Aguarde até..." some.
- F0-1: `mensagemErroRascunho` trata 400 de perfil com texto claro; `ProntidaoConferenciaPage.tsx` mostra o link "Configurar o perfil padrão". Sem seletor: o contrato aceita `perfil_codigo`, mas a tela não tem lista de perfis disponível sem chamada nova (a tela já envia o perfil quando a checagem o traz).
- Menores: botão "Voltar à tela anterior" agora secondary com seta (`ControleCaixaNova.tsx`); abas da caixa (`CaixaEntrada.css/.tsx`) com sombra de borda quando há mais abas, `:focus-visible` e `scrollIntoView` da aba ativa.
- Testes novos em `logicaAcompanhamento.test.ts` (400 de perfil, espera visível).

## Validação
- `tsc --noEmit` limpo; `npm test` 747 passam, 0 falham.
- `npm run build:local` com outDir no scratchpad: ok, guarda do bundle (23 arquivos, 5 hosts) saída 0.
- Navegador (Chrome + playwright-core, banco `restaurante_teste_entrada_ff` + `_fiscal`, apagados pelo nome ao fim; API 3812 e estático 5812 encerrados): F0-1 a 390 e 1366 (mensagem + link que leva à configuração); acompanhamento, caixa (resultado da importação, abas por seta, botão Voltar com foco) a 390/768/1366/1920: 29 PASSOU, 0 falhou; axe estrutural limpo (sem `listitem`).
- Capturas abertas: acompanhamento 768, caixa-abas 390, voltar 1366.

## Não verificado
- F-4 na UI com o caso exato (concluída com 1 de 2): a entrada de teste ficou com 2 de 2 (esgotado), então a ausência de "Aguarde" na tela não distingue antes/depois; a regra está coberta só pelo teste unitário.
- Seletor de perfil (não implementado). Leitor de tela, outros navegadores, WebView/Tauri. Contraste das cores (pendência de design já conhecida). Axe do 1366 após o link da configuração mostrou violações da página de configuração (fora do escopo).
- Contador de "tab" rolando a 390 só por captura e medida (aba ativa dentro da lista).
