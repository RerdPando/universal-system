export type DatabaseErrorCode =
  | 'DB_UNAVAILABLE'
  | 'DB_AUTH_FAILED'
  | 'DB_TLS_FAILED'
  | 'DB_PRIVILEGE_VIOLATION'
  | 'DB_QUERY_FAILED'
  | 'DB_CLOSED';

/**
 * Erro identificável de banco. A mensagem é fixa e nunca inclui texto do servidor
 * (que pode conter dados de linha) nem credenciais. O código do PostgreSQL fica em pgCode.
 */
export class DatabaseError extends Error {
  readonly code: DatabaseErrorCode;
  readonly pgCode: string | undefined;

  constructor(code: DatabaseErrorCode, message: string, pgCode?: string) {
    super(message);
    this.name = 'DatabaseError';
    this.code = code;
    this.pgCode = pgCode;
  }
}

const NETWORK_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EAI_AGAIN',
  'EPIPE',
  'ENOENT',
]);

const TLS_CODES = new Set([
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'CERT_HAS_EXPIRED',
  'CERT_NOT_YET_VALID',
  'ERR_TLS_CERT_ALTNAME_INVALID',
  'HOSTNAME_MISMATCH',
]);

/** Converte qualquer falha do driver em DatabaseError, sem repassar a mensagem original. */
export function classifyDatabaseError(err: unknown, target: string): DatabaseError {
  if (err instanceof DatabaseError) return err;
  const e = (err ?? {}) as { code?: unknown; message?: unknown };
  const code = typeof e.code === 'string' ? e.code : undefined;
  const message = typeof e.message === 'string' ? e.message : '';

  if (code === '28P01' || code === '28000') {
    return new DatabaseError('DB_AUTH_FAILED', `Autenticação recusada pelo PostgreSQL em ${target}`, code);
  }
  if (code !== undefined && (TLS_CODES.has(code) || code.startsWith('ERR_SSL'))) {
    return new DatabaseError('DB_TLS_FAILED', `Falha de TLS ao conectar em ${target}`, code);
  }
  if (/does not support SSL/i.test(message)) {
    return new DatabaseError('DB_TLS_FAILED', `Servidor em ${target} não oferece TLS`, code);
  }
  if (
    (code !== undefined && (NETWORK_CODES.has(code) || code.startsWith('08'))) ||
    code === '57P01' || // admin_shutdown
    code === '57P02' || // crash_shutdown
    code === '57P03' || // cannot_connect_now
    code === '53300' ||
    code === '3D000' ||
    /timeout exceeded when trying to connect|Connection terminated|Connection timeout/i.test(message)
  ) {
    return new DatabaseError('DB_UNAVAILABLE', `PostgreSQL indisponível em ${target}`, code);
  }
  return new DatabaseError('DB_QUERY_FAILED', 'Falha na execução da consulta', code);
}
