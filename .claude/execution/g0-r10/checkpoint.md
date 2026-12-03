# G0 — checkpoint (15/11/2026)

Plano aprovado pelo usuário: .claude/execution/g0-r10/plano.md. Sem commit (a pedido).

## Feito
- G0.1 (guarda de disco do PostgreSQL), verde:
  - dominio/guarda-disco.regras.ts (+ .test, 6), aplicacao/guarda-disco.ts (+ .test, 5), em apps/restaurant/server/src/modulos/backup/.
  - Ganchos mínimos: api/backup.rotas.ts (GET /backup/guarda-disco, permissão backup.gerenciar), index.ts (vigia de 5 min ligada em
    iniciarBackup, GUARDA_DISCO=desligado corta), api/backup.api.test.ts (+1 teste, 8/8).
  - tsc do servidor limpo; módulo de backup 94/102 numa rodada com falha transitória de disco do PostgreSQL (o arquivo de API
    refeito passa 8/8).
  - Real nesta máquina: NORMAL, 27,9 GB livres, nenhum slot.
- Ajuste ao plano: o "bloqueio" é só o sinal bloquearOperacoesPesadas no relatório; nenhuma operação existente foi alterada
  para obedecê-lo (gerenciador-backup é de outra frente). Ligar o sinal ao backup completo e à restauração entra no G0.2.

- G0.2 (backup e restauração comprovados), verde (16/11/2026, 5 de 5, ~13 min): infra/scripts/g0/restauracao-comprovada.ts + backup/infra/restauracao-fisica.ts.
  Cluster PostgreSQL 18 descartável (initdb, porta livre, senha gerada) → GerenciadorBackup real (cifrado+gzip, WAL contínuo) →
  restauração até o fim do WAL idêntica (contagem e md5 por tabela) e PITR até o instante T1 (sem o lote T2) → recusa de pasta com
  conteúdo, sem chave e LSN malformado. Achados: recovery_target_time exige o formato canônico (YYYY-MM-DD HH:MM:SS.mmm+00), não ISO com T/Z;
  sequência pós-recuperação fica à frente (até +32 no fim do WAL; em PITR mais, mas nunca atrás).
  Uso: da pasta apps/restaurant/server, node ../../../node_modules/tsx/dist/cli.mjs ../../../infra/scripts/g0/restauracao-comprovada.ts (cwd sem .env).
  Falhou 3x por memória baixa da máquina (exit 127) antes de rodar; um postmaster órfão foi parado pelo pg_ctl na pasta dele.

- G0.3 (recifragem da R8), verde (16/11/2026, 9/9 com a regressão do registro): site-instance/src/registro/recifrar-colunas.ts (+ .test, 6).
  INVENTARIO de 9 tabelas / 16 colunas cifradas (e-mail, filas, segredos, formulários, newsletter, link da reserva, VAPID, push, avise-me);
  o teste lê as migrações e falha se surgir coluna *_cifrad* fora da lista. conferir/recifrar por empresa (noInquilino), paginado por chave
  primária, troca otimista (WHERE coluna = texto lido), idempotente, reversível (chave de antes como atual), ilegível só contado,
  empresa fora do ar não para as outras, saída só com contagens. CLI: chave-mestra conferir|recifrar agora cobre registro + colunas de todas
  as empresas (instancia.cli.ts); a CLI só foi verificada por tsc (sem teste do comando em si).
  Achado: recifrarRegistro antigo só cobria 2 colunas do registro; sem isto, girar a chave deixaria os dados da R8 ilegíveis.

- G0.4 (SMTP e push contra servidores falsos), verde (16/11/2026, 9/9, 0 pulados): site-instance/src/testes/g0-comunicacao.test.ts.
  Push: serviço HTTP falso confere método, Authorization VAPID (JWT ES256 verificado com a chave pública do cabeçalho, aud = origem, exp <= 24 h),
  TTL, content-length e decifra o corpo aes128gcm com a http_ece de referência; 201/404/410/429/5xx, serviço mudo (tempo esgotado) e fora do ar;
  endereço fora dos serviços de push recusado sem abrir conexão. SMTP: sem rebaixamento (STARTTLS exigido e não oferecido => senha nunca enviada),
  certificado autoassinado derruba antes de qualquer AUTH, servidor mudo e conexão derrubada falham rápido e como falha que passa, 5xx permanente, 4xx passa.
  Guarda de rede no arquivo: nenhuma conexão para fora da máquina (e falha se nenhuma conexão foi vista). Certificado gerado na hora com openssl
  (o scanner de segredos barrou uma chave embutida; não registrei exceção). Limite: o STARTTLS bem-sucedido com certificado confiável não foi
  provado (o transporte não aceita uma CA do teste).

