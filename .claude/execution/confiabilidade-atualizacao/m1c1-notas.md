# M1.c-1 — religar e volta SEM banco sob fence, P2-C, P2-I (16/11/2026)

Sem commit. Escopo: `apps/instalador/nucleo/src/{religar_fence.rs (novo), journal.rs, lib.rs}` e `apps/instalador/src-tauri/src/motor/servidor.rs`.

## O que foi feito
- **`nucleo/src/religar_fence.rs`** (Rust puro): `religar_sob_fence(porta, partida, pedida)` com a `Porta` (trait) que o motor implementa; sequência do plano-m1 §7.3; `partida_sob_fence` (decisão do N1 -> de onde partir; nunca flag da loja); `pre_checar_verificabilidade` (P2-I); efeitos puros sobre o journal (`marcar_estado_do_fence`, `marcar_volta_iniciada`, `marcar_liberado_e_cancelar`, `marcar_desfeito_e_cancelar`); `observacao_da_saude`; `migracoes_legiveis`.
- **P2-C**: `Journal::gravar` agora usa `renomear_duravel` (Windows: `MoveFileExW(REPLACE_EXISTING|WRITE_THROUGH)`; outros: `rename` + fsync do diretório pai). `fsync` do arquivo já existia. Vale para todos os journals (inclusive em `desligado`: só o rename ficou durável, o conteúdo é o mesmo).
- **P2-C, "parou perdido"**: nova partida `Partida::Desfazer(epoch)`: a entrada `religar` com decisão `DesfazerFence` (fence ligado antes do `parar`, regra 6 do N1) faz `fence --liberar` com o epoch da decisão RELIDA, e se o `/saude` não responde (ou não se sabe) roda `iniciar --automatico` + `saude`; `desfeito` + `Cancelada` numa escrita. `voltar` recusa essa decisão.
- **P2-I**: `Instalacao::prechecar_verificabilidade` no início do passo `espera` (antes de ligar a manutenção): só age se `resumo.fence` tem modo != desligado; lê `capacidades` do ajudante do PACOTE e confere as migrações instaladas e as da versão nova (`migracoes` e `migracoes-fiscal` com `.sql`). Falta algo -> `ADIADA` (o `rodar_passos` já trata: journal `Cancelada`, passo pendente), nada parado. **Dormente hoje**: nada grava `resumo.fence` até a M1.c-2.
- **Motor**: `preparar_religar_sob_fence` / `preparar_voltar_sob_fence` envolvem os `preparar_*` de antes; sem `resumo.fence` de modo ativo devolvem `None` e o caminho de antes roda idêntico. `Instalacao::religar_sob_fence` e `voltar_sob_fence` (write-ahead durável de `volta.iniciada` + `comBanco=false`, `parar --manual --banco`, `destrocar`, e então a mesma sequência).
- A sequência: capacidades do ajudante (`fence-dono, retrato-quieto, verificar-bancos, verificar-religar, sessoes-do-servidor`; faltou -> `INTERVENCAO_NECESSARIA`, nada tocado) -> decisão -> `parar --manual` (1b) -> `sessoes-do-servidor --esperar 60` -> decisão de novo (unidades) -> `retrato-quieto --sem-backup` (SEMPRE refeito) -> `iniciar --automatico` + `saude` -> `verificar-bancos --modo religar` -> `gravar liberando` (durável) -> ligar manutenção + `fence --liberar` -> observação (`/saude`, janela 120 s, teto 360 s) -> `manutencao --desligar` -> `liberado`+`Cancelada` numa escrita.
- Nunca `--forcar` (teste estático no motor + só `--liberar --operacao --epoch`).

