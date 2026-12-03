import { readFileSync } from 'node:fs';
import { Secret } from '../shared/secret.js';
import { ConfigError, type ConfigIssue } from './errors.js';

export type DatabaseRole = 'runtime' | 'migration';
export type SslMode = 'disable' | 'verify-full';

export interface DatabaseConfig {
  readonly host: string;
  readonly port: number;
  readonly database: string;
  readonly user: string;
  readonly password: Secret;
  readonly ssl: { readonly mode: SslMode; readonly ca?: string };
  readonly pool: {
    readonly max: number;
    readonly connectTimeoutMs: number;
    readonly idleTimeoutMs: number;
    readonly statementTimeoutMs: number;
  };
}

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

/** Loopback ou diretório de socket Unix: únicos destinos onde TLS pode ser desligado. */
export function isLocalHost(host: string): boolean {
  return LOOPBACK_HOSTS.has(host.toLowerCase()) || host.startsWith('/');
}

/**
 * Carrega e valida a configuração do PostgreSQL a partir de variáveis de ambiente.
 * Lança ConfigError (com nomes de variáveis, nunca valores) antes de qualquer conexão.
 *
 * Variáveis compartilhadas: DB_HOST, DB_PORT, DB_NAME, DB_SSL_MODE, DB_SSL_CA_FILE,
 * DB_CONNECTION_LIMIT, DB_CONNECT_TIMEOUT_MS, DB_IDLE_TIMEOUT_MS, DB_STATEMENT_TIMEOUT_MS.
 * Credencial 'runtime': DB_USER + (DB_PASSWORD | DB_PASSWORD_FILE).
 * Credencial 'migration': MIGRATION_DB_USER + (MIGRATION_DB_PASSWORD | MIGRATION_DB_PASSWORD_FILE).
 */
export function loadDatabaseConfig(
  env: NodeJS.ProcessEnv,
  role: DatabaseRole = 'runtime',
): DatabaseConfig {
  const issues: ConfigIssue[] = [];
  const add = (variable: string, problem: ConfigIssue['problem'], hint?: string): void => {
    issues.push(hint === undefined ? { variable, problem } : { variable, problem, hint });
  };
  const raw = (name: string): string | undefined => {
    const v = env[name]?.trim();
    return v === undefined || v === '' ? undefined : v;
  };

  const integer = (name: string, def: number, min: number, max: number): number => {
    const v = raw(name);
    if (v === undefined) return def;
    if (!/^\d+$/.test(v)) {
      add(name, 'invalid', 'inteiro positivo esperado');
      return def;
    }
    const n = Number(v);
    if (n < min || n > max) {
      add(name, 'invalid', `valor fora do intervalo ${min}-${max}`);
      return def;
    }
    return n;
  };

  const identifier = (name: string): string => {
    const v = raw(name);
    if (v === undefined) {
      add(name, 'missing');
      return '';
    }
    if (!IDENTIFIER.test(v)) {
      add(name, 'invalid', 'use letras, dígitos e _ (até 63 caracteres)');
      return '';
    }
    return v;
  };

  // Destino
  const host = raw('DB_HOST') ?? '';
  if (host === '') add('DB_HOST', 'missing');
  const port = integer('DB_PORT', 5432, 1, 65535);
  const database = identifier('DB_NAME');

  // Credencial
  const userVar = role === 'migration' ? 'MIGRATION_DB_USER' : 'DB_USER';
  const passVar = role === 'migration' ? 'MIGRATION_DB_PASSWORD' : 'DB_PASSWORD';
  const passFileVar = `${passVar}_FILE`;
  const user = identifier(userVar);

  let password = '';
  const inlinePassword = env[passVar];
  const passwordFile = raw(passFileVar);
  if (inlinePassword !== undefined && inlinePassword !== '' && passwordFile !== undefined) {
    add(passVar, 'conflict', `defina apenas ${passVar} ou ${passFileVar}`);
  } else if (passwordFile !== undefined) {
    try {
      password = readFileSync(passwordFile, 'utf8').replace(/\r?\n$/, '');
    } catch {
      add(passFileVar, 'unreadable', 'arquivo de senha inacessível');
    }
    if (password === '' && !issues.some((i) => i.variable === passFileVar)) {
      add(passFileVar, 'invalid', 'arquivo de senha vazio');
    }
  } else if (inlinePassword !== undefined && inlinePassword !== '') {
    password = inlinePassword;
  } else {
    add(passVar, 'missing', `defina ${passVar} ou ${passFileVar}`);
  }

  // TLS: falha fechada. Sem DB_SSL_MODE explícito vale verify-full.
  const modeRaw = raw('DB_SSL_MODE') ?? 'verify-full';
  let mode: SslMode = 'verify-full';
  if (modeRaw === 'disable' || modeRaw === 'verify-full') {
    mode = modeRaw;
  } else {
    add('DB_SSL_MODE', 'invalid', "use 'verify-full' ou 'disable' (somente local)");
  }
  if (mode === 'disable' && host !== '' && !isLocalHost(host)) {
    add('DB_SSL_MODE', 'not_allowed', "TLS não pode ser desabilitado para host remoto");
  }
  let ca: string | undefined;
  const caFile = raw('DB_SSL_CA_FILE');
  if (caFile !== undefined) {
    if (mode === 'disable') {
      add('DB_SSL_CA_FILE', 'conflict', "incompatível com DB_SSL_MODE=disable");
    } else {
      try {
        ca = readFileSync(caFile, 'utf8');
      } catch {
        add('DB_SSL_CA_FILE', 'unreadable', 'arquivo de CA inacessível');
      }
    }
  }

  // Limites (padrões conservadores; o de statement é maior na migração, que executa DDL)
  const max = integer('DB_CONNECTION_LIMIT', 10, 1, 50);
  const connectTimeoutMs = integer('DB_CONNECT_TIMEOUT_MS', 5_000, 100, 60_000);
  const idleTimeoutMs = integer('DB_IDLE_TIMEOUT_MS', 30_000, 1_000, 600_000);
  const statementTimeoutMs = integer(
    'DB_STATEMENT_TIMEOUT_MS',
    role === 'migration' ? 120_000 : 15_000,
    100,
    600_000,
  );

  if (issues.length > 0) throw new ConfigError(issues);

  return {
    host,
    port,
    database,
    user,
    password: new Secret(password),
    ssl: ca === undefined ? { mode } : { mode, ca },
    pool: { max, connectTimeoutMs, idleTimeoutMs, statementTimeoutMs },
  };
}
