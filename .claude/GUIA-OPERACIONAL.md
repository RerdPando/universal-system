# Guia operacional resumido

## A. Plano técnico pronto

1. Inicie em Sonnet / Médio.
2. Execute `/planejar-execucao <arquivo.md>`.
3. Leia o resumo do roteiro. Se houver lacuna crítica, o Sonnet pode recomendar `architect-opus` para uma pergunta isolada; não chamar por rotina.
4. Execute `/executar-plano <id>`.
5. Se receber **AVISO DE TROCA MANUAL**, ajuste `/model` e `/effort`, confirme e rode `/retomar-checkpoint <id>`.

## B. Mensagem padrão para troca da sessão principal

> **AVISO DE TROCA MANUAL**
> Plano/lote: `<id>/<lote>`
> Modelo atual: `<confirmado ou desconhecido>`
> Modelo/esforço recomendado: `<opus/high, sonnet/medium, ...>`
> Motivo: `<uma frase baseada na complexidade/risco>`
> Contexto salvo: `.claude/execution/<id>/checkpoint.md`
> Ação do usuário: alterar manualmente modelo/esforço e confirmar.
> **Estado:** etapa pausada; nenhuma nova implementação será iniciada até confirmação.

## C. Critérios para subagentes

- Usar Haiku quando a tarefa for delimitada, trivial e verificável; se não houver economia frente ao trabalho direto, não delegar.
- Usar Sonnet para desenvolvimento normal; um subagente Sonnet só vale a pena para isolar um contexto volumoso, especializar o trabalho ou paralelizar sem conflito.
- Usar Opus para **uma decisão específica** de arquitetura/fiscal/segurança que o Sonnet não possa resolver com confiança adequada. Preferir consultor somente leitura e um retorno pequeno.
- `critical-review-opus` (`xhigh`) é opcional e restrito a risco crítico justificado; não uma fase obrigatória.
- No mesmo lote, tarefas que mudam contrato compartilhado devem seguir a aprovação do proprietário. Tarefas na mesma árvore de arquivos não devem rodar simultaneamente sem isolamento validado.

## D. Revisão e qualidade

- Testes e validações automatizados são padrão, sempre que existirem.
- Revisão LLM pode ser dispensada quando o risco é baixo e os testes/aceite são suficientes.
- Código fiscal, autenticação, pagamentos, segredos e comunicação entre VPSs têm barra de revisão e autorização mais alta. Não basta o modelo dizer que está certo.
- Verificar versão de documentação oficial aplicável para integrações fiscais; não assumir que nome de nota técnica se mantém atual.

## E. Cache versus checkpoint

O Claude Code gerencia **prompt caching** de forma interna. Trocar modelo pode afetar hit-rate e não existe instrução no `.claude` que garanta o mesmo cache entre modelos. Este pacote reduz leituras repetidas via **checkpoint mínimo e rastreável**, não via migração de cache do servidor.

## F. Ajuste após piloto

Teste primeiro em uma tela ou um endpoint, depois numa implementação de dificuldade moderada e finalmente numa mudança de risco elevado em ambiente de teste. Avalie tentativas, tempo, uso disponível, regressões e chamadas de agentes. Se houver mais consumo, reduza o número de agentes e o custo da triagem antes de adicionar automações.
