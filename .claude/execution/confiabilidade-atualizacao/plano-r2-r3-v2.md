# Plano R2/R3 — v2 (substitui a v1; incorpora o parecer Opus e as decisões do usuário)

Estado: **rascunho para aprovação**. Sem código nesta etapa. 15/11/2026.
Base: `plano-r2-r3.md` (v1, superada nos pontos abaixo), `parecer-opus-r2-r3.md`, decisões do usuário (15/11).
Prioridade que governa tudo: **uma atualização nunca sacrifica vendas, pagamentos, pedidos ou documentos fiscais para recuperar a disponibilidade.** Na dúvida: loja parada e pessoa decidindo.
Convenções: **[EXISTE]** (com arquivo), **[CONSTRUIR]**, **[HIPÓTESE]** (vira teste). Siglas: MOTOR=`apps/instalador/src-tauri/src/motor/servidor.rs`, NUC=`apps/instalador/nucleo/src/servidor.rs`, AJ=`infra/instalador/servidor/ajudante/ajudante.mjs`, S=`apps/restaurant/server/src/`, ATU=`apps/atualizador/src/nucleo.rs`.

## 0. O que mudou em relação à v1 (rastreio do parecer)
| Parecer | Decisão na v2 | Seção |
|---|---|---|
| P0-1 liberação sem intenção | estado `liberando` gravado antes; ponto sem volta automática | §3, §5 |
| P1-1 id instável | `resumo.fence.operacaoId` fixo, propagado a fence, backup, restauração | §3 |
| P1-2 fence órfão antes do `parar` | desfazer automático + reconciliar antes de `Journal::novo` | §5 regra 6 |
| P1-3 flag | retrato persistido no journal; flag só vale na criação da operação | §4 |
| P1-4 escritores fora da API / `pronto` | **sem `pronto` por `emVoo`**; fence ligado logo antes do `parar`; sinal de aborto; evidência no banco | §6 |
| P1-5 TEF em voo | atividade ampliada e **relida sob fence** | §6 |
| P1-6 sementes da subida | movidas para a CLI, sob fence | §7 |
| P1-7 progresso da volta | `resumo.volta` + gate só-leitura antes do `destrocar` | §8 |
| P1-8 compatibilidade | matriz refeita (condutor, alvo da volta, cópia de manutenção) | §9 |
| P1-9 contagens / decisão do usuário | contagens só diagnóstico; critérios L1–L10 | §10 |
| P1-10 dono do fence | verbo confere operação e epoch | §6, §11 |
| P2-1 journal ilegível | leitor de 3 estados | §5 regra 0 |
Aceitos como itens de M1/U1 com teste: demais P2/P3 (§12).

## 1. O que existe (corrigido) / construir / hipóteses
**Existe e será reaproveitado:** passos do motor (MOTOR l.240–264: `vcredist, preparar, espera, parar, backup, troca, permissoes, configuracao, banco, migracoes, ativacao, servico, firewall, inicio, liberar, atalhos, atualizador, apps, limpeza`, conforme o modo); `recuperacao()` (NUC:111); troca por unidade idempotente (NUC:256–301); manutenção (503 `MANUTENCAO`, só **segura venda nova**); `atividade` do ajudante (**psql direto, funciona sob fence**, AJ:1052); verbo `fence`, `restauracao-estado`, `restaurar --exigir-sem-perda`, bloqueio do `iniciar` com restauração pendente; barreira/`/saude`/capacidade `fence`/segundo plano parável no servidor; rollout com pausa automática (R1.7). **O motor sempre roda o ajudante do pacote** (cache), não o `<raiz>\ajudante` instalado.
**Construir:** ver §13 (S1/A1/N1/C1/M1/U1).
**Hipóteses** (cada uma vira teste, VM ou automático): H1 ACL do arquivo do fence; H2 o que sobe sozinho após queda (SCM: o passo `servico` recria o serviço como Automatic; o PostgreSQL nunca é manual — "nada sobe sozinho" só vale entre `parar` e `servico`); H3 boot sob fence não escreve linha de negócio (delta `n_tup_*`); H4 migração em transação (parcialmente respondida: cada `.sql` em transação com o registro, PB:138–193; falta teste estático contra `CONCURRENTLY`/`COMMIT`); H5 parada do segundo plano espera o ciclo em curso; H6 terminais/Delivery reenviam após 503 (incl. TTL da chave de idempotência); H7 webhooks de adquirente reenviam; H9 retomada em cada transição não liga/solta o fence duas vezes; **H10** qual Setup executa `religar`/`voltar` (a cópia de manutenção) e se é N-prep; **H11** o registro `HKLM\Software\FoodSystem\Servidor<sufixo>` não é apagado/regravado pelo Setup (lugar da flag por loja).

