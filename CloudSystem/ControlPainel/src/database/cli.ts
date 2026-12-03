import { resolve } from 'node:path';
import { loadDatabaseConfig } from '../config/database-config.js';
import { ConfigError } from '../config/errors.js';
import { Database } from './database.js';
import { DatabaseError } from './errors.js';
import { MigrationError, runMigrations } from './migrations.js';

/**
 * Uso: node --env-file=.env dist/src/database/cli.js <check|migrate>
 *
 * Códigos de saída: 0 ok · 1 uso/erro inesperado · 2 configuração inválida
 *                   3 banco indisponível/recusado · 4 falha de migração
 * Nenhuma saída contém credenciais. Sem retentativas.
 */
async function main(command: string | undefined): Promise<number> {
  if (command !== 'check' && command !== 'migrate') {
    console.error('Uso: cli <check|migrate>');
    return 1;
  }

  let db: Database | undefined;
  try {
    const role = command === 'migrate' ? 'migration' : 'runtime';
    const config = loadDatabaseConfig(process.env, role);
    db = await Database.start(config, {
      applicationName: role === 'migration' ? 'controlplane-migrator' : 'controlplane',
    });

    if (command === 'check') {
      console.log(`ok database=${config.database} user=${config.user} target=${config.host}:${config.port}`);
    } else {
      const dir = resolve(process.cwd(), process.env['MIGRATIONS_DIR'] ?? 'migrations');
      const result = await runMigrations(db, dir);
      console.log(`ok aplicadas=${result.applied.length} ja_aplicadas=${result.alreadyApplied}`);
      for (const version of result.applied) console.log(`  aplicada ${version}`);
    }
    return 0;
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      return 2;
    }
    if (error instanceof DatabaseError) {
      console.error(`${error.code}: ${error.message}`);
      return 3;
    }
    if (error instanceof MigrationError) {
      console.error(`${error.code}: ${error.message}`);
      return 4;
    }
    console.error('Erro inesperado');
    return 1;
  } finally {
    await db?.close();
  }
}

process.exitCode = await main(process.argv[2]);
