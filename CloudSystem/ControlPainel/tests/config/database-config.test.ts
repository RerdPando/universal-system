import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { inspect } from 'node:util';
import { loadDatabaseConfig } from '../../src/config/database-config.js';
import { ConfigError } from '../../src/config/errors.js';

const SECRET = 'valor-secreto-de-teste-123';
const base: NodeJS.ProcessEnv = {
  DB_HOST: '127.0.0.1',
  DB_PORT: '5432',
  DB_NAME: 'cp',
  DB_USER: 'cp_app',
  DB_PASSWORD: SECRET,
  DB_SSL_MODE: 'disable',
};

function issuesOf(env: NodeJS.ProcessEnv, role: 'runtime' | 'migration' = 'runtime'): ConfigError {
  try {
    loadDatabaseConfig(env, role);
  } catch (error) {
    assert.ok(error instanceof ConfigError, 'esperava ConfigError');
    return error;
  }
  assert.fail('esperava que a configuração fosse rejeitada');
}

const has = (e: ConfigError, variable: string, problem: string): boolean =>
  e.issues.some((i) => i.variable === variable && i.problem === problem);

describe('loadDatabaseConfig', () => {
  it('aceita configuração válida e aplica limites padrão', () => {
    const c = loadDatabaseConfig(base);
    assert.equal(c.host, '127.0.0.1');
    assert.equal(c.port, 5432);
    assert.equal(c.database, 'cp');
    assert.equal(c.user, 'cp_app');
    assert.equal(c.password.reveal(), SECRET);
    assert.deepEqual(c.pool, { max: 10, connectTimeoutMs: 5_000, idleTimeoutMs: 30_000, statementTimeoutMs: 15_000 });
  });

  it('usa a credencial MIGRATION_* e timeout de statement maior na migração', () => {
    const env = { ...base, MIGRATION_DB_USER: 'cp_migrator', MIGRATION_DB_PASSWORD: 'outra-senha' };
    const c = loadDatabaseConfig(env, 'migration');
    assert.equal(c.user, 'cp_migrator');
    assert.equal(c.password.reveal(), 'outra-senha');
    assert.equal(c.pool.statementTimeoutMs, 120_000);
    assert.ok(has(issuesOf(base, 'migration'), 'MIGRATION_DB_USER', 'missing'));
  });

  it('rejeita configuração ausente listando as variáveis', () => {
    const e = issuesOf({});
    for (const v of ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD']) assert.ok(has(e, v, 'missing'), v);
  });

  it('valida porta, modo TLS e limites', () => {
    assert.ok(has(issuesOf({ ...base, DB_PORT: 'abc' }), 'DB_PORT', 'invalid'));
    assert.ok(has(issuesOf({ ...base, DB_PORT: '70000' }), 'DB_PORT', 'invalid'));
    assert.ok(has(issuesOf({ ...base, DB_SSL_MODE: 'require' }), 'DB_SSL_MODE', 'invalid'));
    assert.ok(has(issuesOf({ ...base, DB_CONNECTION_LIMIT: '0' }), 'DB_CONNECTION_LIMIT', 'invalid'));
    assert.ok(has(issuesOf({ ...base, DB_CONNECTION_LIMIT: '51' }), 'DB_CONNECTION_LIMIT', 'invalid'));
    assert.ok(has(issuesOf({ ...base, DB_STATEMENT_TIMEOUT_MS: '10' }), 'DB_STATEMENT_TIMEOUT_MS', 'invalid'));
    assert.ok(has(issuesOf({ ...base, DB_NAME: 'a-b; drop' }), 'DB_NAME', 'invalid'));
  });

  it('falha fechada: sem DB_SSL_MODE vale verify-full', () => {
    const { DB_SSL_MODE: _omitido, ...semModo } = base;
    assert.equal(loadDatabaseConfig(semModo).ssl.mode, 'verify-full');
  });

  it('não permite desabilitar TLS para host remoto', () => {
    assert.ok(has(issuesOf({ ...base, DB_HOST: 'db.exemplo.internal' }), 'DB_SSL_MODE', 'not_allowed'));
    assert.equal(loadDatabaseConfig({ ...base, DB_HOST: 'db.exemplo.internal', DB_SSL_MODE: 'verify-full' }).ssl.mode, 'verify-full');
    assert.equal(loadDatabaseConfig({ ...base, DB_HOST: 'localhost' }).ssl.mode, 'disable');
    assert.equal(loadDatabaseConfig({ ...base, DB_HOST: '/var/run/postgresql' }).ssl.mode, 'disable');
  });

  it('lê a senha de arquivo e recusa senha duplicada ou arquivo inválido', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cp-cfg-'));
    try {
      const file = join(dir, 'senha');
      writeFileSync(file, `${SECRET}\n`);
      const { DB_PASSWORD: _omitida, ...semSenha } = base;
      assert.equal(loadDatabaseConfig({ ...semSenha, DB_PASSWORD_FILE: file }).password.reveal(), SECRET);
      assert.ok(has(issuesOf({ ...base, DB_PASSWORD_FILE: file }), 'DB_PASSWORD', 'conflict'));
      assert.ok(has(issuesOf({ ...semSenha, DB_PASSWORD_FILE: join(dir, 'nao-existe') }), 'DB_PASSWORD_FILE', 'unreadable'));
      writeFileSync(file, '');
      assert.ok(has(issuesOf({ ...semSenha, DB_PASSWORD_FILE: file }), 'DB_PASSWORD_FILE', 'invalid'));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('trata o arquivo de CA: lê com verify-full e recusa com disable', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cp-cfg-'));
    try {
      const file = join(dir, 'ca.pem');
      writeFileSync(file, 'CONTEUDO-DE-CA-DE-TESTE');
      const c = loadDatabaseConfig({ ...base, DB_SSL_MODE: 'verify-full', DB_SSL_CA_FILE: file });
      assert.equal(c.ssl.ca, 'CONTEUDO-DE-CA-DE-TESTE');
      assert.ok(has(issuesOf({ ...base, DB_SSL_CA_FILE: file }), 'DB_SSL_CA_FILE', 'conflict'));
      assert.ok(has(issuesOf({ ...base, DB_SSL_MODE: 'verify-full', DB_SSL_CA_FILE: join(dir, 'x') }), 'DB_SSL_CA_FILE', 'unreadable'));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('nunca expõe a senha em JSON, inspect, string ou mensagens de erro', () => {
    const c = loadDatabaseConfig(base);
    for (const rendered of [JSON.stringify(c), inspect(c, { depth: 6 }), `${c.password}`, String(c.password)]) {
      assert.ok(!rendered.includes(SECRET), 'a senha apareceu em uma representação');
    }
    const e = issuesOf({ ...base, DB_PORT: 'x', DB_HOST: '' });
    assert.ok(!e.message.includes(SECRET));
    assert.ok(!JSON.stringify(e.issues).includes(SECRET));
  });
});