## 2. Princípios
Falha fechada · dois trincos (fence duro, manutenção leve) · **uma só função pura de decisão no `nucleo`**, usada por motor **e** atualizador · reaproveitar, não reescrever (inserem-se 3 pontos: ligar, verificar, liberar) · capacidade distribuída antes de ser usada · **nenhum caminho automático chama `--forcar`** (teste estático em `apps/instalador` e `apps/atualizador`) · a **decisão vem do estado persistido da operação e do disco, nunca da configuração atual**.

## 3. Estado persistido da operação (`resumo.fence` e `resumo.volta`)
Gravado no journal do Setup **na criação da operação** (antes de qualquer passo), campos aditivos, `formato` 1:
```
resumo.fence = {
  modo: "desligado"|"observar"|"exigir",     // congelado aqui; mudar a flag depois NÃO muda isto
  operacaoId: "fx-<uuid>",                    // fixo por toda a operação; nunca regenerado em retomadas
  capacidades: { instalado:[…], novo:[…] },   // lidas na pré-verificação
  condutor: { origem:"INTERFACE"|"ATUALIZADOR", versao:"x.y.z", reconcilia:true|false },
  epoch: n,                                   // devolvido pelo ajudante
  estado: "nenhum"|"ligando"|"ligado"|"liberando"|"liberado"|"desfazendo"|"desfeito"|"bloqueado",
  retrato: "<caminho do retrato-quieto.json no backup>"
}
resumo.volta = { iniciada, unidades:[…], restauracaoOperacaoId, concluida }
```
- **Gravação à frente (write-ahead) com fsync**: a mudança de estado é gravada **antes** do ato ("ligando" antes de `fence --ligar`; "liberando" antes de `fence --liberar`; `volta.iniciada` antes do `destrocar`), e confirmada **depois**. A reconciliação (§5) trata cada par (estado, disco).
- `operacaoId` é passado a `fence`, `backup` (manifesto grava `fence{operacaoId,epoch}`) e `restaurar` (novo `--operacao`, no lugar do `rest-…` gerado hoje, AJ:1727).
- **Ponto sem volta automática: `liberando`.** A partir dele, reverter é decisão de pessoa.
- Os passos `FENCE_LIGAR`, `FENCE_VERIFICAR`, `FENCE_LIBERAR` ficam **sempre** na lista do journal (`Pulado` quando `desligado`/indisponível), para não quebrar `decidir_retomada` (que exige a mesma lista, NUC:178).

## 4. Flag `desligado | observar | exigir` — semântica obrigatória
1. **Onde é lida:** só ao criar o journal de uma operação nova (`Journal::novo`). Fonte: padrão do pacote **+ override por loja no registro** (H11) escrito só pelo suporte; **não** em `instalacao.json` (vem do pacote assinado) nem em `atualizador.json` (regravado pelo Setup). O CP não muda (contrato fechado).
2. **Depois de criado o journal:** retomar, religar e voltar usam **só** `resumo.fence` + disco. Mudar a flag para `desligado` com operação em curso **não** desativa nada. Com arquivo de fence presente, valem as regras do fence **qualquer** que seja o modo.
3. **`observar`:** liga o fence e mede, mas falha em critério **novo** (L1–L10 marcados como "novo") vira log/telemetria e não bloqueia — **somente antes de `parar`**. **Nunca** afrouxa: gates R1.5/R1.6, presença do arquivo, restauração limpa, `--forcar`.
4. **`exigir`:** sem capacidade/condutor/cópia de manutenção compatíveis, recusa **antes de mudar qualquer coisa** (`ADIADA`).
5. **Efetivo =** `min(flag, o que o retrato de capacidades permite)`; o rebaixamento fica gravado em `resumo.fence.modo` e no log.

