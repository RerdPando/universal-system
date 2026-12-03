import path from 'node:path';
import { request as httpRequest } from 'node:http';
import type pg from 'pg';
import { loadDatabaseConfig, type DatabaseConfig } from '../../src/config/database-config.js';
import { Database } from '../../src/database/database.js';
import { runMigrations } from '../../src/database/migrations.js';
import { CredentialAdmin } from '../../src/security/credential-admin.js';
import { adminClient, createThrowawayDatabase, envWith } from './pg.js';

export interface HttpResult {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
}

/** Requisicao HTTP real em 127.0.0.1 (sem fetch, para controlar cabecalhos exatamente). */
export function httpCall(
  port: number,
  opts: { method?: string; path?: string; headers?: Record<string, string>; body?: string } = {},
): Promise<HttpResult> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = { ...(opts.headers ?? {}) };
    if (opts.body !== undefined) headers['Content-Length'] = String(Buffer.byteLength(opts.body));
    const req = httpRequest(
      { host: '127.0.0.1', port, method: opts.method ?? 'GET', path: opts.path ?? '/api/v1/services/auth/check', headers, agent: false },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () =>
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }),
        );
      },
    );
    req.on('error', reject);
    if (opts.body !== undefined) req.write(opts.body);
    req.end();
  });
}

export const HTTPS = { 'X-Forwarded-Proto': 'https' } as const;

export const bearer = (token: string, extra: Record<string, string> = {}): Record<string, string> => ({
  ...HTTPS,
  Authorization: `Bearer ${token}`,
  ...extra,
});

/** Texto completo de uma resposta (status, cabecalhos e corpo), para busca de vazamento. */
export const dump = (r: HttpResult): string => JSON.stringify({ s: r.status, h: r.headers, b: r.body });

export interface TestDb {
  readonly name: string;
  readonly migrator: Database;
  readonly credentials: CredentialAdmin;
  env(overrides?: Record<string, string | undefined>): NodeJS.ProcessEnv;
  runtimeConfig(overrides?: Record<string, string | undefined>): DatabaseConfig;
  admin(): Promise<pg.Client>;
  /** Todas as linhas das duas tabelas, serializadas. */
  dumpTables(): Promise<string>;
  teardown(): Promise<void>;
}

/** Banco descartavel ja migrado, com administracao de credenciais (role de migracao). */
export async function setupDb(): Promise<TestDb> {
  const dbase = await createThrowawayDatabase();
  const env = (o: Record<string, string | undefined> = {}): NodeJS.ProcessEnv => envWith({ DB_NAME: dbase.name, ...o });
  let migrator: Database | undefined;
  try {
    migrator = await Database.start(loadDatabaseConfig(env(), 'migration'), {
      applicationName: 'controlplane-migrator-test',
    });
    await runMigrations(migrator, path.resolve('migrations'));
  } catch (error) {
    await migrator?.close();
    await dbase.drop();
    throw error;
  }
  const m = migrator;
  return {
    name: dbase.name,
    migrator: m,
    credentials: new CredentialAdmin(m),
    env,
    runtimeConfig: (o) => loadDatabaseConfig(env(o), 'runtime'),
    admin: () => adminClient(dbase.name),
    dumpTables: async () => {
      const c = await adminClient(dbase.name);
      try {
        const a = await c.query('SELECT * FROM public.service_identities');
        const b = await c.query('SELECT * FROM public.service_credentials');
        return JSON.stringify({ identities: a.rows, credentials: b.rows });
      } finally {
        await c.end();
      }
    },
    teardown: async () => {
      await m.close();
      await dbase.drop();
    },
  };
}
