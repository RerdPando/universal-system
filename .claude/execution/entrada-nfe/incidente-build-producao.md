# Incidente: build de teste da Retaguarda leu a configuração de produção

Registro de 16/11/2026. Sem segredos neste arquivo (só endereços públicos que já vão em qualquer bundle).

## Resumo

Numa rodada de teste do backoffice (`apps/restaurant/backoffice`), o primeiro `vite build` leu `deploy/` (configuração de
PRODUÇÃO, ADR 028). O bundle de teste enviou 3 tentativas de login, com credenciais de teste, para
`https://controlepainel.siittools.com.br/autenticacao/entrar`.

## Impacto

- 3 requisições de login (POST) ao painel de produção, com credenciais de teste. Nenhuma credencial real. Nenhuma
  gravação conhecida (login recusado, a confirmar no host).
- Nenhum deploy, nenhuma alteração de configuração de produção, nenhum dado de cliente envolvido.
- Risco residual: rate limit, bloqueio de IP/conta ou alerta de segurança disparado no painel (ver "Ação pendente").

## Cronologia

1. A rodada de teste precisava de um bundle do backoffice e rodou `vite build` (sem `--mode`, sem
   `FOODSYSTEM_AMBIENTE`).
2. `vite.config.ts` chama `envDirDoBuild` (`infra/scripts/build/ambiente-vite.mjs`). Para `command === 'build'` com
   qualquer modo que não seja `demo`, a pasta de variáveis é `<app>/deploy/` (produção). O bundle saiu com
   `VITE_API_URL=https://controlepainel.siittools.com.br` e `VITE_SITE_URL=https://tunel.siittools.com.br`.
3. O roteiro de teste abriu esse bundle e fez 3 tentativas de login, que foram ao host de produção.
4. O usuário decidiu isolar dev, homologação e produção, proibir builds e testes de desenvolvimento com URL de produção,
   criar guarda automatizada e não testar contra produção.

## Causa raiz

O ADR 028 fez o `vite build` ler `deploy/` por padrão, e o único modo que escapa disso era `demo`. Nada dizia "isto é
produção" a quem rodava `vite build` ou `npm run build`, e `--mode development` NÃO escapava (continuava lendo
`deploy/`). Nenhuma verificação olhava a saída do build. Faltava, portanto: (a) um modo de build de dev que nunca lê
`deploy/`; (b) um aviso no build que lê produção; (c) uma guarda sobre o bundle.

## Medidas implementadas (sem tocar em `deploy/`, em domínios ou no resultado do build de produção)

- Modo `dev-local` (`--mode dev-local`; o Vite proíbe o nome `local`): nunca lê `deploy/`, mesmo com
  `FOODSYSTEM_AMBIENTE` definido. Lê o `.env` da raiz do app. Definido em `MODOS_SEM_DEPLOY`
  (`infra/scripts/build/ambiente-vite.mjs`), junto de `demo`.
- `npm run build:local` (backoffice): `tsc --noEmit`, `vite build --mode dev-local`, depois a guarda do bundle. Sai em
  `build/local/backoffice` (não sobrescreve `build/backoffice`); aceita `-- --outDir <pasta>`. Remove
  `FOODSYSTEM_AMBIENTE` do ambiente do filho.
- `npm run build:producao` (backoffice): o mesmo `tsc --noEmit && vite build` de `npm run build`, com
  `FOODSYSTEM_AMBIENTE=producao` explícito (recusa outro valor). Mesmo resultado do build de produção.
- `npm run build` ficou idêntico. Só passou a imprimir um AVISO (stderr, só texto) quando lê `deploy/` sem
  `FOODSYSTEM_AMBIENTE=producao|homologacao`, citando os endereços e o `build:local`. Não bloqueia, para não quebrar o
  pipeline (`app-build.mjs`, `nativo*.mjs`, `release-windows.yml`). Vale para todos os apps que usam o helper.