## 5. Reconciliação (função única `decidir_reconciliacao`, no `nucleo`)
Entradas **todas lidas do disco/serviços**: journal do Setup (**leitor de 3 estados**: ausente | confiável | ilegível/dono estranho — hoje ilegível vira ausente, `journal_confiavel`), `resumo.fence`/`resumo.volta`, arquivo do fence (ausente | legível | ilegível), `restauracao-estado` (LIMPO | TROCANDO | DIVERGENTE | INCOERENTE | ILEGIVEL | CONCLUIDA + pasta + id), `/saude`, backup (`backup.json`, `consistente`), unidades e `Versao` do registro.
Saída: `CONTINUAR(passo)` | `REVERTER` | `RELIGAR` | `DESFAZER_FENCE` | `BLOQUEAR(código)`.
Regras, **a primeira que casa vale**:
0. Journal ilegível/dono estranho ⇒ `BLOQUEAR INTERVENCAO_NECESSARIA` **antes** de `preparar_pastas` e de qualquer `Journal::novo`.
1. Fence ilegível ⇒ `BLOQUEAR`.
2. Modo não-atualização (reaproveitar, restaurar dados, desinstalar) com fence presente ⇒ `BLOQUEAR` com mensagem (o arquivo sobrevive à desinstalação).
3. Restauração `ILEGIVEL`/`INCOERENTE`/`DIVERGENTE` ⇒ `BLOQUEAR RESTAURACAO_PENDENTE`. `TROCANDO` ⇒ `CONTINUAR` a restauração **só se** a pasta == nosso `backupAtualizacao` **e** o id == `resumo.volta.restauracaoOperacaoId`; senão `BLOQUEAR`.
4. Fence presente com `operacaoId` ≠ `resumo.fence.operacaoId` (ou sem `resumo.fence`) ⇒ `BLOQUEAR` (fence órfão/de outra operação).
5. `estado=liberando`: arquivo **ausente** ⇒ `CONTINUAR` concluindo `liberar` (nunca religar fence, nunca reverter); arquivo **presente** ⇒ reexecutar verificação (§10) e repetir `--liberar`. Se a verificação falhar sob fence ⇒ `BLOQUEAR` (decide pessoa).
6. `estado ∈ {ligando, ligado, desfazendo}`, `parar` **não** começou, restauração limpa, unidades `Pronta` (versão instalada) e `Versao` do registro inalterada ⇒ `DESFAZER_FENCE` (única liberação automática além do §10) e `ADIADA`/recomeçar.
7. `estado ∈ {ligando, ligado}`, **arquivo ausente**, `parar` já começou ⇒ re-ligar (falha fechada) e seguir a regra 8.
8. Pelos passos (com o fence ligado):
   - antes de `troca` ⇒ `RELIGAR` o servidor instalado → `FENCE_VERIFICAR` → liberar;
   - `troca` até `inicio` não concluído, sem `migracoes` começada ⇒ `REVERTER` sem banco; com `migracoes` começada ⇒ `REVERTER` com banco (gate **antes** do `destrocar`, §8);
   - `volta.iniciada` ⇒ **só** `REVERTER` (repetir) ou `BLOQUEAR`; **nunca** `CONTINUAR`;
   - `inicio` concluído ⇒ `CONTINUAR(FENCE_VERIFICAR → liberar)`; verificação falhou ⇒ `BLOQUEAR` — **depois do `inicio`, quem decide é uma pessoa** (mantém ATU:806, 831–842).
