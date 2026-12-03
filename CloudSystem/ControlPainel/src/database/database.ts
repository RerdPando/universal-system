import pg from 'pg';
import type { QueryResult, QueryResultRow } from 'pg';
import type { DatabaseConfig } from '../config/database-config.js';
import { classifyDatabaseError, DatabaseError } from './errors.js';

export interface Queryable {
  query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: readonly unknown[],
  ): Promise<QueryResult<R>>;
}

export interface DatabaseOptions {
  /** Aparece em pg_stat_activity. Útil para diagnóstico e testes. */
  readonly applicationName?: string;
  /** Erro em conexão ociosa do pool. O padrão registra apenas a mensagem segura. */
  readonly onIdleError?: (error: DatabaseError) => void;
}

/**
 * Acesso ao PostgreSQL exclusivo do CP: um pool por processo, limites e timeouts
 * explícitos, consultas parametrizadas e encerramento idempotente.
 * Sem retentativas: indisponibilidade vira DatabaseError imediatamente.
 */
export class Database implements Queryable {
  readonly #pool: pg.Pool;
  readonly #target: string;
  #closed = false;

  private constructor(config: DatabaseConfig, options: DatabaseOptions) {
    this.#target = `${config.host}:${config.port}`;
    const onIdleError =
      options.onIdleError ??
      ((error: DatabaseError): void => {
        console.error(`[database] ${error.code}: ${error.message}`);
      });

    this.#pool = new pg.Pool({
      host: config.host,
      port: config.port,
      database: config.database,
      user: config.user,
      password: config.password.reveal(),
      ssl:
        config.ssl.mode === 'verify-full'
          ? { rejectUnauthorized: true, ...(config.ssl.ca === undefined ? {} : { ca: config.ssl.ca }) }
          : false,
      max: config.pool.max,
      connectionTimeoutMillis: config.pool.connectTimeoutMs,
      idleTimeoutMillis: config.pool.idleTimeoutMs,
      statement_timeout: config.pool.statementTimeoutMs,
      // Rede de segurança do lado do cliente, além do timeout do servidor.
      query_timeout: config.pool.statementTimeoutMs + 2_000,
      application_name: options.applicationName ?? 'controlplane',
      keepAlive: true,
    });

    // Sem este listener, erro em conexão ociosa derruba o processo.
    this.#pool.on('error', (err) => {
      onIdleError(classifyDatabaseError(err, this.#target));
    });
  }

  /** Cria o pool sem conectar. */
  static create(config: DatabaseConfig, options: DatabaseOptions = {}): Database {
    return new Database(config, options);
  }

  /**
   * Cria o pool e verifica a conexão. Em qualquer falha o pool é encerrado antes
   * de propagar o erro, para a inicialização não deixar conexões nem processos pendentes.
   */
  static async start(config: DatabaseConfig, options: DatabaseOptions = {}): Promise<Database> {
    const db = new Database(config, options);
    try {
      await db.verify();
      return db;
    } catch (error) {
      await db.close();
      throw error;
    }
  }

  /** SELECT 1 e recusa de usuário superusuário. */
  async verify(): Promise<void> {
    await this.query('SELECT 1 AS ok');
    const { rows } = await this.query<{ rolsuper: boolean }>(
      'SELECT rolsuper FROM pg_roles WHERE rolname = current_user',
    );
    if (rows[0]?.rolsuper !== false) {
      throw new DatabaseError(
        'DB_PRIVILEGE_VIOLATION',
        'O usuário de conexão não pode ser superusuário do PostgreSQL',
      );
    }
  }

  async query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    params: readonly unknown[] = [],
  ): Promise<QueryResult<R>> {
    this.#assertOpen();
    try {
      return await this.#pool.query<R>(text, [...params]);
    } catch (error) {
      throw classifyDatabaseError(error, this.#target);
    }
  }

  /**
   * Executa fn em uma transação. Erros de fn são repassados sem alteração;
   * falhas de conexão/BEGIN/COMMIT viram DatabaseError.
   */
  async transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T> {
    this.#assertOpen();
    let client: pg.PoolClient;
    try {
      client = await this.#pool.connect();
    } catch (error) {
      throw classifyDatabaseError(error, this.#target);
    }

    const tx: Queryable = {
      query: async <R extends QueryResultRow = QueryResultRow>(
        text: string,
        params: readonly unknown[] = [],
      ): Promise<QueryResult<R>> => {
        try {
          return await client.query<R>(text, [...params]);
        } catch (error) {
          throw classifyDatabaseError(error, this.#target);
        }
      },
    };

    let broken = false;
    try {
      await tx.query('BEGIN');
      const result = await fn(tx);
      await tx.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        broken = true; // conexão em estado incerto: descartar em vez de devolver ao pool
      }
      throw error;
    } finally {
      client.release(broken);
    }
  }

  /** Encerra o pool. Idempotente. */
  async close(): Promise<void> {
    if (this.#closed) return;
    this.#closed = true;
    await this.#pool.end();
  }

  #assertOpen(): void {
    if (this.#closed) throw new DatabaseError('DB_CLOSED', 'Pool de conexões já encerrado');
  }
}
