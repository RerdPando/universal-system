# Plano R2/R3 — o fence entra no fluxo de atualização (v1, para revisão independente)

Estado: **rascunho para revisão**. Nenhum código muda nesta etapa. Escrito em 15/11/2026.
Origem: `plano-confiabilidade-atualizacoes-foodsystem-revisado.md` (R2 backup quiescente, R3 boot isolado + commit de ativação) e as peças R1 já commitadas.
Prioridade que governa tudo: **a atualização nunca sacrifica vendas, pagamentos, pedidos ou documentos fiscais para recuperar a disponibilidade.** Na dúvida: loja parada e pessoa decidindo, nunca banco "provavelmente bom".

Convenções: **[EXISTE]** já está no código (com arquivo); **[CONSTRUIR]** ainda não; **[HIPÓTESE]** depende de teste (na VM ou em teste automático) e não pode ser tratada como fato.

---

## 1. O que já existe, o que falta, o que é hipótese

### 1.1 Existe (não será reescrito nem duplicado)
| Peça | Onde | Observação |
|---|---|---|
| Passos da atualização `vcredist, preparar, espera, parar, backup, troca, permissoes, migracoes, inicio, liberar, atalhos, apps, limpeza` | `apps/instalador/src-tauri/src/motor/servidor.rs` (lista ~l.225–246) | Motor único: serve o Setup e o atualizador (`contexto.do_atualizador()`). |
| `recuperacao()` → `religar` (antes da troca) / `voltar` (da troca até `liberar`) / `banco_mudou` (começou `migracoes`) | `apps/instalador/nucleo/src/servidor.rs:111-137` | Decisão só pelo **estado dos passos**; não olha o banco. |
| Modo manutenção (`manutencao.json`, 409 em venda nova, falha aberta, teto 2 h), renovado a cada `RENOVAR_A_MANUTENCAO`; `espera` espera 2 leituras zeradas de atividade | `motor/servidor.rs:1128-1350` | É o "trinco leve"; **continua**, é o 2º trinco. |
| Troca de unidades idempotente pelo disco (`proximo_da_troca/proximo_da_volta`) | `nucleo/src/servidor.rs:256-301` | `servidor\apps\restaurant\server\{.env, manutencao.json, …}` ficam **fora** das unidades (l.213). O arquivo do fence mora na mesma pasta ⇒ **sobrevive à troca** (confirmado pela lista `UNIDADES_DE_CODIGO`). |
| `ajudante` é uma unidade trocada | `UNIDADES_DE_CODIGO` | ⇒ o verbo `fence` só existe no ajudante **depois** de ele ser N-prep. |
| Servidor: fence lido (barreira 503 `ATUALIZACAO_EM_CURSO`, `/saude` e `/descoberta` passam), segundo plano parado/idempotente, capacidade `fence` no `/saude`, `exigirSemManutencao` respeita o fence | `modulos/manutencao/fence.ts`, `segundo-plano*.ts`, `aplicacao.ts` | Commits R1.3. |
| `MIGRACAO_NO_BOOT=desligada` | `servidor/modo-boot.ts` | Só variável de ambiente. |
| Ajudante: verbo `fence --ligar/--liberar`, `restauracao-estado [--exigir-limpo]`, `restaurar --exigir-sem-perda`, journal da restauração com `decidirTroca`, bloqueio do verbo `iniciar` com restauração pela metade | `ajudante.mjs` | Commits R1.5/R1.6/`75071776`. **Ninguém chama `fence` ainda.** |
| Volta automática já passa `--exigir-sem-perda` | `motor/servidor.rs:1583` | |
| Rollout: pausa automática (loja travada conta como ruim), amostra mínima para avançar | `control-plane/src/frota/` | R1.7. |

