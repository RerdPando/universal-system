# Baseline do ANTES (HEAD e8f7d7ad), 26/11/2026

Origem: cópia exportada (`git archive e8f7d7ad apps/restaurant/backoffice` + `apps/restaurant/kiosk/src/assets/destaque`) em
`C:\Users\Usuario\AppData\Local\Temp\claude\35fd4325b70e4ebd\4ea049e0-ed9b-4c0f-8520-9f40d7ad39e5\scratchpad\scw\base\`.
Modo: API REAL em banco isolado `restaurante_teste_scw` (não mock), build `vite build --mode dev-local` (envDir vazio, API em `/api`).
Harness e README: `...\scratchpad\scw\harness\` (README.md). Saídas do ANTES: `...\scratchpad\scw\antes\` (`shots\`, `relatorio-tudo.json`).

## Typecheck e testes (na cópia do HEAD)
- `npm run typecheck`: passou (exit 0, ~17 s, sem repetição necessária).
- `npm test`: 1216 testes, 1214 passam, 2 falham. As 2 falhas são ARTEFATO DA CÓPIA (não do código): `scripts/guarda-ambiente.test.mjs`
  importa `infra/scripts/build/ambiente-vite.mjs` e "servicos/entregas.ts do PDV iguais aos da retaguarda" lê `apps/restaurant/pdv/...`;
  ambos fora do export. Na working tree (já com edições de outra sessão no dashboard) deram 1219/1219, 0 falhas.
  Esperado para o "depois" rodado na working tree: 0 falhas (nenhuma falha pré-existente real). Log: `antes\npm-test.log`.

## Bundle do ANTES (`antes\build`, `node harness\tamanho.mjs`)
- JS: 20 arquivos, 6.541.699 bytes, gzip 1.750.178 bytes (chunk principal index ~4,65 MB / 1,21 MB gzip)
- CSS: 9 arquivos, 1.046.363 bytes, gzip 147.136 bytes

## Telas capturadas (154 PNG em `antes\shots\<tela>__<largura>.png`, 0 falhas de script)
Larguras 1920, 1440, 1280, 1024, 768 e `zoom200` (960x540 @2x, só piloto).
- Piloto (todas as larguras + zoom200): login, login-erro (senha errada), dashboard, produtos-lista (+ `-full`, + `-vazia` busca sem resultado),
  produto-editar (+full), produto-novo-1-identificacao, 1-erros (+full), 2-detalhes, 3-venda, 3-venda-erros, 4-composicao, 5-revisar
  (`-full` só no 1440), dialog-descartar, drawer-grupo (novo grupo principal, na Composição do editar).
  Lista com 72 itens (6 categorias de venda) = estado denso, paginada.
- Smoke (1440 e 768): fiscal-visao, estoque-atual, lancamentos, cheques, crediarios, precificacao, maquinas, relatorios-central, boletos,
  categorias, categorias-nova, usuarios, estoque-minimo (reaproveita item-form? conferir), tipo-item-novo, estrutura-producao-nova,
  participantes, vendas. Banco sem dados específicos: telas aparecem vazias/"sem dados" (sem seeds de cheques, boletos, máquinas, fiscal etc.).
- Erro de API (1440): dashboard-erro-api, produtos-lista-erro-api (todas as chamadas /api exceto autenticação abortadas). O Dashboard
  não mostra erro visível (seus blocos já são placeholders "em breve"); a lista mostra toast "Não foi possível carregar os itens".
- Usuário restrito (1440 e 768; 4 permissões de estoque): restrito-dashboard (menu filtrado), restrito-produtos, restrito-fiscal-negado (403).
- Não capturado: nada falhou. Não cobertos: estados "Composição" com grupos preenchidos, drawer de opção, telas com dados reais
  (cheques, boletos, fiscal, máquinas), PDV/outros apps. O rótulo do usuário restrito aparece como "Administrador" (comportamento da tela).

## Rede / ambiente
- Nenhuma requisição saiu para siittools.com.br; única externa bloqueada: fonts.googleapis.com (Inter/Plus Jakarta caem no fallback do sistema).
- 4xx esperados: 401 do login errado, 403 do usuário restrito em /fiscal/*.
- Portas API 3611 / web 5611. Credenciais de TESTE: admin@scw.teste e restrito@scw.teste, senha `Teste!12345`.
