import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createThrowawayDatabase, envWith, envWithoutDatabase, freePort, requireEnv } from '../helpers/pg.js';

const CLI = fileURLToPath(new URL('../../src/database/cli.js', import.meta.url));

interface Outcome {
  code: number | null;
  stdout: string;
  stderr: string;
  ms: number;
  timedOut: boolean;
}

/** Executa a CLI como processo real. O timeout detecta processo pendurado (pool não encerrado). */
function run(command: string, env: NodeJS.ProcessEnv): Promise<Outcome> {
  const started = Date.now();
  return new Promise((resolve) => {
    execFile(process.execPath, [CLI, command], { env, timeout: 20_000 }, (error, stdout, stderr) => {
      const e = error as (Error & { code?: number | string; killed?: boolean }) | null;
      resolve({
        code: e === null ? 0 : typeof e.code === 'number' ? e.code : null,
        stdout,
        stderr,
        ms: Date.now() - started,
        timedOut: e?.killed === true,
      });
    });
  });
}

const noSecrets = (o: Outcome): void => {
  const out = `${o.stdout}\n${o.stderr}`;
  for (const name of ['DB_PASSWORD', 'MIGRATION_DB_PASSWORD', 'PG_ADMIN_PASSWORD']) {
    assert.ok(!out.includes(requireEnv(name)), `${name} apareceu na saída`);
  }
};

describe('CLI de banco (processo real)', () => {
  it('check: conecta, imprime o resumo e encerra sozinho (exit 0)', async () => {
    const o = await run('check', envWith());
    assert.equal(o.timedOut, false, 'o processo ficou pendurado');
    assert.equal(o.code, 0, o.stderr);
    assert.match(o.stdout, /^ok database=\S+ user=cp_app target=\S+/);
    noSecrets(o);
  });

  it('configuração ausente interrompe a inicialização (exit 2) sem tentar conectar', async () => {
    const o = await run('check', envWithoutDatabase());
    assert.equal(o.code, 2);
    assert.match(o.stderr, /DB_HOST/);
    assert.ok(o.ms < 5_000);
    noSecrets(o);
  });

  it('credencial incorreta falha de forma controlada (exit 3, DB_AUTH_FAILED)', async () => {
    const o = await run('check', envWith({ DB_PASSWORD: 'senha-errada-de-teste' }));
    assert.equal(o.code, 3);
    assert.match(o.stderr, /DB_AUTH_FAILED/);
    assert.ok(!o.stderr.includes('senha-errada-de-teste'));
    noSecrets(o);
  });

  it('banco indisponível falha de forma controlada, sem laço (exit 3, DB_UNAVAILABLE)', async () => {
    const o = await run('check', envWith({ DB_PORT: String(await freePort()) }));
    assert.equal(o.timedOut, false);
    assert.equal(o.code, 3);
    assert.match(o.stderr, /DB_UNAVAILABLE/);
    assert.ok(o.ms < 8_000, `demorou ${o.ms} ms`);
    noSecrets(o);
  });

  it('superusuário é recusado (exit 3, DB_PRIVILEGE_VIOLATION)', async () => {
    const o = await run('check', envWith({ DB_USER: requireEnv('PG_ADMIN_USER'), DB_PASSWORD: requireEnv('PG_ADMIN_PASSWORD') }));
    assert.equal(o.code, 3);
    assert.match(o.stderr, /DB_PRIVILEGE_VIOLATION/);
    noSecrets(o);
  });

  it('comando inválido retorna exit 1', async () => {
    const o = await run('apagar-tudo', envWith());
    assert.equal(o.code, 1);
  });

  it('migrate: cria o ledger em banco descartável e encerra (exit 0)', async () => {
    const database = await createThrowawayDatabase();
    const dir = mkdtempSync(join(tmpdir(), 'cp-cli-'));
    try {
      const env = envWith({ DB_NAME: database.name, MIGRATIONS_DIR: dir });
      const first = await run('migrate', env);
      assert.equal(first.code, 0, first.stderr);
      assert.match(first.stdout, /ok aplicadas=0 ja_aplicadas=0/);
      noSecrets(first);
      const second = await run('migrate', env);
      assert.equal(second.code, 0, second.stderr);
    } finally {
      rmSync(dir, { recursive: true, force: true });
      await database.drop();
    }
  });

  it('migrate: diretório inexistente falha com exit 4', async () => {
    const database = await createThrowawayDatabase();
    try {
      const o = await run('migrate', envWith({ DB_NAME: database.name, MIGRATIONS_DIR: join(tmpdir(), 'cp-nao-existe-xyz') }));
      assert.equal(o.code, 4);
      assert.match(o.stderr, /MIGRATION_DIR_NOT_FOUND/);
    } finally {
      await database.drop();
    }
  });
});
