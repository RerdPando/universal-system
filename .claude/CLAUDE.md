# Execução econômica de planos — política global

- Para executar **planos técnicos existentes**, iniciar normalmente em **Sonnet / esforço médio**; usar `/planejar-execucao <caminho>` antes de implementar um plano ainda não classificado.
- Escolher modelos, esforço, sequência e subagentes **por tarefa**, não por uma sequência fixa C1–C5. Priorizar o menor **consumo total até a tarefa aceita**, incluindo retrabalho, leitura de contexto e revisão.
- Não refazer um planejamento arquitetural já aprovado. Preservar contratos existentes, decisões anteriores e propriedade de cada serviço/sessão.
- Executar diretamente tarefas pequenas; criar subagentes só quando isolamento, especialidade, paralelismo seguro ou ganho de contexto compensar seu custo. Nunca criar cadeia de agentes para microtarefas.
- Delegar implementações comuns a Sonnet; usar Haiku em trabalho simples, delimitado e verificável. Consultar Opus apenas para decisões difíceis ou risco elevado; revisão Opus extra alta não é padrão.
- Validar cada entrega com critérios objetivos e comandos reais do repositório. Não declarar testes como executados se não rodaram. Não afrouxar testes só para fazê-los passar.
- Em mudança de responsabilidade ou sessão: atualizar `.claude/execution/<id>/checkpoint.md` com estado mínimo, arquivos e evidências; não copiar histórico completo nem segredos.
- Quando a melhor opção exigir **troca do modelo/esforço da sessão principal**, apresentar um aviso objetivo com modelo, esforço, motivo e checkpoint. **Parar a etapa e aguardar o usuário alterar manualmente e confirmar**. Não presumir mudança automática.
- Para decisão restrita, preferir subagente com modelo/esforço próprios em vez de trocar a sessão principal, desde que seja mais econômico e seguro.
- Não executar deploy, ações fiscais reais, migração destrutiva, rotação de segredos ou mudanças de produção sem autorização explícita. Nunca registrar tokens, senhas, certificados, dados financeiros pessoais ou segredos em checkpoints.
- Se o contexto for grande, limitar leituras a arquivos relevantes. Parar após duas tentativas substanciais sem progresso, registrar diagnóstico e reclassificar em vez de repetir cegamente.
- Entrega de baixo risco e com todos os critérios atendidos **não exige revisão Opus**.
