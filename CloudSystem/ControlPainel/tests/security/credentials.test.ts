import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { Database } from '../../src/database/database.js';
import { DatabaseError } from '../../src/database/errors.js';
import { CredentialAuthenticator } from '../../src/security/authenticator.js';
import { CredentialError } from '../../src/security/credential-admin.js';
import { generateToken, hashToken, isWellFormedToken } from '../../src/security/token.js';
import { setupDb, type TestDb } from '../helpers/http.js';

async function credError(p: Promise<unknown>): Promise<CredentialError> {
  try {
    await p;
  } catch (e) {
    assert.ok(e instanceof CredentialError, `esperava CredentialError, veio ${String(e)}`);
    return e;
  }
  assert.fail('esperava CredentialError');
}

describe('CP03 credenciais de servico (PostgreSQL real)', () => {
  let t: TestDb;
  let runtime: Database;
  let auth: CredentialAuthenticator;

  before(async () => {
    t = await setupDb();
    runtime = await Database.start(t.runtimeConfig(), { applicationName: 'controlplane-test' });
    auth = new CredentialAuthenticator(runtime);
  });
  after(async () => {
    await runtime?.close();
    await t?.teardown();
  });

  it('token tem 43 chars base64url e e unico', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const g = generateToken();
      const v = g.token.reveal();
      assert.match(v, /^[A-Za-z0-9_-]{43}$/);
      assert.ok(isWellFormedToken(v));
      assert.ok(!seen.has(v));
      seen.add(v);
      assert.equal(g.hash.length, 32);
    }
  });

  it('persiste apenas o hash SHA-256 e nunca o token', async () => {
    const c = await t.credentials.issue({ serviceType: 'CM', instanceId: 'hash-only', ttlDays: 30 });
    const token = c.token.reveal();
    const admin = await t.admin();
    try {
      const { rows } = await admin.query<{ token_hash: Buffer }>(
        'SELECT token_hash FROM public.service_credentials WHERE id = $1',
        [c.credentialId],
      );
      assert.equal(rows.length, 1);
      assert.deepEqual(rows[0]?.token_hash, createHash('sha256').update(token, 'utf8').digest());
      assert.deepEqual(rows[0]?.token_hash, hashToken(token));
    } finally {
      await admin.end();
    }
    const all = await t.dumpTables();
    assert.ok(!all.includes(token));
    assert.ok(!all.includes(Buffer.from(token).toString('base64')));
    assert.equal(String(c.token), '[REDACTED]');
  });

  it('um token valido por tipo CM, CMC e CMD, com identidade derivada da credencial', async () => {
    for (const serviceType of ['CM', 'CMC', 'CMD'] as const) {
      const instanceId = `inst-${serviceType.toLowerCase()}`;
      const c = await t.credentials.issue({ serviceType, instanceId, ttlDays: 90 });
      assert.deepEqual(await auth.authenticate(c.token.reveal()), { instanceId, serviceType });
      assert.ok(c.expiresAt.getTime() > Date.now());
    }
  });

  it('duas instancias do mesmo tipo tem tokens independentes', async () => {
    const a = await t.credentials.issue({ serviceType: 'CM', instanceId: 'cm-a', ttlDays: 10 });
    const b = await t.credentials.issue({ serviceType: 'CM', instanceId: 'cm-b', ttlDays: 10 });
    assert.notEqual(a.token.reveal(), b.token.reveal());
    assert.equal((await auth.authenticate(a.token.reveal()))?.instanceId, 'cm-a');
    assert.equal((await auth.authenticate(b.token.reveal()))?.instanceId, 'cm-b');
    // revogar uma nao afeta a outra
    assert.equal(await t.credentials.revoke({ instanceId: 'cm-a' }), 1);
    assert.equal(await auth.authenticate(a.token.reveal()), null);
    assert.equal((await auth.authenticate(b.token.reveal()))?.instanceId, 'cm-b');
  });

  it('mesma instancia com outro tipo -> IDENTITY_TYPE_CONFLICT, sem credencial criada', async () => {
    await t.credentials.issue({ serviceType: 'CM', instanceId: 'conflict-1', ttlDays: 5 });
    const e = await credError(t.credentials.issue({ serviceType: 'CMD', instanceId: 'conflict-1', ttlDays: 5 }));
    assert.equal(e.code, 'IDENTITY_TYPE_CONFLICT');
    const admin = await t.admin();
    try {
      const { rows } = await admin.query(
        `SELECT 1 FROM public.service_credentials c JOIN public.service_identities i ON i.id = c.identity_id
          WHERE i.instance_id = 'conflict-1'`,
      );
      assert.equal(rows.length, 1);
    } finally {
      await admin.end();
    }
  });

  it('mesma instancia, mesmo tipo: nova credencial coexiste (rotacao)', async () => {
    const a = await t.credentials.issue({ serviceType: 'CMC', instanceId: 'rot-1', ttlDays: 5 });
    const b = await t.credentials.issue({ serviceType: 'CMC', instanceId: 'rot-1', ttlDays: 5 });
    assert.notEqual(a.credentialId, b.credentialId);
    assert.ok(await auth.authenticate(a.token.reveal()));
    assert.ok(await auth.authenticate(b.token.reveal()));
  });

  it('tipos invalidos (Agent e outros) sao rejeitados pela validacao', async () => {
    for (const bad of ['Agent', 'AGENT', 'cm', 'CM ', '', 'CMX', "CM' OR '1'='1"]) {
      const e = await credError(t.credentials.issue({ serviceType: bad, instanceId: 'bad-type', ttlDays: 5 }));
      assert.equal(e.code, 'INVALID_INPUT', bad);
    }
    const admin = await t.admin();
    try {
      const { rows } = await admin.query("SELECT 1 FROM public.service_identities WHERE instance_id = 'bad-type'");
      assert.equal(rows.length, 0);
    } finally {
      await admin.end();
    }
  });

  it('CHECK do banco rejeita tipo Agent mesmo por INSERT direto do admin (23514)', async () => {
    const admin = await t.admin();
    try {
      await assert.rejects(
        admin.query("INSERT INTO public.service_identities (instance_id, service_type) VALUES ('direct-agent', 'Agent')"),
        (e: { code?: string }) => e.code === '23514',
      );
      await assert.rejects(
        admin.query("INSERT INTO public.service_identities (instance_id, service_type) VALUES ('bad id!', 'CM')"),
        (e: { code?: string }) => e.code === '23514',
      );
    } finally {
      await admin.end();
    }
  });

  it('instance_id invalido e rejeitado', async () => {
    for (const bad of ['', '-x', '.x', 'a b', 'x'.repeat(65), "a'; DROP TABLE x;--", 'ação']) {
      const e = await credError(t.credentials.issue({ serviceType: 'CM', instanceId: bad, ttlDays: 5 }));
      assert.equal(e.code, 'INVALID_INPUT', JSON.stringify(bad));
    }
    // limite valido de 64
    await t.credentials.issue({ serviceType: 'CM', instanceId: 'a'.repeat(64), ttlDays: 5 });
  });

  it('ttl invalido e rejeitado (0, negativo, 366, fracao, NaN, Infinity)', async () => {
    for (const ttl of [0, -1, 366, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const e = await credError(t.credentials.issue({ serviceType: 'CM', instanceId: 'ttl-x', ttlDays: ttl }));
      assert.equal(e.code, 'INVALID_INPUT', String(ttl));
    }
    await t.credentials.issue({ serviceType: 'CM', instanceId: 'ttl-ok', ttlDays: 365 });
    await t.credentials.issue({ serviceType: 'CM', instanceId: 'ttl-ok1', ttlDays: 1 });
    const admin = await t.admin();
    try {
      const { rows } = await admin.query("SELECT 1 FROM public.service_identities WHERE instance_id = 'ttl-x'");
      assert.equal(rows.length, 0, 'validacao deve ocorrer antes de qualquer escrita');
    } finally {
      await admin.end();
    }
  });

  it('cp_app nao consegue INSERT/UPDATE/DELETE nas tabelas (42501)', async () => {
    const c = await t.credentials.issue({ serviceType: 'CM', instanceId: 'ro-check', ttlDays: 5 });
    const stmts = [
      "INSERT INTO public.service_identities (instance_id, service_type) VALUES ('hack', 'CM')",
      "UPDATE public.service_identities SET service_type = 'CMD'",
      'DELETE FROM public.service_identities',
      'UPDATE public.service_credentials SET revoked_at = NULL, expires_at = now() + interval \'900 days\'',
      'INSERT INTO public.service_credentials (identity_id, token_hash, expires_at) SELECT id, decode(repeat(\'ab\',32),\'hex\'), now() + interval \'1 day\' FROM public.service_identities LIMIT 1',
      'DELETE FROM public.service_credentials',
    ];
    for (const sql of stmts) {
      await assert.rejects(runtime.query(sql), (e: unknown) => {
        assert.ok(e instanceof DatabaseError);
        assert.equal(e.pgCode, '42501', sql);
        return true;
      });
    }
    assert.ok(await auth.authenticate(c.token.reveal()), 'credencial intacta');
  });

  it('revoga por credencial e por instancia; segunda revogacao devolve 0', async () => {
    const a = await t.credentials.issue({ serviceType: 'CMD', instanceId: 'rev-1', ttlDays: 5 });
    assert.equal(await t.credentials.revoke({ credentialId: a.credentialId }), 1);
    assert.equal(await t.credentials.revoke({ credentialId: a.credentialId }), 0);
    assert.equal(await auth.authenticate(a.token.reveal()), null);

    await t.credentials.issue({ serviceType: 'CMD', instanceId: 'rev-2', ttlDays: 5 });
    const b2 = await t.credentials.issue({ serviceType: 'CMD', instanceId: 'rev-2', ttlDays: 5 });
    assert.equal(await t.credentials.revoke({ instanceId: 'rev-2' }), 2);
    assert.equal(await t.credentials.revoke({ instanceId: 'rev-2' }), 0);
    assert.equal(await auth.authenticate(b2.token.reveal()), null);

    assert.equal(await t.credentials.revoke({ instanceId: 'nao-existe' }), 0);
    assert.equal(await t.credentials.revoke({ credentialId: '00000000-0000-4000-8000-000000000000' }), 0);
    for (const target of [{ credentialId: 'x' }, { credentialId: "1' OR '1'='1" }, { instanceId: 'a b' }]) {
      assert.equal((await credError(t.credentials.revoke(target))).code, 'INVALID_INPUT');
    }
  });

  it('autenticador: malformado, desconhecido e expirado -> null; banco intacto', async () => {
    assert.equal(await auth.authenticate(''), null);
    assert.equal(await auth.authenticate('curto'), null);
    assert.equal(await auth.authenticate('A'.repeat(43)), null);
    assert.equal(await auth.authenticate(generateToken().token.reveal()), null);

    const c = await t.credentials.issue({ serviceType: 'CM', instanceId: 'exp-1', ttlDays: 1 });
    const admin = await t.admin();
    try {
      await admin.query(
        "UPDATE public.service_credentials SET issued_at = now() - interval '2 days', expires_at = now() - interval '1 day' WHERE id = $1",
        [c.credentialId],
      );
    } finally {
      await admin.end();
    }
    assert.equal(await auth.authenticate(c.token.reveal()), null);
  });
});
