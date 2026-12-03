# syntax=docker/dockerfile:1
# ControlPlane (CP04): imagem reproduzivel, multi-stage, sem segredos, usuario nao root.
# A base e fixada por digest (Node 24 LTS, Debian bookworm). Atualizar a base e uma decisao,
# nao um efeito colateral: troque o digest, rebuild e reexecute os testes de imagem.
ARG NODE_IMAGE=node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f

# ---- build: instala tudo (inclui TypeScript) e compila ----
FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --ignore-scripts
COPY tsconfig.json ./
COPY src ./src
# tsconfig inclui tests/ e tools/; sem esses diretorios o tsc compila apenas src.
RUN npx tsc -p tsconfig.json

# ---- deps: somente dependencias de producao ----
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# ---- runtime ----
FROM ${NODE_IMAGE} AS runtime
ARG APP_VERSION=0.0.0-dev
ARG GIT_COMMIT=unknown
ARG SOURCE_URL=
LABEL org.opencontainers.image.title="controlplane" \
      org.opencontainers.image.description="ControlPlane (CP) - Sistema Universal / Nuvem V3" \
      org.opencontainers.image.version="${APP_VERSION}" \
      org.opencontainers.image.revision="${GIT_COMMIT}" \
      org.opencontainers.image.source="${SOURCE_URL}"
ENV NODE_ENV=production
WORKDIR /app
# Arquivos pertencem a root e sao somente leitura para o usuario de execucao.
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist/src ./dist/src
COPY package.json ./
COPY migrations ./migrations
# Configuracao e credenciais chegam so por variaveis de ambiente / arquivos montados em runtime.
USER 1000:1000
CMD ["node", "dist/src/core/main.js"]
