# Fluxo de Caixa: rodada de desempenho (16/11/2026)

Sem commit nem push feitos por esta rodada (o coordenador consolidou a árvore em f352aac1). Migração `20270101_fluxo_desempenho` (+ `.down`) aplicada SÓ em bancos `fluxo_caixa_perf2*_teste`. Nenhuma migração, backfill ou ANALYZE no banco `restaurante`. Resultado financeiro inalterado: 35 respostas da API (overview, branches, timeline, movements, accounts, data-quality, extrato/pendentes, 4 escopos de usuário) comparadas byte a byte antes x depois (sem `as_of`): 35 iguais, 0 diferentes.

## Ambiente do benchmark
20 empresas, 200 filiais, 374.000 journals (300k caixa + 60k NC de extrato + 14k cheque), 60.000 linhas de extrato pendentes, 30.000 `caixa_movimento` sem journal, 2.010 pendências de evento e 10 marcas de integração (cenário PARTIAL/incompleto), 5 usuários de escopo (grupo, empresa, 3 filiais, 1 filial, 2 empresas). Semente: `scratchpad/perf/seed2.mts` + `prep.mts`; ANALYZE depois da carga. "Antes" = a mesma árvore sem as mudanças da rodada (cópia congelada), no mesmo banco. 4 CPUs lógicas em uso por outras sessões e por um processo python a ~100% durante TODA a medição, e o servidor tinha DROP DATABASE de outras sessões: os números absolutos estão inflados (nas minhas medições em momentos mais calmos, os mesmos casos davam ~40% menos). Repetições: antes n=4 (3 quentes; alguns casos n=2); depois n=12 (11 quentes). p95 = percentil 95 das chamadas quentes (com n pequeno é praticamente o máximo).

## O que foi feito (na ordem decidida)
1. **Índices e planos** (migração `20270101`): `idx_fluxo_linha_externa` (linha de contrapartida, parcial), `idx_fluxo_journal_tecnico` (parcial, reverses_id INCLUDE id,data), `idx_fluxo_journal_chave_ativa` (source_key só entre ativos: as perguntas "existe journal ativo" viram busca index-only), `idx_fluxo_journal_posted`, `idx_fluxo_journal_empresa_ultimo`, `idx_fluxo_journal_tx` (cauda do resumo). Plano que motivou cada um: EXPLAIN ANALYZE mostrou SubPlan por linha (372.500 buscas em `idx_fluxo_linha_conta` para decidir EXT/TRF), varredura de todos os journals para achar a reversão técnica, e o JOURNAL_ATIVO sem tipo lendo o heap (28.000 candidatos x 3 buscas).
2. **Consultas repetidas**: `branches` avaliava a qualidade duas vezes (agora uma, `qualidadeDoEscopoDetalhada`); `visaoGeral`/`linhaDoTempo`/`comparativo`/`listarMovimentos` rodam consolidação e qualidade em paralelo; a qualidade lê extrato, cartão, boleto, revisão e avaliação juntos; `contasDoEscopo` lido uma vez; contas/gaveta/aberturas de `/accounts` em lote (antes ~830 consultas).
3. **Agregações**: uma só passada pelas linhas para saldo inicial + final + fluxos (antes 3 varreduras mais a contagem de ajustes); corte de abertura por junção hash (antes subconsulta por linha); contagem de ajustes técnicos parte do conjunto técnico (índice parcial); verificação de integridade em comandos por conjunto (30.000 INSERT individuais viraram 1; corte por filial lido uma vez; checkpoint só grava ao avançar); `qualidadeDasFiliais` agrupada; `revisaoDasEmpresas` por busca em índice; `entradasClassificadasBanco` parte das linhas do banco (CTE MATERIALIZED).
4. **Materialização seletiva** (justificada abaixo): resumo diário `fluxo_resumo_empresa/dia/filial`.