- G0.5 (ensaios de falha em cluster descartável), verde (16/11/2026, 2/2, exit 0): infra/scripts/g0/falhas-comprovadas.ts.
  Queda no meio da escrita (parada imediata com transação aberta): confirmado fica inteiro, não confirmado some, recuperação automática no log.
  Slot órfão: a guarda vê, vai a CRÍTICO e pede para segurar operações pesadas; sem o slot + CHECKPOINT o WAL é reciclado e volta a NORMAL.
  1ª rodada falhou por defeito do ensaio (disco da máquina <10% livre => partia em ATENCAO); limiares de espaço fixados no ensaio. Duas rodadas morreram com exit 127 (pouca RAM) e foram repetidas.
  Não feito: restauração interrompida/retomada (só a recusa de destino não vazio), interrupção do postgres-update, disco cheio simulado.
  Runbook: .claude/execution/g0-r10/runbook.md.

- G0.6 (16/11/2026): tsc limpo em site-instance, restaurant/server, control-plane e admin. Módulo backup do restaurant/server: 102/102.
  site-instance, suíte completa: estourou 25 min (máquina carregada, instance.db_busy), com 3 falhas; rerodados isolados: editor e recifrar passam,
  formularios 7/7 (uma rodada deu ECONNRESET de fetch local, passou na seguinte). Suítes completas de restaurant/server e control-plane NÃO rodadas nesta
  etapa (falhas conhecidas não minhas: 4 no control-plane, 1 no admin). Meus bancos de teste: nenhum restante.

- Pendências fechadas em 16/11/2026 (depois do G0.6):
  Guarda de disco: GerenciadorBackup.d.guarda segura o base backup AUTOMÁTICO em CRÍTICO (manual segue); alertas na tela de backup (obterAlertasDaGuarda).
  Restauração: marca RESTAURACAO_INCOMPLETA + opção retomar (só apaga pasta marcada); recusa por espaço antes de criar a pasta. postgres-update morto no meio da migração (interrupcao.test.ts) e CLI chave-mestra como processo (recifrar-colunas.test.ts): verdes.
  TLS com certificado confiável (NODE_EXTRA_CA_CERTS no filho): e-mail entregue, senha só depois do TLS; é TLS direto, não STARTTLS.
  Alergênicos: 18 do Anexo III conferem (fonte: cópia do texto, não o DOU; revisão Anvisa 2025 não confirmada).
  Revisão independente do push (Opus, só leitura): sem P0; P1-1 (ponto fora da curva derrubava o lote) e P1-2 (rotas /notices sem idempotente) CORRIGIDOS com testes; P2 abertos: SSRF/TOCTOU do lookup, GET /push/key abre a privada, saída do push no storefront, prazo de 100 dias da inscrição de reserva, Topic/padding, AAD na cifra.
  ORD-011: servelocal avisa a nuvem (LojaPublicaSync.entregaPorRaio -> deliveryByRadius na loja pública, outbox ao salvar a área), checkout dos dois aparelhos com cotação (storefront 215/215, tsc limpo). FALTA: chamar entregaArea.resolverEntrega no fechamento do pedido (pedido-online.servico.ts, com alterações de promoções sem commit) e usar taxa/mínimo/prazo no total; cidade/UF só na cotação; header/CartPanel/sacola do celular ainda mostram a taxa única.
  Migrações no dev (site-instancia ate 20261124, control-plane 20271114/15): NÃO aplicadas (fora da autorização).