9. Gate recusa (`PERDA_DE_DADOS`) ⇒ `BLOQUEAR`, programas **ainda na versão corrente**, bancos intocados.
Usada pelo motor e pelo atualizador (dono único; o atualizador deixa de ter regras próprias que ignoram o fence).

## 6. Ativação do fence e quiescência (redesenhada)
`pronto` por `emVoo` **abandonado** (SSE e `/saude` entram na contagem; `emVoo=0` inalcançável). Nova sequência:
```
espera (manutenção ON; atividade AMPLIADA incl. TEF, 2 leituras zeradas)
 → FENCE_LIGAR (write-ahead; logo antes do parar)
 → ATIVIDADE_SOB_FENCE (releitura psql, com TEF): ≠0 ⇒ DESFAZER_FENCE (seguro) + ADIADA
 → parar (desligamento gracioso drena com 503)  → evidência no banco: 0 sessões application_name 'servelocal%' ativas/idle in transaction
 → backup (+ retrato-quieto no manifesto) → troca → … → migracoes → inicio → FENCE_VERIFICAR → liberar
```
- **Atividade ampliada [CONSTRUIR A1]:** `tef_transacao` não finais (CRIADA, ENVIADA, APROVADA, CONFIRMANDO, DESFAZENDO, DESCONHECIDA) e `tef_comando` PENDENTE/ENTREGUE entram em `bloqueiam` (hoje ausentes, AJ:1009–1027).
- **Servidor [CONSTRUIR S1]** para reduzir escrita entre ligar e parar (segundos): sinal de aborto do fence em buscas longas (agente de impressão `registrarContato/reivindicar`, agente TEF `reservar`) — respondem vazio, não reivindicam; vigia de abandono do relay TEF confere o fence antes de gravar; SSE (`tempo-real`, `mesa-cliente`) fechados ao ligar; `/saude` ganha `fence{operacaoId,epoch,desde,bloqueado,codigo}` e `segundoPlano{rodando,falhas}`; `emVoo` só informativo (sem SSE nem `/saude`). A parada do segundo plano deixa de engolir falhas (`segundo-plano.nucleo.ts:50–56`) e as reporta.
- **Quem pode escrever depois de `parar`:** só o ajudante por verbo explícito (`backup`, `restaurar`, `atualizar`/CLI, `fence`). PostgreSQL permanece no ar. Fence **no banco** (`CONNECT`) fica fora: bloquearia o próprio ajudante (mesmo `DB_USER`).
- Teto de espera: o fence só é ligado imediatamente antes do `parar`, então não há espera longa; a releitura da atividade tem prazo curto (60–120 s, relógio monotônico). **3 adiamentos seguidos** viram alerta visível à loja e ao suporte.
- Verbo `fence` [CONSTRUIR A1]: `--ligar` recusa fence legível de **outra** operação ou arquivo ilegível; `--liberar --operacao X --epoch E` **obrigatórios**, recusa divergência/ilegível sem `--forcar --motivo`; epoch por operação (não reinicia em 1 sem arquivo: o Setup passa o epoch esperado).

## 7. Migrações e `MIGRACAO_NO_BOOT`
- **Boot sob fence (arquivo presente, legível ou ilegível) não migra, não semeia, não sobe segundo plano** [CONSTRUIR S1; capacidade `boot-quieto`]. Derivado do arquivo; o Setup **não** passa variável (o WinSW só leva `NODE_ENV`; pôr no `.env` arrisca esquecer).
- **As sementes saem do boot para a CLI [CONSTRUIR S1]:** `garantirBanco(fiscal)`, `migrarImpressorasDosSetores` e `sincronizarConteudoDoSistemaNaSubida` hoje só rodam no boot (S:servidor.ts:61–82). Passam a rodar na CLI `atualizar` (passo `migracoes`), explícitas e sob fence. O boot sem fence mantém o comportamento atual (idempotente), para dev e instalações sem a capacidade.
- Teste: depois de uma atualização com fence, o registro da sincronização tributária da versão nova existe **antes** da liberação.
- `MIGRACAO_NO_BOOT` fica só como override humano; `/saude` o mostra (esquecido no `.env` desliga sementes para sempre).
- **Migração falha:** como hoje (`banco_mudou` → voltar com restauração), agora com gate prévio (§8).

