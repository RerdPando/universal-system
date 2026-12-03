# F-5: confirmação simultânea da mesma entrada (16/11/2026)

Sem commit, sem migration. Banco de teste: restaurante_teste_entrada_f5 (+ _fiscal), apagado ao fim.

## Causa raiz (reproduzida: 10 simultâneas = erro ER_LOCK_WAIT_TIMEOUT após ~102 s)
Starvation do pool fiscal (10 conexões). As 10 chamadas pegavam uma conexão cada: 1 segurava o `FOR UPDATE` de fiscal_entrada
e 9 esperavam a trava. Dentro da transação, `criarVinculo(..., c)` (vínculo lembrado de item MANUAL) fazia
`repositorioEstabelecimento.buscarPorFilial(filialId)` no POOL e não na conexão da transação: a dona da trava esperava uma
11ª conexão que as 9 esperantes nunca liberariam, até o lock_timeout (50 s). Não era transação grande nem chamada ao Core
dentro do lock (a entrega ao Core já é depois do commit; ordem Fiscal -> outbox -> Core intacta).

## Mudanças
- `aplicacao/entrada/vinculo-fornecedor.servico.ts`: `buscarPorFilial(filialId, externa)` (usa a conexão da transação quando há). Uma linha.
- `aplicacao/entrada/trava-concorrente.ts` (novo): `ehFalhaDeTrava` / `conflitoDeTrava` (ER_LOCK_WAIT_TIMEOUT/55P03 e ER_LOCK_DEADLOCK/40P01/40001 -> ErroAplicacao 409, campo `confirmacao_em_andamento`).
- `aplicacao/entrada/confirmacao.servico.ts`: se a transação perde a trava, relê a entrada: já CONFIRMADA = resposta idempotente (mesmo caminho do pedido repetido); senão 409 `confirmacao_em_andamento` ("aguarde alguns segundos e tente novamente"). A garantia de exatamente-uma continua sendo o FOR UPDATE + releitura do estado dentro da trava + chave de deduplicação do outbox.
- Teste novo `aplicacao/entrada/confirmacao-concorrente.test.ts`.

## Resultado
Antes: ~102 s, erro de trava. Depois: 10 simultâneas em ~0,5-0,7 s, 10 x 200 (1 efetiva + 9 idempotentes), 1 evento no outbox, 1 auditoria CONFIRMADA, 1 recebimento no Core, saldos +24 e +1.
Obs.: quem já via a entrada CONFIRMADA antes da trava devolve o idempotente; quem entra na transação relê e devolve idempotente; 409 só ocorre se a trava estourar de verdade (outro processo lento).

## Auditoria dos outros FOR UPDATE da entrada (nada alterado; só a confirmação tinha o padrão)
conferencia (iniciar/descartar), lote-itens, reconhecimento, escrituração, ocorrência, vínculo, manifestação: as transações usam só `c` (conferido por leitura em conferencia, lote-itens e reconhecimento; escrituração tem leituras fora da transação, mas antes dela). Sem acesso ao pool dentro da trava, a espera é de milissegundos e o 55P03 só ocorreria por outro processo travado. Não apliquei o `conflitoDeTrava` neles (fora do mínimo); se quiser blindar o resto, basta chamar `.catch` com o mesmo helper, ou tratar ER_LOCK_WAIT_TIMEOUT -> 409 no middleware de erros (decisão transversal de outro responsável).

## Evidências (DB_NAME_TESTE=restaurante_teste_entrada_f5, --test-concurrency=1)
Ver relatório final do agente para os números das suítes existentes. tsc --noEmit do servidor limpo.
