# Fase 4 (conciliação) — Etapa B: correspondências, exceções e alçadas (16/11/2026)

SEM commit, sem push, sem deploy. Migração `20270103_fluxo_conciliacao_excecoes` (+ `.down`) aplicada SÓ em bancos `_teste` isolados (`fluxo_caixa_etb_teste`, apagado pelo harness; conferido que não restou nenhum). Nada rodou em `restaurante` nem em produção; sem backfill.
Contrato: `apps/restaurant/server/src/modulos/fluxo-caixa/CONTRATOS-LIQUIDACAO.md` seção 10; README (seção "Etapa B"); `docs/plano_fluxo_caixa_multifilial/07` seção 9.

## Decisões de produto aplicadas e como ficaram
1. Estados: SUGGESTED (derivado do motor, nunca vira vínculo sozinha), REJECTED, INVESTIGATION (gravados em `fluxo_conciliacao_estado`), MATCHED (resto 0), UNMATCHED (fila, continua Não classificado). Transições gravam `fluxo_conciliacao_historico` (imutável): autor, momento, motivo (>= 10 em rejeitar/investigar/reabrir), evidência JSON (linha + candidatos com força). Rejeitar/investigar/reabrir não geram journal nem apagam a linha.
2. Qualidade: `bank_sources.BANK_STATEMENT_INVESTIGATION` e `BANK_STATEMENT_REJECTED` (PENDENTE + ids + contagem), motivos próprios por filial; PARTIAL enquanto a linha não for resolvida; a exceção se encerra sozinha (ENCERRAR, usuário nulo) quando o resto zera, mantendo o histórico. COMPLETE só com as regras antigas satisfeitas (testado: resolve a investigada mas outra linha pendente mantém PARTIAL).
3. API (aditiva) conforme a especificação; mais: `approvals` (listar/detalhar/approve/reject/cancel) e `policy` (GET/PUT).
4. Alçadas por empresa (`fluxo_conciliacao_alcada`), nada fixo no código, nada semeado. Bruto absoluto; acumulado por usuário na janela (vínculos criados + solicitações pendentes), fila do usuário travada por advisory lock; solicitante nunca aprova (service e trigger); dupla = 2 supervisores distintos; empresas misturadas no lote recusadas; trilha no vínculo (`sugerido_por_*`, `aprovacao_id`, `aprovado_por_id`, `aprovado_por_2_id`); revalidação dentro da transação com locks (origens e depois linhas, ordem fixa); solicitação expira, é cancelável/recusável e não executa até concluir.
5. Depósito/transferência interna COFRE->BANCO: NÃO implementado (ver pergunta 1).

## Parâmetros (padrões)
- Sem linha de alçada: lote DESABILITADO (422 `BATCH_NOT_CONFIGURED`); individual como antes (permissão gerenciar, sem limite). `limite_lote` nulo = lote desabilitado; `limite_individual`/`limite_dupla` nulos = esse controle não existe.
- Valores iniciais sugeridos pelo produto (não semeados): individual 5.000, lote/acumulado 20.000, dupla 50.000; janela 1440 min (24 h); validade da aprovação 1440 min. Ordem obrigatória individual <= lote <= dupla (CHECK no banco e validação).
- Menor desenho seguro escolhido: alçada só vale quando a empresa a configura (não quebra o fluxo homologado); ao configurar, `fluxo_caixa.conciliar` passa a ser exigida na confirmação individual.
- Permissões: `fluxo_caixa.conciliar`, `.conciliar_lote`, `.aprovar_conciliacao`, `.configurar_alcadas` (sensíveis; catálogo + espelho do backoffice). Rejeitar/investigar/reabrir: `fluxo_caixa.gerenciar` (literal da decisão). Rota de confirmar vínculo: gerenciar OU conciliar.