## 8. Volta (revertida em ordem segura)
Ordem nova: **(a) gate só-leitura** (verbo novo `restauracao-gate`: o mesmo cálculo do `--exigir-sem-perda`, sem tocar em nada) → (b) grava `volta.iniciada` → (c) `parar` → (d) `destrocar` → (e) `restaurar` (idempotente: journal CONCLUIDA para a mesma pasta, sha256 e operação ⇒ não restaura de novo; evita o terceiro `__antes_` e disco 3×) → (f) `religar` (servidor-alvo com `boot-quieto`) → verificação (§10, versão = a de antes) → liberar.
- O gate passa a considerar mais evidência de escrita (crediário, cheque, boleto, estoque, devolução) **só para recusar** restauração destrutiva; continua sendo evidência, não prova.
- A volta automática exige no manifesto `consistente=true` e `fence{operacaoId,epoch}` iguais aos nossos (hoje `lerManifesto` ignora `consistente`, AJ:1471–1487).

## 9. Compatibilidade (refeita)
O ajudante usado é o **do pacote**; a coluna "ajudante instalado" da v1 cai. Os pares que importam:
| Eixo | Exigência para `observar`/`exigir` |
|---|---|
| Alvo da volta (servidor instalado) | capacidades `fence` + `boot-quieto` + `verificacao` (S1). Sem elas, `religar`/`voltar` migraria/semearia no boot. |
| Condutor | atualizador N-prep que **reconcilia o fence** (função única §5) e informa `condutor.reconcilia` ao Setup (argumento aditivo; ausente ⇒ tratado como falso ⇒ efetivo `desligado` para origem ATUALIZADOR). Setup manual (INTERFACE) vale pelo próprio motor. |
| Cópia de manutenção do Setup (a que faz religar/voltar, H10) | N-prep; senão um Setup antigo religa/volta ignorando o fence e declara "concluído" com o fence ligado (falha fechada, mensagem errada). |
| Servidor novo | capacidades declaradas no manifesto do pacote. |
Consequência: a **primeira** atualização que entrega S1/A1/atualizador N-prep/cópia de manutenção roda em modo legado (registrado); o fence só vale a partir da **seguinte**. Runbook para Setup antigo sobre journal com fence (aparece como "concluído" e a loja segue parada: o suporte lê `/saude.fence` e `restauracao-estado`).
Instalações sem fence continuam no fluxo de hoje; `exigir` sem capacidade recusa antes de mudar algo.

