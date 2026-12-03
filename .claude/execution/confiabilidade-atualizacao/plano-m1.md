# Plano do M1 — o motor Rust passa a usar o fence (flag `desligado` por padrão)

Complementa `plano-r2-r3-v2.md` (§3, §5, §6, §8, §10, §13). Incorpora o contrato do 2º parecer (`parecer-opus-2-r2-r3.md`, bloqueantes (i)). Nada aqui é habilitado por padrão.

## 0. Pré-condições (estado em 15/11/2026)
| Condição | Estado |
|---|---|
| N1.1 (P1-1, P1-2, P2-1, P2-2) | feito — `d1d7a440` |
| A1.1 (L5 duas janelas, L6–L8, sessões, L2 por posição, `--desde`, fsync) | feito — `6dc3a1f9`, 140 testes |
| S1 + S1.1 | S1 feito; S1.1 (P2-5, teste estático de timers) pendente — não bloqueia o M1, bloqueia a restauração automática de dados |
| **Decisão do usuário sobre as 3 releases (P1-5)** | **PENDENTE — o M1 não começa sem ela** |

## 1. Contrato obrigatório do motor (do parecer; cada item vira teste de falha injetada)
1. **Journal CRU antes do `retomar`.** A decisão de reconciliação é tomada sobre o journal lido sem `Journal::retomar`. O `retomar` zera `EmAndamento`/`Falhou`; usá-lo antes mudaria a decisão.
2. **Sem `Continuar`/`retomar` entre `parar` e `inicio` quando há fence.** Nesse intervalo a decisão é só `Reverter`/`Religar`/`Bloquear` (ver N1); nunca seguir o journal.
3. **Religar e volta: `liberado` e o encerramento `Cancelada` numa única escrita. Na IDA: `liberado` e os passos `FENCE_*`/`liberar` concluídos numa escrita e o journal SEGUE (atalhos, atualizador, apps, limpeza); nunca `Cancelada` na ida (parecer 3, P1-E).** Duas escritas deixam uma janela em que `Liberado` + journal pendente manda parar o servidor com a loja vendendo (P1-1 vira P0).
4. **Zero sessões `servelocal%` em qualquer estado depois do `parar`**: chamar `sessoes-do-servidor --esperar S` (A1.1) antes do backup; sem evidência ⇒ bloqueia.
5. **`FENCE_VERIFICAR` só com o A1.1** (feito) e na ordem do contrato comentado acima de `RESULTADO` em `ajudante.mjs`:
   `fence --ligar [--desde]` (guardar epoch, desde, ultimoBootId, ultimoBootEm; religar não troca a posição) → parar → `sessoes-do-servidor` → `backup --operacao` + `retrato-quieto` (base) → `retrato-quieto --nome retrato-pre.json` imediatamente antes do `atualizar` → `atualizar` → `retrato-quieto --nome retrato-pos.json` no fim, servidor ainda parado → subir sob fence → `verificar-bancos --ultimo-boot --ultimo-boot-em`. Na volta: `restaurar --operacao` (gera `retrato-pos-volta`) → `verificar-bancos --volta`.
6. **Flag `desligado` e versões mínimas `None`** (`VERSAO_MINIMA_DO_SETUP_QUE_ENTENDE_O_CONDUTOR`, `…_QUE_RECONCILIA`, `…_DA_COPIA_DE_MANUTENCAO`) até a etapa de ativação. Mudar a flag durante uma operação iniciada não muda nada: vale `resumo.fence.modo` gravado no journal.
7. **`liberando` nunca conclui só porque o journal diz `liberando`**: fence presente ⇒ repetir verificação + `--liberar`; ausente ⇒ concluir; ilegível/indeterminado ⇒ bloquear (já na N1).
8. **Nunca `--forcar`** em caminho automático (teste estático existe).
9. **Backup legado** (sem `fence` no manifesto): usar `backup-estado`; a volta com `--operacao` o recusa. Decisão do motor: tratar como `Bloquear` com ação humana, nunca restaurar às cegas.

