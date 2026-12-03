import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { loadDatabaseConfig } from '../../src/config/database-config.js';
import { Database } from '../../src/database/database.js';
import { MigrationError, runMigrations } from '../../src/database/migrations.js';
import { createThrowawayDatabase, envWith } from '../helpers/pg.js';

interface Scenario {
  dir: string;
  open: () => Promise<Database>;
  write: (file: string, sql: string) => void;
}

/** Banco descartável + diretório de migrações temporário. Tudo é removido ao final. */
async function withScenario(fn: (s: Scenario) => Promise<void>): Promise<void> {
  const database = await createThrowawayDatabase();
  const dir = mkdtempSync(join(tmpdir(), 'cp-mig-'));
  const opened: Database[] = [];
  try {
    await fn({
      dir,
      open: async () => {
        const config = loadDatabaseConfig(envWith({ DB_NAME: database.name }), 'migration');
        const db = await Database.start(config, { applicationName: 'controlplane-migrator-test' });
        opened.push(db);
        return db;
      },
      write: (file, sql) => writeFileSync(join(dir, file), sql),
    });
  } finally {
    await Promise.all(opened.map((db) => db.close()));
    rmSync(dir, { recursive: true, force: true });
    await database.drop();
  }
}

async function migrationError(promise: Promise<unknown>): Promise<MigrationError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof MigrationError, `esperava MigrationError, recebeu ${String(error)}`);
    return error;
  }
  assert.fail('esperava MigrationError');
}

const tableExists = async (db: Database, name: string): Promise<boolean> =>
  ((await db.query('SELECT 1 FROM pg_tables WHERE schemaname = $1 AND tablename = $2', ['public', name])).rowCount ?? 0) > 0;

