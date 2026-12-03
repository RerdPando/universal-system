# G0 — plano de execução (proposto em 15/11/2026, escopo aprovado pelo usuário; este plano aguarda aprovação)

Origem: relatório da R10. Os documentos antigos do G0 foram removidos de propósito; nada aqui os presume. O escopo foi
levantado a partir do código de hoje. Nenhum passo abaixo foi implementado.

## Regras (da autorização do usuário)
- Tudo em ambiente isolado: PostgreSQL descartável (porta própria, pasta própria), dados sintéticos, destinatários e
  servidores falsos. Nunca o PostgreSQL de desenvolvimento compartilhado (porta 3309) para operações de backup, restauração
  ou recifragem.
- Sem deploy, sem migração destrutiva, sem dado real, sem rotação de segredo real, sem envio fiscal, sem e-mail ou push real.
- Sem commit automático. Não tocar em arquivos de outras sessões.
- Em cada passo: parar após duas tentativas sem progresso e registrar o diagnóstico.

## O que o código de hoje mostra (achados que moldam o plano)
1. **Recifragem da R8 não existe.** `site-instance/src/registro/recifrar.ts` recifra só `inquilino.banco_senha_cifrada` e
   `inquilino.relay_segredo_cifrado`. As colunas cifradas da R8 ficam de fora:
   `site_segredo.valor_cifrado`, `site_email_config.senha_cifrada`, `site_email_saida.destino_cifrado|dados_cifrados`,
   `site_formulario_envio.dados_cifrados` (e e-mail/telefone do remetente), `site_newsletter.email_cifrado|dados_cifrados|
   sair_cifrado`, `site_push_chave.privada_cifrada`, as inscrições de push (`endpoint|p256dh|auth`), o token do alvo e o
   Avise-me (`destino_cifrado`, `p256dh_cifrado`). Girar a chave mestra hoje deixaria esses dados ilegíveis assim que a
   versão anterior saísse. É o maior risco técnico do G0.
2. **Restauração só como plano.** `backup/aplicacao/gerenciador-restauracao.ts` calcula o plano (`planejarRestauracao`) mas
   nenhuma restauração foi executada e comprovada de ponta a ponta. O backup físico depende de um slot de replicação
   (`gerenciador-slot.ts`), que em 12/11 e em 15/11 encheu o disco quando ficou inativo.
3. **Sem alerta de espaço em disco.** Não há checagem de disco livre nem trava de gravação antes de o disco encher.
4. **SMTP e push só com falsos.** `email/rede-segura` bloqueia SSRF (testado); `push/webpush` nunca falou com um serviço real.
   A criptografia do push da R8 precisa de revisão independente antes de produção (condição já registrada).
5. **Migrações pendentes na nuvem:** site-instancia até `20261124` e control-plane `20271114`/`20271115` passam só pelo
   `postgres-update` (ADR 024).

## Fases (ordem e dependências)

### G0.1 — Segurança contra disco cheio (primeiro: protege todas as outras)
- Verificação de espaço livre (limiar de aviso e de bloqueio) no gerenciador de backup e no heartbeat do servidor da loja.
- O gerenciador do slot passa a medir o WAL retido e alertar antes de encher; nunca remove slot sozinho.
- Critérios: teste com limiar simulado (sem encher disco de verdade) dispara aviso e bloqueio; o slot inativo gera alerta
  com o tamanho retido; nenhuma ação destrutiva automática.
- Risco baixo. Arquivos novos + gancho mínimo; confere se `monitor-backup.ts` já tem ponto de extensão.

### G0.2 — Backup e restauração comprovados (ambiente descartável)
- Roteiro `infra/scripts/g0/` que sobe um PostgreSQL 18 isolado (initdb em pasta temporária, porta livre), cria dados
  sintéticos (loja, vendas, caixa, fiscal, site com R8), faz o backup (lógico por banco e físico base + WAL) e restaura em
  OUTRO cluster descartável.
- Comprovação: contagem de linhas por tabela igual, checksum por tabela, restauração até um ponto no tempo (PITR) com uma
  venda posterior descartada, e a restauração recusada pelo gate de perda de dados quando o banco de agora tem mais.
- Critérios: 100% das tabelas conferidas; tempo de restauração registrado; teste repetível (idempotente) e que limpa
  tudo o que criou, inclusive o slot do cluster descartável.
