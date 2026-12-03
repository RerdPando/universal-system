# Release 2 (M1 dormente) — correções do parecer M1.e: R2-1, R2-2, R2-4 (16/11/2026)

Sem commit (quem commita é o chamador). Decisão do dono: dados de negócio nunca são sacrificados para recuperar
disponibilidade; restauração automática de dados não é permitida em produção.

## Arquivos
- `apps/atualizador/src/capacidades.rs`: `VOLTA_AUTOMATICA_COM_BANCO_PERMITIDA = false` (trava própria, NÃO ligada às versões mínimas)
  e o código `RESTAURACAO_AUTOMATICA_NAO_PERMITIDA`.
- `apps/atualizador/src/reconcilia.rs`: `acao_da_recuperacao` (pura, usada pelo `recuperar()`), `retencao_da_volta_com_banco` e a
  trava em `recusa_da_acao` (com fence: `Reverter{com_banco:true}` e `Continuar(RetomarRestauracao)` pedidos como `Voltar` são retidos).
- `apps/atualizador/src/nucleo.rs`: `recuperar()` passa por `acao_da_recuperacao`.
- `apps/instalador/nucleo/src/religar_fence.rs`: `marcar_volta_com_banco_iniciada_sem_fence`.
- `apps/instalador/nucleo/src/volta_fence.rs`: `PortaDaVoltaAntiga` e `voltar_antiga_com_banco`.
- `apps/instalador/src-tauri/src/motor/servidor.rs`: `Instalacao::voltar` usa a sequência nova quando `banco_mudou`
  (`PortaDaVoltaAntigaDoMotor`).

## R2-1 — o atualizador não volta sozinho com banco
- Sem fence, `banco_mudou` (migrações começadas) e a versão nova ainda não no ar: `recuperar()` termina em `FalhaIrrecuperavel`
  com `RESTAURACAO_AUTOMATICA_NAO_PERMITIDA` e mensagem dizendo que um técnico decide e faz a volta pelo Setup. Nunca ordena
  `VoltarServidor`. Volta sem banco, religar e os `SEM_VOLTA` seguem como antes.
- Com fence ativo: o `recuperar()` já era segurado por `segurar_pelo_fence` quando o Setup não reconcilia; quando reconcilia, a
  ordem passa por `recusa_da_acao_pelo_fence`, que agora retém qualquer `Voltar` cuja decisão seja com banco, pela constante
  `VOLTA_AUTOMATICA_COM_BANCO_PERMITIDA` (separada de `VERSAO_MINIMA_*`: preencher uma mínima não a abre). O motor (Setup, ação de
  uma pessoa) continua aceitando a volta com banco do M1.d, sem mudança.
- Cobertura: nenhum caminho do atualizador pede `Reverter{com_banco:true}` (nem pelo `recuperar()` sem fence, nem com fence).

## R2-2 — `voltar()` antigo (sem fence) com banco_mudou
Ordem: write-ahead durável de `resumo.volta{iniciada, comBanco:true}` (sem `resumo.fence`, sem id de restauração) -> `parar --manual`
-> `restauracao-gate --pasta P` (somente leitura, sem `--operacao/--epoch/--exigir-sem-perda`) -> `parar --manual --banco` ->
`destrocar` -> `restaurar --pasta P --exigir-sem-perda` -> religar/saude como antes.
- Gate recusado (`PERDA_DE_DADOS`, `BACKUP_DE_OUTRA_OPERACAO`, `RESTAURACAO_JA_CONCLUIDA_DIVERGE`, `RESTAURACAO_PENDENTE`,
  `OUTRA_INSTALACAO`): `INTERVENCAO_NECESSARIA` (não recuperável), nada devolvido nem restaurado; o servidor fica parado. Erro de
  infraestrutura do gate volta como veio (repetível), também sem tocar em nada.
- Como `resumo.volta.iniciada` conta como estado de fence, a decisão passa a ser `Reverter{com_banco:true}`: `Iniciar` e "Tentar de
  novo" são recusados (REC:947-950), e o `Voltar` repetido pela pessoa segue o caminho de antes com `com_banco` da decisão.
