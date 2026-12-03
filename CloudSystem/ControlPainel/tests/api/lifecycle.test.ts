import assert from 'node:assert/strict';
import net from 'node:net';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../../src/api/app.js';
import { ConfigError } from '../../src/config/errors.js';
import { listen } from '../../src/core/server.js';
import { startControlPlane, type ControlPlane } from '../../src/core/bootstrap.js';
import { Database } from '../../src/database/database.js';
import { DatabaseError } from '../../src/database/errors.js';
import { CredentialAuthenticator } from '../../src/security/authenticator.js';
import { bearer, dump, HTTPS, httpCall, setupDb, type TestDb } from '../helpers/http.js';
import { countConnections, freePort, uniqueName } from '../helpers/pg.js';

/** Nome proprio em pg_stat_activity: arquivos de teste rodam em paralelo e nao podem contar as conexoes uns dos outros. */
const APP = uniqueName('cptest_lifecycle');

const canConnect = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port });
    s.once('connect', () => {
      s.destroy();
      resolve(true);
    });
    s.once('error', () => resolve(false));
  });

describe('CP03 falha de armazenamento (503), reinicio e inicializacao fail-closed', () => {
  let t: TestDb;
  let token: string;
  const sink: string[] = [];

  before(async () => {
    t = await setupDb();
    token = (await t.credentials.issue({ serviceType: 'CM', instanceId: 'life-cm', ttlDays: 30 })).token.reveal();
  });
  after(async () => {
    await t?.teardown();
  });

  it('503 e nunca 200 com banco inalcancavel (porta fechada)', async () => {
    const closed = await freePort();
    const db = Database.create(t.runtimeConfig({ DB_PORT: String(closed) }), { onIdleError: () => undefined });
    const server = await listen(
      createApp({ authenticator: new CredentialAuthenticator(db), bodyLimitBytes: 4096, trustedProxy: 'loopback', onError: (s) => sink.push(s) }),
      '127.0.0.1',
      0,
    );
    try {
      const r = await httpCall(server.port, { headers: bearer(token) });
      sink.push(dump(r));
      assert.equal(r.status, 503);
      assert.deepEqual(JSON.parse(r.body), { error: 'service_unavailable' });
      assert.equal(r.headers['cache-control'], 'no-store');
    } finally {
      await server.close(500);
      await db.close();
    }
  });

  it('503 e nunca 200 com Database ja fechado (DB_CLOSED)', async () => {
    const db = Database.create(t.runtimeConfig(), { applicationName: 'controlplane-test' });
    await db.close();
    await assert.rejects(new CredentialAuthenticator(db).authenticate(token), (e: unknown) => {
      return e instanceof DatabaseError && e.code === 'DB_CLOSED';
    });
    const server = await listen(
      createApp({ authenticator: new CredentialAuthenticator(db), bodyLimitBytes: 4096, trustedProxy: 'loopback', onError: (s) => sink.push(s) }),
      '127.0.0.1',
      0,
    );
    try {
      const r = await httpCall(server.port, { headers: bearer(token) });
      sink.push(dump(r));
      assert.equal(r.status, 503);
      assert.deepEqual(JSON.parse(r.body), { error: 'service_unavailable' });
    } finally {
      await server.close(500);
    }
  });

  it('erro inesperado do autenticador -> 500 generico, sem token; onError recebe so nome/codigo', async () => {
    const server = await listen(
      createApp({
        authenticator: {
          authenticate: () => Promise.reject(new TypeError(`falha interna com ${token}`)),
        },
        bodyLimitBytes: 4096,
        trustedProxy: 'loopback',
        onError: (s) => sink.push(s),
      }),
      '127.0.0.1',
      0,
    );
    try {
      const r = await httpCall(server.port, { headers: bearer(token) });
      sink.push(dump(r));
      assert.equal(r.status, 500);
      assert.deepEqual(JSON.parse(r.body), { error: 'internal_error' });
      assert.ok(sink.includes('TypeError'));
    } finally {
      await server.close(500);
    }
  });

  it('reinicio: token continua valido; revogado e negado apos novo reinicio; stop() libera porta e conexoes', async () => {
    // HTTP_PORT=0 e rejeitado por loadHttpConfig (minimo 1): usa porta livre explicita.
    const env = t.env({ HTTP_PORT: String(await freePort()), HTTP_HOST: '127.0.0.1' });
    const baseline = await countConnections(APP);

    let cp: ControlPlane = await startControlPlane(env, { onError: (s) => sink.push(s), applicationName: APP });
    let port = cp.server.port;
    assert.equal(port, Number(env['HTTP_PORT']));
    const r1 = await httpCall(port, { headers: bearer(token) });
    sink.push(dump(r1));
    assert.equal(r1.status, 200);
    assert.deepEqual(JSON.parse(r1.body), { instanceId: 'life-cm', serviceType: 'CM' });
    assert.ok((await countConnections(APP)) > baseline);
    await cp.stop();
    await cp.stop(); // idempotente
    assert.equal(await canConnect(port), false, 'porta ainda aceita conexoes apos stop()');
    assert.equal(await countConnections(APP), baseline);

    cp = await startControlPlane(env, { onError: (s) => sink.push(s), applicationName: APP });
    port = cp.server.port;
    const r2 = await httpCall(port, { headers: bearer(token) });
    sink.push(dump(r2));
    assert.equal(r2.status, 200, 'mesmo token deve continuar valido apos reinicio');
    await cp.stop();

    assert.equal(await t.credentials.revoke({ instanceId: 'life-cm' }), 1);

    cp = await startControlPlane(env, { onError: (s) => sink.push(s), applicationName: APP });
    port = cp.server.port;
    const r3 = await httpCall(port, { headers: bearer(token) });
    sink.push(dump(r3));
    assert.equal(r3.status, 401);
    const nohttps = await httpCall(port, { headers: { Authorization: `Bearer ${token}` } });
    sink.push(dump(nohttps));
    assert.equal(nohttps.status, 400);
    await cp.stop();
    assert.equal(await canConnect(port), false);
    assert.equal(await countConnections(APP), baseline);
  });

  it('inicializacao falha fechada: HTTP_HOST nao loopback -> ConfigError, sem conexao pendente', async () => {
    const baseline = await countConnections(APP);
    for (const host of ['0.0.0.0', '192.168.1.10', '::']) {
      await assert.rejects(startControlPlane(t.env({ HTTP_PORT: '0', HTTP_HOST: host }), { applicationName: APP }), (e: unknown) => e instanceof ConfigError);
    }
    assert.equal(await countConnections(APP), baseline);
  });

  it('inicializacao falha fechada: banco inexistente -> DatabaseError, sem porta nem conexao pendente', async () => {
    const baseline = await countConnections(APP);
    const port = await freePort();
    await assert.rejects(
      startControlPlane(t.env({ DB_NAME: uniqueName('cp_naoexiste'), HTTP_PORT: String(port) }), { applicationName: APP }),
      (e: unknown) => e instanceof DatabaseError,
    );
    assert.equal(await canConnect(port), false, 'porta aberta apos falha de inicializacao');
    assert.equal(await countConnections(APP), baseline);
  });

  it('nenhum token em claro em respostas, 401/503/500 ou mensagens de onError', () => {
    const all = sink.join('\n');
    assert.ok(all.length > 0);
    for (const needle of [token, Buffer.from(token).toString('base64')]) {
      assert.ok(!all.includes(needle), 'token vazou');
    }
    assert.ok(!all.includes(HTTPS['X-Forwarded-Proto'] + token));
  });
});
