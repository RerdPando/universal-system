# Checkpoint — financeiro-lancamentos

- Plano: C:\Users\Usuario\.claude\plans\precisamos-agora-criar-o-fluffy-elephant.md
- Feito (15/11/2026): MVP-1 (evidencias/lotes/L01-L05-mvp1.md) e MVP-2 sangria (evidencias/lotes/MVP2-sangria.md; design em evidencias/design-mvp2-sangria.md).
- 15/11/2026: usuário autorizou aplicar tudo no dev. Backup pg_dump -Fc em C:\Users\Usuario\backups-dev (restaurante e restaurante_fiscal, *_antes_lancamentos_20261115.dump). `banco:migrar` aplicou 12 migrações (20261213–20261224, inclui as de outras sessões); 59 registradas, typecheck do servidor limpo. Rollback: pg_restore do dump.
- Pendente/decisão: estorno aparece como Entrou no fluxo (tratar como ajuste técnico?); bloquear devolução em caixa de outro operador?; sangria antiga na UI; upload de comprovante no modal; adaptador de dinheiro sem conta no ledger; aplicar migrações no dev com backup; commit isolado (nada commitado).
- Banco de teste: DB_NAME_TESTE=lancamentos_fin_teste