describe('migrações (PostgreSQL real, banco descartável)', () => {
  it('diretório vazio só cria o ledger, sem tabelas de negócio', async () => {
    await withScenario(async (s) => {
      const db = await s.open();
      const result = await runMigrations(db, s.dir);
      assert.deepEqual(result, { applied: [], alreadyApplied: 0 });
      const tables = await db.query<{ tablename: string }>("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
      assert.deepEqual(tables.rows.map((r) => r.tablename), ['schema_migrations']);
    });
  });

  it('aplica em ordem, é idempotente e registra checksum', async () => {
    await withScenario(async (s) => {
      s.write('0001_cria_sonda.sql', 'CREATE TABLE sonda (id int PRIMARY KEY);');
      s.write('0002_insere_sonda.sql', 'INSERT INTO sonda (id) VALUES (1);');
      const db = await s.open();
      assert.deepEqual(await runMigrations(db, s.dir), { applied: ['1', '2'], alreadyApplied: 0 });
      assert.deepEqual(await runMigrations(db, s.dir), { applied: [], alreadyApplied: 2 });
      const ledger = await db.query<{ version: string; name: string; checksum: string }>(
        'SELECT version, name, checksum FROM public.schema_migrations ORDER BY version::int',
      );
      assert.deepEqual(ledger.rows.map((r) => [r.version, r.name]), [['1', 'cria_sonda'], ['2', 'insere_sonda']]);
      assert.match(ledger.rows[0]?.checksum ?? '', /^[0-9a-f]{64}$/);
    });
  });

  it('o checksum ignora diferença de fim de linha (CRLF x LF)', async () => {
    await withScenario(async (s) => {
      s.write('0001_a.sql', 'CREATE TABLE a (id int);\r\n');
      const db = await s.open();
      await runMigrations(db, s.dir);
      s.write('0001_a.sql', 'CREATE TABLE a (id int);\n');
      assert.deepEqual(await runMigrations(db, s.dir), { applied: [], alreadyApplied: 1 });
    });
  });

  it('rejeita migração alterada depois de aplicada', async () => {
    await withScenario(async (s) => {
      s.write('0001_a.sql', 'CREATE TABLE a (id int);');
      const db = await s.open();
      await runMigrations(db, s.dir);
      s.write('0001_a.sql', 'CREATE TABLE a (id int, extra int);');
      assert.equal((await migrationError(runMigrations(db, s.dir))).code, 'MIGRATION_CHECKSUM_MISMATCH');
    });
  });

  it('rejeita migração aplicada cujo arquivo desapareceu', async () => {
    await withScenario(async (s) => {
      s.write('0001_a.sql', 'CREATE TABLE a (id int);');
      const db = await s.open();
      await runMigrations(db, s.dir);
      rmSync(join(s.dir, '0001_a.sql'));
      assert.equal((await migrationError(runMigrations(db, s.dir))).code, 'MIGRATION_MISSING_FILE');
    });
  });

  it('rejeita migração nova com versão anterior à última aplicada', async () => {
    await withScenario(async (s) => {
      s.write('0002_b.sql', 'CREATE TABLE b (id int);');
      const db = await s.open();
      await runMigrations(db, s.dir);
      s.write('0001_a.sql', 'CREATE TABLE a (id int);');
      assert.equal((await migrationError(runMigrations(db, s.dir))).code, 'MIGRATION_OUT_OF_ORDER');
      assert.equal(await tableExists(db, 'a'), false);
    });
  });

  it('falha em uma migração reverte a transação e não grava no ledger', async () => {
    await withScenario(async (s) => {
      s.write('0001_a.sql', 'CREATE TABLE a (id int);');
      s.write('0002_ruim.sql', 'CREATE TABLE b (id int); SELECT coluna_inexistente FROM a;');
      const db = await s.open();
      const e = await migrationError(runMigrations(db, s.dir));
      assert.equal(e.code, 'MIGRATION_FAILED');
      assert.equal(e.version, '2');
      assert.equal(await tableExists(db, 'a'), true, 'a migração 1 já confirmada permanece');
      assert.equal(await tableExists(db, 'b'), false, 'DDL da migração 2 deve ter sido revertido');
      const ledger = await db.query<{ version: string }>('SELECT version FROM public.schema_migrations');
      assert.deepEqual(ledger.rows.map((r) => r.version), ['1']);
    });
  });

  it('valida nomes de arquivo e diretório', async () => {
    await withScenario(async (s) => {
      const db = await s.open();
      s.write('1_curto.sql', 'SELECT 1;');
      assert.equal((await migrationError(runMigrations(db, s.dir))).code, 'MIGRATION_INVALID_FILE');
      rmSync(join(s.dir, '1_curto.sql'));
      s.write('0001_a.sql', 'SELECT 1;');
      s.write('00001_b.sql', 'SELECT 1;');
      assert.equal((await migrationError(runMigrations(db, s.dir))).code, 'MIGRATION_INVALID_FILE'); // versão duplicada
      rmSync(join(s.dir, '00001_b.sql'));
      s.write('0002_vazio.sql', '   \n');
      assert.equal((await migrationError(runMigrations(db, s.dir))).code, 'MIGRATION_INVALID_FILE');
      assert.equal(
        (await migrationError(runMigrations(db, join(s.dir, 'nao-existe')))).code,
        'MIGRATION_DIR_NOT_FOUND',
      );
    });
  });

  it('execuções concorrentes aplicam cada migração exatamente uma vez', async () => {
    await withScenario(async (s) => {
      mkdirSync(s.dir, { recursive: true });
      s.write('0001_a.sql', 'CREATE TABLE a (id int);');
      s.write('0002_b.sql', 'CREATE TABLE b (id int);');
      const [d1, d2, d3] = await Promise.all([s.open(), s.open(), s.open()]);
      assert.ok(d1 && d2 && d3);
      const results = await Promise.all([runMigrations(d1, s.dir), runMigrations(d2, s.dir), runMigrations(d3, s.dir)]);
      const appliedTotal = results.reduce((n, r) => n + r.applied.length, 0);
      assert.equal(appliedTotal, 2, 'cada migração deve ser aplicada uma única vez');
      const ledger = await d1.query('SELECT 1 FROM public.schema_migrations');
      assert.equal(ledger.rowCount, 2);
    });
  });

  it('a role de execução não acessa o ledger (privilégio mínimo)', async () => {
    await withScenario(async (s) => {
      const migrator = await s.open();
      await runMigrations(migrator, s.dir);
      const database = (await migrator.query<{ d: string }>('SELECT current_database() AS d')).rows[0]?.d;
      const runtime = await Database.start(loadDatabaseConfig(envWith({ DB_NAME: database })), {
        applicationName: 'controlplane-runtime-test',
      });
      try {
        await assert.rejects(runtime.query('SELECT * FROM public.schema_migrations'), (error: unknown) => {
          return (error as { pgCode?: string }).pgCode === '42501';
        });
      } finally {
        await runtime.close();
      }
    });
  });
});