### 1.2 Construir (por ordem de entrega — ver §10)
1. Servidor (N-prep+): `/saude.fence` com **`pronto`** (= fence ativo ∧ requisições em voo = 0 ∧ segundo plano parado) e `epoch/operacaoId`; **boot sob fence nunca migra**.
2. Ajudante: verbo/saída de **capacidades** (o Setup precisa saber se o ajudante *instalado* tem `fence` antes de chamar); verbo de **verificação conjunta dos bancos** (`verificar-bancos`: nível de migração de core e fiscal, contagens × manifesto, journal limpo).
3. `nucleo` (Rust puro, testável): `decidir_reconciliacao`, `pode_liberar_fence`, tipos de erro `PERDA_DE_DADOS` / `RESTAURACAO_PENDENTE` / `INTERVENCAO_NECESSARIA`.
4. Motor: ligar o fence após `espera`, esperar `pronto`, só então `parar`/`backup`; liberar só pelos critérios de §6; reconciliar no início de qualquer retomada; tudo atrás de flag (§9).
5. Estado/UX: mapear os códigos novos para o `estado.json` (campos **aditivos**) e para as telas do Setup/painel.

### 1.3 Hipóteses (viram teste antes de virar decisão)
| # | Hipótese | Como provar |
|---|---|---|
| H1 | O arquivo do fence só é gravável por SISTEMA/Admins (herda a ACL da raiz). | VM: `icacls` + tentativa de escrita por usuário comum. |
| H2 | `parar --manual` (serviço sem início automático) impede que o SCM suba o servidor após queda de energia/reinício no meio da troca ou da restauração. | VM R0.4: cortar energia em cada passo e olhar o que sobe sozinho (servidor, PostgreSQL, atualizador). |
| H3 | Boot sob fence não escreve nenhuma linha de negócio (seed, ajustes, filas de saída). | Teste automático: `pg_stat_user_tables` (n_tup_ins/upd/del) antes × depois do boot sob fence. |
| H4 | O runner aplica cada migração em transação; queda no meio de uma migração não deixa meia-migração. | Teste com PG real: `pg_terminate_backend` no meio; e revisar migrações com `CREATE INDEX CONCURRENTLY`/fora de transação. |
| H5 | `aoMudarFence` espera o ciclo de segundo plano em curso terminar (não corta no meio). | Teste automático com tarefa lenta. |
| H6 | O `Retry-After`/503 do fence é entendido pelos clientes (PDV offline-first, garçom, totem, delivery) sem perda: os terminais retêm a operação e reenviam. | Roteiro por app contra servidor sob fence; Delivery: repetição do `commandId`, **expiração da chave de idempotência**, queda de comunicação entre o 502 e o reenvio. |
| H7 | Webhooks das adquirentes reenviam durante a janela do fence (503). | Não verificável sem os provedores; mitigar por **janela curta** + conferir no pós-liberação os pagamentos pendentes por consulta ativa. |
| H8 | O Setup consegue distinguir "ajudante velho sem o verbo `fence`" de "ajudante novo com falha" sem ambiguidade. | Teste do motor com ajudante simulado nos dois estados. |
| H9 | Reiniciar o próprio atualizador/Setup no meio de cada transição retoma sem ligar/liberar o fence duas vezes. | Matriz §7 em teste com falha injetada (já existe `falha_de_teste` no `ConfigServidor`). |

---

## 2. Princípios de desenho
1. **Falha fechada.** Fence sem prazo; só uma regra explícita o tira. Dado ilegível/ambíguo ⇒ mantém e pede pessoa.
2. **Dois trincos.** Fence (duro, sem prazo) + manutenção (leve, com teto). Ordem de saída: **fence primeiro, manutenção depois** (as vendas só voltam quando os dois saem).
3. **Um dono por decisão.** Quem decide continuar/reverter/bloquear é uma função **pura** em `nucleo` (testável sem Windows/PG); o motor só executa. Nada de decisão espalhada em `if` do motor.
4. **Reuso, não reescrita.** Os passos e a troca por unidade não mudam. O fence é uma camada que envolve os passos existentes; nova ordem só inclui 3 pontos: ligar+quiescer, verificar, liberar.
5. **N-prep antes de N.** Só *respeitar* sai primeiro; *gravar* só depois que a frota tem a capacidade. Campos novos são aditivos (`#[serde(default)]`, `formato` continua 1).
6. **Humano com `--forcar`, nunca o motor.** Teste estático: nenhuma ocorrência de `--forcar` no código Rust do motor/atualizador.

