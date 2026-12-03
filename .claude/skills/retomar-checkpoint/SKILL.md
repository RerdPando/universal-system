---
name: retomar-checkpoint
description: Retoma um plano após troca manual de modelo, compactação ou nova sessão usando checkpoint persistente.
argument-hint: "<id-do-plano>"
disable-model-invocation: true
---
# Retomada econômica

ID do plano: **$ARGUMENTS**. Abrir `.claude/execution/<id>/checkpoint.md` e `roteiro.md`. Não reler toda a conversa ou árvore do repositório.

1. Validar branch/revisão, arquivos relevantes e estado das tarefas. Se algo mudou, reler apenas o trecho afetado.
2. Identificar a fase e o modelo/esforço recomendados. **Não afirmar conhecer o modelo/effort efetivos** sem confirmação observável ou do usuário.
3. Se a sessão principal estiver configurada de forma incompatível para o próximo lote, mostrar a troca manual e **parar**. Se houver compatibilidade, executar o lote via as regras de `/executar-plano` sem nova triagem completa.
4. Reutilizar IDs/decisões registrados e não executar novamente tarefas aceitas. Não confiar em cache de tokens entre modelos.
5. Se checkpoint estiver ausente/incoerente, recuperar de documentos e git com escopo restrito, explicando a lacuna. Nunca fabricar histórico.
