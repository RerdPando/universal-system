# Roteiro de execução — estoque-minimo
- Fonte: docs/plano-estoque-minimo/ ; contratos finais: contratos.md ; plano aprovado: C:\Users\Usuario\.claude\plans\agora-vamos-adicionar-ao-linear-marble.md
- Escopo: estoque mínimo (V1) com alertas, central e flag por filial; máximo = V2
- Estado: em_execucao
- Restrições: sem migração em banco compartilhado, sem commit/push/deploy; não tocar estoque.servico.ts e demais arquivos de outras sessões
- Validação: `npm test -w <server>` (tsx --test --test-concurrency=1), `npm run typecheck`, `npm test -w apps/restaurant/backoffice`

| ID | Entrega | Compl. | Risco | Modelo | Executor | Deps | Status |
|---|---|---|---|---|---|---|---|
| T01 | contratos.md | moderada | médio | sonnet/médio | principal | — | feito |
| T02 | migração + testes de constraints/trigger | moderada | médio | sonnet/médio | database-sonnet | T01 | feito |
| T03 | serviço config + rotas + RBAC | moderada | médio | sonnet/médio | backend-sonnet | T02 | feito |
| T04 | avaliação, worker, reconciliador, reconhecimento | difícil | alto | sonnet/alto | backend-sonnet | T03 | feito |
| T05 | front config (cadastro + tela) | moderada | baixo | sonnet/médio | frontend-sonnet | T01 | feito |
| T06 | front central de alertas + sino | moderada | baixo | sonnet/médio | frontend-sonnet | T04,T05 | feito |
| T07 | validação + roteiro no navegador | moderada | baixo | sonnet/médio | principal | T06 | feito |
| T08 | revisão T04 | — | — | sonnet | reviewer-sonnet | T07 | feito |

Lotes: L1 = T02 ∥ T05; L2 = T03; L3 = T04 ∥ T06(parte config); L4 = T07, T08. Parar após 2 tentativas sem progresso. Sem Opus previsto.