- Depende de G0.1. Risco médio: usa binários do PostgreSQL já instalados; nunca aponta para a porta 3309.

### G0.3 — Recifragem da R8 (cobrir tudo antes de girar qualquer chave)
- Estender o `recifrar`/`conferir` para todas as colunas cifradas listadas no achado 1, num inventário único (uma tabela
  de colunas, com um teste que falha se aparecer coluna `*_cifrad*` nova fora do inventário).
- Em cada banco de empresa: conferir (conta por versão), recifrar em lote com a troca otimista que o registro já usa
  (só vale se a coluna ainda tem o texto lido), idempotente, retomável, sem nunca devolver valor decifrado.
- Ensaios: cópia sintética com chaves v1→v2; recifrar duas vezes (a segunda não muda nada); interromper no meio e retomar;
  desfazer (voltar a v1 com a anterior ainda presente); tirar a v1 só depois de o conferir zerar.
- Critérios: zero colunas ilegíveis; 100% na versão atual; dados lidos pelo código normal iguais antes e depois.
- Depende de G0.2 (a cópia vem do backup restaurado). Risco alto: é código que escreve dado cifrado; só em cópia.

### G0.4 — SMTP e push contra servidores falsos (protocolo real, destino falso)
- SMTP: servidor SMTP de teste local (porta própria) que fala o protocolo de verdade (STARTTLS/auth), para provar a fila,
  as novas tentativas, o teste "enviar teste" e a recusa de hosts privados; falhas injetadas (timeout, 4xx, 5xx).
- Push: serviço de push falso que valida o JWT VAPID e a criptografia da mensagem (aes128gcm) da mesma forma que um
  navegador, para provar o envio, a expiração de inscrição (410) e a chave por empresa.
- Critérios: zero tráfego para fora da máquina (verificado por bloqueio de rede no teste); registros sem conteúdo pessoal.
- Não substitui a revisão criptográfica independente do push (continua condição de produção).

### G0.5 — Recuperação de falhas e segurança operacional
- Ensaios no cluster descartável: processo do PostgreSQL morto no meio da escrita, disco simulado cheio (limite de quota
  da pasta ou limiar), slot inativo, restauração interrompida e retomada, `postgres-update` interrompido no meio da migração.
- Segurança: varredura de segredos (`npm run seguranca:segredos`), conferência de que nenhum log traz segredo, permissões
  das pastas de dados.
- Critérios: cada falha tem comportamento esperado e documentado em runbook (fora de `docs/`: `.claude/execution/g0-r10/`).

### G0.6 — Fechamento
- Suítes completas dos apps tocados + typecheck; relatório com o que passou, o que não rodou e o que continua em aberto
  (revisão independente do push; conferência dos 18 alergênicos; as migrações pelo `postgres-update`).

## Critérios gerais de aceite do G0
1. Restauração comprovada com contagens iguais e PITR (G0.2).
2. Recifragem cobre 100% das colunas cifradas, idempotente e reversível (G0.3).
3. Zero mensagem real enviada; zero tráfego externo nos testes (G0.4).
4. Falhas ensaiadas com comportamento previsto (G0.5).
5. Alerta de disco ativo e o slot nunca mais enche o disco em silêncio (G0.1).

## Riscos e dependências
- **Disco:** 29 GB livres hoje; o PostgreSQL descartável usa pasta temporária e é apagado ao fim de cada ensaio.
- **Binários:** exige `initdb`, `pg_ctl`, `pg_basebackup` do PostgreSQL 18 instalado (conferir no G0.2).
- **Outras sessões:** `gerenciador-slot.ts` e `monitor-backup.ts` são do backup físico (ADR 018); alterar só com gancho
  mínimo e conferir `git status` antes.
- **Migrações:** control-plane 20271114/20271115 e site-instancia 20261124 só pelo `postgres-update`; nada é aplicado em
  banco real por este plano.
- **Revisão independente do push da R8:** fora do G0; continua como condição de produção.

## Decisões que preciso do usuário antes de começar
1. Aprovar este plano (ou ajustar a ordem).
2. Confirmar que posso criar `infra/scripts/g0/` (código novo) e ganchos mínimos em `backup/aplicacao/`.
3. Confirmar que posso subir PostgreSQL descartável em porta própria (ex.: 5499) usando os binários instalados.
