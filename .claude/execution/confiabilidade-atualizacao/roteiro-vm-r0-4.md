# Roteiro reproduzível — VM Windows para o R0.4 (e depois o V1)

Rascunho de 15/11/2026. Objetivo: observar o que o mecanismo **atual** de atualização/volta faz quando a energia some em cada etapa crítica, **sem alterar código** (o V1 repete a matriz com o fluxo novo). Nada aqui toca produção nem dado real de loja.

Convenções: **[CONFIRMAR]** = nome/caminho que não foi verificado e precisa ser conferido na VM antes de confiar. **[CÓDIGO]** = exige uma mudança que ainda não está autorizada; o roteiro funciona sem ela, só com menos precisão.

---
## 1. Requisitos da máquina de laboratório
| Item | Especificação |
|---|---|
| Hospedeiro | Windows 11 Pro com Hyper-V (PowerShell Direct exige hospedeiro e convidado Windows). Disco rápido (SSD) com 100 GB livres. |
| VM | Geração 2, 4 vCPU, 8 GB RAM fixa (sem memória dinâmica), disco **VHDX de 80 GB fixo ou dinâmico em SSD**, sem TPM obrigatório se a imagem for Windows 11 sem BitLocker. |
| Convidado | Windows 11 Pro ou Windows Server 2022, atualizado e **sem antivírus de terceiros**; Defender ligado (é o que a loja tem). Região/idioma pt-BR. |
| Contas | `admin-lab` (administrador local). Usuário comum `caixa-lab` (para o teste H1 de ACL). |
| Rede | Comutador **interno** (sem internet durante os cortes; internet só para a montagem inicial). |
| Cache de gravação | Desligar o cache de gravação do disco virtual no hospedeiro não é possível no Hyper-V; por isso o corte é por `Stop-VM -TurnOff` (equivale a tirar da tomada; **não** é desligamento limpo). Registrar essa limitação no relatório: não prova durabilidade em disco físico com cache próprio. |

## 2. Imagem base e snapshots (a ordem importa)
1. Instalar o Windows, atualizar, criar as contas, ligar o relógio ao hospedeiro (integração de hora ligada) e **registrar** a versão do Windows (`winver`).
2. **Snapshot S0 — "SO limpo"** (VM desligada, checkpoint *padrão*, não "de produção", para guardar também a memória quando ligada se quiser).
3. Copiar para `C:\lab\` (via PowerShell Direct `Copy-Item -ToSession`): os dois Setups (§3), o script de semeadura e o de observação (§5).
4. Instalar a **versão anterior (vN)** com o Setup (§4). Isso instala o PostgreSQL 18 embutido, o servidor, o ajudante e os serviços.
5. **Snapshot S1 — "vN instalada e vazia"**.
6. Semear dados (§5.1). **Snapshot S2 — "vN com dados"**. É o ponto de partida de **cada** cenário.
7. Depois de cada cenário: `Restore-VMCheckpoint S2` (ou clone). Nunca reaproveitar a VM de um cenário para o seguinte.

## 3. Os dois Setups (versão anterior e nova)
No computador de desenvolvimento (não na VM), uma vez por conjunto de cenários:
```
npm run instalador:setup -- --ambiente dev --versao 9.1.0 --painel <url do CP de teste> --nivel 12
npm run instalador:setup -- --ambiente dev --versao 9.2.0 --painel <url do CP de teste> --nivel 12 --migracao-de-teste
```
(`--versao` e `--migracao-de-teste` são do `infra/scripts/instalador/setup.mjs`; a segunda versão leva **duas migrações a mais**: uma que cria tabela e uma que **recusa sempre** — serve ao cenário "migração falha → voltar com restauração dos bancos". Para o cenário "atualização boa", montar uma 9.2.1 **sem** `--migracao-de-teste`.)
Resultado: `build-apps/instalador/windows/FoodSystem-Setup_<v>_dev.exe`. Registrar o **SHA-256** de cada um no relatório.
- Sem Control Plane de teste, o Setup instala **sem ativar** ("Servidor instalado sem ativar" é aceito pelo motor). Basta para o R0.4, que é sobre disco/banco/journal. A atualização *pelo atualizador* (caixa de correio, janela, vez) precisa do CP de teste; isso fica para o V1.
- Porta do servidor: padrão 3000; se a VM já tiver algo na 3000, usar `--porta-servidor`.

## 4. Instalação inicial (vN) e verificação da linha de base
No convidado, como `admin-lab`, executar o Setup 9.1.0 com a ação *Instalar servidor* (sem instância: `C:\FoodSystem`, serviços `FoodSystemServidor` e o do banco **[CONFIRMAR os nomes exatos com `Get-Service *FoodSystem*`]**). Conferir:
- `Invoke-RestMethod http://127.0.0.1:3000/saude` → versão 9.1.0, core e fiscal conectados.
- Serviços em `Automatic` e rodando; `C:\FoodSystem\dados` existe; `C:\ProgramData\FoodSystem\instalador` tem o journal e os logs **[CONFIRMAR o nome do arquivo do journal]**.
- Os bancos **core e fiscal** existem: `psql -h 127.0.0.1 -p <porta do banco> -U <superusuário do .env> -l` **[CONFIRMAR porta/usuário no `.env` gerado]**. O ajudante cria os dois: o R0.4 usa os **reais** do Setup, nunca bancos criados à mão.

