# HTTPS e tokens de serviço em desenvolvimento (CP03)

Somente desenvolvimento e homologação local. Certificado público, firewall e produção estão fora do escopo.

## 1. Como as peças se encaixam

```text
CM / CMC / CMD ──HTTPS (TLS)──> Caddy ──HTTP, loopback──> Express (127.0.0.1:3010) ──> PostgreSQL
```

- O Express escuta **somente em loopback** (`HTTP_HOST` recusa outro valor). O Caddy é o único caminho de entrada.
- O Express só processa requisições com `X-Forwarded-Proto: https` vindo do proxy autorizado (`HTTP_TRUSTED_PROXY`, padrão `loopback`). Sem isso responde `400 https_required` **antes** de autenticar. O Caddy envia o cabeçalho e redireciona a porta 80 para HTTPS, então HTTP em texto claro nunca chega à autenticação.
- Única rota: `GET /api/v1/services/auth/check`, de homologação. Devolve `{instanceId, serviceType}` da credencial, nunca um segredo.

## 2. Migrar e emitir credenciais

```bash
npm run build
npm run db:migrate                 # cria service_identities e service_credentials (role cp_migrator)
npm run cred -- issue --type CMD --instance cmd-dev-01 --ttl-days 30
npm run cred -- revoke --credential <uuid>
npm run cred -- revoke --instance cmd-dev-01   # revoga todas as credenciais ativas da instância
```

- Tipos aceitos: `CM`, `CMC`, `CMD`. Qualquer outro (inclusive Agent) é recusado pela CLI **e** por `CHECK` no banco.
- Validade padrão: `CP_TOKEN_TTL_DAYS` (90), de 1 a 365 dias. É sempre finita.
- O token em claro (43 caracteres, 256 bits) aparece **uma única vez**, na saída padrão do `issue`. O banco guarda só o hash SHA-256. Não há como recuperá-lo: se perder, emita outro.
- **Substituir um token:** emita um novo para a mesma instância, entregue-o ao serviço e revogue o antigo **pelo `credential_id`** (revogar pela instância revogaria também o novo).
- A CLI usa a credencial de migração (`MIGRATION_DB_USER`); a role `cp_app` do servidor só tem `SELECT` nessas tabelas.
- A migração concede `SELECT` à role `cp_app` literalmente. Se o ambiente usar outro nome de role de execução, ajuste o arquivo antes de aplicar (ver D28).

## 3. Subir o servidor e o Caddy

```bash
npm start                          # escuta em 127.0.0.1:3010; SIGINT/SIGTERM encerram servidor e pool
```

```bash
docker run -d --rm --name cp-caddy -p 127.0.0.1:8443:443 -p 127.0.0.1:8080:80 \
  --add-host host.docker.internal:host-gateway \
  -e CP_UPSTREAM=host.docker.internal:3010 \
  -v "$PWD/deploy/caddy/Caddyfile:/etc/caddy/Caddyfile:ro" \
  caddy@sha256:4851e54a46b206517c574821bb5cc67f170d2156041e9fbc4c9193b45e84a75b
docker cp cp-caddy:/data/caddy/pki/authorities/local/root.crt ./caddy-root.crt   # CA local; não versionar
curl --cacert caddy-root.crt --resolve cp.localhost:8443:127.0.0.1 \
  -H "Authorization: Bearer <token>" https://cp.localhost:8443/api/v1/services/auth/check
```

A imagem do Caddy está fixada por digest (Caddy 2.11.9, verificada em 2026-12-03). O certificado é de uma CA local gerada pelo próprio Caddy (`tls internal`), sem domínio público.

Se o Express estiver numa topologia onde o tráfego do contêiner não chega como loopback, defina `HTTP_TRUSTED_PROXY` com o IP ou CIDR do proxy autorizado. Nunca use um valor que confie em qualquer origem.

## 4. Testes

`tests/api/https-caddy.test.ts` sobe o Caddy em contêiner de verdade e valida: certificado e hostname, CA desconhecida rejeitada, redirecionamento do HTTP e recusa de acesso direto sem HTTPS. Sem Docker o teste falha como `BLOCKED`; nada é simulado.

## 5. Limites conhecidos

- Com `HTTP_TRUSTED_PROXY=loopback`, um processo local qualquer da mesma máquina poderia enviar `X-Forwarded-Proto: https` direto ao backend e passar pela checagem de HTTPS. O token continua obrigatório; isso só enfraquece a defesa em profundidade e o risco é o do próprio host. Em topologia com proxy em outro host, fixe o IP do proxy e restrinja a porta por firewall.
- O encerramento por sinal (`SIGTERM`) foi validado pelo método `stop()` nos testes. Não houve `SIGTERM` real: o ambiente de dev é Windows. Validar no contêiner Linux na etapa de imagem.

- A validade do token (90 dias) é um padrão inicial; reavaliar com o uso real (P04).
- Não há renovação automática, login, sessão ou endpoint de emissão. A emissão é local e do operador.
- O teste de HTTPS usa o Caddy em contêiner no Docker Desktop. Topologia de produção (Caddy em outra máquina, certificado público) não foi testada.