- Com a autorização do usuário (16/11/2026, "tem minha permissão"):
  ORD-011 FECHADO: pedido-online.servico.ts chama entregaArea.resolverEntrega (taxa, mínimo e prazo extra da cotação recalculada; retirada/área desligada = taxa única); entrega-area.api.test.ts 21/21 (3 de ponta a ponta: sem cotação 422, taxa por faixa, ponto forjado recusado sem gravar, taxa que subiu 409 e aceite); loja-online/*.test.ts 119/119.
  Migrações aplicadas no dev pelo postgres-update (cópia pg_dump antes, em %TEMP%pgu-copias): control-plane 20271114 e 20271115; site-instancia 20261121 a 20261124; estado: tudo pronto. Eram só expansão (sem DROP/ALTER COLUMN/RENAME).
  Push P2: GET /push/key não decifra a privada; resposta do provedor descartada sem ler. Demais P2 abertos (SSRF/TOCTOU, saída no storefront, prazo de 100 dias, Topic/padding, AAD, Avise-me fora do try).
  G4 promoções NÃO feito: o motor (ADR 031) segue sem commit na árvore (outra sessão); sync/selos/vigência no site dependem dele.
  Falhas do control-plane que não são minhas: migracao.test.ts (lista de tabelas esperada não conhece as driver_* do Device Hub), contrato servelocal/concessões de suporte, openapi, catálogo de promoções.

## Próximo
- G4 quando o motor de promoções for commitado; P2 restantes do push; taxa cotada no header/painel da sacola; sem commit.

## Estado do ambiente
- Slot restaurant_backup removido do PostgreSQL de dev com autorização do usuário (WAL 24 GB -> 112 MB).
- 213 bancos de teste meus apagados; só os meus.

## 16/11/2026 — fechamento (commits 403d2c36 … 33836f43, sem push)
- Commits por frente: G0/R10 + contratos do CP; servidor do restaurante; frontends do restaurante; nativo/device-hub/infra; CP/admin/delivery; site (G4, taxa cotada, P2 do push, ensaios). Ficaram de fora: docs/ (apagada de propósito), src_perf2_baseline (certificados de teste), temporários e as alterações de totem/kiosk/fluxo de caixa que apareceram depois (outra sessão).
- Control Plane: suíte completa 635/635 (migracao.test.ts com driver_*, exemplo assinado de concessão regerado, sha/cópias do openapi, migração 20271117 dos prefixos do catálogo).
- STARTTLS 2/2; disco cheio real 7/7 (tmpfs 96 MiB no Docker: PANIC do WAL, volume ampliado, recuperação); APKs de debug do backoffice e do entregador gerados (não instalados em aparelho).
- Abertos: sacola do site ainda soma product.price cheio (o pedido recalcula no servidor); elemento Restaurante e Hero mobile sem selo; início de promoção até ~5 min de atraso; `removed` na resposta do descadastro do push; opt-out por link nos e-mails do Avise-me; migração em lote das linhas antigas de push; conformidade LGPD não declarada; migração 20261125 (site-instancia) NÃO aplicada no dev; bancos *_modelo_* de teste ficaram.

## 16/11/2026 — pendências fechadas (segunda rodada)
- Sacola/total do site estimados pela promoção (de/por, atacarejo, combo, vigência) com economia e aviso de conferência; selo no elemento Restaurante, busca e Hero mobile. Storefront 241/241, tsc limpo. Visual não visto no navegador.
- Início exato da promoção: o servelocal grava o sinal `promocao.virada` no instante da virada (recalculado ao reiniciar; trabalhador sai na mesma passada). `window` (texto da janela), `acumula` e `promotions` (lista) entregues na API pública; a UI ainda não desenha `window` nem `promotions`.
- Push: `removed` saiu dos descadastros; opt-out por link (GET assinado, 180 dias) nos e-mails do Avise-me, com rota também na casca (proxy.ts). Risco conhecido: scanner de e-mail que pré-busca o GET cancela os pedidos pendentes (o ideal é página de confirmação com POST).
- Dev: migrações do CP (20271117) e do site-instancia (20261125) já aplicadas pelos servidores de dev; pgu estado = pronto nos 4 bancos; removidos 2 registros órfãos de nomes antigos de migração; pg_dump antes em %TEMP%\pgu-copias (…-b.dump).
- Inventário LGPD em lgpd-site.md (não declara conformidade; lista decisões jurídicas pendentes).
- Ainda abertos: reembrulhar linhas antigas de push no formato vinculado (operação em banco real, não autorizada); UI de `window`/`promotions`; tetos de push a calibrar; LGPD (decisões da empresa).