## 5. Scripts de apoio (a escrever em `C:\lab\`; rascunho do conteúdo)
### 5.1 `semear.ps1` — dados de negócio conhecidos e **identificáveis**
Objetivo: ter, nos dois bancos, linhas com marcadores que permitam dizer depois "esta venda sobreviveu / sumiu" (não só contagem). Fazer pelo **caminho legítimo**: login do administrador criado pelo Setup e chamadas da API real (abrir caixa, vender, pagar, registrar evento fiscal de homologação **simulado**), ou, se isso for inviável, `INSERT`s por `psql` com `id`s fixos e `observacao='R04-<n>'`. Anotar num `semente.json`: ids, totais por tabela de `CONTAGENS_DO_BACKUP` do ajudante e uma **soma de verificação por tabela de negócio** (`SELECT md5(string_agg(id::text||':'||total::text, ',' ORDER BY id))`). Isso dá **identidade** dos dados, não só contagem.
### 5.2 `observar.ps1 <rotulo>` — instantâneo do estado, sem alterar nada
Grava em `C:\lab\obs\<rotulo>-<hora>.json` (e o hospedeiro copia depois):
- `Get-Service *FoodSystem*, postgres*` (estado e tipo de início — **responde H2**);
- `Get-Process` dos nossos executáveis;
- `GET /saude` (ou "sem resposta"), com `fence`/`manutencao` quando houver;
- conteúdo bruto de: journal do Setup, `restauracao-em-curso.json`, `manutencao.json`, `atualizacao-fence.json` (se existir), `atual.json`/`proximo.json` do atualizador;
- `node ajudante.mjs restauracao-estado --raiz C:\FoodSystem --eventos` (é só leitura);
- `psql -l` (lista de bancos: aparecem `__restaurando` e `__antes_*`), e por banco: tabelas de negócio com contagem + as somas de §5.1;
- `schema_migrations`/equivalente: quantas e a última de cada banco **[CONFIRMAR o nome da tabela no runner `packages/banco/src/migracoes.ts`]**;
- `icacls` do `atualizacao-fence.json` e da raiz (H1).
### 5.3 `cortar.ps1` (no **hospedeiro**) — o corte abrupto
```
param($Vm, $Condicao, [int]$AtrasoMs = 0, [int]$TetoSeg = 900)
# vigia por PowerShell Direct a condição (ver §6) e, ao ocorrer, espera $AtrasoMs e faz:
Stop-VM -Name $Vm -TurnOff -Force   # corte equivalente a tirar da tomada
```
A condição é lida no convidado a cada 200 ms (ex.: o journal tem `backup` EmAndamento; existe `restauracao-em-curso.json`; `psql -l` mostra `__restaurando`). Ao cortar, o script grava hora e condição. Depois: `Start-VM`, esperar 120 s **sem intervir** (observando o que sobe sozinho), rodar `observar.ps1 pos-boot`, **só então** abrir o Setup como a loja faria e anotar o que ele oferece (religar / voltar / tentar de novo / bloqueio), executar a opção sugerida e rodar `observar.ps1 final`.

## 6. Matriz de cenários do R0.4 (mecanismo **atual**)
Cada linha = restaurar S2 → iniciar o Setup 9.2.x → cortar na condição → religar → observar → agir como a loja → observar. Repetir **3×** (atrasos 0 ms, aleatório curto, aleatório longo) para linhas marcadas com ⟲.

