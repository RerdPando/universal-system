# Checkpoint — entrada-nfe

- Plano fonte: `docs/plano-melhoria-entrada-nfe/` (01–04)
- Roteiro: `.claude/execution/entrada-nfe/roteiro.md`
- Branch/commit (se conhecidos): branch dev; commit não verificado (árvore com mudanças de outras sessões)
- Última atualização: 2026-11-15 (L02 concluído)
- Lote concluído: L02 (T01, T02), depois do L01 (T00)
- Próximo lote: L03 (T03) exige D1 e troca manual para sonnet/high. Enquanto D1 não vier, o que não depende dela: L04 (T04 + T06; T06 precisa antes da escolha do mecanismo de tipos) e T10/T11.
- Próximo modelo/esforço sugerido: sonnet/medium
- Tipo de execução: principal
- Confirmação de troca manual do principal: não necessária para L02; pedir antes do L03 (sonnet/high)

## Estado em 15/11/2026 (tarde) — pronto: T00–T04, T06, T07, T09, T10 (back+front), T13, T01b; em curso: T05
- Consolidada do backend (sozinha, máquina livre): tsc 0; 292 testes, 291 passam, 1 falha PREEXISTENTE (fiscal.arquitetura "Core não importa o fiscal": dashboard.servico, danfe-na-fila, impressao-pdv.servico, tef-impressao — outras frentes), 0 pulados (EN-43 agora roda e passa, mais estrito).
- T04: `pendencias-entrada.ts` (54 códigos, nível/origem/escopo/ação/alvo), `pendencias_detalhe/avisos_detalhe`; `/acoes` NÃO expandido (decisão do agente: ações vão em `acao_sugerida`).
- T06: pacote `packages/contratos-fiscal-entrada` (Zod, 42 testes, drift contra CATALOGO); backoffice importa dele; backend não consome (rootDir/commonjs).
- T10 back: `GET /prontidao-conferencia`, `POST /regras-custo/rascunho-sugerido` (nunca publica). T09/T10 front: rotas `#/fiscal/entrada/acompanhamento` e `#/fiscal/entrada/prontidao-conferencia`.
- T13: estendeu o módulo de ocorrência do FISC-B-004 (outra sessão, sem commit, migration 20261122): carta de correção após confirmar abre ocorrência (migration 20261123); FISC-B-001 mitigado (EFD aponta ERRO, falta decisão do contador C-01).
- T01b: abas pelo estoque (tabela `fiscal_entrada_estoque_estado`, migration 20261124); campos `status_estoque` e `grupo` por item; `grupo=outras`.
- T07: caixa nova atrás de alternância em localStorage por filial (não há flag por filial no servidor; decisão pendente p/ canary).
- Migrations novas, nenhuma aplicada em dev: 20261119 (índices lista), 20261120 (integração), 20261123 (ocorrência CC-e), 20261124 (estado estoque) fiscais; 20261217_estoque_recebimento_integridade (Core, prefixo colide com fluxo_caixa_ajuste_tecnico de outra frente). 20261121/22 são de outra sessão.
- Pendente: T05 (em curso), T08, T11, T12 (roteiro no navegador); R1, R2, guarda de arquitetura; limpar bancos `restaurante_teste_entrada*` pelo nome no fim.

## Decisões do usuário (15/11/2026) após o T03
- T03 aceito funcionalmente com ressalvas. Lote: manter o bloqueio (explicar e orientar abertura manual); abertura com lote = evolução separada. Permissão `fiscal.entrada.integracao.operar`: admin sim; gestor fiscal só por concessão explícita; demais não.
- Pendências antes da produção: R1 (mesmo evento_id com payload diferente = erro de integridade explícito), R2 (política própria de tentativas no reprocesso manual, sem UPDATE que zere), guarda de arquitetura (outra frente), colisão do prefixo de migration 20261217 (existem `estoque_recebimento_integridade` e `fluxo_caixa_ajuste_tecnico`; nomes diferentes, verificar ordem antes de aplicar).
- L04 autorizado: T04 (pendências por origem/gravidade/ação: conferência, escrituração, entrega ao estoque) e T06 (Zod compartilhado em pacote independente). Sem commit, sem migration em dev.

