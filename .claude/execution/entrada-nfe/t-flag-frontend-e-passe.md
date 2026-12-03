# T - flag por filial no frontend, reprocesso e passe no navegador (16/11/2026)

Sem commit/push. So `apps/restaurant/backoffice/src`. Servidor e pacote nao tocados.

## Feito
1. **Servidor como autoridade da caixa nova**
   - `caixa/flagCaixa.ts` reescrito (puro): `decidirCaixaNova(estado)` so liga com `fase 'ok'` e `caixa_nova === true`; carregando/erro = tela antiga (fail-safe). Cache em memoria por filial (`lembrarFlag`/`caixaNovaLigada`) so para quem decide de forma sincrona (`conferencia/caminho.ts`). **localStorage removido**, sem override de desenvolvedor (decisao: simples, servidor manda).
   - `servicos/fiscalEntrada.ts`: `buscarFlagCaixa` e `definirFlagCaixa` validam com `esquemaFlagCaixaEntrada` / `esquemaCorpoFlagCaixaEntrada` (aqui o parse LANCA: resposta fora do esquema = tela antiga).
   - `caixa/useFlagCaixa.ts` (GET por filial, abort, recarregar/aplicar) e `caixa/ControleCaixaNova.tsx`: botao "Ligar a nova caixa de entrada" / "Voltar a tela anterior" no cabecalho da tela antiga e da caixa nova, so com `fiscal.entrada.configurar` e so depois de o GET responder; Dialog de confirmacao com texto e "ultima alteracao"; PUT com a versao lida; 409 recarrega o estado, fecha e avisa com a versao atual; demais erros ficam no dialogo.
   - `EntradasFiscais.tsx` e `CaixaEntrada.tsx` (prop `controle` no lugar de `aoVoltarTelaAnterior`); `ConferenciaEntrada.tsx` busca a flag uma vez por filial quando abre a URL direto (cache vazio) e so entao redireciona para a pagina inteira.
2. **Acompanhamento (R2)** em `logicaAcompanhamento.ts` + `AcompanhamentoEntradaPage.tsx`: contador "Reprocessos manuais: N de L (R restantes | limite atingido)" na linha e na gaveta; "Reprocessar" desabilitado com `title`/`aria-label` do motivo (limite esgotado, ou "Aguarde ate dd/mm/aaaa hh:mm:ss") e reavaliado por timer quando a espera termina (sem recarregar); entrega esgotada na letra morta mostra o botao desabilitado (tratar/escalar seguem); mensagens fieis para 409 `limite_reprocessos` e 429 `espera_reprocesso` (horario de `detalhes.proximo_permitido_em`); 409/429 recarregam a lista.
3. Testes (tsx --test, sem DOM): `caixa/flagCaixa.test.ts` (reescrito) e bloco "reprocesso manual" em `logicaAcompanhamento.test.ts`.

## Validado (rodou)
- `npx tsc --noEmit` (backoffice): 0 erros (rodado de novo no fim).
- `npm test` (backoffice): 710 passam, 0 falham.
- `vite build` em scratchpad: ok.

## Passe no navegador (um unico, Chrome + playwright-core, banco isolado)
Ambiente: API real em `restaurante_teste_entrada_fe2` (+ `_fiscal`), criado por `prepararBanco()` com todas as migrations atuais (a flag e o reprocesso funcionaram, o que prova as fiscais 20261225/26; a Core 20261228 nao conferi separadamente); AN simulado, cenario do `t12-roteiro`; `FISCAL_REPROCESSO_MANUAL_MAX=2` e `ESPERA_MS=20000`; porta API 3612; build estatico (nao Vite dev) na 5612. Scripts, capturas (`shots/`) e saidas em `scratchpad/fe2/` (r1.mjs, r2.mjs, r3.mjs, axe*.json). Banco apagado pelo nome exato, API/servidor/Chrome encerrados.

