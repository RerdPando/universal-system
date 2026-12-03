# Contratos finais — estoque mínimo V1 (G0 fechado em 2026-11-15)

Fonte: docs/plano-estoque-minimo/ (genérico). Este arquivo PREVALECE onde divergir. Só mínimo (máximo = V2).
Raízes: S=apps/restaurant/server/src, B=apps/restaurant/backoffice/src.

## Decisões
- D-01 disponível V1 = saldo FÍSICO `item_estoque.quantidade` (não existe coluna disponível/reservado; o comprometido das vendas abertas é transitório e não gera evento). Documentar na tela. Evolução: subtrair `comprometidoNaFilial` (S/modulos/venda/venda.estoque.ts).
- D-02 FILIAL = soma de `item_estoque.quantidade` dos estoques ATIVOS de depósitos ATIVOS da filial (estoque→deposito→filial), só linhas cuja unidade = unidade de estoque do item. LOCAL = um `estoque_id`.
- Sem multiempresa por empresa_id no escopo: isolamento por FILIAL e `usuario_filial` (usar o mesmo guarda de filial dos módulos de venda).
- Gancho de saldo SEM editar estoque.servico.ts (outra sessão o está alterando): TRIGGER AFTER INSERT/UPDATE OF quantidade em `item_estoque` que enfileira em `estoque_minimo_pendencia` (só se houver configuração do item). Participa da transação do movimento; worker/agendador esvazia a fila.
- D-04 sem mínimo legado → sem backfill. Ausente ≠ 0.
- Modo por filial em `estoque_minimo_modo` (DESLIGADO default se ausente / OBSERVAR / ATIVO). OBSERVAR avalia e grava episódios mas não conta no sino; DESLIGADO não avalia.
- Inelegível (sem alerta): item inativo ou que não controla estoque (agente confirma os campos reais de `item`); fica `INAPLICAVEL`.
- Saldo negativo = CRITICO. Lotes: usar o total do item_estoque.

## Tabelas (migração 20261221_estoque_minimo*.sql + .down.sql, PostgreSQL, sem BEGIN/COMMIT/CONCURRENTLY)
- estoque_minimo_configuracao(id, filial_id, item_id, escopo FILIAL|LOCAL, estoque_id null, quantidade_minima numeric(15,6)>=0, habilitado bool, versao int>=1, criado_em, atualizado_em, criado_por, atualizado_por) + únicos parciais por escopo + check escopo/estoque_id. FKs reais; local deve pertencer à filial (validar no serviço).
- estoque_minimo_alerta(id, configuracao_id, filial_id, estado ATIVO|ENCERRADO, gravidade BAIXO|CRITICO, saldo_snapshot, minimo_snapshot, aberto_em, atualizado_em, encerrado_em, motivo_encerramento, versao, escalado_critico_em) + único parcial ATIVO por configuracao.
- estoque_minimo_reconhecimento(id, alerta_id, usuario_id, reconhecido_em, observacao) único (alerta_id,usuario_id).
- estoque_minimo_modo(filial_id pk, modo, atualizado_em, atualizado_por).
- estoque_minimo_pendencia(item_id, filial_id, enfileirado_em) pk(item_id,filial_id) — alimentada pelo trigger.
- estoque_minimo_historico(id, configuracao_id, antes jsonb, depois jsonb, motivo, usuario_id, correlacao, em) — auditoria (não há serviço de auditoria único no estoque).
Nunca default 0. Aplicar só em banco isolado de teste (DB_NAME_TESTE próprio, nome pela frente "estoque-minimo"); NÃO no dev compartilhado.

## API (prefixos no padrão de aplicacao.ts, sem /api; DTO decimal como string; erro 409 por versão)
- GET /estoque-minimos?filialId&escopo&estoqueId&busca&categoriaId&situacao&somenteSemConfig&page&pageSize
- GET /estoque-minimos/itens/:itemId?filialId
- PUT /estoque-minimos  (upsert, versaoEsperada, motivo)
- POST /estoque-minimos/lote (≤100, tudo-ou-nada, erros por índice)
- GET /alertas-estoque-minimo?filialId&estado&gravidade&page&pageSize ; GET /alertas-estoque-minimo/resumo?filialId
- POST /alertas-estoque-minimo/:id/reconhecimento (versaoEsperada, observacao)
- GET/PUT /estoque-minimos/modo/:filialId
Situações: NAO_CONFIGURADO, DESATIVADO, NORMAL, BAIXO, CRITICO, SALDO_INDISPONIVEL, INAPLICAVEL. Resposta de mutação traz `avaliacaoPendente`.
Permissões (arquivo próprio S/modulos/estoque/minimo/minimo.permissoes.ts): estoque.minimo.visualizar, estoque.minimo.configurar, estoque.alertas.visualizar, estoque.alertas.reconhecer, estoque.minimo.modo.

