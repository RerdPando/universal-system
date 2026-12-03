import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import pg from 'pg';

/** Variável obrigatória. Sem PostgreSQL de teste a integração fica BLOCKED: nada é simulado. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') {
    throw new Error(`BLOCKED: variável ${name} ausente. PostgreSQL de teste não configurado (.env).`);
  }
  return value;
}

/** Ambiente do processo com sobreposições; valor undefined remove a variável. */
export function envWith(overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete env[key];
    else env[key] = value;
  }
  return env;
}

/** Ambiente sem nenhuma variável de banco. */
export function envWithoutDatabase(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (!/^(DB_|MIGRATION_DB_|PG_ADMIN_|MIGRATIONS_DIR)/.test(key)) env[key] = value;
  }
  return env;
}

export async function adminClient(database = 'postgres'): Promise<pg.Client> {
  const client = new pg.Client({
    host: requireEnv('DB_HOST'),
    port: Number(requireEnv('DB_PORT')),
    database,
    user: requireEnv('PG_ADMIN_USER'),
    password: requireEnv('PG_ADMIN_PASSWORD'),
    ssl: false,
    connectionTimeoutMillis: 5_000,
  });
  await client.connect();
  return client;
}

/** Quantas conexões do servidor pertencem à application_name informada. */
export async function countConnections(applicationName: string): Promise<number> {
  const admin = await adminClient();
  try {
    const { rows } = await admin.query<{ n: string }>(
      'SELECT count(*) AS n FROM pg_stat_activity WHERE application_name = $1',
      [applicationName],
    );
    return Number(rows[0]?.n ?? 0);
  } finally {
    await admin.end();
  }
}

export function uniqueName(prefix: string): string {
  return `${prefix}_${randomBytes(4).toString('hex')}`;
}

/** Banco descartável pertencente à role de migração. Remover com drop(). */
export async function createThrowawayDatabase(): Promise<{ name: string; drop: () => Promise<void> }> {
  const name = uniqueName('cp_test');
  const owner = requireEnv('MIGRATION_DB_USER');
  const admin = await adminClient();
  try {
    await admin.query(`CREATE DATABASE ${name} OWNER ${owner}`);
  } finally {
    await admin.end();
  }
  return {
    name,
    drop: async () => {
      const a = await adminClient();
      try {
        await a.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      } finally {
        await a.end();
      }
    },
  };
}

/** Porta TCP livre onde, em seguida, ninguém escuta. */
export async function freePort(): Promise<number> {
  return await new Promise<number>((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address !== null ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}
