import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../../src/api/app.js';
import type { Authenticator } from '../../src/api/auth-middleware.js';
import { listen, type RunningServer } from '../../src/core/server.js';
import { Database } from '../../src/database/database.js';
import { CredentialAuthenticator } from '../../src/security/authenticator.js';
import { generateToken } from '../../src/security/token.js';
import { bearer, dump, HTTPS, httpCall, setupDb, type TestDb } from '../helpers/http.js';

const LIMIT = 2_048;

describe('CP03 API /api/v1/services/auth/check (HTTP real, PostgreSQL real)', () => {
  let t: TestDb;
  let runtime: Database;
  let server: RunningServer;
  let queries = 0;
  const errors: string[] = [];
  const responses: string[] = [];
  const track = async (...args: Parameters<typeof httpCall>): ReturnType<typeof httpCall> => {
    const r = await httpCall(...args);
    responses.push(dump(r));
    return r;
  };
  const tokens: Record<string, { token: string; id: string }> = {};

  before(async () => {
    t = await setupDb();
    runtime = await Database.start(t.runtimeConfig(), { applicationName: 'controlplane-test' });
    const real = new CredentialAuthenticator(runtime);
    const counting: Authenticator = {
      authenticate: (token) => {
        queries++;
        return real.authenticate(token);
      },
    };
    server = await listen(
      createApp({ authenticator: counting, bodyLimitBytes: LIMIT, trustedProxy: 'loopback', onError: (s) => errors.push(s) }),
      '127.0.0.1',
      0,
    );
    for (const type of ['CM', 'CMC', 'CMD'] as const) {
      const c = await t.credentials.issue({ serviceType: type, instanceId: `api-${type}`, ttlDays: 30 });
      tokens[type] = { token: c.token.reveal(), id: c.credentialId };
    }
  });

  after(async () => {
    await server?.close(500);
    await runtime?.close();
    await t?.teardown();
  });

  const tk = (type: string): string => tokens[type]!.token;

  it('200 com identidade vinda da credencial, para cada tipo', async () => {
    for (const type of ['CM', 'CMC', 'CMD']) {
      const r = await track(server.port, { headers: bearer(tk(type)) });
      assert.equal(r.status, 200);
      assert.deepEqual(JSON.parse(r.body), { instanceId: `api-${type}`, serviceType: type });
    }
  });

  it('cabecalho Authorization com esquema Bearer case-insensitive', async () => {
    const r = await track(server.port, { headers: { ...HTTPS, Authorization: `bearer ${tk('CM')}` } });
    assert.equal(r.status, 200);
  });

  it('declarar outro tipo/instancia por cabecalho, query ou corpo nao muda a identidade', async () => {
    const spoof = {
      'X-Service-Type': 'CM',
      'X-Service-Instance': 'api-CM',
      'X-Instance-Id': 'api-CM',
      'X-Forwarded-User': 'api-CM',
    };
    const r1 = await track(server.port, { headers: bearer(tk('CMD'), spoof) });
    assert.equal(r1.status, 200);
    assert.deepEqual(JSON.parse(r1.body), { instanceId: 'api-CMD', serviceType: 'CMD' });

    const r2 = await track(server.port, {
      path: '/api/v1/services/auth/check?serviceType=CM&instanceId=api-CM&type=CM',
      headers: bearer(tk('CMD')),
    });
    assert.deepEqual(JSON.parse(r2.body), { instanceId: 'api-CMD', serviceType: 'CMD' });

    const r3 = await track(server.port, {
      headers: bearer(tk('CMC'), { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ serviceType: 'CM', instanceId: 'api-CM' }),
    });
    assert.equal(r3.status, 200);
    assert.deepEqual(JSON.parse(r3.body), { instanceId: 'api-CMC', serviceType: 'CMC' });
  });

  it('401 identico para: sem cabecalho, esquema errado, malformado, desconhecido, expirado, revogado', async () => {
    const expired = await t.credentials.issue({ serviceType: 'CM', instanceId: 'api-expired', ttlDays: 1 });
    const revoked = await t.credentials.issue({ serviceType: 'CMC', instanceId: 'api-revoked', ttlDays: 1 });
    const admin = await t.admin();
    try {
      await admin.query(
        "UPDATE public.service_credentials SET issued_at = now() - interval '3 days', expires_at = now() - interval '1 day' WHERE id = $1",
        [expired.credentialId],
      );
    } finally {
      await admin.end();
    }
    assert.equal(await t.credentials.revoke({ credentialId: revoked.credentialId }), 1);

    const cases: Record<string, Record<string, string>> = {
      'sem Authorization': { ...HTTPS },
      'esquema Basic': { ...HTTPS, Authorization: `Basic ${tk('CM')}` },
      'sem esquema': { ...HTTPS, Authorization: tk('CM') },
      'Bearer vazio': { ...HTTPS, Authorization: 'Bearer ' },
      'malformado curto': bearer('abc'),
      'malformado caracteres': bearer('!'.repeat(43)),
      'malformado longo': bearer(`${tk('CM')}A`),
      desconhecido: bearer(generateToken().token.reveal()),
      expirado: bearer(expired.token.reveal()),
      revogado: bearer(revoked.token.reveal()),
    };
    const bodies = new Set<string>();
    for (const [name, headers] of Object.entries(cases)) {
      const r = await track(server.port, { headers });
      assert.equal(r.status, 401, name);
      assert.deepEqual(JSON.parse(r.body), { error: 'unauthorized' }, name);
      assert.equal(r.headers['www-authenticate'], 'Bearer', name);
      bodies.add(r.body);
    }
    assert.equal(bodies.size, 1, 'todos os 401 devem ter o mesmo corpo');
  });

  it('sem X-Powered-By, com Cache-Control no-store (200, 401, 404)', async () => {
    const rs = [
      await track(server.port, { headers: bearer(tk('CM')) }),
      await track(server.port, { headers: { ...HTTPS } }),
      await track(server.port, { path: '/nada', headers: bearer(tk('CM')) }),
      await track(server.port, { headers: {} }),
    ];
    for (const r of rs) {
      assert.equal(r.headers['x-powered-by'], undefined);
      assert.equal(r.headers['cache-control'], 'no-store');
      assert.equal(r.headers['set-cookie'], undefined);
      assert.equal(r.headers['access-control-allow-origin'], undefined);
    }
  });

  it('sem X-Forwarded-Proto https -> 400 https_required e o banco nao e consultado', async () => {
    const before = queries;
    const variants: Record<string, string>[] = [
      { Authorization: `Bearer ${tk('CM')}` },
      { Authorization: `Bearer ${tk('CM')}`, 'X-Forwarded-Proto': 'http' },
      {},
    ];
    for (const headers of variants) {
      const r = await track(server.port, { headers });
      assert.equal(r.status, 400);
      assert.deepEqual(JSON.parse(r.body), { error: 'https_required' });
    }
    assert.equal(queries, before, 'o autenticador/banco nao pode ser chamado');
  });

  it('rota inexistente autenticada -> 404; nao autenticada -> 401', async () => {
    const a = await track(server.port, { path: '/api/v1/nao-existe', headers: bearer(tk('CM')) });
    assert.equal(a.status, 404);
    assert.deepEqual(JSON.parse(a.body), { error: 'not_found' });
    const b = await track(server.port, { path: '/api/v1/nao-existe', headers: { ...HTTPS } });
    assert.equal(b.status, 401);
    const c = await track(server.port, { path: '/raiz', headers: bearer(tk('CM')) });
    assert.equal(c.status, 404);
    const d = await track(server.port, { method: 'POST', headers: bearer(tk('CM')) });
    assert.equal(d.status, 404);
  });

  it('corpo maior que bodyLimitBytes autenticado -> 413; nao autenticado nao chega a ler o corpo (401)', async () => {
    const big = JSON.stringify({ x: 'a'.repeat(LIMIT * 2) });
    const r = await track(server.port, {
      headers: bearer(tk('CM'), { 'Content-Type': 'application/json' }),
      body: big,
    });
    assert.equal(r.status, 413);
    assert.deepEqual(JSON.parse(r.body), { error: 'payload_too_large' });
    const u = await track(server.port, { headers: { ...HTTPS, 'Content-Type': 'application/json' }, body: big }).catch(
      () => ({ status: 401 }),
    );
    assert.equal(u.status, 401);
    const bad = await track(server.port, {
      headers: bearer(tk('CM'), { 'Content-Type': 'application/json' }),
      body: '{invalido',
    });
    assert.equal(bad.status, 400);
    assert.deepEqual(JSON.parse(bad.body), { error: 'bad_request' });
  });

  it('nenhum token em claro em respostas nem em onError; tabelas guardam so hash', async () => {
    const dumpAll = responses.join('\n') + errors.join('\n');
    const dbDump = await t.dumpTables();
    for (const { token } of Object.values(tokens)) {
      for (const needle of [token, Buffer.from(token).toString('base64'), encodeURIComponent(token)]) {
        assert.ok(!dumpAll.includes(needle), 'token vazou em resposta/onError');
        assert.ok(!dbDump.includes(needle), 'token vazou em tabela');
      }
    }
    assert.equal(errors.length, 0, `onError inesperado: ${errors.join(',')}`);
  });
});
