import express, { type NextFunction, type Request, type Response } from 'express';
import { identityOf, requireServiceAuth, type Authenticator } from './auth-middleware.js';

export interface AppOptions {
  readonly authenticator: Authenticator;
  readonly bodyLimitBytes: number;
  /** "trust proxy" do Express: somente o proxy local autorizado (Caddy). */
  readonly trustedProxy: string;
  /** Recebe apenas o nome/codigo do erro, nunca mensagem, cabecalhos ou corpo. */
  readonly onError?: (summary: string) => void;
}

function summarize(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const e = error as { name?: unknown; code?: unknown };
    const name = typeof e.name === 'string' ? e.name : 'Error';
    const code = typeof e.code === 'string' ? `:${e.code}` : '';
    return `${name}${code}`;
  }
  return 'Error';
}

/**
 * Aplicacao HTTP minima do CP. Unica rota: GET /api/v1/services/auth/check, de homologacao.
 * Sem CORS, sem sessao, sem cookies, sem login humano.
 */
export function createApp(options: AppOptions): express.Express {
  const app = express();
  const onError =
    options.onError ??
    ((summary: string): void => {
      console.error(`[api] erro interno: ${summary}`);
    });

  app.disable('x-powered-by');
  app.set('etag', false);
  // Cabecalhos encaminhados so valem se vierem do proxy autorizado.
  app.set('trust proxy', options.trustedProxy);

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    next();
  });

  // Sem fallback para HTTP em texto claro: o Caddy encerra o TLS e informa o protocolo.
  // Requisicao que nao veio por HTTPS nao chega a autenticacao.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (!req.secure) {
      res.status(400).json({ error: 'https_required' });
      return;
    }
    next();
  });

  const auth = requireServiceAuth(options.authenticator);
  const api = express.Router();
  api.use(auth);
  api.use(express.json({ limit: options.bodyLimitBytes }));
  api.get('/services/auth/check', (_req: Request, res: Response) => {
    const identity = identityOf(res);
    res.json({ instanceId: identity.instanceId, serviceType: identity.serviceType });
  });
  app.use('/api/v1', api);

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'not_found' });
  });

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const type = (error as { type?: unknown } | null)?.type;
    if (type === 'entity.too.large') {
      res.status(413).json({ error: 'payload_too_large' });
      return;
    }
    if (type === 'entity.parse.failed' || type === 'encoding.unsupported') {
      res.status(400).json({ error: 'bad_request' });
      return;
    }
    onError(summarize(error));
    if (!res.headersSent) res.status(500).json({ error: 'internal_error' });
  });

  return app;
}