## Por que o resumo (passo 4)
Depois de 1–3 a leitura direta de 372.500 linhas de caixa continuava em ~1,7 s (passada) e o "último lançamento por filial" em ~0,9–1,9 s: o piso físico de varrer o histórico do período. Sem materialização `overview/branches/timeline` ficavam em ~4,3 s (medido: 24 s antes, 4,3 s depois só de 1–3). Projeção escolhida para NÃO tocar na gravação (postar/reverter intactos, sem trava de linha quente no PDV) e continuar EXATA:
- **Dobra**: soma ao resumo os journals cuja transação já encerrou (`tx_postagem < pg_snapshot_xmin()`); a fronteira fica em `fluxo_resumo_empresa.dobrado_ate`. Evita o problema de checkpoint por id (transação com id menor que confirma depois).
- **Leitura** = resumo (tx < fronteira) + **cauda** lida direto do ledger (tx >= fronteira) + **correção técnica** (o resumo guarda só a classe estrutural EXT/TRF; journals técnicos, achados por índice parcial, saem dela e entram em TEC). As três fontes saem do mesmo retrato (REPEATABLE READ).
- **Invalidação/segurança**: empresa sem linha de resumo = leitura direta; fronteira maior que o xmin atual (dump restaurado) = resumo ignorado; resumo só é usado se a empresa foi reconstruída.
- **Reconstrução**: `npm run fluxo-caixa:recomputar -- --resumo [--empresa=N]` (~3 s por empresa de 19.000 journals). **Conciliação com o ledger**: `-- --conciliar` (grupo a grupo, mais último lançamento por filial); 0 divergências nas 20 empresas.
- Dobra oportunista na leitura, no máximo a cada `FLUXO_CAIXA_RESUMO_DOBRA_SEG` (padrão 30 s) por empresa, com trava consultiva.
- Limite conhecido: o xmin é do CLUSTER; uma transação longa em QUALQUER banco do servidor (ex.: DROP DATABASE de teste de outra sessão, ~17 s) segura a fronteira e a cauda cresce até a próxima dobra. A leitura continua exata, só mais lenta. Os testes tentam por até 20 s.

## Antes x depois (ms; p95 quente; 1ª = primeira chamada do processo)
| Caso | Antes 1ª | Antes p95 | Depois 1ª | Depois p95 | Meta | |
|---|---|---|---|---|---|---|
| Visão geral grupo 90d | 24.187 | 26.032 | 2.448 | 3.165 | 2.000 | não (1,6x acima; 8x melhor) |
| Visão geral grupo 1d / 7d / 30d | 36.0k / 23.6k / 19.2k | 27.5k / 31.6k / 23.2k | 4.240 / 1.681 / 1.976 | 3.129 / 2.012 / 2.895 | 2.000 | 7d no limite; demais não |
| Visão geral empresa / filial / conta banco 90d | 5.911 / 743 / 4.606 | 5.792 / 637 / 8.055 | 428 / 578 / 360 | 632 / 309 / 689 | n/a | ok |
| Filiais (branches) grupo | 51.820 | 37.564 | 1.919 | 3.303 | 2.000 | não (8x melhor; p50 2.319) |
| Timeline grupo dia 1d/7d/30d/90d | 18.5k/22.4k/27.2k/29.2k | 27.6k/41.5k/29.5k/24.2k | 2.456/1.985/2.304/4.317 | 3.342/4.658/4.044/4.771 | 3.000 | não (p50 2,1–3,3 s) |
| Timeline semana 90d | 23.848 | 23.109 | 3.982 | 3.509 | 3.000 | não |
| Movimentações grupo 1/7/30/90d | 16.7k/14.4k/15.8k/13.4k | 13.5k/17.6k/14.9k/16.7k | 2.504/2.747/4.375/2.314 | 3.127/4.093/4.786/4.010 | 2.000 | não (4x melhor) |
| Movimentações filial / usuário filial | 1.182 / 639 | 856 / 370 | 1.009 / 910 | 943 / 708 | n/a | ruído |
| Qualidade das filiais (`qualidadeDasFiliais`, 200 filiais) | ~3.500–4.300 | 3.5–4.3 s | 101 | **28** (direta: 2.011) | 500 | **sim** |
| Extrato pendente grupo p1 / limit200 | 1.329 / 873 | 809 / 1.179 | 1.607 / 1.771 | 2.519 / 2.900 | 1.000 | não sob carga (isolado ~0,8 s; não houve ganho nesta rota) |
| Data-quality grupo / empresa | 10.030 / 2.788 | 10.244 / 2.724 | 3.669 / 352 | 4.737 / 617 | n/a | 2x / 4x melhor |
| Accounts grupo | 3.778 | 2.439 | 7.726 | 14.292 | n/a | piorou sob carga: não confiável (ver abaixo) |
| Concorrência 8 simultâneas (parede da rodada) | 38.1 s / 36.6 s (2 rodadas) | — | 8,4–9,0 s (5 rodadas) | overview grupo p50 6,7 s | — | 4,3x melhor |
| `reconstruirEstadoExtrato` (60k, simulação) | 11.240 | — | 32.099 | — | n/a | sem mudança de código; variação = carga externa |
| Verificação de integridade, 1ª com 30k sem journal (200 filiais) | 19.863 | — | 2.426 | — | — | 8x |
| Verificação de integridade, seguintes (30k pendências abertas) | 4.600–4.940 | — | 450–680 | — | — | 8x; custo proporcional às pendências abertas (~15 µs cada) |
| `executarRotinaIntegridade` | 12.321 | — | 3.162 | — | — | |
| 1ª chamada fria (banco novo: cria 30k pendências + dobra) | 34.109 (overview 90d) | — | 12.928 (carga alta) | 4.197 | — | |