## 10. Liberação: critérios L1–L10 (contagens só diagnóstico)
Executados **sob fence** pelo ajudante (`verificar-bancos`, somente leitura) + servidor (`/saude/verificacao`, abaixo). Todos têm de passar; "novo" = pode ser afrouxado em `observar` antes do `parar` (§4).
| | Critério |
|---|---|
| L1 | Fence legível, formato 1, `operacaoId/epoch/desde` == `resumo.fence`; `/saude.fence` diz o mesmo |
| L2 | Marca de continuidade (servidor grava a cada boot/mudança): nenhum boot **sem** fence após `FENCE_LIGAR` [S1] |
| L3 | Restauração ausente, ou CONCLUIDA **desta operação** (pasta==backup, validada após o backup); nenhum `*__restaurando` |
| L4 | Esquema nos **dois** bancos: conjunto de `migracoes` == `.sql` da versão; aplicadas após o backup == pendentes do pacote; sem índice `indisvalid=false`; `pg_prepared_xacts` vazio; (futuro: sha256 por migração) |
| L5 | Quietude: delta de `n_tup_ins/upd/del` das tabelas de negócio **nulo** em duas janelas — (backup→início do `atualizar`) e (fim do `atualizar`→verificação), com `stats_reset` estável; senão `max(criado_em,atualizado_em) ≤ fence.desde`, salvo tabelas que a migração declara tocar. (O `atualizar` grava; por isso as janelas.) |
| L6 | Invariantes vs. `retrato-quieto` (tirado após o dump, servidor parado): mesmo conjunto de caixas ABERTAS, vendas ABERTAS e TEF não final; nenhum `venda_pagamento` PENDENTE/PROCESSANDO; nenhuma `tef_transacao` com `atualizado_em > fence.desde`; conferência de crediário em leitura passa |
| L7 | Fiscal: `fiscal_sequencia` coerente (`proximo_numero > max(numero)`, `ultimo_autorizado` == maior AUTORIZADO); contingência ATIVA == retrato; nenhum documento em transmissão alterado após `fence.desde`; todo `fiscal_documento` de venda aponta venda existente no core |
| L8 | Identidade: `servidor_identidade`, CNPJ, `control_plane_vinculo`, impressões das chaves do `.env` == manifesto/descoberta |
| L9 | Unidades `Pronta` (`proximo_da_troca`/`proximo_da_volta`) e versão do `/saude` == esperada |
| L10 | (volta) manifesto `consistente=true` e fence igual; identidade lógica: sha256 do dump + `pg_restore --single-transaction --exit-on-error` + migrações iguais |
Contagens (`CONTAGENS_DO_BACKUP`) aparecem no relatório como **diagnóstico para o suporte**.
**`/saude/verificacao` [S1]:** rota sob o prefixo já liberado pelo fence; transação `READ ONLY`: conexão e migrações dos dois bancos; por filial ativa, configuração fiscal carregável, certificado legível e na validade, CSC, sequência; `tef_configuracao`; leituras por repositório de venda, pagamento, item/preço e caixa; configuração do segundo plano válida **sem iniciá-lo**. Sem venda de teste.
**Sequência de saída:** (1) L1–L9 sob fence → (2) grava `liberando` → (3) `fence --liberar --operacao --epoch` → (4) segundo plano sobe, **manutenção continua** → (5) espera `/saude.segundoPlano` rodando sem falha por janela configurável (2–5 min), renovando a manutenção → (6) `manutencao --desligar` → (7) `liberado`. Falha em (5): alerta, **não** religa fence nem volta sozinho (ponto sem volta). Depois de liberar, vencimento/falha-aberta da manutenção não oferece risco aos dados.

## 11. Falha segura e UX
- Qualquer indeterminação (journal/fence/restauração ilegíveis, backup sem manifesto, leitura que falha) ⇒ **mantém bloqueio**, `INTERVENCAO_NECESSARIA`, nada renomeado/apagado.
- `--forcar`: só ato humano, `--motivo` ≥ 10, logado; teste estático proíbe no Rust.
- Mensagens (sem caminho, banco, senha, id interno): `ATUALIZACAO_EM_CURSO` (muda após N min para "chame o suporte" + código), `ADIADA`, `RESTAURACAO_PENDENTE`, `PERDA_DE_DADOS` ("nada foi apagado"), `INTERVENCAO_NECESSARIA`, recuperação concluída (tabela da v1 §9 mantida). `/saude.fence.bloqueado/codigo` e alarme local (Retaguarda/PDV), pois o heartbeat para com o fence.
- `/instalador/v1/descoberta` precisa passar pelo fence (hoje só `/descoberta`), ou o `servidorId` é obtido antes de ligar.

## 12. Itens menores aceitos (M1/U1, cada um com teste)
Fence fora da atualização (§5 regra 2) · alarme · servidorId/descoberta · `consistente` do manifesto · teste estático `CONCURRENTLY`/`COMMIT` · carimbo `nomeGuardado` com relógio retrocedido (falha fechada) · reserva de disco inclui WAL retido · mensagem 503 `MANUTENCAO` (não 409) · matriz de quedas inclui `configuracao, banco, servico, firewall`.