## T03 — VALIDADO (15/11/2026, após o disco ser liberado)
- tsc 0. Suíte da entrada + recebimento.test + guarda de arquitetura: 190 testes, 188 passam, 1 falha, 1 pulado (EN-43). `integracao-entrada.test.ts` 13/13 (corrigi nele um UPDATE que o gatilho do banco proíbe: tentativas não diminuem).
- A 1 falha é `fiscal.arquitetura.test.ts` "Core não importa o fiscal": violações em dashboard.servico.ts (commitado, sem mudança minha) e em danfe-na-fila, impressao-pdv.servico, tef-impressao.servico (arquivos novos de outra sessão). Nenhum é do T03.

## T03 (15/11/2026) — histórico: IMPLEMENTADO, EM VALIDAÇÃO (disco liberado pelo usuário)

- D1 decidida (saldo zero automático com condições). backend-sonnet/high implementou: `garantirPosicaoParaRecebimento` no Core, preflight na conferência, fingerprint + incidente, read model e DLQ em `/fiscal/entrada/integracao`, permissão `fiscal.entrada.integracao.operar`, migrations `20261120_fiscal_entrada_integracao` e `20261217_estoque_recebimento_integridade` (checar colisão). Nada aplicado fora do banco de teste.
- Rodou antes da queda: `recebimento.test.ts` 12/12. Falta: tsc, `integracao-entrada.test.ts`, suíte da entrada (baseline 124/1 pulado), `fiscal.arquitetura.test.ts`.
- Decisões abertas: nota com lotes sem posição; papéis da nova permissão.

## Entregas aceitas

- T00 (reconhecimento, sem código). Evidências:
  - `npx tsc --noEmit` em apps/restaurant/server: saída 0.
  - Testes da entrada com `DB_NAME_TESTE=restaurante_teste_entrada`, `--test-concurrency=1`: 102 testes, 101 passam, 0 falham, 1 pulado, ~279 s. Arquivos: `dominio/entrada/*.test.ts`, `aplicacao/entrada/*.test.ts`, `fase7.aceite.test.ts`, `entrada.auditoria.test.ts`. O pulado é o EN-43 (defeito FISC-B-001 conhecido, atrás de `AUDITORIA_FISCAL_DEFEITOS=1`).
  - Banco de teste `restaurante_teste_entrada` ficou criado (é desta frente; limpar pelo nome quando acabar).

- T01: lista paginada. `GET /fiscal/entrada/documentos` com `pagina`/`limite` (resposta `{itens,pagina,limite,total}`; sem esses parâmetros devolve o array de antes), filtros no SQL (`q`, status, grupo, manifestacao, situacao_sefaz, origem, ambiente, emissao_de/ate, recebida_de/ate) e `GET /documentos/contadores`; migration `20261119_fiscal_recebido_lista_indices` (+down), aplicada só no banco-modelo de teste (dev e produção ainda não). Ordem do array sem paginação passou a emissão desc + id desc. Grupos de aba (precisa_acao, em_andamento, concluidas, outras) são decisão do agente; validar no T07. EXPLAIN com 20 mil linhas sem Seq Scan na lista sem texto; `q` por nome (LIKE) não usa índice.
- T02: prazo da conclusiva = 90 dias da autorização desde 01/06/2026 (aviso do portal 27/05/2026 e NT 2020.001 v1.60 conferidos). Leitura literal: vale pela data de avaliação, inclusive para notas antigas. Perguntas abertas ao fiscal (D4): regime das notas autorizadas antes de 01/06 e prazo da retificação (§3º da cláusula 15-C do Ajuste 7/05). Pendente: coluna "situação consultada em" (não existe) e cronômetro por documento (exige expor `prazosDaManifestacao` no detalhe).
- Validação do lote (juntas, minha rodada): `tsc` do servidor 0; suíte da entrada com `DB_NAME_TESTE=restaurante_teste_entrada`: 124 testes, 123 passam, 0 falham, 1 pulado (EN-43, FISC-B-001), ~172 s. Também corrigi o texto "180 dias" no `testes/an-simulado.ts`.

