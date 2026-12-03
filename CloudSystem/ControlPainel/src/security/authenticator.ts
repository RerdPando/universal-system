import type { Queryable } from '../database/database.js';
import { isServiceType, type ServiceIdentity } from './identity.js';
import { hashToken, isWellFormedToken } from './token.js';

/**
 * Valida tokens de servico (somente leitura, role de execucao).
 * A identidade vem do registro vinculado ao hash do token. Falha de banco propaga
 * DatabaseError: quem chama deve negar o acesso, nunca liberar por fallback.
 */
export class CredentialAuthenticator {
  readonly #db: Queryable;

  constructor(db: Queryable) {
    this.#db = db;
  }

  /** Retorna a identidade, ou null se o token for malformado, desconhecido, expirado ou revogado. */
  async authenticate(token: string): Promise<ServiceIdentity | null> {
    if (!isWellFormedToken(token)) return null;

    // O relogio e o do banco (UTC, unico para todas as instancias do CP).
    const { rows } = await this.#db.query<{ instance_id: string; service_type: string }>(
      `SELECT i.instance_id, i.service_type
         FROM public.service_credentials c
         JOIN public.service_identities i ON i.id = c.identity_id
        WHERE c.token_hash = $1
          AND c.revoked_at IS NULL
          AND c.expires_at > now()`,
      [hashToken(token)],
    );

    const row = rows[0];
    if (row === undefined || !isServiceType(row.service_type)) return null;
    return { instanceId: row.instance_id, serviceType: row.service_type };
  }
}