## Arquivos
Novos: `banco/migracoes/20270103_fluxo_conciliacao_excecoes(.down).sql`; `fluxo-caixa/fluxo-caixa-conciliacao-b.{servico,alcada,estado}.ts`; `fluxo-caixa-conciliacao-b.test.ts`; este arquivo.
Editados (frente Fluxo de Caixa): `fluxo-caixa-extrato.servico.ts` (extrai `criarVinculoNaTransacao`/`validarEntradaVinculo`, exports, exceções na qualidade, gancho de encerramento), `fluxo-caixa-consolidacao.servico.ts` (motivos por filial), `fluxo-caixa.{rotas,controlador,esquema,permissoes,erros}.ts`, README.md, CONTRATOS-LIQUIDACAO.md, checkpoint.md, `docs/plano_fluxo_caixa_multifilial/07`.
Outras frentes (cirúrgico): `banco/migracoes.test.ts` (1 linha na lista + 1 teste), `backoffice/src/dados/permissoes.ts` (+4 chaves em `fluxoCaixa`). Observação: várias destas já tinham mudanças NÃO commitadas da Etapa A (mesma frente) no mesmo arquivo.

## Evidências (banco fluxo_caixa_etb_teste, um arquivo por vez, --test-concurrency=1)
tsc --noEmit servidor e backoffice: sem erros. Novo `fluxo-caixa-conciliacao-b` 17/17 (inclui afterEach: estado derivado = cálculo direto e diagnóstico/resumo = versão direta). `banco/migracoes.test` 22/22 (ida/volta, down idempotente, recusa com registro, histórico imutável, CHECKs). Regressão: saldo-conferido 25, conciliacao 11, extrato 21, fluxo-caixa.api 19, consolidacao 17, integridade 13, vinculo-invalidacao 6, resumo 8, usuario.permissoes 8.
Correção no caminho: a primeira versão da migração criava FK de item->vínculo e índices em `fluxo_extrato_vinculo`; isso quebrava o teste existente da 20261225 (que a derruba e recria sozinha). Removidos (sem FK/índices novos no vínculo); o teste antigo segue intacto.

## Não validado
- Tela (Etapa D), navegador, dados reais, migração no dev `restaurante` (a API/migrador aplica a 20270103 no boot; o código tolera a tabela ausente na qualidade e no adaptador, mas o `INSERT` do vínculo já usa as colunas novas), volume (200 filiais): a lista calcula candidatos por leva de linhas; o `data_quality` ganhou 1 consulta agregada por leitura.
- Duplicidade entre linhas do extrato (mesma conta/valor/data) não foi tratada.
- Concorrência entre dois lotes cruzados com origens diferentes: ordem fixa de travas implementada, sem teste de deadlock dedicado.

## Perguntas de regra / decisões de outro responsável
1. Depósito (COFRE->BANCO): propor vínculo `TRANSFERENCIA_INTERNA` apontando o journal da transferência? Exige decidir qual ponta é a cobertura (a ponta banco já está no ledger), como o saldo conferido tira o trânsito (`sqlCobertoPeloExtrato`) e como a qualidade trata. Ambíguo: não implementado.
2. Sem alçada configurada, a confirmação individual continua sem limite. O responsável financeiro prefere exigir alçada (tratar ausência como limite 0) antes do uso operacional?
3. Supervisor que confirma dentro do nível SUPERVISOR "aprova a própria operação" (registrado como aprovador). Aceitável ou o supervisor também deve ser segregado?
4. Rejeitar/investigar/reabrir exigem só `gerenciar`; o conciliador (`conciliar`) sem `gerenciar` não consegue. Intencional?
5. Acumulado conta todos os vínculos do usuário na janela (inclusive os desfeitos e os de aprovações já executadas). Confirmar.
6. Os valores 5.000 / 20.000 / 50.000 e a janela de 24 h precisam da aprovação do responsável financeiro antes de gravar nas empresas.
7. A permissão `fluxo_caixa.aprovar_conciliacao` e as outras novas precisam ser concedidas a perfis (admin recebe todas).