## 2. Sequência de releases (recomendação, aguarda decisão)
1. **PREP** = S1 + A1(.1) + C1(.1), sem o Setup gravar fence.
2. **Release do M1**, flag `desligado`: instala o atualizador e a cópia de manutenção com M1 (as mínimas só podem apontar para a primeira versão COM M1).
3. **Ativação**, só depois que a frota confirmar as capacidades efetivas (servidor, atualizador, Setup de manutenção); piloto `observar` → onda → `exigir`.

## 3. Sub-etapas do M1 (um commit por etapa, testes antes)
| Etapa | Escopo | Aceite |
|---|---|---|
| M1.a | Tipos persistidos: `resumo.fence`/`resumo.volta` no journal do Setup (aditivo, `#[serde(default)]`, formato 1), gravação write-ahead com fsync; passos `FENCE_*` sempre na lista (Pulado quando desligado) | `cargo test -p foodsystem-instalador-nucleo`; journal antigo continua lendo |
| M1.b | Leitura crua + chamada de `decidir_reconciliacao` no início da retomada; proibição do item 2 | testes de falha injetada em cada transição |
| M1.c | Ida: espera ampliada → `FENCE_LIGAR` → releitura da atividade → `parar` → sessões → backup/retratos → … → `FENCE_VERIFICAR` → `liberando` → liberar → observação → `liberado` (o journal segue até `limpeza`; `Cancelada` só no religar/volta) | idem; flag `desligado` = comportamento atual idêntico (teste de equivalência) |
| M1.d | Volta reordenada (L10, `restaurar --operacao`, `verificar-bancos --volta`) e gate recusado ⇒ `Bloquear` | idem |
| M1.e | Revisão `critical-review-opus` do §5/§10 e das transições do motor (obrigatória antes da ativação) | achados bloqueantes resolvidos |

Aceite global: `cargo test` do `nucleo`, `atualizador` e `src-tauri` (motor), `npm run test:instalador`, e a matriz de quedas do plano §14 na VM (V1). Nada de produção sem V1.

## 4. Bloqueios para HABILITAR a restauração automática de dados (não para escrever o M1)
S1.1 (P2-5, teste estático de `setInterval/setTimeout/assinar`); módulos TEF/mesa-cliente/relatórios/Device Hub commitados com seus guardas e `escritores-fence-pendentes.test.ts` verde; V1 com queda real na VM; H1 (ACL) num Windows real.

## 5. Decisão registrada (15/11/2026)
Sequência PREP → M1 desligado → ativação gradual APROVADA pelo usuário. Release 2 (M1) só integra no fluxo de produção após a 2ª revisão Opus (M1.e); Release 3 só após a V1. Sem push/deploy/`exigir`/restauração automática de dados em produção. Detalhes no checkpoint §16.

## 6. Condições do 3º parecer (15/11/2026) — ver parecer-opus-3-m1.md
- **M1.a e M1.b liberados** (tipos persistidos com `extras`, variante "encerrar", nada de `resumo.fence` em desligado; leitura crua + decisão sem executar; toda entrada do motor e do atualizador passa pela decisão).
- **M1.c bloqueado** até: verificação do religar/volta sem banco especificada (P1-A), pré-checagem de verificabilidade antes do `parar` (P2-I), write-ahead durável (P2-C). O texto do §1.3 e do M1.c já foi corrigido (P1-E).
- **M1.d bloqueado** até: P0-1 (marcador de programas devolvidos, `destrocar` idempotente) e P1-C (retrato-pos-volta antes de CONCLUIDA), cada um com teste de repetição.
- **Antes da ativação**: P1-B, P2-A, P2-G, P2-J, P2-L, P2-N e V1 com queda real em cada ponto, inclusive queda durante a recuperação.
- **Equivalência do `desligado`**: não se grava `resumo.fence`; `decidir_retomada` segue; só as regras de bloqueio por arquivo de fence presente/ilegível entram, com teste de rastro comparado.
- **[FEITO em 26a3dc2f] L9 da volta e o marcador `programasDevolvidos` (P0-1):** o `destrocar` já grava `resumo.resultado.programasDevolvidos` e usa `proximo_da_volta_com_marcador`. Falta o CLASSIFICADOR de unidades (hoje em `apps/atualizador/src/reconcilia.rs:207-239`, e o equivalente que o motor terá no M1.b/M1.d) ler o marcador: com ele, as unidades contam como `NaVersaoInstalada` e `volta_possivel` não deve reprovar. Sem isso, depois da primeira volta o L9 reprova (`TirarNova`). Teste obrigatório no M1.d.

