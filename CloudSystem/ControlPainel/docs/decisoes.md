# Decisões e divergências — ControlPlane

Registro vivo. Cada etapa acrescenta suas decisões. Data de verificação das versões de CP01: **2026-12-03**.

## CP01 — Decisões

| ID | Decisão | Justificativa / evidência |
|---|---|---|
| D01 | Raiz do projeto: `CloudSystem/ControlPainel/` | Pasta vazia já existente, candidata natural entre `ControlManager`, `ControlManagerClient` e `ControlPainel` (CM, CMC, CP). Evita um segundo projeto. Ver divergência V01. |
| D02 | Node.js `>=24 <25` (`engines`, com `engine-strict`) | Node 24 está instalado na máquina (v24.15.0) e é a única versão verificada. `nodejs.org/dist/index.json` lista LTS: **v26.14.0 "Lithium"** e **v24.23.0 "Krypton"**. Node 26 não foi testado aqui; migrar é decisão do responsável (ver P01). |
| D03 | TypeScript **7.0.2** (devDependency) | `latest` no npm em 2026-12-03. `tsc --version` = 7.0.2; `tsc --showConfig` aceita a configuração. `@types/express` publica a tag `ts7.0` apontando para 5.0.6. |
| D04 | Express **5.3.0** + `@types/express` **5.0.6** | `latest` do Express (`engines: node >= 18`). Instalado agora por exigência do plano, **sem uso**: nenhum servidor em CP01. |
| D05 | `@types/node` **24.19.4** | Linha 24.x, alinhada ao runtime. O `latest` (26.x) descreveria APIs ausentes no Node 24. |
| D06 | Módulos **ESM** (`"type": "module"`, `NodeNext`) | Padrão atual do ecossistema; Node 24 o suporta nativamente. Custo: imports relativos com `.js`. A compatibilidade do `pg` com ESM será verificada no CP02. |
| D07 | `target`/`lib` ES2023; um único `tsconfig.json` com `rootDir: "."`, `outDir: "dist"` | Saída `dist/src/...` e `dist/tests/...`; o typecheck cobre `src` e `tests`. Conservador para Node 24 e 26. |
| D08 | Flags além de `strict`: `noUncheckedIndexedAccess`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `verbatimModuleSyntax`, `isolatedModules`, `forceConsistentCasingInFileNames`, `noEmitOnError` | Rigor desde o início, quando é barato. `forceConsistentCasingInFileNames` protege contra diferença Windows (dev) × Linux (servidor). `types: ["node"]` é explícito para não depender do carregamento automático de `@types`. |
| D09 | `.npmrc` com `save-exact=true` e `engine-strict=true` | Cumpre "fixar versões" também nas próximas instalações (`pg` em CP02). Arquivo fora da árvore proposta; acréscimo mínimo. |
| D10 | Scripts: `build`, `typecheck`, `tsconfig:show`. Sem `test`/`start` | Não há testes nem servidor. O script de testes entra com o primeiro teste. |
| D11 | `.gitkeep` nos diretórios vazios; sem `git init` | O diretório não é repositório Git e o plano não autoriza commit. `docs/` tem conteúdo e dispensa `.gitkeep`. |

## CP02: decisões (2026-12-03)

