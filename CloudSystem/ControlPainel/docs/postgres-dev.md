# PostgreSQL de desenvolvimento (CP02)

Somente para desenvolvimento e testes locais. Produção, firewall e certificados públicos estão fora do escopo.

## 1. Container descartável

```bash
# A senha do superusuário vem de uma variável de ambiente, não da linha de comando:
export POSTGRES_PASSWORD='<senha-local-do-admin>'
docker run -d --name cp-dev-postgres --restart no \
  -p 127.0.0.1:3309:5432 -e POSTGRES_PASSWORD postgres:18
```

- Imagem usada e verificada em 2026-12-03: PostgreSQL 18.7, `postgres@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`.
- A porta é publicada apenas em `127.0.0.1`. Sem volume: remover o container apaga os dados.
- **Atenção:** dentro do container, `127.0.0.1` usa `trust` (padrão da imagem). Para validar autenticação, conecte pelo host (porta 3309), como fazem os testes.

## 2. Roles e banco do CP (executar como administrador)

Gere duas senhas aleatórias distintas (por exemplo, 32 bytes aleatórios em base64url) e substitua os marcadores. Envie o SQL por stdin para que as senhas não apareçam na linha de comando.

```sql
CREATE ROLE cp_app      LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 20 PASSWORD '<senha-app>';
CREATE ROLE cp_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 5  PASSWORD '<senha-migracao>';
CREATE DATABASE controlplane_dev OWNER cp_migrator;
REVOKE ALL ON DATABASE controlplane_dev FROM PUBLIC;
GRANT CONNECT ON DATABASE controlplane_dev TO cp_app;
\c controlplane_dev
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO cp_app;
```

`cp_app` não pode criar objetos. Quando as primeiras tabelas existirem (etapa futura), os privilégios de `cp_app` sobre elas serão concedidos explicitamente, tabela a tabela ou por `ALTER DEFAULT PRIVILEGES FOR ROLE cp_migrator`.

## 3. `.env` local

Copie `.env.example` para `.env` e preencha. Para os testes, acrescente `PG_ADMIN_USER` e `PG_ADMIN_PASSWORD`: os testes os usam para criar e remover bancos descartáveis `cp_test_*` e para contar conexões em `pg_stat_activity`. O CP nunca lê essas variáveis. O `.env` está no `.gitignore`.

## 4. Verificar

```bash
npm run db:check      # exit 0 e uma linha "ok database=... user=cp_app target=..."
npm test              # 80 testes (CP02 + CP03) contra o PostgreSQL real; o de HTTPS também exige Docker
```

## 5. Limites conhecidos

- **TLS remoto não foi testado.** Não há topologia remota nem servidor com TLS disponíveis. Estão cobertos: a validação da configuração (host remoto exige `verify-full`) e a recusa de servidor sem TLS sob `verify-full`. Falta validar certificado e hostname contra um PostgreSQL remoto com TLS real.
- Alta disponibilidade, backup e produção do PostgreSQL do CP estão fora do escopo da fundação.
