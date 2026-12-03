# Inventário R0 — confiabilidade das atualizações (14/11/2026)

Somente leitura. Caminhos relativos à raiz; `S/` = `apps/restaurant/server/src/`. Não inspecionado: `apps/device-hub` e o ajudante que implementa o verbo `manutencao` (não está neste repo).

## Achado principal
O modo manutenção bloqueia **só a abertura de venda** (503 `MANUTENCAO`: `S/modulos/venda/venda.servico.ts:386`, totem `totem-pedido.servico.ts:176,211`). **Nenhuma rotina em segundo plano respeita a manutenção**, e itens/pagamentos/finalização de vendas já abertas seguem liberados (`S/modulos/manutencao/manutencao.ts:117`). Logo, durante `parar`/`backup`/`migracoes`/restore, o que impede escrita é o servidor estar parado — não há fence. É a base do item R1.3.

## Modo manutenção
- Arquivo `<PASTA_APP>/manutencao.json`; o servidor só lê (`manutencao.ts:22,70`), `formato:1`, vigia `watchFile` 1 s.
- Quem grava: o instalador, via verbo `manutencao --ligar --minutos 10` (`apps/instalador/src-tauri/src/motor/servidor.rs:98-99,1137,1288-1310`), renovando a cada 60 s.
- Auto-destrave: `ate` vencido = sem manutenção (`manutencao.ts:107`); teto de 2 h (`:24,64`); instalador morto libera em até 10 min.

## Boot (`S/servidor/servidor.ts`, 50-155)
1. conectar (espera 60 s em produção) → 2. migrações Core e fiscal **incondicionais** (`:62-76`, `exit(1)` se falha) → impressoras → conteúdo tributário → 3. manutenção → 4. `listen` e só então executor, rotinas, sync, delivery, control plane, atualizações, suporte remoto, backup, túnel.
- **Não existe flag/modo para pular migração no boot** (base do item R1.4).
- Interruptores existentes: `FISCAL_FILA_ATIVA`, `FISCAL_RETOMADA_ATIVA`, `BACKUP=desligado`, `IBGE_SINCRONIZACAO_ATIVA`.

## Escritores fora das rotas HTTP (nenhum respeita manutenção)
| Escritor | Local | Cadência | Efeito |
|---|---|---|---|
| Fila fiscal / varredura | `S/modulos/fiscal/.../varredura-fiscal.ts:128-141` | 5 s + 30 s | Emissão/transmissão SEFAZ, contingência, outbox fiscal, DF-e, cancelamentos |
| Rotinas: entregas, agendados, totens, mesa-cliente | `S/rotinas/agendador.ts:207-221` | 5 s–1 dia | PG, push, cobranças, cozinha |
| Rotinas: cartões, boletos, crediários | `agendador.ts:235-249` | 5 min–1 dia | PG, APIs de adquirentes |
| Rotinas: mídia, acessos negados, IBGE, etiquetas, relatórios | `agendador.ts:200-273` | diária/intervalo | PG e arquivos |
| Varredura/executor de impressão | `S/modulos/impressao/varredura.ts:45`, `executor-servidor.ts:112` | intervalo/evento | leases, impressora |
| Sync Site Instance | `site-instancia/sync/trabalhador.ts:68-70` | 5 s | outbox, avisos |
| Delivery Platform outbox | `delivery-platform/eventos.servico.ts:402-405` | 3 s | outbox/feed |
| Control Plane heartbeat | `control-plane/heartbeat.ts:253,272` | recorrente | painel do fornecedor |
| Atualizações (caixa de correio) | `atualizacoes/atualizacoes.servico.ts:163-165` | 2 s | comandos do atualizador |
| Suporte remoto | `suporte-remoto/rotina.ts:37,55` | 30 s | expira concessões |
| Backup físico/WAL | `backup/index.ts:75`, `receptor-wal.ts:190` | 1 min + contínuo | base backup e WAL |
| TEF | `tef/tef-fila.ts` (emissor em memória; fila real = tabela `tef_comando`) | via rotas do agente | comandos de pagamento |

## Journal, restore, exclusão, disco, saúde
- Journal: `.tmp`+`sync_all`+rename (Setup `apps/instalador/nucleo/src/journal.rs:177`; atualizador `apps/atualizador/src/caixa.rs:15`); `formato 1`; `operacao` só auditoria, sem epoch; dois journals sem id comum.
- Restore: `infra/instalador/servidor/ajudante/ajudante.mjs:1448-1487` — fase 2 renomeia core e depois fiscal em `psql` separados; queda entre eles deixa conjunto incoerente, sem estado intermediário no journal.
- Gate `voltar`: só estado dos passos (`nucleo/src/servidor.rs:111-136`; atualizador `nucleo.rs ~806`); sem checagem de escrita após o backup.
- Exclusão: mutex `Global\FoodSystemInstaladorMotor`; janela TOCTOU `atualizador/src/nucleo.rs:657` → `motor/mod.rs:268`.
- Disco: Setup 512 MiB (`motor/servidor.rs:105,1148`), atualizador 2 GiB (`nucleo.rs:55,410`); dump do banco não estimado; sem medição o preflight passa.
- `/saude.fiscal` = PostgreSQL fiscal local (`aplicacao.ts:360`, `modulos/fiscal/integracoes/saude.ts`), não SEFAZ.

## Compatibilidade (base do R0.2)
- Journal do atualizador recusa `formato != 1` (`estado.rs:163`); `config.rs:43` e `instalacao.rs:138` idem; `caixa.rs:34` ignora outro formato. Mudanças devem ser aditivas com `#[serde(default)]`.
- `lancador.rs:70` (`Atual`) vira `Default` se ilegível e reescrito por versão antiga perde campos novos (`:103,172`).

## Outros
- Pausa do rollout: `control-plane/src/frota/rollout.servico.ts:208-238,400` — conta falhas registradas e lojas na versão nova; loja sem evento é invisível; sem amostra mínima.
- Lançador: valida só `--versao`, sem timeout, laço de 3 quedas sem teste (`lancador.rs:83-105,164-175`).
- Chaves homologação/produção vazias (`infra/release/chaves-de-release.json`); `WINDOW` atrás de `CP_ATUALIZACAO_JANELA_LIBERADA` (`config.ts:181`); módulo off sem `PASTA_ATUALIZADOR`; CI desligado; `cargo test -p` do atualizador não está em script/CI.
