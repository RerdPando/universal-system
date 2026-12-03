---
name: planejar-execucao
description: Classifica um plano técnico existente em tarefas com modelo, esforço, delegação e validação econômica.
argument-hint: "<caminho/PLANO.md>"
disable-model-invocation: true
---
# Planejador de execução (sessão principal sugerida: Sonnet / médio)

Plano a analisar: **$ARGUMENTS**. Se estiver vazio, solicitar o caminho.

1. Ler o plano especificado e somente os contratos/arquivos essenciais. Respeitar decisões aprovadas, módulos e proprietários de contratos. Não editar código nesta skill.
2. Verificar lacunas, risco, dependências, critérios de aceite e conflitos entre sessões. Não refazer arquitetura aprovada; quando faltar uma decisão crítica, registrar pergunta objetiva para `architect-opus` ou transferência manual.
3. Dividir em entregas **coesas**, não microtarefas. Para cada uma, escolher:
   - complexidade: simples / moderada / difícil; risco: baixo / médio / alto / crítico (dimensões separadas);
   - modelo + esforço + executor (`principal` ou agente real em `.claude/agents/`);
   - arquivos/contratos de entrada, dependências, validação e formato da entrega;
   - condição de reclassificação e motivo da escolha.
4. Otimizar custo **total**: leitura + raciocínio + subagentes + testes + retrabalho + mudanças de modelo. Um agente de teste não é necessário se a sessão principal conseguir validar sem custo adicional relevante. Evitar Opus por padrão; só escolher Opus para decisões ambíguas/complexas ou revisão de risco crítico. Nível `xhigh` não é obrigatório nem universal.
5. Planejar lotes consecutivos pelo mesmo modelo, sem burlar dependências. Permitir paralelismo somente se não houver disputa por arquivos/contratos/estado compartilhado. Máximo recomendado inicial: 1–2 subagentes independentes por lote; não é obrigação executar em paralelo.
6. Criar `.claude/execution/<id-seguro>/roteiro.md` a partir de `.claude/templates/ROTEIRO.md` e `checkpoint.md` a partir de `.claude/templates/CHECKPOINT.md`; substituir placeholders por dados reais e apontar caminhos de referência. Não copiar segredos nem histórico extenso. Definir próximo lote.
7. Mostrar resumo do roteiro e uma previsão **qualitativa** de custo (baixo/médio/alto), sem inventar tokens ou percentual de economia. Informar o comando `/executar-plano <id>`.
8. Se for indispensável trocar **modelo/esforço do principal**, emitir bloco de troca manual, salvar checkpoint e parar antes de executar essa fase. Para subagente com modelo próprio, não exigir troca manual do principal.

Não impôr fases C1–C5. O modelo de esforço é decisão do planejador por etapa e pode ser revisto com evidência. Toda decisão de alto risco exige critérios de aceite adequados, mesmo que a revisão LLM seja dispensada.