- Gate pulado quando o marcador `programasDevolvidos` já existe (repetição depois do `destrocar`: o gate já passou numa entrada anterior).
- Sem `banco_mudou`: caminho idêntico ao de antes (mesmos passos, mesmo `parar --manual --banco`, nenhum write-ahead de volta).
- Consequência conhecida: uma restauração pela metade deste caminho (sem `--operacao`, sem `restauracaoOperacaoId`) não é
  reconhecida como "nossa" pela decisão e vira bloqueio para uma pessoa (`RESTAURACAO_PENDENTE`); antes da etapa a repetição
  seguia sozinha. É a direção conservadora desejada.

## R2-4 — diferenças intencionais do `desligado` em relação ao motor anterior ao M1
1. `fence-politica --ler` com falha BLOQUEIA (não cai no padrão).
2. Erro de leitura do journal BLOQUEIA (não segue como se não houvesse atualização parada).
3. `exigir` na R2 adia tudo (nenhuma operação é conduzida em modo `exigir` enquanto o M1 está dormente).
4. Novo (R2-1): sem fence e com `banco_mudou`, o atualizador não volta sozinho (`RESTAURACAO_AUTOMATICA_NAO_PERMITIDA`).
5. Novo (R2-2): `voltar()` antigo com `banco_mudou` roda o gate antes do `destrocar` e grava `resumo.volta` (aditivo, formato 1).

## Testes que mudaram de asserção (sem afrouxar)
- `atualizador reconcilia::testes::a_restauracao_pela_metade_da_volta_com_banco_so_e_retomada_pela_volta`: o primeiro assert
  esperava `None` (o atualizador aceitava `Voltar` na retomada da restauração com banco). Agora espera a retenção
  `RESTAURACAO_AUTOMATICA_NAO_PERMITIDA`: é exatamente o comportamento que a decisão do dono proíbe. O resto do teste
  (as outras ações recusadas, restauração de outra operação = `RESTAURACAO_PENDENTE`) e a decisão `RetomarRestauracao` ficaram iguais; o
  motor continua aceitando `Voltar` ali (teste do núcleo `leitura_fence` intacto).

## Testes novos
- atualizador: `r2_1_sem_fence_banco_mudou_o_atualizador_nao_volta_sozinho`, `r2_1_o_atualizador_nunca_ordena_reverter_com_banco_mas_a_volta_sem_banco_passa`.
- núcleo (`volta_fence`): 5 testes `r2_2_*` (ordem write-ahead -> parar -> gate -> parar banco -> destrocar -> restaurar; gate recusado por
  cada código não destroca nem restaura; repetição pula o gate; write-ahead falho não para o servidor; write-ahead sem fence e decisão recusa `Iniciar`).
- motor: `r2_2_voltar_antigo_com_banco_grava_a_volta_e_depois_a_decisao_recusa_iniciar_e_tentar_de_novo`,
  `r2_2_sem_banco_mudou_o_voltar_antigo_segue_igual_e_a_cola_do_gate_nao_tem_fence_nem_forcar`.

## NÃO validado
- A cola executando: `PortaDaVoltaAntigaDoMotor` contra o ajudante real (gate sem `--operacao/--epoch`, PostgreSQL no ar com o
  servidor parado, `parar --banco` depois do gate, `restaurar` sem `--operacao`); só por leitura e teste de texto. Precisa Windows elevado + VM (R2-3).
- Que `restauracao-gate` e `conferirManifestoDaVolta` aceitam `--operacao`/`--epoch` ausentes em backup com fence no manifesto.
- Queda real em cada ponto (entre o write-ahead e o parar, entre o gate e o destrocar, no restaurar).
- A tela do Setup para a pessoa acionar a volta com banco após `RESTAURACAO_AUTOMATICA_NAO_PERMITIDA` (existe a ação "Voltar" do Setup; a mensagem do estado do atualizador não leva a um botão específico).
- R2-3 (rodada real no Windows) e todos os itens "só ativação" do parecer (A1, A3 a A12, exceto A2 coberto aqui).