## Decisões / divergências do plano (anotar)
1. **Passo 1b `parar --manual` antes das sessões**: o plano supõe servidor parado. Depois de uma queda entre `iniciar` e a verificação o servidor está NO AR sob fence; o retrato e o `sessoes-do-servidor` exigem parado. O `parar` é idempotente e o PostgreSQL continua no ar (o ajudante sobe o banco sozinho em `abrirLeitura`).
2. **`bloqueado` gravado (durável) quando a verificação roda e não passa**, e NÃO gravado em falhas antes do `iniciar`. Motivo: o retry refaz o retrato (regra do §7.3) e o retrato novo absorveria a escrita que a verificação acabou de apontar. Falhas antes do `iniciar` não deixam rastro de escrita e ficam repetíveis. Se nem o `bloqueado` puder ser gravado, o erro devolvido continua sendo o bloqueio. É o "quando gravar bloqueado" do P2-L, só para este caminho.
3. **Entradas de saída**: `religar`/`voltar` aceitam `Continuar(Verificar)` (`liberando` com fence presente: reverifica sem refazer o retrato) e `Continuar(ConcluirLiberacao)` (fence já saiu: só observar e encerrar) quando a operação NÃO segue depois de liberar (religar/volta). Numa IDA em `liberando` a entrada recusa (é da M1.c-2). `conferir_acao` do M1.b ficou intacto (os testes dele continuam).
4. **Volta COM banco** (`Reverter{com_banco:true}`) segue o caminho de antes (M1.d), inclusive sem verificar nem tirar o fence no fim. Hoje inofensivo (nada liga fence ainda); a M1.d tem de fechar.
5. **Observação**: usa só o `/saude` (`situacao`, `fiscal`, `fence.ativo`, `segundoPlano.rodando/falhas`); lista de jobs vazia (parecer 3 P3 "observação ok com lista de jobs vazia" continua verdadeiro). `/saude` sem resposta = aguarda até o teto, nunca ok. Falha na observação NÃO religa o fence nem reverte: erro `INTERVENCAO_NECESSARIA`, journal em `liberando`; repetir a entrada cai em `Partida::Concluir`.
6. O `ligar_manutencao` antes de liberar o fence usa `--versao` do Setup (a mesma chamada da `espera`), porque a manutenção pode ter vencido (prazo de 10 min) durante a verificação.
7. `Partida::Desfazer` é novo e não estava no pedido literal; é o mínimo para o "parou perdido" não deixar a loja fora do ar.

## Testes (rodados por mim)
- `cargo test -p foodsystem-instalador-nucleo`: 269 passed, 0 failed, 1 ignored (antes 253; +16: 14 em `religar_fence` incluindo `migracoes_legiveis`, 1 de journal durável, 1 de desfazer).
- `cargo test -p foodsystem-instalador --lib` (motor): 34 passed, 0 failed, 3 ignored (antes 30; +4: equivalência em `desligado`, partida pela decisão do disco, saída de `liberando`, sem `--forcar`).
- `cargo check -p foodsystem-atualizador --tests`: compila.
- Cobertos: falha injetada em CADA passo 1–8 (nada posterior é chamado, só a verificação grava `bloqueado`, nunca `liberar`/`liberado` antes da hora); queda depois do retrato e antes do `iniciar` (retrato refeito antes de cada `iniciar`); ordem exata do caminho feliz; `liberando` gravado antes de tocar no fence; ausência de capacidade = nada tocado; decisão que diverge antes ou depois da espera = nada tocado; volta com banco nunca entra; desfazer com servidor parado/desconhecido/no ar; equivalência em desligado/sem fence (mesmos resultados dos `preparar_*` antigos, nenhuma consulta de `/saude`/registro, nada escrito).

## NÃO validado
- `Instalacao::religar_sob_fence`, `voltar_sob_fence`, `prechecar_verificabilidade` e a `PortaDoMotor` EXECUTANDO (precisam de Windows elevado, ajudante Node, PostgreSQL e serviço): só compilam. A lógica que as dirige é testada no `nucleo` com porta de mentira; a cola (argumentos de cada verbo) foi conferida contra `ajudante.mjs` por leitura, não por execução.
- Nenhum teste contra o ajudante real do A1.2 (retrato-religar + verificar-bancos `--modo religar` encadeados).
- `/saude` sob fence respondendo `situacao: ok` para o `saude --prazo 180` depois do `iniciar` (lido no servidor: responde, mas não executado).
- `MoveFileExW` write-through só foi exercitado como "troca o arquivo" (teste roda no Windows desta máquina); a durabilidade em queda de energia não foi medida (V1/VM).
- VM, queda de energia real, restauração, M1.c-2 (ida), M1.d (volta com banco), P2-M (requisições em voo), P2-L completo.

## Pendente para as próximas etapas
- M1.c-2: a IDA grava `resumo.fence` (hoje nada o grava; por isso tudo isto está dormente em produção), `FENCE_LIGAR`, e as entradas de saída da ida.
- M1.d: a volta com banco, `restaurar --operacao`, `verificar-bancos --modo volta`.
- Fiação do `Partida::Desfazer` também na `conduzir()` do atualizador (não tocado nesta etapa).