| ID | Decisão | Justificativa / evidência |
|---|---|---|
| D12 | `pg` 8.23.1 + `@types/pg` 8.23.1, sem `pg-native` | `latest` no npm. Driver puro JS, sem compilação nativa. `npm audit`: 0 vulnerabilidades. |
| D13 | Configuração só por variáveis de ambiente, carregadas com `node --env-file` | Sem biblioteca extra (dotenv). A senha pode vir de `DB_PASSWORD` ou de `DB_PASSWORD_FILE` (referência a arquivo protegido), nunca dos dois. Reaproveitei os nomes `DB_HOST/PORT/NAME/USER/PASSWORD/CONNECTION_LIMIT` que já existiam no `.env`. |
| D14 | Duas credenciais: `cp_app` (execução) e `cp_migrator` (migração/DDL) | Plano: separar execução e migração quando houver DDL. O ledger de migrações é DDL. `cp_app` não tem acesso ao ledger (testado, `42501`). |
| D15 | O CP recusa conexão com superusuário (`DB_PRIVILEGE_VIOLATION`), na execução e na migração | Critério CP02-A03 aplicado em código, não só em convenção. |
| D16 | TLS: padrão `verify-full`; `disable` só para loopback/socket; sem modo "require" sem verificação | Plano: não desabilitar verificação de certificados. Falha fechada se `DB_SSL_MODE` faltar. |
| D17 | Limites padrão: pool 10 (1–50), conexão 5 s, ociosa 30 s, statement 15 s (migração: 120 s) | Valores iniciais conservadores. Todos configuráveis e validados por faixa. Ajustar com carga real. |
| D18 | Sem retentativas nem reconexão automática do processo | Plano: sem laço infinito. O pool do `pg` reabre conexões sob demanda quando o servidor volta (verificado). |
| D19 | `DatabaseError` com códigos fixos; mensagens estáticas sem texto do servidor | Texto do PostgreSQL pode conter dados de linha. Só `pgCode` é preservado. |
| D20 | `Secret` envolve a senha: JSON, `inspect` e string retornam `[REDACTED]` | Evita vazamento por log acidental da configuração. |
| D21 | Migrações: só avanço, `NNNN_nome.sql`, checksum SHA-256 (CRLF→LF), uma transação por arquivo, `pg_advisory_xact_lock`, ledger `public.schema_migrations`, erro se fora de ordem | Mecanismo sem tabelas de negócio. Sem DDL no startup do CP: a migração é um comando explícito (`db:migrate`). |
| D22 | CLI `src/database/cli.ts` (`check`, `migrate`) com códigos de saída 0/1/2/3/4 | Torna "configuração inválida interrompe a inicialização" verificável em processo real. Não é servidor nem rota. |
| D23 | Runner de testes: `node:test` nativo sobre a saída compilada | Resolve P02. Sem dependência extra. `npm test` falha com `BLOCKED` se não houver PostgreSQL configurado. |
| D24 | Banco de dev: container `postgres:18` descartável em `127.0.0.1:3309` | Autorizado pelo responsável. Ver `docs/postgres-dev.md`. |
| D25 | Nome do banco de dev: `controlplane_dev` | O `.env` trazia `DB_NAME=null`; o responsável pediu a criação de banco e role dedicados. |

### Incidente de provisionamento

Na criação inicial das roles, uma função minha de geração de senha falhou em silêncio no PowerShell 5.1 e as duas senhas saíram previsíveis e idênticas. Foi detectado na mesma sessão, antes de qualquer teste, e as duas senhas foram rotacionadas e verificadas pela rede (porta 3309). Exposição: um container local descartável, em loopback, por poucos minutos. Lição: validar a geração de segredos (distintos, não degenerados) antes de usá-los, e testar a autenticação pelo host, não de dentro do container (`trust` em 127.0.0.1).

## CP03: decisões (2026-12-03)

| ID | Decisão | Justificativa / evidência |
|---|---|---|
| D26 | Token opaco: `crypto.randomBytes(32)` em base64url (43 caracteres); só o hash SHA-256 (32 bytes) é guardado | Plano CP03. Com 256 bits de entropia não há ataque de dicionário; SHA-256 basta (diferente de senha humana). O token em claro aparece uma vez, na emissão. |
| D27 | Duas tabelas: `service_identities` (instância única, tipo `CHECK IN ('CM','CMC','CMD')`) e `service_credentials` (hash único, `expires_at` obrigatório, `revoked_at`) | Agent é recusado pela validação e pelo banco. Várias credenciais por instância permitem substituir token sem janela sem acesso. Dois tokens nunca são compartilhados (hash único). |
| D28 | A migração concede `SELECT` literalmente a `cp_app` | SQL de migração não tem parâmetros. Se a role de execução tiver outro nome, a migração falha fechada (role inexistente) e o arquivo deve ser ajustado. Alternativa descartada: GRANT em código, fora do ledger. |
| D29 | `cp_app` só lê; emissão e revogação usam a role de migração por CLI local | Menor privilégio: comprometer o servidor não permite criar credenciais. Não existe endpoint de emissão. |
| D30 | A identidade vem da consulta pelo hash (`JOIN` com a identidade). O relógio da validade é o do banco (`now()`) | Cliente não declara tipo. Relógio único elimina divergência entre instâncias do CP. |
| D31 | Autenticação falha fechada: ausente, inválido, expirado e revogado dão o mesmo `401`; erro de banco dá `503` | Plano CP03. Resposta idêntica evita distinguir token inexistente de revogado. Qualquer erro inesperado também nega (500). |
| D32 | O Express recusa (`400 https_required`) o que não chegou como HTTPS do proxy autorizado; escuta só em loopback; `trust proxy` = `loopback` ou IP/CIDR configurado, nunca `true` | Sem fallback para HTTP em texto claro. Um processo local com acesso à porta poderia forjar o cabeçalho: o risco é o do próprio host, e o backend não é exposto. |
| D33 | Validade padrão 90 dias (`CP_TOKEN_TTL_DAYS`, 1–365) e porta interna 3010 | Valores iniciais, sem requisito do plano. Reavaliar com uso real (P04). |
| D34 | Caddy 2.11.9 em contêiner, imagem fixada por digest `sha256:4851e54a…a75b`, `tls internal`, `admin off`, sem log de acesso | Homologação sem domínio público e sem instalar no host. Sem log de acesso para o `Authorization` nunca ir a arquivo. |
| D35 | Entrada do processo em `src/core/` (`bootstrap.ts` testável, `main.ts` com sinais); encerramento: servidor primeiro, pool depois | Base para o CP04 (imagem e encerramento gracioso). Sem rota de saúde: não pedida pelo CP03. |
| D36 | Testes de autenticação/API escritos por subagente `test-deep-sonnet` sob regras de escopo (só `tests/`); revisão por `reviewer-sonnet` | Política de execução em `.claude/CLAUDE.md`. O subagente não altera `src/`, migrações nem contratos. |