---

## 3. Pré-verificação (item 1 do pedido)
Antes de qualquer alteração e **sem mudar nada**, o motor monta um **laudo de prontidão** e o grava no journal (`resumo.fence.prontidao`), repetido a cada retomada:

| Verificação | Fonte | Falhou ⇒ |
|---|---|---|
| Servidor instalado tem capacidade `fence` | `/saude.capacidades` (já lido em `espera`, l.1304) | Modo `legado` (§8): segue o fluxo de hoje, **registrado**. Nunca "finge" fence. |
| Ajudante instalado tem o verbo `fence` | capacidade do ajudante (**construir**) | idem. |
| Ajudante **da versão nova** (que fará a volta) conhece `restauracao-estado` e `--exigir-sem-perda` | manifesto do pacote (versão mínima) | Bloqueia atualização automática; pessoa decide. |
| Compatibilidade de binários: atualizador/Setup/servelocal da matriz N/N-1 | `matriz-n-n1.md` + versão no pacote | Recusa a operação (nada mudou). |
| Banco: core e fiscal conectados, nível de migração conhecido, sem restauração pendente, sem `atualizacao-fence.json` de outra operação | `restauracao-estado --exigir-limpo`, `/saude`, leitura do arquivo | Bloqueia; mensagem de §9. |
| Disco (R1.2) | `disco.rs` | Adia (já existe). |
| Backup: espaço e `pg_dump` disponível | já em `preparar` | já existe. |

---

## 4. Ativação segura do fence (item 2)

Posição na sequência: **depois de `espera` e antes de `parar`.** Motivo: `espera` precisa de `/atividade` (API) e esse endpoint é barrado pelo fence; e quem tem venda em curso precisa terminá-la com o trinco leve.

```
vcredist → preparar → espera(manutenção ON, atividade 0×2)
        → FENCE_LIGAR (novo)  →  FENCE_QUIESCER (novo)
        → parar → backup → troca → permissoes → migracoes → inicio → FENCE_VERIFICAR (novo)
        → liberar(fence OFF, depois manutenção OFF) → atalhos → apps → limpeza
```
- **FENCE_LIGAR:** `ajudante fence --ligar --operacao <id do journal> --fase ESPERA`. O `operacaoId` é o do journal do Setup (um id só; hoje o atualizador e o Setup têm journals sem id comum — o id do **motor** é a fonte, e vai também para o journal da restauração). Grava no journal do Setup `resumo.fence = {operacaoId, epoch, estado: "ligado"}` **antes** de chamar o verbo (intenção) e confirma **depois** (efeito). Reconciliação cobre a queda entre os dois (§5).
- **FENCE_QUIESCER:** poll de `/saude` até `fence.pronto == true` **e** `fence.operacaoId/epoch` iguais aos do journal (impede confundir com fence de outra operação). Prazo de quiescência com teto (ex.: 5 min); estourou ⇒ **desfaz o fence ligado por esta operação** (`--liberar` seguro: não há restauração pendente) e adia (`ADIADA`, nada mudou). Esse é o único caso de liberação automática antes de `parar`.
- **Novos escritores bloqueados:** (a) barreira HTTP do fence [EXISTE]; (b) segundo plano parado [EXISTE; H5]; (c) **processos fora do servidor**: o atualizador e o Setup não escrevem no banco de negócio; o ajudante só escreve por verbos explícitos; terminais offline acumulam local e reenviam depois (H6); o PostgreSQL continua aceitando conexões do servidor — por isso o servidor é parado em `parar` antes do `pg_dump`. (d) **Fence no próprio banco** (`CONNECTION LIMIT 0` / revogar `CONNECT` do papel do servidor) **fica fora do R2/R3**: só entra se o ensaio da VM mostrar escritor que contorna a barreira HTTP.
- Backup **quiescente**: o `pg_dump` (passo `backup`) só roda com servidor parado *e* fence ligado/pronto; o manifesto passa a registrar `operacaoId/epoch` do fence sob o qual foi feito (campo aditivo).

