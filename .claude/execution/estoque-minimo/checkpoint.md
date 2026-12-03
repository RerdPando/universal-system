# Checkpoint — estoque-minimo
- Plano fonte: docs/plano-estoque-minimo/ ; Roteiro: roteiro.md ; contratos: contratos.md
- Branch: dev (árvore com outras sessões; nada commitado por esta frente)
- Última atualização: 2026-11-15
- Lote concluído: TODOS (T01–T08 + pendências). Commit d39edbe9 em dev (sem push), só 51 arquivos desta frente
- Próximo: nada. 16/11/2026: servidor de dev no ar (npm run dev), piloto na filial 1 em ATIVO com 4 mínimos de teste (Coca 30, Guaraná lata 24, Água 500 ml 24, Água 1,5 L 0), 3 alertas críticos conferidos contra o saldo físico. Menu quebrado pelo meu commit foi corrigido por e3062f76 (outra sessão). Push NÃO feito: dev tem 216 commits locais de várias sessões.
- Modelo/esforço: sonnet/médio; troca manual do principal: não necessária
## Estado
- Decisões: físico como disponível; gancho por trigger em item_estoque (sem editar estoque.servico.ts); modo por filial em tabela.
- Testes: nenhum executado ainda.
