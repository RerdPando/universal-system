import type { Database } from '../database/database.js';
import type { Secret } from '../shared/secret.js';
import { isInstanceId, isServiceType, type ServiceType } from './identity.js';
import { generateToken } from './token.js';

export type CredentialErrorCode = 'INVALID_INPUT' | 'IDENTITY_TYPE_CONFLICT';

/** Erro de uso da administracao de credenciais. A mensagem nunca contem token. */
export class CredentialError extends Error {
  readonly code: CredentialErrorCode;

  constructor(code: CredentialErrorCode, message: string) {
    super(message);
    this.name = 'CredentialError';
    this.code = code;
  }
}

export interface IssuedCredential {
  readonly credentialId: string;
  readonly instanceId: string;
  readonly serviceType: ServiceType;
  readonly expiresAt: Date;
  /** Unica apresentacao do token em claro. */
  readonly token: Secret;
}

export type RevokeTarget = { readonly credentialId: string } | { readonly instanceId: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Emissao e revogacao de credenciais. Uso local do operador, com a credencial de
 * migracao (dona das tabelas). Nao ha endpoint publico equivalente.
 */
export class CredentialAdmin {
  readonly #db: Database;

  constructor(db: Database) {
    this.#db = db;
  }

  async issue(input: {
    readonly serviceType: string;
    readonly instanceId: string;
    readonly ttlDays: number;
  }): Promise<IssuedCredential> {
    const { serviceType, instanceId, ttlDays } = input;
    if (!isServiceType(serviceType)) {
      throw new CredentialError('INVALID_INPUT', 'Tipo de servico invalido: use CM, CMC ou CMD');
    }
    if (!isInstanceId(instanceId)) {
      throw new CredentialError('INVALID_INPUT', 'Identificador de instancia invalido');
    }
    if (!Number.isInteger(ttlDays) || ttlDays < 1 || ttlDays > 365) {
      throw new CredentialError('INVALID_INPUT', 'Validade invalida: use de 1 a 365 dias');
    }

    const generated = generateToken();
    return await this.#db.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO public.service_identities (instance_id, service_type)
         VALUES ($1, $2)
         ON CONFLICT (instance_id) DO NOTHING`,
        [instanceId, serviceType],
      );
      const identity = await tx.query<{ id: string; service_type: string }>(
        'SELECT id, service_type FROM public.service_identities WHERE instance_id = $1',
        [instanceId],
      );
      const row = identity.rows[0];
      if (row === undefined) throw new CredentialError('INVALID_INPUT', 'Identidade nao encontrada');
      if (row.service_type !== serviceType) {
        throw new CredentialError(
          'IDENTITY_TYPE_CONFLICT',
          'A instancia ja existe com outro tipo de servico; tokens nao sao compartilhados entre tipos',
        );
      }

      const credential = await tx.query<{ id: string; expires_at: Date }>(
        `INSERT INTO public.service_credentials (identity_id, token_hash, expires_at)
         VALUES ($1, $2, now() + make_interval(days => $3::int))
         RETURNING id, expires_at`,
        [row.id, generated.hash, ttlDays],
      );
      const created = credential.rows[0];
      if (created === undefined) throw new CredentialError('INVALID_INPUT', 'Falha ao emitir credencial');
      return {
        credentialId: created.id,
        instanceId,
        serviceType,
        expiresAt: created.expires_at,
        token: generated.token,
      };
    });
  }

  /** Revoga credenciais ativas. Retorna quantas foram revogadas (0 se ja revogadas ou inexistentes). */
  async revoke(target: RevokeTarget): Promise<number> {
    if ('credentialId' in target) {
      if (!UUID.test(target.credentialId)) {
        throw new CredentialError('INVALID_INPUT', 'Identificador de credencial invalido');
      }
      const result = await this.#db.query(
        'UPDATE public.service_credentials SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL',
        [target.credentialId],
      );
      return result.rowCount ?? 0;
    }
    if (!isInstanceId(target.instanceId)) {
      throw new CredentialError('INVALID_INPUT', 'Identificador de instancia invalido');
    }
    const result = await this.#db.query(
      `UPDATE public.service_credentials c
          SET revoked_at = now()
         FROM public.service_identities i
        WHERE i.id = c.identity_id AND i.instance_id = $1 AND c.revoked_at IS NULL`,
      [target.instanceId],
    );
    return result.rowCount ?? 0;
  }
}