---

## 5. Instalação, retomada e reconciliação (itens 4 e 5)

### 5.1 Reconciliação no início de **toda** execução (primeira, "tentar de novo", religar, voltar, reinício do atualizador)
Função pura `decidir_reconciliacao(entradas) -> Decisao`:

Entradas (todas lidas, nenhuma suposta): estado dos passos do journal do Setup; `resumo.fence`; arquivo `atualizacao-fence.json` (ausente | legível{operacaoId,epoch,fase} | ilegível); `restauracao-estado` (LIMPO | TROCANDO | DIVERGENTE | INCOERENTE | ILEGIVEL | CONCLUIDA); `/saude` (sem resposta | versão, bancos, fence); existência do backup `backupAtualizacao` com `backup.json`.

Saída: `CONTINUAR(passo)` | `REVERTER(volta)` | `RELIGAR` | `BLOQUEAR(motivo, codigo)`.

Regras (ordem importa; a primeira que casa vale):
1. Journal do Setup **ilegível** ou restauração **ILEGIVEL/INCOERENTE/DIVERGENTE** ⇒ `BLOQUEAR` (`INTERVENCAO_NECESSARIA`), fence **mantido**; nada é tocado.
2. Restauração **TROCANDO** (queda entre as duas trocas) ⇒ `CONTINUAR` a mesma restauração (o ajudante já sabe retomar por `decidirTroca`), com o mesmo backup; ao concluir, volta à regra 3.
3. Fence presente com `operacaoId` ≠ do journal ⇒ `BLOQUEAR` (`INTERVENCAO_NECESSARIA`): fence órfão de outra operação **não** é liberado por automação.
4. Passo `parar` começou, `liberar` não terminou, capacidade existia, e **fence ausente** ⇒ algo o removeu: **re-ligar antes de qualquer outra ação** (falha fechada) e então aplicar a regra 5.
5. Pelos passos: antes de `troca` ⇒ `RELIGAR` (nada mudou nos programas); `troca` até `liberar` sem `migracoes` começada ⇒ `REVERTER` sem banco; com `migracoes` começada ⇒ `REVERTER` com banco **via `--exigir-sem-perda`**; `inicio` concluído e critérios de §6 ok ⇒ `CONTINUAR(liberar)`.
6. `REVERTER` que o gate recusar (`PERDA_DE_DADOS`) ⇒ `BLOQUEAR` com fence mantido, backup e bancos intocados; mensagem de §9.

Esta função **estende** `recuperacao()` (campos aditivos), não a substitui.

