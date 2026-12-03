import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { DatabaseError } from '../database/errors.js';
import type { ServiceIdentity } from '../security/identity.js';

export interface Authenticator {
  authenticate(token: string): Promise<ServiceIdentity | null>;
}

/** Identidade autenticada, derivada da credencial. Nunca de cabecalho ou corpo informado pelo cliente. */
export function identityOf(res: Response): ServiceIdentity {
  return res.locals['serviceIdentity'] as ServiceIdentity;
}

const BEARER = /^Bearer ([^\s]+)$/i;

function unauthorized(res: Response): void {
  res.set('WWW-Authenticate', 'Bearer');
  res.status(401).json({ error: 'unauthorized' });
}

/**
 * Exige Authorization: Bearer <token> valido. Ausente, invalido, expirado e revogado
 * recebem a mesma resposta 401. Se o armazenamento de credenciais falhar, nega com 503:
 * nunca ha liberacao por fallback. O cabecalho Authorization nunca e registrado.
 */
export function requireServiceAuth(authenticator: Authenticator): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const header = req.headers.authorization;
    const token = header === undefined ? undefined : BEARER.exec(header)?.[1];
    if (token === undefined) {
      unauthorized(res);
      return;
    }

    let identity: ServiceIdentity | null;
    try {
      identity = await authenticator.authenticate(token);
    } catch (error) {
      if (error instanceof DatabaseError) {
        res.status(503).json({ error: 'service_unavailable' });
        return;
      }
      next(error);
      return;
    }

    if (identity === null) {
      unauthorized(res);
      return;
    }
    res.locals['serviceIdentity'] = identity;
    next();
  };
}
