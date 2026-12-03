# Runbook G0 (disco, backup físico, recifragem)

## Guarda de disco
- GET /backup/guarda-disco (permissão backup.gerenciar); vigia a cada 5 min; GUARDA_DISCO=desligado corta.
- Limiares por GUARDA_DISCO_LIVRE_{ATENCAO,CRITICO}_GB/_FRACAO e GUARDA_DISCO_SLOT_{ATENCAO,CRITICO}_GB.
- CRÍTICO => bloquearOperacoesPesadas=true (sinal; ainda não ligado ao backup/restore).

## Slot de replicação órfão (incidentes 12/11 e 15/11)
1. Ver: SELECT slot_name, active, pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)) FROM pg_replication_slots;
2. Só com autorização na hora: SELECT pg_drop_replication_slot('<nome>'); depois CHECKPOINT;
3. Com o disco a 0 bytes não gravar nada antes de liberar espaço.
4. Depois, refazer um backup base (a cadeia de WAL foi cortada).

## Restauração
- restaurarParaPasta grava só em pasta nova/vazia; alvos MAIS_RECENTE | TEMPO | LSN.
- Ensaio comprovado: infra/scripts/g0/restauracao-comprovada.ts (cluster descartável, ~13 min).
- Sequences podem voltar à frente (nunca atrás); conferir dados, não o valor da sequence.

## Recifragem das colunas cifradas
- instancia.cli chave-mestra conferir (só leitura) e recifrar; idempotente, retomável, reversível com a chave anterior como atual.
- Girar SITE_API_CHAVE_MESTRA só com autorização; conferir antes e depois (ilegiveis deve ser 0).
- O CLI foi verificado só por tsc; a lógica por recifrar-colunas.test.ts.

## Ensaios
- infra/scripts/g0/falhas-comprovadas.ts; rodar sem .env, em máquina com RAM livre (exit 127 = processo morto por memória).