### 5.2 Queda de energia em cada transição (matriz a ser provada na VM — §11)
| Transição | Se cair durante/logo depois | Estado esperado ao religar |
|---|---|---|
| T1 manutenção ON | nada gravado de relevante | volta a `espera` |
| T2 espera atividade | manutenção expira sozinha (2 h) ou já está | sem fence, sem mudança ⇒ recomeça |
| T3 `fence --ligar` | (a) antes do rename: sem arquivo; (b) depois: arquivo pronto, journal só tem a intenção | regra 4/3: re-liga ou reconhece pelo `operacaoId` |
| T4 quiescer | fence ligado, servidor possivelmente vivo | continua esperando `pronto` ou desfaz (prazo) |
| T5 parar | serviço em manual (H2) | nada sobe sozinho |
| T6 backup | dump parcial sem `backup.json` | refaz o backup (nome fixo no journal) |
| T7 troca | metade das unidades | `proximo_da_troca` retoma (já testado) |
| T8 migrações | uma migração em transação (H4) | `atualizar` reaplica as pendentes; `banco_mudou=true` |
| T9 inicio | servidor sobe **sob fence** (não migra, não escreve) | `/saude` ok, sem vendas |
| T10 verificar | só leitura | repete |
| T11 liberar | (a) fence saiu, manutenção ainda ON; (b) ambos saíram, journal sem `liberar` | (a) segue seguro (manutenção bloqueia vendas) (b) reconcilia: critérios ok ⇒ conclui `liberar` |
| V3 restauração (2 trocas) | TROCANDO / DIVERGENTE | regras 1–2; `iniciar` bloqueado (já) |
| V4 religar | servidor velho sobe sob fence | verificar → liberar |

---

## 6. Liberação (item 6): `/saude` ok **não basta**
`pode_liberar_fence` exige **todos**, avaliados pelo motor, nenhum "suposto":
1. `/saude` responde **com a versão esperada** (nova, ou a anterior após volta), core **e** fiscal conectados.
2. `restauracao-estado --exigir-limpo` sai 0 (sem restauração pela metade, journal legível).
3. **`verificar-bancos` [CONSTRUIR]**: nível de migração de core e fiscal == o do pacote (ou == o do backup após volta); contagens de negócio (vendas, pagamentos, caixa, TEF, eventos fiscais) **iguais às do manifesto do backup** — o fence garantiu que ninguém gravou desde o backup, então para uma atualização boa a igualdade é a prova mais forte que temos; se divergir ⇒ `PERDA_DE_DADOS`/bloqueio, não libera.
4. `fence.operacaoId/epoch` == os do journal (é o *nosso* fence).
5. **Smoke operacional somente-leitura**: ler uma lista de verificação fixa (ex.: contagem de uma tabela de cada módulo, `/saude` com `pronto=false` esperado, abertura de caixa listável) **sem criar dado**. Venda de teste **não** (grava).
6. Passo `inicio` concluído e journal consistente.
Só então: `fence --liberar` (sem `--forcar`), em seguida `manutencao --desligar`. Falha em qualquer item ⇒ fica fenced e cai em §5.1/`REVERTER` ou `BLOQUEAR` conforme o caso.

Pós-liberação (não reverte): `atalhos, apps, limpeza`; consulta ativa de pagamentos pendentes/adquirentes (H7).

---

## 7. Falha segura (item 7)
- Journal (Setup, restauração) ilegível, fence ilegível, `restauracao-estado` indeterminado, backup sem manifesto, contagens não conseguem ser lidas ⇒ **mantém bloqueio**, `INTERVENCAO_NECESSARIA`, nenhum banco renomeado/apagado.
- O motor **não tem caminho** que chame `fence --liberar --forcar`. Teste estático (grep em `apps/instalador` e `apps/atualizador`) falha o build se `--forcar` aparecer no Rust.
- `--forcar` continua sendo ato humano pela linha de comando do ajudante, com `--motivo` ≥ 10 caracteres, registrado no log. O suporte recebe do painel/Setup o **comando exato e o que ele significa**, nunca um botão "ignorar".
- Reiniciar o Setup/atualizador nunca zera esse estado: é lido do disco (journal + fence + journal de restauração).

---

