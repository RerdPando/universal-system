import { parseArgs } from 'node:util';
import { loadDatabaseConfig } from '../config/database-config.js';
import { ConfigError } from '../config/errors.js';
import { loadTokenConfig } from '../config/http-config.js';
import { Database } from '../database/database.js';
import { DatabaseError } from '../database/errors.js';
import { CredentialAdmin, CredentialError } from './credential-admin.js';

const USAGE = `Uso:
  cli issue  --type <CM|CMC|CMD> --instance <id> [--ttl-days <1-365>]
  cli revoke --credential <uuid>
  cli revoke --instance <id>   (revoga todas as credenciais ativas da instancia)`;

/**
 * Administracao local de credenciais de servico. Executada pelo operador no ambiente do CP,
 * com a credencial de migracao (dona das tabelas). Nao ha endpoint publico equivalente.
 *
 * Codigos de saida: 0 ok · 1 uso/erro inesperado · 2 configuracao invalida
 *                   3 banco indisponivel/recusado · 4 entrada invalida ou conflito
 * O token em claro sai somente em "issue", uma unica vez, na saida padrao.
 */
async function main(argv: readonly string[]): Promise<number> {
  const [command, ...rest] = argv;
  if (command !== 'issue' && command !== 'revoke') {
    console.error(USAGE);
    return 1;
  }

  let values: { type?: string; instance?: string; 'ttl-days'?: string; credential?: string };
  try {
    ({ values } = parseArgs({
      args: [...rest],
      options: {
        type: { type: 'string' },
        instance: { type: 'string' },
        'ttl-days': { type: 'string' },
        credential: { type: 'string' },
      },
      allowPositionals: false,
      strict: true,
    }));
  } catch {
    console.error(USAGE);
    return 1;
  }

  let db: Database | undefined;
  try {
    const dbConfig = loadDatabaseConfig(process.env, 'migration');
    const tokenConfig = loadTokenConfig(process.env);
    db = await Database.start(dbConfig, { applicationName: 'controlplane-credentials' });
    const admin = new CredentialAdmin(db);

    if (command === 'issue') {
      if (values.type === undefined || values.instance === undefined) {
        console.error(USAGE);
        return 1;
      }
      const ttlRaw = values['ttl-days'];
      if (ttlRaw !== undefined && !/^\d+$/.test(ttlRaw)) {
        console.error('Validade invalida: use de 1 a 365 dias');
        return 4;
      }
      const issued = await admin.issue({
        serviceType: values.type,
        instanceId: values.instance,
        ttlDays: ttlRaw === undefined ? tokenConfig.ttlDays : Number(ttlRaw),
      });
      console.error('Guarde o token agora: ele nao sera exibido novamente e so o hash fica no banco.');
      console.log(
        `ok credential_id=${issued.credentialId} instance=${issued.instanceId} type=${issued.serviceType} expires_at=${issued.expiresAt.toISOString()}`,
      );
      console.log(`token=${issued.token.reveal()}`);
      return 0;
    }

    const target =
      values.credential !== undefined && values.instance === undefined
        ? { credentialId: values.credential }
        : values.instance !== undefined && values.credential === undefined
          ? { instanceId: values.instance }
          : undefined;
    if (target === undefined) {
      console.error(USAGE);
      return 1;
    }
    console.log(`ok revogadas=${await admin.revoke(target)}`);
    return 0;
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      return 2;
    }
    if (error instanceof DatabaseError) {
      console.error(`${error.code}: ${error.message}`);
      return 3;
    }
    if (error instanceof CredentialError) {
      console.error(`${error.code}: ${error.message}`);
      return 4;
    }
    console.error('Erro inesperado');
    return 1;
  } finally {
    await db?.close();
  }
}

process.exitCode = await main(process.argv.slice(2));