## Autoatualização: decisão de arquitetura (2026-12-03)

| ID | Decisão | Justificativa / evidência |
|---|---|---|
| D37 | O atualizador é um **serviço à parte** em `CloudSystem-update/CP-Update`, fora deste projeto. Dockerfile, `.dockerignore`, Compose do CP, workflow e contrato de release (CP04) ficam aqui; script, configuração de exemplo e systemd (CP05/CP06) ficam em `CP-Update`. | Decisão do responsável. Diverge do plano, que propunha `deploy/` neste projeto. O updater é privilegiado (Docker) e não deve depender do código do CP. O CP não recebe socket Docker e não conhece o updater. Provedor: GitHub + GHCR (org/repo pendentes). CP04–CP06 seguem **não autorizados**. |

## Divergências registradas

| ID | Divergência | Tratamento |
|---|---|---|
| V01 | O plano chama a raiz de `ControlPlane/`; a pasta existente é `CloudSystem/ControlPainel/`. | Pasta **não renomeada**. `package.json` usa `controlplane`. O responsável decide se renomeia. |
| V02 | Os documentos chamam os serviços de CloudManager e CloudManagerClient; as pastas irmãs são `ControlManager` e `ControlManagerClient`. Não existe pasta para o CMD. | Fora do escopo de CP01. Registrado apenas para conhecimento. |
| V03 | `tsc` sem fontes retorna `TS18003`. | Previsto pelo plano. Resolvido no CP02 com código real (`tsc` compila e `npm test` passa). |
| V04 | O `CLAUDE.md` criado no CP01 não existe mais em disco (removido fora desta sessão). `README.md` ainda o referencia. | Não recriado sem confirmação do responsável. |
| V05 | O `.env` original usava o superusuário `postgres` e `DB_NAME=null`. | Reestruturado a pedido: roles dedicadas; o admin ficou em `PG_ADMIN_*`, usado só por testes e provisionamento. O CP o recusa. |
| V06 | `.env.example`, `migrations/` e `docs/postgres-dev.md` não estavam na árvore proposta do plano. | Acréscimos mínimos exigidos pelas tarefas do CP02 (exemplo de configuração e convenção de migrações). |

## Pendências e decisões futuras

- **P01** — Node 24 vs 26 LTS. Se for migrar, ajustar `engines`, `@types/node` e reexecutar a validação. A máquina também está em 24.15.0, abaixo da 24.23.0 mais recente.
- **P02** — Resolvida no CP02 (D23).
- **P03** — Limites do pool e timeouts documentados (D17); reavaliar com carga real. **TLS remoto contra servidor real continua pendente** (sem topologia disponível).
- **P04** — CP03: validade padrão (90 dias) e porta interna (3010) são valores iniciais (D33); reavaliar com uso real. Topologia de produção do Caddy (outro host, certificado público) não testada.
- **P05** — Encerramento por `SIGTERM` real (Linux) não testado; validar no contêiner do CP04.
- **P06** — A migração `0001` concede `SELECT` a `cp_app` literalmente (D28).
