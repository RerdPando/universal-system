import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadDatabaseConfig } from '../../src/config/database-config.js';
import { Database } from '../../src/database/database.js';
import { DatabaseError } from '../../src/database/errors.js';
import { countConnections, envWith, freePort, requireEnv, uniqueName } from '../helpers/pg.js';

const cfg = (overrides: Record<string, string | undefined> = {}) => loadDatabaseConfig(envWith(overrides));

async function rejection(promise: Promise<unknown>): Promise<DatabaseError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof DatabaseError, `esperava DatabaseError, recebeu ${String(error)}`);
    return error;
  }
  assert.fail('esperava rejeição');
}

describe('Database (PostgreSQL real)', () => {
  it('conecta, executa SELECT 1 e consulta parametrizada, e encerra o pool', async () => {
    const app = uniqueName('t_conn');
    const db = await Database.start(cfg(), { applicationName: app });
    const sum = await db.query<{ s: number }>('SELECT $1::int + $2::int AS s', [2, 3]);
    assert.equal(sum.rows[0]?.s, 5);

    // Valor hostil é dado, nunca SQL.
    const hostile = "'; DROP TABLE x; --";
    const echo = await db.query<{ t: string }>('SELECT $1::text AS t', [hostile]);
    assert.equal(echo.rows[0]?.t, hostile);

    assert.ok((await countConnections(app)) >= 1, 'deveria haver conexão aberta');
    await db.close();
    assert.equal(await countConnections(app), 0, 'nenhuma conexão pode restar após close()');
  });

  it('close() é idempotente e consultas posteriores falham com DB_CLOSED', async () => {
    const db = await Database.start(cfg());
    await db.close();
    await db.close();
    assert.equal((await rejection(db.query('SELECT 1'))).code, 'DB_CLOSED');
  });

  it('o usuário de execução não é superusuário nem pode criar objetos', async () => {
    const db = await Database.start(cfg());
    try {
      const role = await db.query<{ rolsuper: boolean; rolcreatedb: boolean; rolcreaterole: boolean }>(
        'SELECT rolsuper, rolcreatedb, rolcreaterole FROM pg_roles WHERE rolname = current_user',
      );
      assert.deepEqual(role.rows[0], { rolsuper: false, rolcreatedb: false, rolcreaterole: false });
      const e = await rejection(db.query('CREATE TABLE public.cp_nao_deveria_existir (x int)'));
      assert.equal(e.code, 'DB_QUERY_FAILED');
      assert.equal(e.pgCode, '42501'); // permission denied
    } finally {
      await db.close();
    }
  });

  it('recusa conexão com superusuário e não deixa conexão pendente', async () => {
    const app = uniqueName('t_super');
    const config = cfg({ DB_USER: requireEnv('PG_ADMIN_USER'), DB_PASSWORD: requireEnv('PG_ADMIN_PASSWORD') });
    const e = await rejection(Database.start(config, { applicationName: app }));
    assert.equal(e.code, 'DB_PRIVILEGE_VIOLATION');
    assert.equal(await countConnections(app), 0);
  });

  it('credencial incorreta falha como DB_AUTH_FAILED sem expor senhas', async () => {
    const wrong = `errada-${uniqueName('x')}`;
    const e = await rejection(Database.start(cfg({ DB_PASSWORD: wrong })));
    assert.equal(e.code, 'DB_AUTH_FAILED');
    assert.equal(e.pgCode, '28P01');
    const rendered = [e.message, String(e.stack), JSON.stringify(e)].join('\n');
    assert.ok(!rendered.includes(wrong), 'a senha informada vazou');
    assert.ok(!rendered.includes(requireEnv('DB_PASSWORD')), 'a senha real vazou');
  });

  it('banco inexistente falha como DB_UNAVAILABLE', async () => {
    const e = await rejection(Database.start(cfg({ DB_NAME: uniqueName('inexistente') })));
    assert.equal(e.code, 'DB_UNAVAILABLE');
  });

  it('indisponibilidade falha rápido e sem laço de retentativa', async () => {
    const port = await freePort();
    const started = Date.now();
    const e = await rejection(Database.start(cfg({ DB_PORT: String(port) })));
    assert.equal(e.code, 'DB_UNAVAILABLE');
    assert.ok(Date.now() - started < 3_000, 'deveria falhar de imediato, sem repetir');
  });

  it('respeita o timeout de conexão quando o destino não responde', async () => {
    const started = Date.now();
    const config = cfg({ DB_HOST: '10.255.255.1', DB_SSL_MODE: 'verify-full', DB_CONNECT_TIMEOUT_MS: '300' });
    const e = await rejection(Database.start(config));
    assert.equal(e.code, 'DB_UNAVAILABLE');
    assert.ok(Date.now() - started < 5_000);
  });

  it('exige TLS: servidor sem TLS é recusado com verify-full', async () => {
    const e = await rejection(Database.start(cfg({ DB_SSL_MODE: 'verify-full' })));
    assert.equal(e.code, 'DB_TLS_FAILED');
  });

  it('o pool respeita o limite de conexões', async () => {
    const app = uniqueName('t_pool');
    const db = await Database.start(cfg({ DB_CONNECTION_LIMIT: '2' }), { applicationName: app });
    try {
      const work = Array.from({ length: 6 }, () => db.query('SELECT pg_sleep(0.4)'));
      await new Promise((r) => setTimeout(r, 200));
      const busy = await countConnections(app);
      assert.ok(busy >= 1 && busy <= 2, `conexões simultâneas: ${busy}`);
      await Promise.all(work);
    } finally {
      await db.close();
    }
    assert.equal(await countConnections(app), 0);
  });

  it('o timeout de statement interrompe consulta longa e o pool continua utilizável', async () => {
    const db = await Database.start(cfg({ DB_STATEMENT_TIMEOUT_MS: '300' }));
    try {
      const started = Date.now();
      const e = await rejection(db.query('SELECT pg_sleep(3)'));
      assert.equal(e.code, 'DB_QUERY_FAILED');
      assert.equal(e.pgCode, '57014'); // query_canceled por statement_timeout
      assert.ok(Date.now() - started < 2_500);
      assert.equal((await db.query<{ ok: number }>('SELECT 1 AS ok')).rows[0]?.ok, 1);
    } finally {
      await db.close();
    }
  });

  it('erro de SQL não vaza texto do servidor na mensagem', async () => {
    const db = await Database.start(cfg());
    try {
      const e = await rejection(db.query('SELECT * FROM tabela_que_nao_existe'));
      assert.equal(e.code, 'DB_QUERY_FAILED');
      assert.equal(e.pgCode, '42P01');
      assert.ok(!e.message.includes('tabela_que_nao_existe'));
    } finally {
      await db.close();
    }
  });
});
