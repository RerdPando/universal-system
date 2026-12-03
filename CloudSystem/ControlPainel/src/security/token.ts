import { createHash, randomBytes } from 'node:crypto';
import { Secret } from '../shared/secret.js';

/** 32 bytes aleatorios em base64url, sem preenchimento: sempre 43 caracteres. */
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;

export interface GeneratedToken {
  /** Valor em claro. Mostrar uma unica vez, na emissao; nunca persistir nem registrar. */
  readonly token: Secret;
  /** SHA-256 do token (32 bytes): unico valor guardado no banco. */
  readonly hash: Buffer;
}

export function generateToken(): GeneratedToken {
  const token = randomBytes(32).toString('base64url');
  return { token: new Secret(token), hash: hashToken(token) };
}

export function isWellFormedToken(value: string): boolean {
  return TOKEN_FORMAT.test(value);
}

/**
 * SHA-256 e suficiente aqui: o token tem 256 bits de entropia, entao nao ha ataque
 * de dicionario a mitigar (diferente de senhas humanas).
 */
export function hashToken(token: string): Buffer {
  return createHash('sha256').update(token, 'utf8').digest();
}
