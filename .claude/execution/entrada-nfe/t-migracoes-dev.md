# Migrations da entrada no dev — 16/11/2026 (verificação retroativa; nada aplicado por esta sessão)

## Fato central
As três migrations (Fiscal 20261225_fiscal_entrada_reprocesso_manual e 20261226_fiscal_entrada_caixa_flag; Core 20261228_estoque_recebimento_incidente_evento) JÁ estavam aplicadas no dev quando esta tarefa começou: hoje 16/11 09:54:59–09:55:00, num lote só, junto das migrations de outras frentes (Core 20261225_fluxo_extrato_vinculo, 20261226_lote_quarentena_perda, 20261227_simulador_vencimentos; depois 20261229_totem_nfce_impressora_pagamento às 10:16). A aplicação ocorreu FORA do nosso fluxo: sem o backup prévio de 16/11, sem teste em clone e junto de migrations alheias (provável migração automática ao subir o servidor do dev). Esta sessão não aplicou, não reverteu e não restaurou nada no dev, não iniciou nem parou servidor.

Mitigações que valem: as três são aditivas (colunas/tabela nova/ampliação de CHECK); as tabelas tocadas têm 0 linhas no dev (fiscal_outbox 0, estoque_recebimento_incidente 0, fiscal_entrada_caixa_flag 0); dump de 15/11 (`C:\Users\Usuario\backups-dev-entrada-nfe-20261115\`, anterior a todas) + novo dump de agora (`...-20261116\`, já com tudo aplicado); verificação em clone abaixo.

## Checklist

### 4. Backup e restauração (feito primeiro)
- `pg_dump -Fc` de `restaurante` e `restaurante_fiscal` (somente leitura) em `C:\Users\Usuario\backups-dev-entrada-nfe-20261116\` (restaurante.dump 2,5 MB; restaurante_fiscal.dump 3,0 MB), 10:27. MANTIDOS.
- Restaurados com `pg_restore --no-owner` em `restaurante_teste_entrada_mig1` e `restaurante_teste_entrada_mig1_fiscal`. Contagem exata de linhas em todas as tabelas (377 no Core, 150 no fiscal): fiscal IGUAL; Core IGUAL, exceto `backup_wal_segmento` (dev 2469 x clone 2459), tabela viva do monitor de backup que continuou gravando depois do dump. `migracoes` 64 (Core) e 24 (fiscal) iguais.
- Procedimento de volta (só com autorização do usuário, nunca por esta sessão): parar o servidor do dev, `dropdb`/`createdb` do banco e `pg_restore -d <banco> --no-owner <dump>` do dump de 15/11 (perde tudo posterior e as migrations das outras frentes) ou do de 16/11 (estado atual); religar o servidor. Para desfazer só as três: `.down` na ordem inversa, só se for a última aplicada (a 20261228 hoje NÃO é: há a 20261229).

### 1. Teste isolado ida/volta/ida (nos clones; runner @foodsystem/banco com pasta temporária, trava e transação por arquivo)
- Fiscal: `.down` da 226 e da 225 (reverterUltimaMigracao, uma por vez, 284 ms e 228 ms) removeram tabela, 3 colunas, CHECK, trigger e função e as linhas em `migracoes` (22). Reaplicação das duas OK (306 ms), migracoes 24, 3 colunas, 1 trigger, tabela existe. Idempotência: segunda chamada `aplicadas []` (132 ms).
- Core: no clone a 20261228 não era a última; revertida a 20261229 antes (clone), depois o `.down` da 228. Com 4 linhas semeadas no clone (um código antigo cada + EVENTO_ID_PAYLOAD_DIVERGENTE): o `.down` apagou SÓ a EVENTO_ID_PAYLOAD_DIVERGENTE e restaurou o CHECK de 3 códigos; reaplicar 228+229 (224 ms) revalidou as 3 linhas existentes no CHECK novo (sem erro), aceitou inserir o 4º código; segunda chamada `aplicadas []`; migracoes 64.
- Trava (`foodsystem_migracoes` / `foodsystem_migracoes_fiscal`) e uma transação por arquivo: vêm do runner (emTransacao por arquivo); usados nos testes acima. Não medi disputa da trava; o monitor de backup do dev segura um advisory lock próprio (pid servelocal-backup-monitor), sem relação com a migração.

### 2. Colisões e ordem
- Pastas: prefixos duplicados já existentes e alheios (Core 20261115 e 20261217); nenhuma colisão nova. Fiscal sem duplicados. Todas as três têm `.down`.
- Nenhuma outra migration (Core ou fiscal) referencia `reprocessos_manuais`, `ultimo_reprocesso_*`, `fiscal_entrada_caixa_flag`, `estoque_recebimento_incidente`, o trigger ou o CHECK, além da 20261217_estoque_recebimento_integridade (que cria o CHECK/tabela, aplicada em 15/11 21:49, antes). A 20261228 depende só da 20261217; as fiscais só de fiscal_outbox (20261120).
- Pendentes de outras frentes no dev: NENHUMA (todos os arquivos de `migracoes` e `migracoes-fiscal` estão em `migracoes`). Logo não há conflito futuro de ordem entre estas e outras já aplicadas.
- `src/banco/migracoes.test.ts` (DB_NAME_TESTE próprio): 17 de 18 passam. FALHA "core: registrada, sem pendência e sem reversão": a lista esperada do teste já contém a 20261228, mas NÃO tem a `20261229_totem_nfce_impressora_pagamento.sql` (da frente do totem/outra sessão). Não é das nossas três; correção pertence à frente da 20261229 (arquivo com alterações não commitadas de outras sessões; não editei). O teste fiscal (registrada das duas fiscais) passou.

### 3. Destrutivo, locks, trigger
- Nada de DROP de dado/DELETE/ALTER TYPE/reescrita: 225 = 3 ADD COLUMN (default constante int NOT NULL e dois nulos: sem reescrita no PG18) + CHECK + função + trigger; 226 = CREATE TABLE; 228 = DROP/ADD CONSTRAINT CHECK numa tabela de 0 linhas (o `.down` da 228 faz DELETE só do código novo, intencional).
- Locks: ADD COLUMN/CHECK/TRIGGER em fiscal_outbox e DROP/ADD CONSTRAINT em estoque_recebimento_incidente pegam ACCESS EXCLUSIVE, breves (tabelas com 0 linhas no dev; no clone cada arquivo levou 130–340 ms incluindo conexão). Seguro com servidor no ar no dev; em produção, com tabela grande, o ADD CONSTRAINT valida a tabela inteira sob lock: avaliar `NOT VALID` + `VALIDATE` se fiscal_outbox/incidente forem grandes lá.
- Trigger `trg_fiscal_outbox_reprocessos_manuais_nao_diminui` (BEFORE UPDATE, só impede diminuir o contador) convive com `trg_fiscal_outbox_bloqueia_update/delete`: no clone, ciclo de insert, retentativa (tentativas+1), letra morta, reabrir (contador+1), publicado: tudo passou; `UPDATE reprocessos_manuais=0` recusado ("não diminuem"). integracao-entrada (inclui worker/outbox/reprocesso) passou.

### 5. Compatibilidade com outras sessões
- Servidor do dev no ar (workers conectados em `restaurante`: delivery_platform_vinculo, relatorio_arquivo, estoque_minimo_pendencia, site_instancia; servelocal-backup-monitor). Nenhum processo de migração concorrente visto; a trava só estava com o monitor de backup. Não mexi.
- git: as migrations (e várias outras) aparecem como `??` (não rastreadas); `migracoes.test.ts` e `20261224_boleto_dinheiro_caixa.sql` modificados por outras sessões.

### Testes de integração (bancos isolados, --test-concurrency=1, DB_NAME_TESTE próprio)
- `integracao-entrada.test.ts`: 24/24 passam rodado sozinho. Na primeira execução, junto com os outros dois arquivos, o arquivo falhou em nível de arquivo ("test failed", 258 s, sem subteste detalhado) e na reexecução isolada passou: provável contenção/tempo do ambiente compartilhado, causa não diagnosticada.
- `entrada-caixa-flag.api.test.ts`: passou (6 casos: default desligado, ligar/desligar, versão 409, permissões, isolamento por filial, entrada inválida).
- `recebimento.test.ts`: passou (D1, idempotência/fingerprint, R1 do mesmo evento_id).
- Fumaça no dev (SELECT apenas): fiscal_entrada_caixa_flag 0 linhas; fiscal_outbox 0; estoque_recebimento_incidente 0; migracoes Core 64. GET da flag via API do dev NÃO executado (exigiria autenticação e rota viva; o teste de API prova o default desligado).

## O que rodou / o que não
Rodou: dumps, restauração e comparação, ida/volta/ida em clone, SQL do trigger no clone, análise de colisões, migracoes.test.ts, três suítes de integração, SELECTs no dev.
Não rodou: GET real contra o servidor do dev; medição de lock com carga concorrente; teste em produção (nada de produção).

## Limpeza
Apagados pelo nome exato: restaurante_teste_entrada_mig1, restaurante_teste_entrada_mig1_fiscal, restaurante_teste_entrada_mig1_t, restaurante_teste_entrada_mig1_t_fiscal (os DB_NAME_TESTE _suite e _t2 se removeram sozinhos). Bancos novos de outras sessões que apareceram no servidor (fluxo_caixa_ui_teste*, fs_teste_vencimentos_f1_rec2*, restaurante_teste_totem_roteiro*) não são meus: não toquei. Script temporário do runner removido.
