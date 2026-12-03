# Checkpoint: InstaladorMatriz "o operador so preenche cp.config e cm.config" (Nuvem v3)

Ramo `feat/cloud-v3-instalador-so-config` em `C:/rerd/foodsystem/wt-merge-dev` (sem push, sem tag, sem deploy). Sem segredos aqui.

## Estado (27/11/2026)
- A (epoca monotonica no pacote assinado, `--sha256-somas` opcional), B (`--instalar-docker`), D (padroes do CLI, admin no `cp.config`, materiais automaticos em DEV): commitadas (ate 253cd1a0).
- E (esta frente): `infra/release/nuvem/pacote-dev.mjs` (+ `.test.mjs`, sem Docker), `infra/integracao/nuvem/matriz-so-config.test.mjs` (Docker real, opt-in com `FS_M2H_REAL=1`), correcao em `infra/release/nuvem/lib/pacote-matriz.mjs` (`arquivoDaConfiancaDaMatriz`: a confianca operacional do pacote de DEV e a V3 de teste, nao a V1: o CM exige a chave do manifesto em `node-manifest/v2`), docs (guia-operador 3 e 4, matriz/LEIA-ME, decisoes-e-pendencias 33, README da homologacao e da release).

## Evidencias
Ver o relatorio final da frente E (comandos e resultados reais).

## Nao provado
- host real com systemd (timers do supervisor e do backup), `--raiz /`, DNS real, CA publica do Caddy, VPS separadas.
- homologacao e producao "so config" (chave do CM e do CP da cerimonia): lacuna na decisao 33 de `docs/cloud-v3/decisoes-e-pendencias.md`.