- Guarda `infra/scripts/build/guarda-bundle-dev.mjs`: varre a pasta de saída e FALHA (exit 1) se achar:
  - host de produção, derivado de `<app>/deploy/**` e de `ambientes.json` (hoje: `controlepainel.siittools.com.br`,
    `tunel.siittools.com.br`, `apisites.siittools.com.br`, `entregas.siittools.com.br`, `siittools.com.br`) mais o
    domínio-base fixo `siittools.com.br`, inclusive o nome solto sem `https://`;
  - qualquer URL absoluta (http/https/ws/wss) de host público fora da lista `HOSTS_PERMITIDOS` (xmlns, docs de
    bibliotecas, mapa/vídeo do editor de sites, fontes). Host novo e legítimo entra na lista, em revisão.
  Pasta vazia ou inexistente é erro (exit 2). Não imprime o conteúdo em volta do achado.
- Modo `--fontes`: varre testes e roteiros e FALHA se um arquivo tiver endereço de produção junto de código de rede
  (fetch, WebSocket, http.request, `.goto(`, curl etc.). Endereço de produção citado como dado, em arquivo sem código de
  rede, é só informação.
- Testes: `infra/scripts/build/guarda-bundle-dev.test.mjs` (9 testes, em `npm run test:build`: bundle limpo e
  contaminado, host solto, modelo, URL externa, `dev-local` sem `deploy/`, aviso) e
  `apps/restaurant/backoffice/scripts/guarda-ambiente.test.mjs` (4 testes, em `npm test` do app).

## Verificação (16/11/2026)

- `npm run build:local -- --outDir <scratchpad>`: build ok, guarda passou (23 arquivos, 0 achados).
- Prova negativa 1: bundle de `vite build` de produção (sem modo), em pasta temporária: a guarda falhou com 3 achados
  (`controlepainel.siittools.com.br` em 2 chunks, `tunel.siittools.com.br` em 1). Só gerou arquivos, sem requisição.
- Prova negativa 2: cópia do bundle local contaminada com uma URL de produção: a guarda falhou (exit 1).
- `npm test` do backoffice: 728/728. `npm run test:build`: 38/38.
- Varredura estática: `apps/restaurant/backoffice/src` (1429 arquivos) e `.claude/execution/entrada-nfe/**` (44 arquivos,
  incluindo `t12-roteiro`, `t12b-roteiro`, `t12c-roteiro`): nenhum teste ou roteiro com código de rede apontando para
  produção. Informação: `endereco.test.ts` e `urlQuadro.test.ts` usam `*.siittools.com.br` como dado de formatação de
  link (sem rede), e `t-flag-frontend-e-passe.md` cita o painel em texto.
- Nenhuma requisição foi feita a host de produção nesta verificação.

## Medidas recomendadas que dependem de autorização

1. Hoje só o backoffice tem `build:local`/`build:producao`. O modo `dev-local` já vale para pdv, kiosk, order-display,
   client-table-app e courier (mesmo helper), mas eles precisam do mesmo `scripts/build.mjs` e do script no package.json.
   `apps/admin` tem `deploy/` próprio e não usa o helper: revisar.
2. Trocar o AVISO por BLOQUEIO: `vite build` sem `FOODSYSTEM_AMBIENTE` explícito falha. Exige ajustar o pipeline de
   produção (`app-build.mjs`, `nativo*.mjs`, `.github/workflows/release-windows.yml`) para definir a variável: mudança de
   release, precisa do responsável.
3. Roteiros e testes de navegador devem subir o bundle por `build:local` e rodar `guarda-bundle-dev.mjs --fontes` antes;
   opcional: bloquear saída de rede para `*.siittools.com.br` no ambiente de teste (firewall/hosts de dev).
4. No painel de produção: rate limit e bloqueio de login por IP/usuário, e alerta para login de usuário inexistente.
5. Revisar a política de que `deploy/.env` entra no git com o endereço de produção (ADR 028): pode continuar, mas o dev
   nunca deve depender dele.

## Ação pendente do responsável autorizado

Verificar no painel ou no host de `controlepainel.siittools.com.br` se as 3 tentativas de login (credencial de teste,
uma `POST /autenticacao/entrar` cada, da rodada de teste do backoffice) geraram bloqueio de IP/conta, alerta ou entrada
de auditoria, e tratar se for o caso. Esta sessão não consultou nem acessou produção.
