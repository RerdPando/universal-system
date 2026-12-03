# Checkpoint — Controle/Simulador de Vencimentos

Plano: docs/plano-controle-simulador-vencimentos (fases em C:\Users\Usuario\.claude\plans\precisamos-agora-criar-a-luminous-teapot.md)

## Fase 1 — Controle de Vencimentos sobre o legado: IMPLEMENTADA (15/11/2026), sem commit
Backend (apps/restaurant/server/src/modulos/estoque/lote/): GET /lotes ganha `ordem=urgencia` e `prazo=vencidos|hoje|proximos|sem_validade`; /lotes/resumo ganha `vence_hoje`. Novo lote.esquema.test.ts (6/6). Sem migração.
Frontend (apps/restaurant/backoffice): rota /estoque/vencimentos, src/paginas/estoque/vencimentos/*, servicos/vencimentos.ts, tipos/vencimentos.ts, utilidades/vencimentos(.test).ts; linhas aditivas em App.tsx e dados/navegacao.ts. Permissão estoque.lote.visualizar.

Evidências: tsc do backoffice limpo; npm test do backoffice 622/622; tsc do servidor sem erros em estoque/lote (há erro de outra sessão em minimo.avaliador.test.ts).
NÃO verificado: SQL novo contra PostgreSQL real; tela no navegador (layout/mobile); Tab preso no Drawer.

## Próximo
Validar SQL com banco isolado + roteiro no navegador; depois Fase 2 (segmentos/quarentena/perda, migração > 20261223, matriz G0) e Fase 3 (simulador).

## Validação da Fase 1 (15/11/2026) — PARCIAL
Feito:
- SQL novo contra PostgreSQL real (banco isolado fs_teste_vencimentos_f1): lote-vencimentos.banco.test.ts + lote.esquema.test.ts = 35/35. Cobre prazos, limites de data (ontem/hoje/amanhã/+7/+8), dias_vencimento 1/3/7/29/30, ordem urgência (zerados por último), contadores só com saldo>0, paginação sem repetição, zerados consultáveis, filtro por filial. Nenhum defeito no SQL (2 falhas iniciais eram erro do próprio teste, corrigido sem afrouxar asserção).
- Focus trap local: armadilha-de-foco.ts/.test.ts (11/11) + useArmadilhaDeFoco.ts; DrawerDetalhesLote com 2 linhas; Drawer compartilhado intocado; tsc limpo.
Achado: o módulo /lotes NÃO isola por sessão (GET /lotes sem filial_id devolve todas as filiais; GET /lotes/:id devolve lote de outra filial). Documentado em teste "DOCUMENTA". Decisão de produto pendente.
Pendente: roteiro no navegador (desktop/mobile, filtros, URL, painel, erros, foco real). Bloqueado: PostgreSQL compartilhado em recuperação (57P03) por >20 min. API semeada pronta em scratchpad/roteiro-vencimentos/api.ts (porta 3481, login vencimentos@teste.local), ainda não executada. Conferir se o banco fs_teste_vencimentos_f1 sobrou e apagar só esse nome.

## Validação da Fase 1 — navegador (15/11/2026): 75/75
Chrome real sobre build do Vite + API semeada (banco fs_teste_vencimentos_f1, depois apagado), desktop 1440x900 e mobile 390x844 touch. Passaram: cartões (10/6/15/7 = /lotes/resumo), ordem por urgência, filtros e URL (F5 e URL colada), paginação 20/20/1 sem repetir, painel por clique/Enter/Espaço, focus trap (Tab/Shift+Tab em ciclo, Esc devolve o foco à linha), mobile sem rolagem horizontal, erros 500/403/queda (simulados por page.route), vazio com filtro, nomes longos, console limpo. tsc ok; 20/20 testes de vencimentos. Screenshots em scratchpad/roteiro-vencimentos/.
Não verificado: Vite dev/HMR, outros navegadores, touch em aparelho real, 403 de usuário real sem permissão.
Ajustes visuais menores (não corrigidos): aviso+toast duplicados no erro com dados; "Consultando..." fixo em erro; "Ver em Lotes" sem aparência de link; coluna Saldo quebra linha; filtros mobile ocupam muito espaço; dois "Limpar filtros" no vazio.
Pendente de decisão: /lotes não isola por filial na API.

## Fase 1 — correções e re-validação (15/11/2026): APROVAÇÃO TÉCNICA PENDENTE DO USUÁRIO
- 6 ajustes visuais feitos (toast único, "Consultando..." só ao carregar, link visível, Saldo nowrap, filtros recolhíveis no mobile "Filtros (n)", um só "Limpar filtros"). tsc ok; 23/23 testes.
- /lotes agora isola por usuario_filial (padrão acesso-filial.ts): lista/resumo restritos (filial proibida → 200 vazio + auditoria); detalhe/movimentações/PUT de outra filial → 404. Testes de banco 36/36 (lote-vencimentos.banco.test.ts + esquema). Usuário sem vínculo vê tudo vazio.
- Navegador, rodada final: 113 verificações, 112 ok; a única falha é do próprio teste (console registrou os 404 provocados de propósito). Usuário só da Loja Centro vê 32 lotes/cartões 8/4/11/5; duas filiais vê 41/10/6/15/7. Banco de teste apagado, processos parados.
Pendências: SelectPesquisavel (componente compartilhado) abre o menu abaixo da dobra no mobile quando o botão está perto do rodapé — não corrigido (componente compartilhado); seletor de filial do backoffice deve listar só as filiais do usuário (não verificado); não rodei a suíte completa do servidor; sem leitor de tela/aparelho real.
Fase 2 NÃO iniciada (aguarda aprovação técnica da Fase 1).

## SelectPesquisavel (mobile) e seletor de filial (15/11/2026)
- SelectPesquisavel.tsx (compartilhado, só estratégia 'fixed'): abre para cima quando não cabe embaixo e há mais espaço acima; maxHeight limitado ao espaço (120–280). Chrome real: 24/24 (mobile 390x844 e 390x500, desktop, reposicionamento por scroll/resize, página Lotes). tsc ok. Não testado: Lotes em 390x500.
- Seletor de filial: já usa GET /filiais (escopo padrão = filiais do usuário via filiaisDoUsuario); sem mudança no front. Confirmado antes no navegador (usuário só da Centro não vê depósito da Shopping).
- Pendente de limpeza: banco fs_teste_vencimentos_f1 pode ter sobrado (PostgreSQL em recuperação 57P03 no fim). Apagar só esse nome: node scratchpad/roteiro-vencimentos/drop.cjs.

## Fase 2 — quarentena e perda (16/11/2026): IMPLEMENTADA E VALIDADA, sem commit
Escopo: quarentena/liberação/perda por vencimento sobre item_estoquelote + modo por filial (DESLIGADO padrão) + guarda no ponto único (aplicarMovimentacao). SEM segmentos/abertura/FEFO novo. EXIGIR nunca ligado por código/seed. Contrato: fase2-contrato.md.
- Migração 20261226_lote_quarentena_perda (+down) NÃO aplicada em banco real. lote_validade_evento: lote_id anulável + filial_id + CHECK (MODO por filial).
- Servidor: lote/quarentena.*, guarda-validade.ts, vencimentos.permissoes.ts; linhas aditivas em estoque.servico.ts (import + 1 chamada), estoque.repositorio.ts (NOT EXISTS só em EXIGIR), ajuste.servico.ts (export), permissoes.catalogo.ts, lote.rotas.ts. Lote ganha em_quarentena, quarentena_desde, quarentena_versao; resumo em_quarentena; filtro quarentena.
- Testes: migração 15/15, banco quarentena 13/13, vencimentos banco 30/30 (58/58 juntos), esquemas 14/14, migracoes.test lista 18/18, regressão com DESLIGADO venda 50/50 e ajuste/lote 30/30; tsc servidor e backoffice limpos; backoffice vencimentos 36/36.
- Navegador (Chrome real, desktop e mobile): sem defeito funcional. Cobriu quarentena/liberar/perda, idempotência (duplo clique, retry com mesma chave, 500/queda), 409 versão, modo, EXIGIR em banco de teste (422 LOTE_INDISPONIVEL; FEFO ignora quarentena), permissões (a/b/sem), isolamento por filial, foco/Esc dos diálogos. 3 defeitos cosméticos corrigidos (saldo e quantidade do evento formatados em pt-BR; espaçamento do diálogo).
Não verificado: evento MODO/BLOQUEIO_OBSERVADO na UI (só no banco); paginação da linha do tempo >20; UI de saída de estoque em EXIGIR; leitor de tela, outros navegadores, aparelho real; suíte completa do servidor; reabrir o diálogo após as 3 correções cosméticas (só tsc/testes).
Antes de ativar OBSERVAR/EXIGIR em produção: aplicar a migração com backup, cobrir transferências/offline (não existem no servidor hoje), decidir devolução a fornecedor de vencido.

## Fase 3 — Simulador (16/11/2026): IMPLEMENTADA E VALIDADA NO NAVEGADOR (com 2 correções só testadas em código), sem commit
Contrato: fase3-contrato.md. Migração 20261227_simulador_vencimentos (+down) NÃO aplicada em banco real; 4 tabelas (simulador_vencimentos_filial, simulacao_validade, _item, _cenario). Simulador DESLIGADO por padrão por filial.
- Servidor (modulos/estoque/simulador/): motor puro (previsão por dia da semana, FEFO diário virtual, qualidade com limiares PROVISÓRIOS em motor/constantes.ts, cenário), leituras só SELECT, 4 tabelas próprias, API /estoque/simulador-vencimentos, permissões estoque.simulador.visualizar|executar|configurar, rascunho de promoção (DESCONTO_ITEM percentual, nunca publica, revalida estoque, idempotente). Teste estático: sem imports de escritores de estoque.
- Testes: motor 19/19, estático 4/4, banco 20/20, migração 18/18, tsc servidor limpo; migracoes.test.ts 17/18 (a falha é do down da 20261225_fluxo_extrato_vinculo, outra frente, não das nossas). Frontend: tsc limpo, npm test 734/734.
- Navegador (Chrome real, desktop e mobile): conta manual confere (15–20 ⇒ só B sobra 30; 0–20 ⇒ A 0, B 30); INSUFICIENTE sem número; vencido/quarentena fora; desatualizado bloqueia; rascunho único e só em RASCUNHO; permissões e filial; 429/500/queda; isolamento provado (somas de item_estoque/item_estoquelote e nº de movimentações idênticos; PUBLICADA=0).
- Defeitos achados e corrigidos DEPOIS do navegador (só tsc/testes, NÃO reconferidos na tela): 'Como foi calculado?' alinhado à API; códigos crus (CUSTO_MEDIO_DO_ITEM etc.) traduzidos via utilidades/simuladorVencimentosTextos.ts (24 códigos).
Decisões em aberto: rascunho é por cenário (recalcular permite 2º rascunho do mesmo lote+prato); CONSUMO_INTERNO não conta como demanda; chave de idempotência da execução fica em parametros.requisicao sem índice; limiares de qualidade a calibrar; custo por lote não existe (custo médio do item, com aviso).
Não verificado: 'Criar rascunho' no mobile; BAIXO/ALTO e faixa (seed constante); depósito sem permissão; leitor de tela/aparelho real; suíte completa do servidor.
Antes de produção: aplicar 20261226 e 20261227 com backup; piloto numa filial; homologação sanitária (doc 07 §7).

## Commits (16/11/2026), sem push
- Fases 1+2: 185718d0 em dev (53 arquivos). Sem Promoções.
- Fase 3 (Simulador): candidato 52cafa83 (objeto solto, pai 185718d0), NÃO publicado: depende do módulo de Promoções ainda sem commit (promocao-cadastro.servico, promocao.permissoes, relogio-local, PERMISSOES.promocao). Publicar depois: git update-ref refs/heads/dev 52cafa83be560a52525205ef7802715b045c7bd3 <HEAD atual=185718d0> + update-index --index-info nos caminhos do commit 2; se o HEAD andar, refazer com scratchpad/commit-venc-script/montar3.cjs.
- Ajuste futuro: migracoes.test.ts do HEAD termina em 20261224; quem commitar 20261225/28/29 acrescenta as suas.

## Fechamento (16/11/2026)
- Simulador já está no HEAD: o commit acumulado f352aac1 (outra sessão) levou os arquivos da Fase 3 e os trechos compartilhados; git diff HEAD limpo nos meus caminhos. O candidato 52cafa83 foi descartado (duplicaria). Sem push.
- Migrações 20261226 e 20261227 já aplicadas no dev (restaurante); 7 tabelas conferidas. Modos seguem DESLIGADO.
- Abertos: limiares de qualidade (calibrar com loja real), homologação sanitária, decisões de produto (consumo interno; rascunho por cenário).