## Arquivos (donos)
- Novos (livres): S/modulos/estoque/minimo/**, S/banco/migracoes/20261221_estoque_minimo*, B/paginas/estoque/minimo/**, B/servicos/estoqueMinimo.ts, B/tipos/estoqueMinimo.ts.
- Compartilhados, edição mínima por UMA frente e conferindo git diff (outras sessões têm mudanças pendentes): S/aplicacao.ts, S/banco/sementes.ts (permissões), S/rotinas/agendador.ts, B/App.tsx, B/componentes/layout/Topbar.tsx, B/paginas/item/formulario/CartaoEstoque.tsx. NÃO tocar: estoque.servico.ts, estoque.repositorio.ts, recebimento.servico.ts, fiscal, financeiro.

## DTO assumido pelo front (T05) — o backend T03/T04 DEVE casar
- Lista: `{items, page, pageSize, total}`; linha: itemId, nome, codigo, unidade, filialId, escopo, estoqueId, estoqueNome, configuracaoId, quantidadeMinima, habilitado, versao, saldoDisponivel, situacao, avaliacaoPendente (decimais string com ponto; sem config = campos null + NAO_CONFIGURADO).
- GET /estoque-minimos/itens/:itemId?filialId -> `{itemId, nome, unidade, filialId, configuracoes: Linha[]}` (linha da filial + locais).
- PUT: `{itemId, filialId, escopo, estoqueId, quantidadeMinima, habilitado, versaoEsperada|null, motivo}`; POST lote: `{alteracoes[], motivo}` -> `{totalAtualizado, items, avaliacaoPendente}`; erro de lote: `detalhes.erros[{indice, mensagem}]`, 409 por versão.
- Modo: GET/PUT /estoque-minimos/modo/:filialId `{modo}`. Filtro categoriaId aceito.

## Decisões pós-T03
- Erro de lote: `erros:[{indice,mensagem}]` na RAIZ do JSON (o tratador espalha detalhes); o front lê da raiz. 409 de versão: `{codigo:'VERSAO_CONFLITANTE', versaoAtual}`.
- REGRA FINAL (vale o código, minimo.tipos.ts classificarSaldo): saldo > mínimo = NORMAL; saldo <= 0 = CRITICO (inclusive mínimo 0 com saldo 0); 0 < saldo <= mínimo = BAIXO. Lista e avaliador usam a mesma função.
  ATENÇÃO regra do plano: disponivel <= minimo gera alerta (igual ao mínimo ALERTA). Divergência a resolver na T04 (seguir plano: saldo<=mínimo = alerta; saldo<=0 = crítico) e alinhar a situação da lista com a MESMA função.
- Auditoria do modo: só atualizado_por/em + console.info (aceito). Trocar o modo enfileira reavaliação da filial (T04).
## DTO de alertas (T04 serve, T06 consome)
- GET /alertas-estoque-minimo?filialId&estado(ATIVO|ENCERRADO)&gravidade&reconhecido(eu|alguem|nao)&busca&page&pageSize -> {items,page,pageSize,total}; item: id, configuracaoId, itemId, itemNome, unidade, filialId, escopo, estoqueId, estoqueNome, minimoSnapshot, saldoSnapshot, saldoAtual|null, estado, gravidade, abertoEm, atualizadoEm, encerradoEm|null, motivoEncerramento|null, versao, reconhecidoPorMim:boolean, reconhecimentos:[{usuarioNome,reconhecidoEm,observacao}]
- GET /alertas-estoque-minimo/resumo?filialId -> {ativosBaixo, ativosCritico, ativosReconhecidos, totalAtivos, modo}  (em modo DESLIGADO/OBSERVAR: totais zerados e `visivel:false`)
- POST /alertas-estoque-minimo/:id/reconhecimento {versaoEsperada, observacao} -> 201/200 registro; 409 se encerrado/versão.

## Pós-revisão T04 (P1-1, P1-2, P2) — migração 20261221 editada no lugar (não aplicada em banco real)
- Fila `estoque_minimo_pendencia` é APPEND-ONLY: `id` identity PK + (item_id, filial_id, enfileirado_em, tentativas, disponivel_em); índices só não-únicos; SEM FK (nem para item/empresa_filial: um FK tomaria FOR KEY SHARE e conflitaria com SELECT FOR UPDATE nessas linhas; a fila é descartável e o reconciliador cobre perdas). O trigger faz INSERT simples (a leitura da configuração é SELECT comum) => sem espera entre transações, sem deadlock por ordem de itens.
- Worker: `DELETE ... WHERE id IN (SELECT ... disponivel_em <= agora ORDER BY id LIMIT 100 FOR UPDATE SKIP LOCKED) RETURNING`, dedup por par e apaga as duplicatas do par com id <= corte lido (evento posterior sobrevive).
- Falha: reenfileira com tentativas+1 e backoff 5 s·2^(n-1) (teto 15 min); na 8ª tentativa vai para `estoque_minimo_pendencia_falha` (quarentena, log único) e só o reconciliador a retoma (limpa a quarentena ao avaliar). Sem repegar falha na mesma execução.
- "Não controla estoque" (inelegibilidade) = o item NÃO ter `item_estoque`; não existe flag em `item`.
- Busca usa LIKE (collation não determinística já ignora caixa; ILIKE dá 0A000) com `%`, `_` e `\` escapados (escape padrão é a barra). `salvarLote` resolve as linhas sequencialmente.

## Pendências (backend, 2026-11-15)
- Permissões padrão: não existem papéis/perfis padrão no servidor (permissão é por usuário em usuarios_permissoes). O administrador recebe TODO o catálogo (permissoes.catalogo.ts agrega as cinco do mínimo; nenhuma está em SEM_CONCESSAO_AUTOMATICA) em `aplicarSementes`, que roda na instalação e em `atualizar()` do instalador (instalacao.servico.ts) => instalações existentes recebem pela atualização, sem migração. Outros usuários: concessão manual pela tela de permissões. NÃO alterado: `modulos/suporte-remoto/perfis.ts` (lista espelhada no Control Plane; incluir estoque.minimo.visualizar/estoque.alertas.visualizar no perfil `leitura` exige editar os DOIS arquivos — decisão do dono do suporte remoto).
- Purga (minimo.purga.ts, agendada de hora em hora + 1ª rodada após o atraso inicial): apaga de estoque_minimo_pendencia, em lotes de 1000 (até 50 por rodada, FOR UPDATE SKIP LOCKED, para se o fence ligar): enfileirado_em > 30 dias (qualquer filial) OU > 7 dias com filial sem modo/DESLIGADO ou sem configuração habilitada do item na filial. Fila > 200000 linhas: um console.warn (rearma quando baixar).
- Quarentena (minimo.quarentena.servico.ts; rotas em minimo.alertas.rotas.ts, filial por exigirAcessoFilial => 404 sem vínculo):
  - GET /alertas-estoque-minimo/quarentena?filialId (estoque.alertas.visualizar) -> `{items:[{id,itemId,itemNome,filialId,tentativas,ultimaFalhaEm,mensagem}],total}`. A tabela só tem item_id, filial_id, tentativas, falhou_em: `id` = itemId (chave é item+filial), `ultimaFalhaEm` = falhou_em (ISO), `mensagem` = SEMPRE null. Máx. 500 itens, mais recente primeiro; total = contagem da filial.
  - POST /alertas-estoque-minimo/quarentena/reprocessar {filialId, itemId?} (estoque.minimo.modo) -> `{reprocessados:number}` (200; 0 se nada a reprocessar). Em uma transação apaga da quarentena e insere em estoque_minimo_pendencia com tentativas 0; log estruturado `[estoque-minimo] quarentena reprocessada {usuarioId, filialId, itemId, reprocessados}`.
  - 400 filialId ausente/inválido; 403 sem permissão; 404 filial sem vínculo.

## Pós-roteiro final (2026-11-15)
- Escopo LOCAL: a lista com escopo=LOCAL e o GET por item devolvem uma linha por par item×estoque ativo onde o item tem item_estoque (NAO_CONFIGURADO quando não há LOCAL); a lista geral só traz LOCAL já configurados. PUT cria LOCAL com versaoEsperada null.
- Papéis: não há papéis padrão (permissão por usuário); admin recebe o catálogo; perfil 'leitura' do suporte remoto fica de fora (arquivo espelhado no Control Plane).
