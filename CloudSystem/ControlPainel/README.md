# ControlPlane (CP)

Backend de fundação do **ControlPlane**, autoridade administrativa do Sistema Universal / Nuvem V3. Monólito simples em Node.js + TypeScript + Express, com PostgreSQL exclusivo.

> **Estado:** CP01 e CP02 aprovadas. CP03 (HTTPS e tokens de serviço) executada, aguardando aprovação do responsável. CP04 em diante (autoatualização) **não autorizadas**. Há servidor Express mínimo atrás do Caddy, tokens de serviço (hash SHA-256) com CLI de emissão/revogação e a rota de homologação `GET /api/v1/services/auth/check`; **não há** APIs operacionais, tabelas de negócio, login humano nem frontend.

- Plano de execução: [`docs/projetoBase/CP-Fundacao-Plano-Tecnico.md`](../../docs/projetoBase/CP-Fundacao-Plano-Tecnico.md) (na raiz de `UniversalSystem`)
- Arquitetura de referência: [`docs/projetoBase/nuvem-v3/`](../../docs/projetoBase/nuvem-v3/)
- Decisões e divergências deste projeto: [`docs/decisoes.md`](docs/decisoes.md)

## Estrutura

```text
ControlPainel/            (ControlPlane; ver divergência de nome em docs/decisoes.md)
├── src/
│   ├── core/             Inicialização e ciclo de vida
│   ├── config/           Carregamento e validação de configurações
│   ├── database/         Conexão e migrações PostgreSQL
│   ├── security/         Identidade e tokens de serviços
│   ├── communication/    Contratos de comunicação com CM, CMC e CMD
│   ├── api/              Adaptadores HTTP e middleware
│   ├── modules/          Funcionalidades de negócio futuras
│   └── shared/           Utilitários realmente compartilhados
├── migrations/           Migrações SQL versionadas (NNNN_descricao.sql); 0001 = credenciais de serviço
├── deploy/caddy/         Caddyfile de referência (HTTPS e proxy reverso)
├── tests/                Testes automatizados (node:test, PostgreSQL real)
├── docs/                 Decisões e instruções técnicas
├── package.json · package-lock.json · tsconfig.json · .npmrc · .gitignore · .env.example
├── README.md · CLAUDE.md
```

Código existente: CP02: `src/config/database-config.ts`, `src/database/{database,migrations,cli,errors}.ts`, `src/shared/secret.ts`. CP03: `src/security/` (token, autenticador, administração e CLI de credenciais), `src/api/` (app e middleware), `src/core/` (bootstrap, servidor e `main`), `src/config/http-config.ts`.

Os arquivos `.gitkeep` apenas preservam diretórios vazios no Git; remova-os quando o diretório receber conteúdo.

## Stack e versões (fixas)

| Item | Versão | Observação |
|---|---|---|
| Node.js | `>=24 <25` (verificado em 24.15.0) | LTS "Krypton"; ver `docs/decisoes.md` sobre Node 26 |
| TypeScript | 7.0.2 | `strict: true` |
| Express | 5.3.0 | servidor interno do CP03 |
| Caddy | 2.11.9 (imagem por digest) | só para homologação HTTPS em contêiner |
| pg | 8.23.1 | driver PostgreSQL (CP02) |
| @types/node | 24.19.4 | alinhado ao runtime |
| @types/express | 5.0.6 | |
| @types/pg | 8.23.1 | |

Gerenciador: **npm** com `package-lock.json`. Versões exatas (`.npmrc`: `save-exact`, `engine-strict`).

## Módulos: ESM

`"type": "module"`, `module`/`moduleResolution` = `NodeNext`, `target` ES2023.

- Imports relativos **com extensão `.js`**: `import { x } from './x.js'` (mesmo em arquivos `.ts`).
- Importações só de tipos usam `import type` (`verbatimModuleSyntax`).
- Saída em `dist/` espelhando a raiz: `dist/src/...` e `dist/tests/...` (um único `tsconfig.json`).

## Comandos

```bash
npm ci                    # instalação reproduzível a partir do lockfile
npm run tsconfig:show     # inspeciona a configuração efetiva do compilador
npm run typecheck         # tsc --noEmit
npm run build             # tsc -> dist/
npm run db:check          # valida a configuração, conecta e executa SELECT 1 (exit 0/2/3)
npm run db:migrate        # aplica migrações pendentes com a credencial de migração (exit 0/2/3/4)
npm start                 # servidor HTTP interno em 127.0.0.1:3010 (atrás do Caddy)
npm run cred -- issue --type <CM|CMC|CMD> --instance <id> [--ttl-days N]   # emite token (exibido uma vez)
npm run cred -- revoke --credential <uuid> | --instance <id>
npm test                  # build + testes; exige PostgreSQL real configurado (ver abaixo)
```

## Banco de dados (CP02)

- Configuração por variáveis de ambiente, carregadas com `node --env-file` (sem biblioteca extra). Modelo sem segredos em [`.env.example`](.env.example); o `.env` real fica fora do Git.
- Duas credenciais, ambas **sem superusuário**: `DB_USER` (execução) e `MIGRATION_DB_USER` (dona do banco, DDL). O CP **recusa** conectar como superusuário.
- TLS: `DB_SSL_MODE=verify-full` é o padrão. `disable` só é aceito para loopback ou socket Unix. Host remoto exige verificação de certificado e de hostname.
- Pool único por processo, com limite e timeouts explícitos. Sem retentativas: indisponibilidade vira `DB_UNAVAILABLE` imediatamente.
- Subir um PostgreSQL de desenvolvimento e provisionar as roles: [`docs/postgres-dev.md`](docs/postgres-dev.md).
- Migrações: convenção e regras em [`src/database/migrations.ts`](src/database/migrations.ts) (somente avanço, checksum, uma transação por arquivo, lock consultivo).

Sem PostgreSQL de teste configurado, `npm test` **falha** com `BLOCKED` nos testes de integração; não há mocks no lugar.

## HTTPS e tokens de serviço (CP03)

- Caddy termina o TLS e repassa ao Express, que escuta **só em loopback**. Sem `X-Forwarded-Proto: https` do proxy autorizado o backend responde `400` antes de autenticar. Referência: [`deploy/caddy/Caddyfile`](deploy/caddy/Caddyfile).
- Tokens opacos de 256 bits, individuais e revogáveis; o banco guarda só o hash SHA-256. Tipos aceitos: CM, CMC e CMD (Agent é recusado pela CLI e por `CHECK` no banco).
- Ausente, inválido, expirado ou revogado: `401` idêntico. Falha do banco: `503`, sem liberar acesso.
- Emissão e revogação só pela CLI local, com a credencial de migração. Não há endpoint de emissão.
- Passo a passo e limites: [`docs/https-dev.md`](docs/https-dev.md).

## Limites

- Só CM, CMC e CMD (instâncias com credenciais próprias) falam com o CP. **Nunca CP–Agent**, nem para recuperação ou bootstrap.
- Sem frontend, login humano, sessão administrativa ou CORS permissivo nesta fundação.
- Sem ORM, filas, microsserviços ou dependências novas sem justificativa e aprovação.
- Nenhum segredo no repositório. Detalhes e convenções em [`CLAUDE.md`](CLAUDE.md).
