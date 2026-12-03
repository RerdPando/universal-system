# Roteiro no navegador da aba "Próximos dias" (Fase 5)

Reproduz a validação integrada com **API real em banco isolado** e **build `dev-local`** do backoffice. Nada aqui toca o banco `restaurante` nem rede externa
(o `lib.mjs` aborta qualquer host que não seja 127.0.0.1/localhost).

## Pré-requisitos
- PostgreSQL local do projeto ligado; `DB_NAME_TESTE` é fixado pelo `api.ts` (`fluxo_previsao_p56_vis_teste`, termina em `_teste`). Apague-o ao fim (`drop` pelo nome exato, nunca por prefixo).
- Build do backoffice SEMPRE em modo local: `cd apps/restaurant/backoffice && npx vite build --mode dev-local` (o build padrão aponta para a API de produção).
- `playwright-core` numa pasta própria (`npm i playwright-core` fora do repo) e o Chrome instalado.

## Variáveis
`ROTEIRO_TMP` (pasta de trabalho), `PW_CORE_DIR` (onde está o node_modules do playwright-core), `CHROME_EXE`, `RAIZ_BUILD` (saída do vite, padrão `build/local/backoffice`),
`SERVER_SRC_URL` (file:// de `apps/restaurant/server/src`), `SAIDA_INFO` (caminho do `info.json` que o `api.ts` grava), `PORTA_API` (3517) e `PORTA` (5517).

## Execução
1. `npx tsx api.ts` (a partir de `apps/restaurant/server`, com `SAIDA_INFO=$ROTEIRO_TMP/info.json`): cria o banco, semeia 2 empresas (A: 2 filiais; B: 1) e sobe a API. Para parar: criar/tocar `info.json.parar`.
2. `node servir.mjs`: estático do build + proxy `/api` → API.
3. `node roteiro.mjs <passos>` (base, empresa, conta, dia, simular), `roteiro2.mjs` (config, cenarios, alertas, comparativo, escopos, estados, quedaApi) e `roteiro3.mjs` (cen390, drawers390, minimo). Cada um grava `relatorio*-<passos>.txt` e capturas em `$ROTEIRO_TMP/shots` (1920/1366/1024/390).
4. Critério de duplicata: o mesmo GET concluído 2× sem escrita entre elas.

Os `relatorio*.txt` e `todas.txt` desta pasta são os da execução de 23/11/2026 (referência; capturas não versionadas).

Atualização de 24/11/2026 (sem reexecução): no passo `alertas` do `roteiro2.mjs`, "Resolver…" abre o diálogo "Resolver alerta" (justificativa >= 10 caracteres + confirmar) e o cancelamento da supressão é escopado ao diálogo. Em telas com vários "Cancelar" (gaveta do calendário), escopar o locator na região/diálogo. O rótulo do escopo de grupo agora reflete o alcance ("Sua empresa (X)" / "Suas N empresas"), então os relatórios antigos com "Grupo completo" mudam nesse ponto. Não existe roteiro4/liquidação versionado.
