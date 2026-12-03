# M1.d — a VOLTA COM BANCO sob fence no motor do Setup (16/11/2026)

Sem commit (quem commita é o chamador). Nada de M1.e nem P2-L completo. Mínimas `VERSAO_MINIMA_*` continuam `None`: nada liga o fence em produção; com `desligado`/sem `resumo.fence` o `voltar` roda como sempre.

## Arquivos
- `apps/instalador/nucleo/src/volta_fence.rs` (NOVO, Rust puro): `PortaDaVolta` (estende a `Porta` do religar) e `voltar_com_banco_sob_fence`; `CAPACIDADES_DA_VOLTA_COM_BANCO`, `CODIGOS_QUE_BLOQUEIAM_A_VOLTA`. 11 testes.
- `nucleo/src/religar_fence.rs`: `Partida::InicioComBanco`; `partida_sob_fence` devolve `InicioComBanco` para `Reverter{true}` e para `Continuar(RetomarRestauracao)` (só pedida `Voltar`); `marcar_volta_com_banco_iniciada` (write-ahead com o id da restauração); a saída foi extraída para `fechar_a_saida` (a MESMA do religar e da volta sem banco; comportamento idêntico, testes antigos intactos); `religar_sob_fence` recusa `InicioComBanco`.
- `nucleo/src/leitura_fence.rs`: `conferir_acao_da_leitura` aceita `Voltar` × `Continuar(RetomarRestauracao)` (com banco). `conferir_acao` pura ficou intacta.
- `nucleo/src/lib.rs`: o módulo novo.
- `src-tauri/src/motor/servidor.rs`: `PortaDaVolta for PortaDoMotor` (gate, parar --banco, destrocar, restaurar), `verificar_religar` com `--modo volta` quando a volta é com banco, passos da tela da volta com banco, `bancoRestaurado` real no resultado, e a guarda das outras operações (`recusar_outra_operacao_com_fence`). 4 testes novos + 1 ajustado.
- `src-tauri/src/motor/servidor/backup.rs` (FORA da lista de arquivos do brief, mas é onde moram `restaurar_dados`, `copiar_backup` e `instalar_de_backup`; item 4): só 1 import e 1 chamada em cada uma das três funções.
- `apps/atualizador/src/reconcilia.rs`: 1 teste novo (a decisão `RetomarRestauracao` aceita só `Voltar`). Nenhuma mudança de produção: o `recusa_da_acao` do atualizador já usa a `conferir_acao` da leitura. `nucleo.rs` não precisou ser tocado.
- Ajudante (`ajudante.mjs`): NÃO tocado; todos os verbos e opções já existiam (`restauracao-gate`, `restaurar --operacao/--epoch/--exigir-sem-perda`, `verificar-bancos --modo volta`, capacidades `restauracao-gate`/`restaurar-idempotente`/`verificar-bancos`).

## A sequência (`voltar_com_banco_sob_fence`)
0. capacidades do ajudante do pacote (`fence-dono, restauracao-gate, restaurar-idempotente, verificar-bancos, sessoes-do-servidor`); faltou algo -> `INTERVENCAO_NECESSARIA`, NADA tocado (nem o write-ahead).
1. decisão relida do disco: `Reverter{true}` ou `Continuar(RetomarRestauracao)`; outra -> `RECONCILIACAO_DIVERGE`/bloqueio, nada feito.
2. write-ahead durável de `resumo.volta` (`iniciada`, `comBanco=true`, `restauracaoOperacaoId` = operação do fence).
3. `parar --manual` -> `sessoes-do-servidor --esperar 60` -> decisão relida.
4. `restauracao-gate` (só leitura) ANTES de mexer em programa ou banco; recusado -> `bloqueado` (durável, melhor esforço) + `INTERVENCAO_NECESSARIA`; nada restaurado/devolvido; fence e servidor parado ficam. Pulado ao retomar uma restauração pela metade.
5. `parar --manual --banco` -> `destrocar` (idempotente pelo marcador `programasDevolvidos`).
6. `restaurar --pasta P --operacao O --epoch E --exigir-sem-perda` (o ajudante tira o `retrato-pos-volta` antes de CONCLUIDA; falha -> `RETRATO_POS_VOLTA`, retomável). Códigos `PERDA_DE_DADOS`, `BACKUP_DE_OUTRA_OPERACAO`, `RESTAURACAO_JA_CONCLUIDA_DIVERGE`, `RESTAURACAO_PENDENTE`, `OUTRA_INSTALACAO` -> `bloqueado`; outros -> repetível.
7. `iniciar --automatico` + `saude` (sob fence) -> `fechar_a_saida`: `verificar-bancos --modo volta --pasta --operacao --epoch --migracoes <instalada> [--versao <instalada>]` -> `liberando` (durável) -> `fence --liberar --operacao --epoch` -> observação -> manutenção off -> `liberado` + `volta.concluida` + `Cancelada` numa escrita. Fechado o ponto do M1.c-1: a volta com banco agora verifica e tira o fence.
Entradas em `liberando` (fence presente/ausente) usam `Partida::Verificar`/`Concluir` da `religar_sob_fence`, e a porta escolhe `--modo volta` pelo `resumo.volta.comBanco`.

