import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { tmpdir } from 'node:os';
import tls from 'node:tls';
import { join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { loadDatabaseConfig } from '../../src/config/database-config.js';
import { startControlPlane, type ControlPlane } from '../../src/core/bootstrap.js';
import { Database } from '../../src/database/database.js';
import { runMigrations } from '../../src/database/migrations.js';
import { CredentialAdmin } from '../../src/security/credential-admin.js';
import { createThrowawayDatabase, envWith, freePort } from '../helpers/pg.js';

/**
 * HTTPS real: Caddy (imagem fixada por digest) termina o TLS com a CA local e repassa ao backend
 * em loopback. Requer Docker. Sem Docker o teste falha como BLOCKED: nada e simulado.
 */
const CADDY_IMAGE = 'caddy@sha256:4851e54a46b206517c574821bb5cc67f170d2156041e9fbc4c9193b45e84a75b';
const SITE = 'cp.localhost';

function docker(...args: string[]): string {
  try {
    return execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000 }).trim();
  } catch {
    throw new Error(`BLOCKED: Docker indisponivel ou falhou em "docker ${args[0] ?? ''}"`);
  }
}

interface Reply {
  status: number;
  location: string | undefined;
  body: string;
}

function https(port: number, ca: string | undefined, token: string | undefined, servername = SITE): Promise<Reply> {
  return new Promise((resolveReply, reject) => {
    const req = httpsRequest(
      {
        host: '127.0.0.1',
        port,
        path: '/api/v1/services/auth/check',
        servername, // SNI e validacao de hostname do certificado
        headers: { Host: SITE, ...(token === undefined ? {} : { Authorization: `Bearer ${token}` }) },
        ...(ca === undefined ? {} : { ca }),
        rejectUnauthorized: true,
      },
      (res) => {
        let body = '';
        res.on('data', (c: Buffer) => (body += c.toString()));
        res.on('end', () => resolveReply({ status: res.statusCode ?? 0, location: res.headers.location, body }));
      },
    );
    req.once('error', reject);
    req.end();
  });
}

function plainHttp(port: number, token: string): Promise<Reply> {
  return new Promise((resolveReply, reject) => {
    const req = httpRequest(
      { host: '127.0.0.1', port, path: '/api/v1/services/auth/check', headers: { Host: SITE, Authorization: `Bearer ${token}` } },
      (res) => {
        let body = '';
        res.on('data', (c: Buffer) => (body += c.toString()));
        res.on('end', () => resolveReply({ status: res.statusCode ?? 0, location: res.headers.location, body }));
      },
    );
    req.once('error', reject);
    req.end();
  });
}

