# Reprocesso manual: concorrência, persistência e limites (R2, item 5) — 16/11/2026

Sem commit, sem migration aplicada em dev. Banco de teste: restaurante_teste_entrada_conc (+ _fiscal), já apagado (conferido: nenhum restante).

## Auditoria
1. Atomicidade: já havia SELECT ... FOR UPDATE (travarLetraMorta) na transação; N chamadas serializam. Faltava defesa no próprio UPDATE e a espera usava o relógio da aplicação. FEITO: `reabrirLetraMorta(c,id,usuario,limite,esperaMs)` agora é um UPDATE condicional (`reprocessos_manuais < limite AND (ultimo_reprocesso_em IS NULL OR <= statement_timestamp() - espera)`), relógio do banco, devolve boolean (0 linhas = 429 sem consumir).
2. Idempotência do Core: já existia (origem/fingerprint). Provado por teste (10 reprocessos + 2 entregas diretas + 1 despacho): 1 recebimento, 2 movimentos, saldo +1. Não há Idempotency-Key no projeto para esta rota: o retry dentro da espera cai em 409/429 sem consumir (testado).
3. Esgotado: read model ganhou `reprocesso.motivo { codigo: LIMITE_REPROCESSOS_ESGOTADO, mensagem }` (aditivo; Zod do pacote contratos-fiscal-entrada ganhou `motivo` opcional/nullable). Escalar/tratar continuam, auditam (INTEGRACAO_ESCALADA/TRATADA) e não zeram o contador (testado).
4. Persistência: nenhum contador em memória; teste com pool novo lê contagem/autor/janela, e a espera do banco segura o 2º.
5. Independência: despacho automático não lê nem altera `reprocessos_manuais`; manual só soma tentativas (testado).
6. Operador não altera limites: o corpo da rota é estrito (justificativa apenas): max/espera/limite no corpo dão 400 e nada é consumido (testado).
7. Validação do ambiente: `inteiroDoAmbiente` aceita só inteiro positivo; inválido/negativo/zero/decimal cai no padrão com `console.warn` (uma vez por valor). Exceção: ESPERA=0 vale só fora de NODE_ENV=production (testes reprocessam em sequência); em produção 0 cai em 60 s. MAX=0 sempre cai em 5.

## ALTERAÇÃO DE MIGRATION (destaque)
- `src/banco/migracoes-fiscal/20261225_fiscal_entrada_reprocesso_manual.sql` (+ `.down.sql`) EDITADA (não aplicada em nenhum banco compartilhado): ganhou trigger `trg_fiscal_outbox_reprocessos_manuais_nao_diminui` (BEFORE UPDATE; o contador só cresce, mesmo por UPDATE direto). Down derruba trigger e função. 20261217 e 20261228 NÃO foram tocadas.

## Outros arquivos
- persistencia/outbox.repositorio.ts (reabrirLetraMorta condicional)
- aplicacao/entrada/integracao-entrada.servico.ts (validação do ambiente, motivo no read model, uso do boolean)
- aplicacao/entrada/integracao-entrada.test.ts (describe "R2 concorrência", 6 testes)
- packages/contratos-fiscal-entrada/src/integracao.ts (motivo opcional)

## Evidências (DB_NAME_TESTE=restaurante_teste_entrada_conc, --test-concurrency=1)
- tsc --noEmit do servidor: limpo.
- integracao-entrada.test.ts + entrada-caixa-flag.api.test.ts: 30/30.
- recebimento.test.ts + migracoes.test.ts: 33/33 (migration 20261225 sobe/desce com o trigger).
- contratos-fiscal-entrada: 88/88.
- Novos: 10 HTTP simultâneos (Core quebrado, espera ligada) = exatamente 1x200, contador 1, 1 auditoria; 10 simultâneos + entregas duplicadas = 1 recebimento/2 movimentos/saldo certo.

## Não rodado / pendências
- fiscal.arquitetura.test.ts: 1 falha PRÉ-EXISTENTE ("o Core não importa o módulo fiscal": dashboard.servico, danfe-na-fila, impressao-pdv.servico, tef-impressao.servico, arquivos de outras sessões; não toquei nem enfraqueci).
- Sem teste com dois processos/hosts reais (concorrência foi no mesmo processo, vários clientes HTTP e conexões do pool; o bloqueio é do PostgreSQL).
- Não há Idempotency-Key por chamada; decisão de produto se o frontend precisar de resposta idêntica na repetição.
- Frontend: pode exibir `reprocesso.motivo.mensagem`.
