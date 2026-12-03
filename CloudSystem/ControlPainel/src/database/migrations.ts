import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Database } from './database.js';

/**
 * Convenção de migrações (somente avanço, sem "down"):
 *  - arquivos `NNNN_descricao.sql` (4+ dígitos, minúsculas, dígitos e _), aplicados em ordem numérica;
 *  - cada arquivo roda em UMA transação: não inclua BEGIN/COMMIT;
 *  - o SHA-256 do conteúdo (fim de linha normalizado para LF) é gravado em schema_migrations;
 *    alterar um arquivo já aplicado é erro;
 *  - uma migração nova com versão menor que a maior já aplicada é erro (fora de ordem);
 *  - um advisory lock serializa execuções concorrentes.
 * O ledger é criado pelo próprio mecanismo; migrações de negócio pertencem a etapas futuras.
 */

export type MigrationErrorCode =
  | 'MIGRATION_DIR_NOT_FOUND'
  | 'MIGRATION_INVALID_FILE'
  | 'MIGRATION_CHECKSUM_MISMATCH'
  | 'MIGRATION_MISSING_FILE'
  | 'MIGRATION_OUT_OF_ORDER'
  | 'MIGRATION_FAILED';

export class MigrationError extends Error {
  readonly code: MigrationErrorCode;
  readonly version: string | undefined;

  constructor(code: MigrationErrorCode, message: string, version?: string) {
    super(message);
    this.name = 'MigrationError';
    this.code = code;
    this.version = version;
  }
}

export interface MigrationFile {
  readonly version: string;
  readonly name: string;
  readonly sql: string;
  readonly checksum: string;
}

export interface MigrationResult {
  readonly applied: readonly string[];
  readonly alreadyApplied: number;
}

const FILE_NAME = /^(\d{4,})_([a-z0-9_]+)\.sql$/;
const LOCK_SQL = "SELECT pg_advisory_xact_lock(hashtextextended('controlplane:schema_migrations', 0))";
const LEDGER_SQL = `
  CREATE TABLE IF NOT EXISTS public.schema_migrations (
    version    text PRIMARY KEY,
    name       text NOT NULL,
    checksum   text NOT NULL CHECK (checksum ~ '^[0-9a-f]{64}$'),
    applied_at timestamptz NOT NULL DEFAULT now()
  )`;

const compareVersion = (a: string, b: string): number => {
  const x = BigInt(a);
  const y = BigInt(b);
  return x < y ? -1 : x > y ? 1 : 0;
};

export async function loadMigrationFiles(dir: string): Promise<MigrationFile[]> {
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    throw new MigrationError('MIGRATION_DIR_NOT_FOUND', 'Diretório de migrações inacessível');
  }

  const files: MigrationFile[] = [];
  const seen = new Set<string>();
  for (const entry of entries.filter((e) => e.endsWith('.sql')).sort()) {
    const match = FILE_NAME.exec(entry);
    if (match === null || match[1] === undefined || match[2] === undefined) {
      throw new MigrationError('MIGRATION_INVALID_FILE', `Nome de migração inválido: ${entry}`);
    }
    const version = String(BigInt(match[1]));
    if (seen.has(version)) {
      throw new MigrationError('MIGRATION_INVALID_FILE', `Versão duplicada: ${version}`, version);
    }
    seen.add(version);
    const sql = (await readFile(join(dir, entry), 'utf8')).replace(/\r\n/g, '\n');
    if (sql.trim() === '') {
      throw new MigrationError('MIGRATION_INVALID_FILE', `Migração vazia: ${entry}`, version);
    }
    files.push({
      version,
      name: match[2],
      sql,
      checksum: createHash('sha256').update(sql, 'utf8').digest('hex'),
    });
  }
  return files.sort((a, b) => compareVersion(a.version, b.version));
}

/** Aplica as migrações pendentes. Use um Database conectado com a credencial de migração. */
export async function runMigrations(db: Database, dir: string): Promise<MigrationResult> {
  const files = await loadMigrationFiles(dir);

  // Fase 1: cria o ledger e valida o estado já aplicado.
  const pending = await db.transaction(async (tx) => {
    await tx.query(LOCK_SQL);
    await tx.query(LEDGER_SQL);
    const { rows } = await tx.query<{ version: string; checksum: string }>(
      'SELECT version, checksum FROM public.schema_migrations',
    );
    const applied = new Map(rows.map((r) => [r.version, r.checksum]));

    for (const [version, checksum] of applied) {
      const file = files.find((f) => f.version === version);
      if (file === undefined) {
        throw new MigrationError(
          'MIGRATION_MISSING_FILE',
          `Migração ${version} aplicada não existe mais no diretório`,
          version,
        );
      }
      if (file.checksum !== checksum) {
        throw new MigrationError(
          'MIGRATION_CHECKSUM_MISMATCH',
          `Migração ${version} foi alterada após ser aplicada`,
          version,
        );
      }
    }

    const toApply = files.filter((f) => !applied.has(f.version));
    const highest = [...applied.keys()].sort(compareVersion).at(-1);
    if (highest !== undefined) {
      const late = toApply.find((f) => compareVersion(f.version, highest) < 0);
      if (late !== undefined) {
        throw new MigrationError(
          'MIGRATION_OUT_OF_ORDER',
          `Migração ${late.version} é anterior à última aplicada (${highest})`,
          late.version,
        );
      }
    }
    return { toApply, alreadyApplied: applied.size };
  });

  // Fase 2: uma transação por migração; o lock e a releitura do ledger tornam a execução concorrente segura.
  const applied: string[] = [];
  for (const file of pending.toApply) {
    const done = await db.transaction(async (tx) => {
      await tx.query(LOCK_SQL);
      const { rowCount } = await tx.query('SELECT 1 FROM public.schema_migrations WHERE version = $1', [
        file.version,
      ]);
      if ((rowCount ?? 0) > 0) return false; // aplicada por outra execução
      try {
        await tx.query(file.sql);
      } catch (error) {
        const pgCode = (error as { pgCode?: string }).pgCode;
        throw new MigrationError(
          'MIGRATION_FAILED',
          `Migração ${file.version} falhou${pgCode ? ` (${pgCode})` : ''}; transação revertida`,
          file.version,
        );
      }
      await tx.query('INSERT INTO public.schema_migrations (version, name, checksum) VALUES ($1, $2, $3)', [
        file.version,
        file.name,
        file.checksum,
      ]);
      return true;
    });
    if (done) applied.push(file.version);
  }

  return { applied, alreadyApplied: pending.alreadyApplied };
}
