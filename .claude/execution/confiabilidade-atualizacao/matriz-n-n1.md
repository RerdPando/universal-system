# Matriz N/N-1 (R0.2) — 14/11/2026

Pergunta: o que uma versão **antiga** (N-1) faz ao encontrar estado gravado ou enviado por uma versão **nova** (N)? Base para o rollback com binário anterior e para o fence da R1.3. Somente leitura; os pontos marcados "não verificado" exigem teste (R0.4/R1).

## 1. Formatos persistidos (todos `formato: 1` hoje)

| Artefato | Quem lê | Local | N-1 diante de `formato != 1` | Diante de campo novo com `formato 1` |
|---|---|---|---|---|
| `journal.json` do atualizador | atualizador | `apps/atualizador/src/estado.rs:163` | **erro `InvalidData`** (recusa) | ignora (serde sem `deny_unknown_fields`), mas **reescreve sem o campo** ao gravar |
| `atualizador.json` (config) | atualizador | `config.rs:43` | recusa | ignora |
| config de instalação por modo | atualizador | `instalacao.rs:138` | recusa | ignora |
| Plano/suíte na LAN (agente) | agente | `agente.rs:214` | recusa a suíte | ignora |
| Caixa de correio (`plano`, `urls`, `vez`, `comandos`) | servelocal | `S/modulos/atualizacoes/caixa.ts:45-49` | **trata como ausente** (null) em silêncio | ignora |
| `atual.json` / `proximo.json` do lançador | lançador | `lancador.rs:70,88` | **não confere formato**: ilegível vira `Default` | ignora, mas **reescreve sem o campo** (`:103,172`) |
| Manifesto, revogação | Setup/atualizador | `release.rs:100,162,272` | recusa | n/a (assinado; mudar é novo contrato) |
| Journal do Setup | Setup | `nucleo/src/journal.rs:16` | **leitura não valida `formato`** (a confirmar em `journal.rs ~190`) | ignora |
| `manutencao.json` | servelocal | `S/modulos/manutencao/manutencao.ts:51` | inválido = sem manutenção (**libera**) | ignora |
| Manifesto de backup | ajudante | `backup.rs:35-36` | não verificado | não verificado |

## 2. Consequências para o desenho

1. **Regra geral:** todo campo novo é **aditivo com `#[serde(default)]`** e mantém `formato 1`. Subir o formato significa que o atualizador/servidor antigo trava (journal) ou **ignora o arquivo como se não existisse** (caixa de correio, lançador): para o fence isso é inaceitável.
2. **Fence no `manutencao.json`:** a versão antiga trata arquivo "inválido" como **sem manutenção**. Um fence novo gravado ali com `formato 2` seria liberado pela versão antiga. O fence deve ser um **arquivo separado** (ou campo aditivo em `formato 1`), e o servelocal N-1 precisa ser atualizado primeiro para respeitá-lo (R06/T17).
3. **Setup e atualizador mantêm dois journals sem id comum:** qualquer `epoch` novo precisa ser aditivo em ambos e correlacionado por `operationId`, sem exigir que o N-1 o entenda.
4. **Perda de campo na reescrita:** o lançador N-1 e o journal N-1 regravam sem campos novos. Campos de fence **não podem morar** em estruturas que N-1 reescreve; devem ficar em arquivo próprio que N-1 nunca grava.

## 3. Componentes e ordem de implantação

| Par | Contrato | Verificação atual | Lacuna |
|---|---|---|---|
| App terminal × servidor | faixa `versaoMinimaServidor`/`versaoMaximaServidorExclusiva`, senão mesma major.minor (`release.rs:400-410`) | assinada no manifesto | sem teste funcional pós-instalação (T32) |
| Servidor × banco | só convenção expand/contract | nenhuma | **sem versão mínima de schema**, sem detecção de banco à frente no servelocal |
| Atualizador × Setup (motor) | verbos do ajudante por pipe | não verificado | N-1 do Setup com atualizador novo: não há versão de protocolo |
| Servidor × atualizador | caixa de correio `formato 1` | tratado como ausente se diferente | falha silenciosa em vez de alarme |
| Nuvem × servidor | N/N-1 de frota (`compatibilidade.ts`), mínimos `1.0.0` | diagnóstico | só informativo |

## 4. Ordem obrigatória de lançamento de qualquer protocolo novo

1. **N-prep:** versão que **lê e respeita** o novo estado, sem escrevê-lo (R1.3 em modo leitura).
2. Esperar a frota cobrir N-prep (rollout por ondas, `blocked[]` para quem não cobre).
3. **N:** versão que passa a **gravar** o estado.
4. Só então ligar o rollback que depende dele.

Rollback de N para N-1 só é permitido se N-1 ≥ N-prep. Sem isso, T17 exige bloquear o rollback.

## 5. Mudanças permitidas sem risco (aditivas)

- Campos novos opcionais com `#[serde(default)]` / `?:` em todos os JSON acima.
- Novos arquivos próprios para fence/epoch (nunca reescritos por N-1).
- Novos estados no `estado.json` publicado, **se** a Retaguarda N-1 ignorar estado desconhecido (**não verificado**).

## 6. Mudanças proibidas sem N-prep

- Subir `formato` de qualquer arquivo da seção 1.
- Colocar fence dentro de `manutencao.json`, `journal.json`, `atual.json`.
- Renomear/remover verbos do ajudante ou campos de `/saude` que `saudePronta` consome (`ajudante.mjs:868-870`).

## 7. A verificar na R1 (não confirmado)
- Validação de `formato` na leitura do journal do Setup.
- Se a Retaguarda ignora estado desconhecido do atualizador.
- Compatibilidade do manifesto de backup entre versões do ajudante (restore feito por N-1 de backup gravado por N).