| # | Etapa do motor | Condição de corte | Perguntas a responder |
|---|---|---|---|
| C01 | `espera` | manutenção ligada, antes da primeira leitura de atividade | O `manutencao.json` sobrevive? O servidor volta a vender? Quanto falta do teto de 2 h? |
| C02 | `parar` | serviço do servidor parado, banco ainda no ar | Sobe sozinho após o boot (H2)? O Setup oferece *religar*? |
| C03 | `backup` ⟲ | `pg_dump` em curso (arquivo no destino crescendo) | Sobra dump parcial? O Setup refaz o backup com o mesmo nome? Algum banco ficou alterado? |
| C04 | `backup` | `backup.json` recém gravado (backup completo) | Tentar de novo reaproveita ou refaz? |
| C05 | `troca` ⟲ | meio da troca das unidades (`runtime\…`, `ajudante`, `servidor\…`) | A retomada completa pelo disco? O servidor sobe misturado (código novo+velho)? |
| C06 | `permissoes` | logo após a troca concluída | Estado do servidor e do serviço. |
| C07 | `migracoes` | uma migração aplicada, outra em curso | H4: meia-migração? O que o Setup oferece (*voltar*)? Banco consistente? |
| C08 | `migracoes` | após a migração que **recusa sempre** (build com `--migracao-de-teste`), antes de *voltar* | Fluxo normal de falha: o *voltar* restaura os bancos? |
| C09 | `inicio` | servidor novo subindo (migra no boot) | Boot interrompido deixa o quê? |
| C10 | `liberar` | manutenção sendo desligada | Servidor vende com a versão nova sem o journal fechar? |
| C11 | **volta**: `parar` → `programas` | meio de `destrocar` | Retoma? |
| C12 | **volta**: `bancos` fase 1 | restaurando em `__restaurando` (primeiro banco) | Sobra `__restaurando`? Os bancos "de verdade" intactos? |
| C13 | **volta**: `bancos` fase 2 ⟲ | **entre a troca do core e a do fiscal** | **O caso crítico.** O `restauracao-estado` vê TROCANDO/DIVERGENTE? O servidor sobe sozinho (H2) misturando core restaurado e fiscal novo? O que o Setup oferece? Quantas das 3 repetições caíram **de fato** na janela (o corte é por tempo; se nenhuma, usar o plano de pausa de §7)? |
| C14 | **volta**: `religar` | servidor antigo subindo após restauração | O boot migra? Estado final. |
| C15 | qualquer | **reinício repetido**: cortar de novo logo após cada religar, 3 vezes seguidas | Estado idempotente? Algo se acumula (`__antes_*` extras, fence duplicado)? |
| C16 | `backup` inválido | apagar/corromper o `backup.json` (ou truncar o dump) **antes** de uma volta | A volta recusa antes de tocar nos bancos? Mensagem? |
| C17 | journal×PG divergentes | com `restauracao-em-curso.json` dizendo `TROCANDO` mas o PostgreSQL já com os dois bancos trocados (e vice-versa) | O ajudante decide certo (`decidirTroca`)? |
| C18 | venda no meio | durante a volta automática, gravar uma venda (restore S2 + executar 1 venda real **entre** o backup e a volta) | O gate `--exigir-sem-perda` recusa e mantém os bancos? |
| H1 | ACL | com o fence ligado por `ajudante fence --ligar`: tentar editar/apagar o arquivo como `caixa-lab` | Negado? (`icacls` + tentativa real.) |

Para cada cenário, o relatório registra: condição, hora, **o que subiu sozinho**, estado de journal/PG/serviços, decisão e texto que o Setup mostrou, ação tomada, estado final, e a verificação de **identidade** dos dados (somas de §5.1 e presença dos marcadores), com a conclusão objetiva: *íntegro* / *íntegro com intervenção* / *perda* / *ambíguo*. Contagens aparecem como diagnóstico, **não** como veredito.

## 7. Cortar de fato dentro das janelas curtas (C13 em especial)
A janela entre as duas trocas de banco é de milissegundos; o corte por tempo cai nela raramente. Duas saídas:
1. **Sem código (já neste roteiro):** repetir C13 N vezes (ex. 30) com atrasos aleatórios em torno do início da fase 2 e **classificar** o que aconteceu em cada uma; informar quantas atingiram a janela (o `restauracao-em-curso.json` com `fase: TROCANDO` e o estado do PG mostram). Estatística, não prova.
2. **[CÓDIGO] — precisa de autorização:** um gancho **só de teste** no ajudante, no estilo do `FOODSYSTEM_TESTE_QUEDA` que já existe (`exit 99`), mas com **pausa** (`FOODSYSTEM_TESTE_PAUSA=apos-troca:core:60`) que abre uma janela de 60 s para o corte. O gancho existente já prova a lógica sem energia; a pausa serve para provar a **energia real** nesse ponto. Eu não implemento sem sua autorização.

## 8. Critérios de aceite do V0
- O hospedeiro reconstrói a VM do zero seguindo este roteiro, com os mesmos hashes de Setup, e chega ao snapshot S2.
- C01–C18 e H1 executados, cada um com evidência (arquivos `obs/*.json` + texto do Setup) e conclusão objetiva.
- Hipóteses H1, H2, H4 respondidas com evidência; o relatório lista o que **não** foi provado (disco físico com cache, antivírus de terceiros, hardware real).
- Nenhuma alteração de código; relatório em `.claude/execution/confiabilidade-atualizacao/relatorio-r0-4.md`.

## 9. Reutilização no V1
A mesma imagem, os mesmos snapshots e os mesmos 18 cortes, agora com a flag do fence em `exigir`/`observar` e o Setup M1; mais: queda entre `fence --ligar` e o registro no journal, durante a liberação, e fence órfão de outra operação.

## 10. Segurança do laboratório
Senhas e chaves do laboratório ficam fora do repositório e do checkpoint. O Control Plane de teste nunca aponta para produção. Nenhum Setup de `producao` é usado.