## 7. Especificação P1-A — verificação do religar e da volta SEM banco (16/11/2026, proposta; aguarda aval para implementar como A1.2)

### 7.1 Problema (parecer 3, P1-A)
`verificar-bancos` exige `--pasta` com manifesto e os retratos `retrato-pre`/`retrato-pos` (ida) ou `retrato-pos-volta` (`--volta`). Uma queda em `parar`, `backup`, `troca`, `permissoes`, `configuracao` ou `banco` leva a `Religar` ou `Reverter{com_banco:false}`: não há `retrato-pre/pos`, às vezes nem backup. L5–L8 ficam `nao_verificavel` ⇒ `Bloquear` sem saída nas quedas MAIS comuns.

### 7.2 O que cada caminho muda nos dados
- **Religar e volta sem banco:** nenhum dado de negócio é restaurado, apagado ou migrado (a decisão só chega aqui com `migracoes` não iniciado, pelas 3 provas do N1). O passo `banco` (`preparar-banco`) só mexe na infraestrutura do PostgreSQL (initdb se faltar, `foodsystem.conf`, serviço, papel), nunca no esquema nem nos dados da aplicação; ele pode reiniciar o serviço (zera as estatísticas, P2-N). Logo o risco real é: (a) esquema meio aplicado, (b) servidor escrevendo ao subir, (c) programas errados, (d) escritor estranho com o servidor parado.
- **Volta com banco (`Reverter{com_banco:true}`):** os bancos são sobrescritos pelo backup ⇒ caminho existente `--volta` + `retrato-pos-volta` (corrigido em P1-C, M1.d).

