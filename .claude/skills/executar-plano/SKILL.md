---
name: executar-plano
description: Executa o próximo lote de tarefas de um roteiro classificado, delegando somente quando compensa.
argument-hint: "<id-do-plano>"
disable-model-invocation: true
---
# Executar por lotes sem supervisão excessiva

ID do plano: **$ARGUMENTS**. Ler `.claude/execution/<id>/roteiro.md` e `.claude/execution/<id>/checkpoint.md` (se não encontrados, informar; não inventar).

1. Confirmar que o checkpoint corresponde ao plano, branch/revisão e contratos atuais; se estiver obsoleto, revalidar apenas o trecho afetado.
2. Identificar **o próximo lote desbloqueado**. Se o trabalho for pequeno, executar diretamente no modelo principal. Se um agente especializado gerar real benefício, chamá-lo com escopo/arquivos, testes e contrato definidos. Não usar subagente como regra automática.
3. Para troca **do principal**: registrar estado, apresentar **AVISO DE TROCA MANUAL** (modelo, esforço, por quê, próximo lote e arquivo de checkpoint) e **encerrar esta resposta**, aguardando confirmação do usuário. Não fingir que trocou o modelo.
4. Para decisão pontual do Opus, considerar `architect-opus` em modo leitura e retornar somente a decisão; não transferir toda a sessão se isso gerar mais custo.
5. Respeitar ownership entre S00/S04 e demais áreas. Não permitir implementações paralelas no mesmo arquivo ou contrato; usar isolamento/worktrees apenas se disponível e apropriado.
6. Após cada lote: rodar comandos de teste verdadeiros disponíveis; registrar executado/falhou/não executado e motivos. Não alterar testes para mascarar erro. Após **duas tentativas significativas sem progresso**, emitir diagnóstico, reclassificar e parar ou escalar.
7. Atualizar checkpoint com resumo curto, caminhos, alterações, decisão registrada, bloqueios, status de aceitação e próximo executor. Limitar handoff ao necessário (preferência: 300–700 palavras).
8. Encerrar sem Opus quando tudo estiver validado e o risco não justificar revisão profunda. Produzir entrega objetiva com evidências e pendências.

Uso de modelos: a escolha do roteiro é preferência inicial, não obrigação cega. Alterações de risco/complexidade devem ser motivadas e registradas; solicitar aprovação se mudarem contratos, escopo ou segurança.