Passou:
- Flag desligada = tela antiga; localStorage antigo NAO liga mais; confirmacao ao ligar; cancelar nao liga; PUT 200 e a caixa nova abre; recarregar mantem; **409 de versao** (outra sessao desligou antes): estado recarregado e aviso; conferente sem `configurar` nao ve o controle; GET 500 e resposta fora do esquema = tela antiga; conferencia abre em pagina inteira com a flag ligada; desligar volta a antiga.
- Reprocesso: contador 0 de 2; apos 1 reprocesso real, linha "1 de 2 (1 restante) . Aguarde ate ..."; limite esgotado = botao desabilitado com motivo, tratar/escalar habilitados; **429** real (outra pessoa reprocessou depois de a tela carregar): mensagem com horario, lista recarrega e botao desabilitado; passada a espera (20 s) o botao habilita sozinho; **409 limite** real: mensagem fiel e botao desabilitado apos recarga.
- Ajustes de `t-pendencias-frontend`: A-3 (sem tratar/escalar fora da letra morta; oferece na letra morta), A-4 (foco na gaveta vai ao titulo "Nota 31037/1", H2 dentro do dialogo), A-7 (historico "Entrega ao estoque reprocessada 16/11/26, 09:36 . Usuario 3", datas pt-BR, sem ISO cru), A-8 (seletor lembra "Filial B" ao reabrir), A-6 parcial (ver abaixo). Sem rolagem horizontal da pagina em 1366 e 390 (caixa, acompanhamento, itens da conferencia).
- Console/HTTP: so os 409/429/500 provocados de proposito.

## Achados (NAO corrigidos)
- **A-6 so parcial**: a coluna Fator aparece inteira a 1366 (borda direita 961 px), mas a grade ainda rola 169 px dentro do contêiner (a coluna "Acoes" fica fora da tela ate rolar) e o campo do fator corta o texto ("1.0C" no 1,00, `conf-input--curto`, 35 px de overflow). Captura `shots/30-itens-1366.png`.
- axe (WCAG A/AA) so no que e da entrada: `color-contrast` 2.86 em `.cfg-fiscal__link` (laranja #ff5a00 sobre #f4f5f8; css compartilhado de configuracoes). No resto: `color-contrast` do shell (sidebar, cartao de suporte, seletor de empresa, avatar, status-badge: paleta global) e, a 390, `button-name` critico no botao de usuario do topo (`.topbar__usuario-botao`) e `scrollable-region-focusable` no `.fiscal__tabela-scroll` da caixa (sem foco por teclado). Nada disso foi alterado (global/compartilhado).
- A gaveta de uma entrega sem historico mostra "Sem acoes registradas." (dado sintetico); o "Usuario N" foi conferido numa entrega realmente reprocessada.

## NAO rodou / nao verificado
- Comportamento visual fino alem das capturas (olhei so a de 1366 dos itens; as demais foram checadas por medida/texto, nao revisadas uma a uma).
- Android/Tauri, o app nativo e outras filiais com permissoes diferentes alem de admin e conferente.
- Migration Core 20261228 nao verificada isoladamente.
- Sem teste automatizado para `ControleCaixaNova`/`useFlagCaixa` (sem DOM nos testes); cobertos so pelo passe no navegador.

## Incidente de processo (importante)
Meu primeiro build usou `vite build` padrao, que le `deploy/` (producao, ADR 028). O login do roteiro foi, por isso, enviado a `https://controlepainel.siittools.com.br/autenticacao/entrar` tres vezes (usuario e senha de TESTE do roteiro, `sup N-N@teste.local` / senha do `t12-roteiro`; nenhuma credencial real). Notei na hora, refiz o build com config propria (`envDir` = dev, `--mode development`, sem a URL de producao no bundle, conferido por grep) e o resto rodou 100% local. O historico do servidor desse host pode ter essas 3 tentativas falhas.

## Riscos
- Cache sincrono da flag e por sessao do navegador: duas abas veem a mudanca so ao recarregar.
- `useFlagCaixa` mostra a tela antiga ate o GET responder (piscada, por desenho fail-safe).
