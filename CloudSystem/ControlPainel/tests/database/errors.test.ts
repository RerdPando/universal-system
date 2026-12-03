import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { classifyDatabaseError, DatabaseError } from '../../src/database/errors.js';

const classify = (err: unknown): DatabaseError => classifyDatabaseError(err, 'host:5432');

describe('classifyDatabaseError', () => {
  it('mapeia autenticação, rede, desligamento e TLS', () => {
    assert.equal(classify({ code: '28P01' }).code, 'DB_AUTH_FAILED');
    assert.equal(classify({ code: '28000' }).code, 'DB_AUTH_FAILED');
    for (const code of ['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', '57P01', '57P02', '57P03', '53300', '08006', '3D000']) {
      assert.equal(classify({ code }).code, 'DB_UNAVAILABLE', code);
    }
    assert.equal(classify({ message: 'timeout exceeded when trying to connect' }).code, 'DB_UNAVAILABLE');
    assert.equal(classify({ message: 'Connection terminated unexpectedly' }).code, 'DB_UNAVAILABLE');
    for (const code of ['DEPTH_ZERO_SELF_SIGNED_CERT', 'CERT_HAS_EXPIRED', 'ERR_TLS_CERT_ALTNAME_INVALID']) {
      assert.equal(classify({ code }).code, 'DB_TLS_FAILED', code);
    }
    assert.equal(classify({ message: 'The server does not support SSL connections' }).code, 'DB_TLS_FAILED');
  });

  it('o restante é DB_QUERY_FAILED e preserva apenas o código pg', () => {
    const e = classify({ code: '23505', message: 'duplicate key value violates unique constraint (email)=(segredo@x)' });
    assert.equal(e.code, 'DB_QUERY_FAILED');
    assert.equal(e.pgCode, '23505');
    assert.ok(!e.message.includes('segredo'));
    assert.equal(classify(undefined).code, 'DB_QUERY_FAILED');
  });

  it('não reclassifica um DatabaseError existente', () => {
    const original = new DatabaseError('DB_CLOSED', 'x');
    assert.equal(classify(original), original);
  });
});