### 7.3 Desenho: um retrato SEM backup, tirado logo antes do `iniciar`
Ordem do religar (e da volta sem banco, com os programas já devolvidos por `destrocar`):
1. Decisão (`Religar` / `Reverter{com_banco:false}`) sobre o journal cru; fence presente e nosso (senão a decisão já é outra).
2. `sessoes-do-servidor --esperar S` ⇒ zero sessões `servelocal%` (P2-6).
3. Unidades: o N1 só devolve `Religar` com as unidades confirmadas na versão instalada.
4. **`retrato-quieto --operacao O --epoch E --nome retrato-religar.json --sem-backup`** (novo): servidor parado, fence ligado; grava contadores de escrita, migrações aplicadas por banco, sequência fiscal, documentos/transações em andamento, impressões digitais das chaves do `.env` e a posição de continuidade. NÃO referencia backup. Vai para `<raiz>\atualizacao-fence\<operacaoId>\` (não para a pasta do backup), escrita atômica com fsync; recusa se houver sessão `servelocal%`.
5. Iniciar o servidor sob fence (boot quieto: não migra, não semeia, não liga o segundo plano).
6. **`verificar-bancos --modo religar --operacao O --epoch E --retrato <arquivo> --migracoes <pasta da versão instalada> --ultimo-boot … --ultimo-boot-em …`**.
7. Tudo `ok` ⇒ grava `liberando` ⇒ `fence --liberar --operacao O --epoch E` ⇒ segundo plano com manutenção ligada ⇒ observação (2 min) ⇒ manutenção off ⇒ `liberado` + `Cancelada` NUMA escrita (religar/volta, ver §1.3).
8. Qualquer critério `falhou` ou `nao_verificavel` ⇒ `Bloquear` (INTERVENCAO_NECESSARIA): o fence continua, o servidor continua sob fence (503), a loja fica fora do ar mas íntegra; sai só por pessoa (P2-L).

### 7.4 Critérios por modo (`verificar-bancos --modo`)
| Critério | `ida` (hoje) | `volta` (com banco) | `religar` (religar e volta sem banco) |
|---|---|---|---|
| L1 fence nosso | sim | sim | sim |
| L2 sem boot sem fence (posição) | sim | sim | sim |
| L3 sem restauração pela metade / banco ao lado | sim | sim, e concluída desta operação | sim |
| L4 esquema = pacote | pacote NOVO | pacote ANTERIOR | pacote INSTALADO, **igualdade estrita** (nem a mais, nem a menos): migração a mais aplicada ⇒ `falhou` (defesa contra journal mentiroso) |
| L5 quietude (contadores) | base→pre e pos→agora | pos-volta→agora | `retrato-religar`→agora (janela só do boot sob fence); estatísticas zeradas depois do retrato ⇒ cai nos horários; sem prova ⇒ `nao_verificavel` |
| L6 em andamento | vs base | vs pos-volta | vs `retrato-religar` |
| L7 fiscal | vs base/pos | vs pos-volta | vs `retrato-religar` |
| L8 identidade/chaves | vs base | vs pos-volta | vs `retrato-religar` (chave acrescentada ok; mudada/removida falha) |
| L9 unidades | sim | sim | sim (instaladas) |
| L10 volta (manifesto/fence do backup) | n/a | sim | **não avaliado** (sem backup) |
`naoAvaliados` é sempre listado no resultado; um critério não avaliado por DESENHO do modo é diferente de `nao_verificavel` (que continua não liberando). O modo é escolhido pelo Setup pela DECISÃO do N1, nunca por flag da loja; `observar` não afrouxa nada neste modo (religar só reabre o que já estava).

### 7.5 Por que isto não afrouxa a proteção
- O que a verificação protege no religar é o servidor SUBIR sem escrever e o esquema não estar pela metade; ambos são provados (L2, L4 estrito, L5/L6/L7 na janela do boot). A janela anterior (queda → religar) tem o servidor parado, fence ligado e zero sessões `servelocal%`.
- **Risco residual aceito, a confirmar pelo usuário:** um escritor FORA do servidor (processo com a credencial do banco) que escreva entre a queda e o `retrato-religar` não é detectado neste modo (o fence não é barreira de banco; mesmo limite do inventário). Nenhum dado é descartado por isso (não há restauração), mas poderia haver escrita parcial desse estranho. Mitigação: o religar de dados nunca ocorre com o servidor em execução (item 2) e o evento fica no log.

### 7.6 Mudanças necessárias (A1.2, ajudante Node) e testes
- `retrato-quieto --sem-backup --nome` (destino em `atualizacao-fence\<op>\`), `verificar-bancos --modo religar|ida|volta` (`--volta` continua como apelido de `--modo volta`), `--retrato <arquivo>`, `--migracoes` obrigatório no modo religar, `L4` estrito, `naoAvaliados` por modo; capacidade nova `verificar-religar` em `CAPACIDADES_DO_AJUDANTE` (o Setup só usa o modo se a capacidade existir no ajudante do pacote, senão `Bloquear`).
- Testes (PostgreSQL real, banco com nome da frente): religar ok com servidor quieto; falha com migração a mais aplicada; falha com escrita depois do retrato; `nao_verificavel` sem retrato, de outra operação ou sem `operacaoId`; estatísticas zeradas depois do retrato (reinício do PG) cai nos horários; `retrato-quieto --sem-backup` recusa com sessão `servelocal%` e não escreve na pasta do backup; modo `ida` e `volta` inalterados (regressão); `--forcar` continua ausente.
- Testes do M1.c (motor): para Religar e Reverter{com_banco:false}, falha injetada entre cada passo de 7.3 (1–8), queda depois do retrato-religar e antes do iniciar (o retrato antigo vale ou é refeito? **regra:** refazer sempre, com o servidor parado, antes de cada `iniciar`), e queda depois de `liberando` (já coberta pelo N1).

**Aval do usuário (16/11/2026):** "Pode continuar, autorizado" — implementação do A1.2 autorizada, com o risco residual do §7.5 (escritor estranho entre a queda e o retrato-religar) ACEITO.