## 8. Compatibilidade com instalações antigas (item 8)
| Servidor instalado | Ajudante instalado | Comportamento da atualização |
|---|---|---|
| sem `fence` | sem verbo | **Modo legado**: fluxo de hoje (manutenção + espera), registrado `fence: "indisponivel"`; a atualização *entrega* o N-prep, e o fence só vale a partir da **seguinte**. |
| com `fence` | sem verbo (não ocorre: andam juntos no mesmo pacote) | tratar como legado e **alertar** (H8). |
| com `fence` | com verbo | Fluxo completo conforme a flag (§9). |
| qualquer | — , voltar para versão **sem** fence | Após `restaurar`, o servidor antigo ignora o arquivo; o motor **verifica pelos critérios de §6 usando o ajudante**, depois remove o arquivo (a liberação é do motor, não do servidor). |
Atualizador/Setup antigos: o journal continua `formato 1`; campos novos aditivos; `estado.json` ganha códigos novos **sem** mudar o contrato fechado do heartbeat (o alarme no painel fica para depois — já registrado).
Modo `exigir` com servidor sem capacidade: recusa **antes de mudar qualquer coisa** (`ADIADA`), nunca tenta "fence de mentira".

---

## 9. Experiência do usuário (item 9) e ativação gradual (item 10)

### Mensagens (texto para a pessoa; sem caminho, nome de banco, senha ou id interno — só o código curto e o que fazer)
| Código | Para a loja | Para o suporte (log/diagnóstico) |
|---|---|---|
| `ATUALIZACAO_EM_CURSO` (503 das telas) | "O sistema está sendo atualizado. As vendas voltam em instantes." | operação, fase, desde quando |
| `ADIADA` | "A atualização ficou para depois. Nada foi alterado." | por quê (venda em andamento, disco, prazo) |
| `RESTAURACAO_PENDENTE` | "Uma recuperação ficou pela metade. O sistema ficou parado para proteger os dados. Chame o suporte." | fase do journal, bancos, passo seguro de retomada |
| `PERDA_DE_DADOS` | "Voltar a versão anterior apagaria vendas feitas desde o backup. O sistema ficou parado e **nada foi apagado**." | contagens backup × agora; os dois bancos preservados |
| `INTERVENCAO_NECESSARIA` | "Não foi possível garantir que os dados estão íntegros. Chame o suporte." | motivo estruturado + comando de apoio |
| recuperação concluída | "Voltamos para a versão anterior com seus dados. A atualização será tentada de novo depois." | bancos guardados como `__antes_<carimbo>` |

### Flag e rollout
- Estados: `desligado` (padrão; nada de fence, fluxo de hoje) → `observar` (liga e quiesce se houver capacidade; **falha do fence não bloqueia**, mas vira log/aviso e telemetria) → `exigir` (sem fence não atualiza).
- Onde mora a flag: **campo local** (`instalacao.json`/`atualizador.json`, aditivo) — o contrato fechado do CP **não** muda. Início: só lojas-piloto, por edição do suporte; depois o padrão do pacote muda por release, acompanhando os rollouts/ondas e a **pausa automática do CP** (R1.7) como freio.
- Cada passagem de estado exige: suíte verde, matriz §5.2 ensaiada na VM, e N lojas na onda anterior sem loja travada.
- Reversão: voltar a flag para `desligado` ou **pausar o rollout** restaura o fluxo atual sem desinstalar nada (as peças R1 são passivas).

---

