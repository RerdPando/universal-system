#!/usr/bin/env bash
# CP04 - PostgreSQL EFEMERO somente para CI. Gera senhas aleatorias, mascara-as no log do
# GitHub Actions e as exporta para os passos seguintes via $GITHUB_ENV. Nada e gravado em disco.
# Mesmo desenho de docs/postgres-dev.md: roles sem superusuario, banco dedicado.
set -euo pipefail

PG_IMAGE='postgres@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328'
NAME='cp-ci-postgres'
: "${GITHUB_ENV:?este script so roda no GitHub Actions}"

rand() { openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\n'; }
ADMIN_PW="$(rand)"; APP_PW="$(rand)"; MIG_PW="$(rand)"
for v in "$ADMIN_PW" "$APP_PW" "$MIG_PW"; do echo "::add-mask::$v"; done

export POSTGRES_PASSWORD="$ADMIN_PW" # o docker le o valor do ambiente, nao da linha de comando
docker run -d --name "$NAME" --restart no -p 127.0.0.1:5432:5432 -e POSTGRES_PASSWORD "$PG_IMAGE" >/dev/null

for _ in $(seq 1 60); do
  if docker exec "$NAME" pg_isready -U postgres -h 127.0.0.1 >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
[ "${ready:-0}" = 1 ] || { echo "PostgreSQL de CI nao ficou pronto" >&2; exit 1; }

docker exec -i "$NAME" psql -U postgres -v ON_ERROR_STOP=1 -q >/dev/null <<SQL
CREATE ROLE cp_app      LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 20 PASSWORD '${APP_PW}';
CREATE ROLE cp_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 5  PASSWORD '${MIG_PW}';
CREATE DATABASE controlplane_ci OWNER cp_migrator;
REVOKE ALL ON DATABASE controlplane_ci FROM PUBLIC;
GRANT CONNECT ON DATABASE controlplane_ci TO cp_app;
SQL

{
  echo "PG_ADMIN_USER=postgres"
  echo "PG_ADMIN_PASSWORD=${ADMIN_PW}"
  echo "DB_HOST=127.0.0.1"
  echo "DB_PORT=5432"
  echo "DB_NAME=controlplane_ci"
  echo "DB_SSL_MODE=disable"
  echo "DB_USER=cp_app"
  echo "DB_PASSWORD=${APP_PW}"
  echo "MIGRATION_DB_USER=cp_migrator"
  echo "MIGRATION_DB_PASSWORD=${MIG_PW}"
} >> "$GITHUB_ENV"
echo "PostgreSQL de CI pronto (container $NAME)"
