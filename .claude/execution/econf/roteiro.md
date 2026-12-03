# Roteiro de execução — econf

- Fonte: `C:\Users\Usuario\.claude\plans\precisamos-inserir-um-novo-lively-hummingbird.md` (plano aprovado em 13/11/2026; spec do usuário em `docs/Plano_Tecnico_ECONF_Revisado/`, pasta dele: não escrever lá)
- Escopo/objetivo: ECONF (110750/110751, NT 2024.002) no servelocal. E0–E7, E9 e E10 prontas e commitadas (última 3af1465, sem push). Restam E8, E11, E12, E13.
- Estado: em_execucao
- Responsável por contratos compartilhados: sessão ECONF (API /fiscal/econf, permissões fiscal.econf.*)
- Restrições/assunções: sem push; commits só com os meus trechos (`scratchpad/econf/commit/commit.sh`); testes com `DB_NAME_TESTE=restaurante_teste_econf` e `..._fiscal`, sempre com timeout e um de cada vez; homologação real só com autorização na hora; certificado e senha nunca exibidos.
- Comandos de validação existentes: `npx tsc --noEmit -p .` e `npx tsx --test --test-concurrency=1 <arquivos>` em apps/restaurant/server; no backoffice `tsc` e build do Vite. Falha conhecida de outras frentes: guarda "o Core não importa o módulo fiscal".

## Matriz de tarefas

| ID | Entrega e aceite | Complexidade | Risco | Modelo / esforço | Executor | Dependências | Arquivos-alvo | Testes | Status |
|---|---|---|---|---|---|---|---|---|---|
| E11 | Telas do ECONF: cartões, tabela com filtros na URL, gaveta do detalhe, aba de configuração, 110750/110751 em EventosDocumento, menu e permissões. Aceite: tsc 0, testes das utilidades, build | moderada | médio | sonnet/medium | frontend-sonnet | API E10 | backoffice/src/paginas/fiscal/econf/, EventosDocumento.tsx, navegação, dados/permissoes.ts | tsc + build do backoffice | pendente |
| E12 | Roteiro no navegador (1920/1366/1024/390) e conferência do que a E1–E10 faz; achados conferidos no código | moderada | médio | sonnet/medium | principal (+ test-deep-sonnet se compensar) | E11 | — | roteiro verde | pendente |
| E8 | Sondagem real: GO 65 seq 1 + visibilidade na consulta; SVRS 55 seq 1, reenvio (573), consulta de GO; 110751; 460. Decide o caminho do 55 | difícil | crítico (ação fiscal real) | sonnet/high | principal | AUTORIZAÇÃO DO USUÁRIO | — | respostas brutas no scratchpad | bloqueado |
| E13 | Homologação completa seq 1 e 2, cancelamento da seq 2, 460, 136 nos modelos 65 e 55 | difícil | crítico | sonnet/high | principal | E8 + autorização | — | evidências no scratchpad | bloqueado |

## Lotes e transições

| Lote | IDs | Pode paralelizar? | Modelo principal | Critério de encerramento | Próxima transição |
|---|---|---|---|---|---|
| L01 | E11 | não | sonnet/medium | tsc + build + aceite | manter |
| L02 | E12 | não | sonnet/medium | roteiro verde | pedir autorização da E8 |
| L03 | E8, E13 | não | sonnet/high | evidências + decisão do 55 | aviso manual só se o usuário quiser outro modelo |

## Escalonamento justificado

- Parar após duas tentativas substanciais sem progresso.
- Opus previsto: nenhum por rotina. `critical-review-opus` opcional na E8/E13 se o resultado do 55 for ambíguo. A E11/E12 que o plano antigo punha no Fable ficam no Sonnet (política nova), salvo pedido do usuário.
- Revisões por risco: código fiscal e permissões exigem testes verdes e escopo de filial conferido.
- Contratos: a API /fiscal/econf é da sessão ECONF; telas não mudam o contrato sem aprovação.

## Métricas

Usar `.claude/templates/METRICAS.md`; só o observável.