## 10. Entrega em etapas isoladas (cada uma commitada à parte, com saída e reversão)
| Etapa | Escopo | Critério de aceite (comandos reais) | Reversão |
|---|---|---|---|
| **P0** | Revisão independente deste plano + ajustes | parecer sem bloqueador aberto | — |
| **V0** | VM Windows + PostgreSQL pronta; R0.4 do mecanismo **atual** | relatório com o comportamento observado em cada queda (§5.2), H1/H2 respondidas | só observação |
| **S1** | Servidor N-prep+: `fence.pronto` + `emVoo`, boot sob fence não migra, testes H3/H5 | `vitest` dos módulos + teste com PG real; capacidade nova **`fence-pronto`** | passiva; sem Setup gravando |
| **A1** | Ajudante: capacidades, `verificar-bancos`, teste estático do `--forcar` | `node --test ajudante.test.mjs` completo (inclui os 85 de hoje) | verbos novos não chamados |
| **N1** | `nucleo` puro: `decidir_reconciliacao`, `pode_liberar_fence` com tabelas de verdade (cobrindo §5.1 e §6 linha a linha) | `cargo test -p foodsystem-instalador-nucleo` | módulo sem chamador |
| **M1** | Motor: ligar/quiescer/verificar/liberar atrás de flag `desligado` por padrão | testes do motor com falha injetada em cada transição (§5.2) | flag `desligado` |
| **U1** | Estado/UX: códigos novos no `estado.json` e telas | testes do atualizador (`tests/agente.rs`) + roteiro das mensagens | aditivo |
| **V1** | Homologação ponta a ponta na VM (flag `exigir`): atualização boa, queda em cada transição, volta com e sem venda no meio, backup inválido, journal ilegível, reinício repetido | matriz §5.2 inteira com evidência | — |
| **R1** | Piloto (`observar`) → onda → `exigir` | rollout com pausa automática; nenhuma loja travada | pausa do rollout / flag |
**Só habilita em produção após V1.** Cada etapa atualiza o `checkpoint.md`.

Modelos/agentes (política do projeto): S1/A1/N1/M1/U1 em Sonnet médio (`backend-sonnet`, `infra-sonnet`, `test-deep-sonnet`); **M1 e §5.1/§6 pedem revisão `critical-review-opus`** (decisão de integridade de dados); V0/V1 dependem do usuário (VM). Troca da sessão principal: não prevista.

---

## 11. Cenários da VM (R0.4 e V1) — a preparar em paralelo
Imagem: Windows 11/Server + PostgreSQL 18 + Setup de teste; instantâneo "limpo" para voltar entre cenários; corte por "power off" do hipervisor (não desligamento limpo). Pontos de corte: **cada linha de §5.2**, mais: (a) entre a 1ª e a 2ª troca de banco; (b) durante o `pg_dump`; (c) durante uma migração; (d) após `fence --ligar` e antes do journal registrar; (e) durante a liberação. Em cada um: o que sobe sozinho (H2), estado do journal/fence/PG, o que o Setup decide ao reabrir, e **contagens de negócio antes × depois**. Mais: H1 (ACL), backup inválido (manifesto removido/ corrompido), reinício repetido (3×), journal×PG divergentes.

---

## 12. Trabalho paralelo (fora do Setup, mas necessário): Delivery e adquirentes
Antes de `exigir`, testar contra um servidor sob fence: (1) repetição do `commandId` do entregador após 502; (2) **expiração/TTL da chave de idempotência** (se vencer antes do fim do fence, o reenvio vira operação nova?); (3) recuperação após queda de comunicação entre o 502 e o reenvio; (4) pagamentos de adquirente em voo (H7). Resultado vira requisito de duração máxima do fence ou de mudança na plataforma (que tem conjunto de erros fechado ⇒ plano próprio).

---

## 13. O que este plano NÃO faz
Não reescreve o atualizador nem o Setup; não troca a ordem dos passos existentes (insere 3); não muda o contrato do heartbeat/CP; não implementa fence no banco; não habilita nada por padrão; não trata R4–R6 (checksums, quarentena, terminais, nuvem).

## 14. Pontos em que peço decisão ao revisor
1. Boot sob fence **nunca migra** (derivado do arquivo, sem plumbing de env) vs. também passar `MIGRACAO_NO_BOOT` pelo Setup. Recomendo o primeiro; `MIGRACAO_NO_BOOT` fica como override humano.
2. Igualdade **exata** de contagens como critério de liberação em atualização boa (§6.3) é forte demais? Migrações que tocam dados de negócio precisariam declarar a contagem esperada.
3. Fence liberado **antes** da manutenção (dois trincos em ordem) — alguma janela em que as vendas voltam sem a conferência final?
4. Teto de quiescência (5 min) e se cabe adiar sem avisar a loja.
5. Smoke somente-leitura: que lista mínima é suficiente sem criar dado?