## Metas
- Atingida: **Qualidade das filiais** (28 ms p95, meta 500 ms).
- Não atingidas neste ambiente carregado: visão geral (3,2 s), filiais (3,3 s), timeline (4,8 s no 90d), movimentações (4,0 s), extrato pendente (2,5 s). Em todas o ganho foi de 4x a 12x e os p50 ficaram perto das metas (overview 2,5 s; branches 2,3 s; timeline 2,1–3,3 s).
- Gargalo restante (soma isolada, overview grupo 90d): candidatos a duplicidade do extrato ~0,4 s (14.000 linhas x cheques; proporcional às pendências do banco), classificadas do banco ~0,6 s (75k linhas, 60k delas NC descartadas depois), não classificado ~0,3 s, reconciliação das 30k pendências abertas ~0,3 s, contagens do extrato ~0,3 s. Opções: (a) classe `NCX` no resumo para tirar as NC do banco do cálculo (~-0,8 s; custo: mais uma classe e correção); (b) projeção do estado de duplicidade em `fluxo_extrato_estado` (padrão já existente; ~-0,4 s; precisa de gatilho/reconstrução); (c) reconciliar pendências abertas só a cada N segundos (~-0,3 s; muda a latência de saída de PARTIAL, decisão de produto). Rodar o benchmark em máquina sem carga externa provavelmente fecha overview/branches/timeline; movimentações e extrato pendente dependem de (b).
- Accounts: a rota agora faz ~10 consultas em vez de ~830, mas continua com a soma de saldos de todas as contas (varredura do histórico); a medição de 14 s foi sob pico de carga externa e não deve ser lida como regressão nem como ganho.

## Procedimento de ANALYZE
Depois de carga em massa ou backfill: `ANALYZE` só nas tabelas tocadas (`fluxo_journal`, `fluxo_journal_linha`, `fluxo_atribuicao`, `fluxo_resumo_dia`, `conta_bancaria_lancamento`, `fluxo_extrato_estado`). Aplicar a migração dos índices não exige ANALYZE. Nesta rodada ANALYZE geral foi feito só nos bancos de teste. Em produção, o `CREATE INDEX` comum bloqueia escrita em `fluxo_journal(_linha)`: aplicar em janela de manutenção.

## Como ligar o resumo em uma base existente
1. Aplicar a migração (cria tabelas vazias; nada muda no comportamento). 2. `npm run fluxo-caixa:recomputar -- --resumo` (todas as empresas; a leitura de quem ainda não foi reconstruído segue direta). 3. `-- --conciliar` deve dar 0 divergências. 4. ANALYZE das tabelas do resumo. Para desligar: `DELETE FROM fluxo_resumo_empresa` (volta à leitura direta) ou o `.down`.

## Validação (resultados reais)
- `tsc --noEmit` do servidor: sem erros.
- Um arquivo por vez, `--test-concurrency=1`, banco `fluxo_caixa_perf2_suite_teste`: consolidacao 17/17, fluxo-caixa.api 19/19, fluxo-caixa.servico 17/17, adaptadores 12/12, ajuste-tecnico 11/11, extrato 21/21, boleto 18/18, integridade 13/13, vinculo-invalidacao 6/6, cartao-itens 10/10, cartao-chargeback 12/12, `banco/migracoes.test.ts` 20/20 (inclui o teste novo de ida/volta/idempotência da 20270101). Novo `fluxo-caixa-resumo.test.ts` 8/8 (resumo x direto x consultas antigas em 5 períodos e 3 filtros; cauda; reversão técnica; transação aberta segurando a fronteira; corrupção detectada pela conciliação; fronteira inválida; visão/timeline/qualidade idênticas com e sem resumo). Esse teste pode levar >2 min em servidor ocupado (espera a fronteira passar).

## Não medido / não validado
Backoffice no navegador; produção e dev (`restaurante`) intocados; ganchos de venda real (a dobra é independente da gravação, mas não foi medida sob venda contínua); carga com mais de uma empresa parcialmente reconstruída em volume (coberto só logicamente); reconstrução de empresa com milhões de journals (feita em uma instrução; para bases muito maiores convém reconstruir fora de horário); p95 com n=12 e máquina carregada; baseline de concorrência com 2 rodadas.

## Perguntas
1. O resumo e a dobra oportunista na leitura são aceitáveis (escrita em rota de leitura, como a verificação de integridade)? 2. Atacar (a)/(b) acima para fechar extrato pendente e movimentações? 3. Reconciliar as pendências abertas com menor frequência (muda a velocidade com que uma filial sai de PARTIAL)?