## Decisões e divergências do brief (anotar)
1. **Gate ANTES do `destrocar`** (pré-checagem `restauracao-gate`), além do `--exigir-sem-perda` dentro do `restaurar`. Motivo: recusar depois de devolver os programas deixaria programas antigos sobre dados novos; recusando antes, nada mudou. A cópia de cima do `restaurar` continua como segunda linha.
2. **Capacidade/gate "não verificável"**: erro de infra do gate (psql fora, disco) NÃO grava `bloqueado` (nenhum dado foi tocado, repetível); só a recusa explícita (códigos acima) bloqueia. Divergência consciente do "critério não verificável ⇒ bloquear" lido ao pé da letra: aqui o critério não verificável é o da verificação L1–L10, que bloqueia (`bloqueado`) como no religar. Se o dono quiser o gate também sem repetição, é mudar `falha_da_volta`.
3. **Código do bloqueio do gate** = `INTERVENCAO_NECESSARIA` com `PERDA_DE_DADOS` na mensagem (a decisão pura devolveria `PERDA_DE_DADOS` se `gate_recusado` fosse persistido; não é, o gate é reexecutado a cada entrada).
4. **`parar --manual` antes das sessões e `--banco` só antes do `destrocar`**: o PostgreSQL precisa estar no ar para as sessões e o gate (o ajudante o sobe sozinho) e parado para mover `runtime\pgsql`.
5. **Entrada `Continuar(RetomarRestauracao)` aceita só pela pedida `Voltar`** (em `partida_sob_fence` e na wrapper da leitura, que o atualizador também usa). `LigarFenceAntes{depois: RetomarRestauracao}` (arquivo do fence sumiu no meio da restauração) CONTINUA recusado: anômalo, uma pessoa decide.
6. **`restauracaoOperacaoId`**: sem ele a decisão não reconhece a restauração pela metade como nossa (`Restauracao::Trocando` -> bloqueio). O write-ahead da volta COM banco o grava (o da volta sem banco não precisa).
7. **Item 4**: `desinstalar`, `restaurar_dados`, `copiar_backup`, `instalar_de_backup` chamam `recusar_outra_operacao_com_fence` (decisão do N1 em modo `Outro`): fence ativo, atualização terminando/bloqueada ou restauração em curso recusam sem executar nada; sem estado de fence nada é consultado nem gravado. O `executar` já tinha a decisão. `instalar_de_backup` também recebe a guarda (inofensiva sem estado).
8. Passo `L9`/`--versao`: a verificação da volta passa a `versaoInstalada` do journal; divergência de formato com o `package.json` bloqueia (falha fechada), como na ida.
9. Equivalência em `desligado`: `conferir_sob_fence` já devolve `None` sem `resumo.fence` de modo ativo; o teste `volta_com_banco_sem_fence_de_modo_ativo_segue_o_caminho_de_antes` prova journal idêntico, nenhuma consulta e `com_banco` de `recuperacao()`. `Reverter{true}` sem fence ativo continua no `voltar` antigo.

## Testes (rodados por mim)
Ver o relatório final (comando e contagem). Cobertos: falha injetada entre cada passo (13 pontos, nunca libera, só a verificação reprovada grava `bloqueado`); gate recusado por cada código -> bloqueado sem destrocar/restaurar/iniciar; restauração com `RESTAURACAO_JA_CONCLUIDA_DIVERGE` bloqueia e `RETRATO_POS_VOLTA` repete; queda no restaurar (decisão `RetomarRestauracao`: repete o restaurar sem gate, N-1 preservada pelo teste de `destrocar` duas vezes que já existia no motor); queda entre CONCLUIDA e iniciar; queda após `liberando` (fence presente -> verifica de novo; ausente -> só observa); `bloqueado`; backup de outra operação/legado; restauração de outra operação ou DIVERGENTE; capacidade ausente = nada tocado; decisão que diverge antes ou depois das sessões; write-ahead + fim numa escrita; teste estático sem `"--forcar"` (nucleo `volta_fence` + motor); as outras operações.

## NÃO validado
- A cola EXECUTANDO: `PortaDaVolta for PortaDoMotor`, `verificar_religar` em `--modo volta`, os argumentos de `restauracao-gate`/`restaurar` contra o `ajudante.mjs` real (conferidos por leitura e por teste de texto, não por execução; precisa Windows elevado, ajudante Node, PostgreSQL, serviço).
- `restaurar --operacao` real: o `retrato-pos-volta` antes de CONCLUIDA, a idempotência em PostgreSQL real, a divergência após o boot sob fence; `verificar-bancos --modo volta` real (L5 pos-volta->agora com o servidor antigo no ar sob fence).
- Que o `restaurar` (ajudante) sobe o PostgreSQL sozinho depois do `parar --banco` (o `voltar` antigo já dependia disso) e que `restauracao-gate`/`sessoes` fazem o mesmo.
- Queda real/VM em cada ponto; `P2-N` (reinício do PostgreSQL zera estatísticas entre retratos); janela entre o `restaurar` e o `iniciar`.
- `bloqueado` por gate/divergência não tem saída humana auditada (P2-L). O atualizador não conduz a volta com banco de uma restauração pela metade (o `recuperar()` dele não foi alterado; ele só deixa de recusar a ação `Voltar` nesse estado).
- M1.e (revisão Opus).