describe('HTTPS real com Caddy', () => {
  const container = `cp-caddy-test-${randomBytes(4).toString('hex')}`;
  let dir = '';
  let tempDb: Awaited<ReturnType<typeof createThrowawayDatabase>>;
  let cp: ControlPlane;
  let ca = '';
  let httpsPort = 0;
  let httpPort = 0;
  let token = '';
  const captured: string[] = [];

  before(async () => {
    docker('version', '--format', '{{.Server.Version}}');
    dir = mkdtempSync(join(tmpdir(), 'cp-caddy-'));

    tempDb = await createThrowawayDatabase();
    const migrator = await Database.start(loadDatabaseConfig(envWith({ DB_NAME: tempDb.name }), 'migration'));
    try {
      await runMigrations(migrator, resolve('migrations'));
      const issued = await new CredentialAdmin(migrator).issue({ serviceType: 'CMD', instanceId: 'cmd-https-01', ttlDays: 1 });
      token = issued.token.reveal();
    } finally {
      await migrator.close();
    }

    cp = await startControlPlane(
      envWith({ DB_NAME: tempDb.name, HTTP_PORT: String(await freePort()), HTTP_TRUSTED_PROXY: process.env['TEST_TRUSTED_PROXY'] ?? 'loopback' }),
      { onError: (s) => captured.push(s) },
    );

    docker(
      'run', '-d', '--rm', '--name', container,
      '-p', '127.0.0.1::443', '-p', '127.0.0.1::80',
      '--add-host', 'host.docker.internal:host-gateway',
      '-e', `CP_SITE_ADDRESS=${SITE}`,
      '-e', `CP_UPSTREAM=host.docker.internal:${cp.server.port}`,
      '-v', `${resolve('deploy/caddy/Caddyfile')}:/etc/caddy/Caddyfile:ro`,
      CADDY_IMAGE,
    );
    const parsePort = (spec: string): number => Number(/:(\d+)\s*$/m.exec(docker('port', container, spec))?.[1]);
    httpsPort = parsePort('443/tcp');
    httpPort = parsePort('80/tcp');

    // A CA local so existe depois que o Caddy inicia.
    const rootCa = join(dir, 'root.crt');
    for (let attempt = 0; attempt < 40; attempt++) {
      try {
        docker('cp', `${container}:/data/caddy/pki/authorities/local/root.crt`, rootCa);
        ca = readFileSync(rootCa, 'utf8');
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    if (ca === '') throw new Error('BLOCKED: a CA local do Caddy nao foi gerada a tempo');

    // O certificado do site e emitido de forma assincrona: aguardar o primeiro handshake valido.
    let ready = false;
    for (let attempt = 0; attempt < 40 && !ready; attempt++) {
      try {
        await https(httpsPort, ca, undefined);
        ready = true;
      } catch {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    if (!ready) throw new Error('BLOCKED: o Caddy nao serviu HTTPS a tempo');
  });

  after(async () => {
    try {
      docker('rm', '-f', container);
    } catch {
      /* ja removido */
    }
    await cp?.stop();
    await tempDb?.drop();
    if (dir !== '') rmSync(dir, { recursive: true, force: true });
  });

  it('o backend escuta somente em loopback', () => {
    assert.equal(cp.server.host, '127.0.0.1');
  });

  it('HTTPS com certificado e hostname validos autentica e devolve a identidade da credencial', async () => {
    const r = await https(httpsPort, ca, token);
    assert.equal(r.status, 200, r.body);
    assert.deepEqual(JSON.parse(r.body), { instanceId: 'cmd-https-01', serviceType: 'CMD' });
    assert.ok(!r.body.includes(token));
  });

  it('sem token, o Caddy repassa e o backend responde 401 generico', async () => {
    const r = await https(httpsPort, ca, undefined);
    assert.equal(r.status, 401);
    assert.deepEqual(JSON.parse(r.body), { error: 'unauthorized' });
  });

  it('o cliente rejeita certificado de CA desconhecida (sem a CA local confiavel)', async () => {
    await assert.rejects(https(httpsPort, undefined, token), (e: NodeJS.ErrnoException) => {
      assert.match(String(e.code), /SELF_SIGNED|UNABLE_TO_VERIFY|CERT_/);
      return true;
    });
  });

  it('o cliente valida o hostname contra o certificado real do Caddy', async () => {
    const cert = await new Promise<tls.PeerCertificate>((resolveCert, reject) => {
      const socket = tls.connect(
        { host: '127.0.0.1', port: httpsPort, servername: SITE, ca, rejectUnauthorized: true },
        () => {
          const peer = socket.getPeerCertificate();
          socket.end();
          resolveCert(peer);
        },
      );
      socket.once('error', reject);
    });
    assert.equal(tls.checkServerIdentity(SITE, cert), undefined);
    const mismatch = tls.checkServerIdentity('outro-host.localhost', cert) as NodeJS.ErrnoException | undefined;
    assert.equal(mismatch?.code, 'ERR_TLS_CERT_ALTNAME_INVALID');
  });

  it('o Caddy nao serve certificado para um nome que nao conhece (handshake recusado)', async () => {
    await assert.rejects(https(httpsPort, ca, token, 'outro-host.localhost'), (e: NodeJS.ErrnoException) => {
      assert.match(String(e.code), /EPROTO|ERR_TLS_CERT_ALTNAME_INVALID|CERT_|ERR_SSL|ECONNRESET/);
      return true;
    });
  });

  it('HTTP em texto claro nao processa autenticacao: redireciona para HTTPS', async () => {
    const r = await plainHttp(httpPort, token);
    assert.ok([301, 302, 307, 308].includes(r.status), `status ${r.status}`);
    assert.match(r.location ?? '', /^https:\/\//);
    assert.ok(!r.body.includes('instanceId'));
  });

  it('acesso direto ao backend sem passar pelo HTTPS e recusado antes de autenticar', async () => {
    const r = await new Promise<Reply>((resolveReply, reject) => {
      const req = httpRequest(
        { host: '127.0.0.1', port: cp.server.port, path: '/api/v1/services/auth/check', headers: { Authorization: `Bearer ${token}` } },
        (res) => {
          let body = '';
          res.on('data', (c: Buffer) => (body += c.toString()));
          res.on('end', () => resolveReply({ status: res.statusCode ?? 0, location: undefined, body }));
        },
      );
      req.once('error', reject);
      req.end();
    });
    assert.equal(r.status, 400);
    assert.deepEqual(JSON.parse(r.body), { error: 'https_required' });
  });

  it('nenhum erro registrado contem o token', () => {
    assert.ok(captured.every((line) => !line.includes(token)));
  });
});
