# Roteiro de execução — <id-do-plano>

- Fonte: `<caminho-do-plano-original>`
- Escopo/objetivo: <uma frase>
- Estado: planejado | em_execucao | bloqueado | concluido
- Responsável por contratos compartilhados: <nome-da-sessao/área, se houver>
- Restrições/assunções: <resumo>
- Comandos de validação existentes: <comandos reais ou PENDENTE>

## Matriz de tarefas

| ID | Entrega e aceite | Complexidade | Risco | Modelo / esforço | Executor | Dependências | Arquivos-alvo | Testes | Status |
|---|---|---|---|---|---|---|---|---|---|
| T01 | <objetivo+aceite> | moderada | baixo | sonnet/medium | principal | — | <paths> | <comando> | pendente |

## Lotes e transições

| Lote | IDs | Pode paralelizar? | Modelo principal | Critério de encerramento | Próxima transição |
|---|---|---|---|---|---|
| L01 | T01 | não | sonnet/medium | teste + aceite | <manter ou aviso manual> |

## Escalonamento justificado

- Condição de parada após duas tentativas substanciais sem progresso.
- Chamadas Opus previstas: <nenhuma ou IDs + motivo técnico>
- Revisões obrigatórias por risco: <critérios objetivos, não modelo obrigatório>
- Alterações de contrato: <proprietário e aprovação necessária>

## Métricas

Use `.claude/templates/METRICAS.md`. Registre somente o que puder ser observado; não crie estimativas fictícias de tokens.