## Estado atual

- Fatos do retrato conferidos no código: lista sem paginação com filtro de status em memória (`entrada.controlador.ts` listarDocumentos); o saldo ausente é só aviso na conferência (`conferencia.servico.ts`) e o Core lança 409 `item_estoque` (`recebimento.servico.ts`); 409 por `versao` na conferência e confirmação; Core idempotente por `origem_id` (retorna `JA_RECEBIDO` sem comparar o payload, então não há fingerprint hoje).
- Padrões do projeto para reaproveitar:
  - Paginação: `pagina` + `limite` (zod, `limite` máx. 100) como em `cheque.esquema.ts` e `boleto.esquema.ts`, e o cliente do backoffice manda `pagina`/`limite`. Usar page+limite, não cursor.
  - 409 de versão: `ErroAplicacao(..., 409, 'versao', { versao_atual })` já existe em `beneficio-fiscal.servico.ts`; a conferência ainda não devolve `versao_atual`.
  - Contrato: só os serviços de nuvem (control-plane, delivery-platform) têm `openapi.json` com teste de contrato. O servidor local não tem OpenAPI para `/fiscal/entrada` nem gerador de tipos no backoffice. **T06 não pode "usar o que existe"**: precisa de decisão do mecanismo (esquemas zod compartilhados ou OpenAPI do servelocal). Isso muda o tamanho do T06 e vai ser reclassificado antes dele.
  - Achado relevante ao T13: defeito já catalogado FISC-B-001 (nota cancelada depois da entrada confirmada permanece na EFD como regular). Entra no escopo do T13.
- Arquivos relevantes: ver roteiro.
- Testes: baseline acima; nada alterado no código.
- Bloqueios: D1 bloqueia o T03. D4 (retificação) aberta para o fiscal.
- Próxima ação exata: L02 (T01 backend-sonnet; T02 fiscal-sonnet, que começa conferindo a norma no documento oficial do plano 01 §3).

## Segurança

Não armazenar senhas, tokens, chaves, certificados, PII, dados fiscais sensíveis ou valores de configuração privada.

## Estado em 15/11/2026 (noite) — DESENVOLVIMENTO FINALIZADO (T00–T13)
- T11: sem ganho relevante, nada otimizado (t11-desempenho.md). T12: roteiro no navegador com API real em banco isolado (t12-roteiro-navegador.md); 3 correções de CSS/a11y; achados abertos no documento.
- Backend (em partes): 315 testes, 314 passam; falha única = guarda "Core não importa o fiscal" (outras frentes). tsc geral quebra só por src/testes/evidencia-homologacao.ts (outra sessão). Backoffice: tsc 0, 625/625.
- Bancos de teste desta frente removidos. Nenhuma migration aplicada em dev. Sem commit.
- Pendentes de decisão: flag por filial no servidor, ordem/aplicação das migrations (prefixo 20261217), R1/R2, botões Tratar/Escalar fora da letra morta, D4/C-01, XMLs reais do usuário.

## Estado em 16/11/2026 — pendências de backend (R1, R2, flag por filial)
- Feitas, sem commit e sem migration em dev: ver `t-pendencias-backend.md`. R1 (mesmo evento_id com outro payload = incidente EVENTO_ID_PAYLOAD_DIVERGENTE), R2 (contador/limite/espera próprios do reprocesso manual; migration fiscal 20261225), flag por filial `GET/PUT /fiscal/entrada/caixa-nova` (migration fiscal 20261226) + Zod no pacote contratos-fiscal-entrada.
- Provas: tsc 0; entrada 186/186 + 95/95 + integração/flag 24/24; pacote 88/88; migrações fiscais ida/volta ok. Falhas que NÃO são desta frente: migracoes.test (vínculo do extrato, outra sessão) e fiscal.arquitetura "Core não importa o fiscal" (dashboard, danfe-na-fila, impressao-pdv, tef-impressao).
- Bancos `restaurante_teste_entrada_pend*` apagados.
