import { createApp } from '../api/app.js';
import { loadDatabaseConfig } from '../config/database-config.js';
import { loadHttpConfig } from '../config/http-config.js';
import { Database } from '../database/database.js';
import { CredentialAuthenticator } from '../security/authenticator.js';
import { listen, type RunningServer } from './server.js';

export interface ControlPlane {
  readonly server: RunningServer;
  /** Encerra primeiro o servidor (sem aceitar novas requisicoes) e depois o pool. Idempotente. */
  stop(): Promise<void>;
}

/**
 * Inicializacao: valida a configuracao, conecta ao PostgreSQL com a credencial de execucao
 * e so entao abre a porta. Configuracao invalida ou banco indisponivel interrompem a
 * inicializacao (ConfigError/DatabaseError) sem deixar pool nem porta abertos.
 */
export async function startControlPlane(
  env: NodeJS.ProcessEnv,
  options: {
    readonly onError?: (summary: string) => void;
    /** Nome da aplicacao em pg_stat_activity. Util para isolar o diagnostico de testes paralelos. */
    readonly applicationName?: string;
  } = {},
): Promise<ControlPlane> {
  const dbConfig = loadDatabaseConfig(env, 'runtime');
  const httpConfig = loadHttpConfig(env);

  const db = await Database.start(dbConfig, { applicationName: options.applicationName ?? 'controlplane' });
  try {
    const app = createApp({
      authenticator: new CredentialAuthenticator(db),
      bodyLimitBytes: httpConfig.bodyLimitBytes,
      trustedProxy: httpConfig.trustedProxy,
      ...(options.onError === undefined ? {} : { onError: options.onError }),
    });
    const server = await listen(app, httpConfig.host, httpConfig.port);

    let stopping: Promise<void> | undefined;
    return {
      server,
      stop: (): Promise<void> => {
        stopping ??= (async (): Promise<void> => {
          await server.close();
          await db.close();
        })();
        return stopping;
      },
    };
  } catch (error) {
    await db.close();
    throw error;
  }
}
