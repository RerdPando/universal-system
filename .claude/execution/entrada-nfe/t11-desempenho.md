# T11 (ENF-012) - desempenho de `avaliarConferencia`

Medido em 15/11/2026, PostgreSQL local, banco de teste `restaurante_teste_entrada_t11`, 3 avaliações de aquecimento + 20 medidas por tamanho.
Nota de teste com variedade: itens vinculados, sem vínculo (1 a cada 7), sem movimentar (1 a cada 11), item com lote (1 a cada 13),
item sem posição no estoque (1 a cada 17). Escrituração da EFD desligada (filial de teste não obrigada).

## Baseline (duas execuções independentes)

| Itens | p50 ms | p95 ms | Consultas SQL | Fiscal | Core | Δ heap MB |
|---|---|---|---|---|---|---|
| 1 | 18,5 / 17,8 | 22,7 / 20,7 | 22 | 13 | 9 | ruído (-6 a +8) |
| 40 | 25,4 / 29,3 | 49,3 / 37,1 | 28 | 13 | 15 | idem |
| 100 | 41,9 / 42,9 | 57,2 / 138,1 | 37 | 13 | 24 | idem |
| 500 | 131,6 / 144,9 | 155,6 / 192,6 | 91 | 13 | 78 | idem |

Leitura: as consultas fiscais são constantes (13). As do Core crescem em degraus (cerca de 1 grupo de 22 itens), não por item:
o código já agrupa `itensDeEstoque`/`itensNoEstoque`/`impedimentosDePosicaoZero` em lote (as 3 consultas repetidas 23x em 500 itens
são a verificação por bloco do preflight de posição). Não há N+1. A regra de custo é carregada uma vez por avaliação.
"Idas ao Core" = consultas SQL aos pools do Core (mesmo processo; não há chamada de rede).
Δ heap: `heapUsed` antes/depois sem GC forçado, só indicativo (oscila entre positivo e negativo).

## Decisão

Sem ganho relevante, mantido. Código de produção NÃO alterado. 500 itens ficam em ~0,15-0,2 s no p95; reduzir 78 consultas
agrupadas não muda a experiência. Otimizar agora arriscaria a equivalência por nada.

## SLO proposto (ajustável)

- p95 < 1 s em 100 itens e < 3 s em 500 itens (folga de 15x e 15x sobre o medido; cobre banco remoto/carregado).
- Consultas fiscais por avaliação <= 13 e crescimento do Core sublinear (< 0,25 consulta por item).

## Equivalência

O teste `aplicacao/entrada/avaliacao-desempenho.test.ts` (só roda com `MEDIR_DESEMPENHO=1`) resume a avaliação inteira (itens com todos os
campos, sha256 do rastro de custo, pendências/avisos e seus detalhes, totais, `pode_confirmar`), tira os ids do banco e o nome do item do
contexto, e gera um sha256 por tamanho. `GOLDEN=gravar|conferir` + `GOLDEN_ARQUIVO=<fora do repositório>` compara antes/depois de uma
otimização futura. Provado que o resumo é idêntico entre duas execuções em bancos diferentes (1, 40, 100 e 500 itens, `cmp` byte a byte).

Comando: `DB_NAME_TESTE=restaurante_teste_entrada_t11 MEDIR_DESEMPENHO=1 npx tsx --test --test-concurrency=1 src/modulos/fiscal/aplicacao/entrada/avaliacao-desempenho.test.ts`
(opcionais: `REPETICOES=20`, `DUMP_DIR`, `GOLDEN`, `GOLDEN_ARQUIVO`).