## 13. Etapas (isoladas, commit por etapa, flag `desligado` por padrão)
| Etapa | Escopo | Aceite (comandos reais) | Reversão |
|---|---|---|---|
| P0 | Aprovação desta v2 pelo usuário | — | — |
| V0 | Roteiro da VM + R0.4 (mecanismo **atual**) | relatório `relatorio-r0-4.md` | observação |
| S1 | Servidor: sinal de aborto, SSE, `/saude.fence`+`segundoPlano`, `/saude/verificacao`, boot quieto, marca L2, descoberta; **sementes na CLI** | vitest dos módulos + PG real (H3, H5); caps `boot-quieto`,`verificacao` | passivo |
| A1 | Ajudante: verbo `fence` com dono/epoch, `--operacao` (backup/restaurar), `retrato-quieto`, `verificar-bancos`, `restauracao-gate`, atividade com TEF, restauração idempotente, gate ampliado, teste estático | `npm run test:instalador` completo | verbos não chamados |
| N1 | `nucleo` puro: tipos de estado, leitor de 3 estados, `decidir_reconciliacao`, `pode_liberar`, **tabelas de verdade** (cada regra §5, cada linha L) | `cargo test -p foodsystem-instalador-nucleo` | sem chamador |
| C1 | Condutor N-prep: atualizador usa a função única; informa `condutor.reconcilia`; cópia de manutenção | `cargo test -p foodsystem-atualizador` | passivo |
| **Release PREP** | S1+A1+C1 em frota, **sem** Setup gravando fence | rollout com pausa automática; frota com as capacidades | pausa |
| M1 | Motor: estado write-ahead, FENCE_*, volta reordenada; flag `desligado` | testes do motor com falha injetada em **cada** transição; revisão `critical-review-opus` (§5/§10) | flag |
| U1 | Mensagens/estado/alarme | testes do atualizador + roteiro | aditivo |
| V1 | Homologação ponta a ponta na VM, flag `exigir`, matriz completa (§14) | evidência por cenário | — |
| R1 | Piloto `observar` → onda → `exigir` | sem loja travada; pausa do CP | flag/pausa |
**Produção só após V1.** Habilitação por loja: pré-condições §9 verificadas pelo retrato.

## 14. Cenários adicionais da VM (somam-se aos C01–C18 do roteiro)
Queda **após `fence --liberar` e antes de fechar `liberar`** (esperado: conclui, não religa) · queda entre `ligando` e arquivo / entre arquivo e `ligado` · fence órfão **antes do `parar`** (desfaz sozinho) · **mudar a flag no meio** (exigir→desligado) em cada ponto · atualizador reiniciado em cada transição (id estável) · TEF/impressão em voo no instante do fence · volta com gate recusando (programas continuam na versão corrente) · queda após restauração CONCLUIDA e antes de religar (sem 3º `__antes_`) · Setup antigo sobre journal com fence · boot sob fence (H3) · `INTERVENCAO_NECESSARIA` com journal ilegível.

## 15. Fora de escopo
Reescrita do atualizador/Setup; contrato do heartbeat/CP; fence no banco; R4–R6; qualquer habilitação por padrão.

## 16. Decisões que preciso do usuário para aprovar a v2
1. **Lugar da flag por loja:** registro do Windows (H11) — aceita? (alternativa: arquivo próprio só do suporte.)
2. **Janela do passo (5) da saída** (segundo plano sem falha antes de religar vendas): 2 min? 5 min?
3. **Release PREP separada** da ativação (duas atualizações de frota) — aceita o custo de uma versão a mais para ganhar a garantia de §9?
4. Autorização (ou não) do gancho de **pausa só-de-teste** no ajudante (roteiro §7).
5. O parecer diz que nova revisão Opus só é necessária se a v2 mantivesse `pronto`/contagens ou mudasse a decisão pós-`inicio` — a v2 **não** faz isso; a revisão Opus fica prevista para o **M1** (decisões §5/§10), não para este documento.
