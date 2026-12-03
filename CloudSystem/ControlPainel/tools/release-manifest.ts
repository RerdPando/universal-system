import { readdirSync } from 'node:fs';

/**
 * Contrato de release do CP (CP04). Este manifesto e o que o atualizador futuro (CP05) le,
 * depois de verificar a assinatura. Nada aqui declara compatibilidade que nao foi informada:
 * sem a versao anterior do schema, a migracao fica "unknown" e o consumidor deve bloquear.
 */

/** Versao do contrato de configuracao (variaveis de ambiente). Aumente ao alterar nomes/semantica. */
export const CONFIG_CONTRACT = '1';

export const PLATFORMS = ['linux/amd64', 'linux/arm64'] as const;
export type Platform = (typeof PLATFORMS)[number];

export type MigrationIndication = 'none' | 'required' | 'unknown';

export interface ReleaseManifest {
  readonly manifestVersion: 1;
  readonly product: 'controlplane';
  readonly channel: 'stable';
  readonly version: string;
  readonly commit: string;
  readonly image: {
    readonly repository: string;
    readonly digest: string;
    /** Referencia imutavel: unica forma aceita para executar a imagem. */
    readonly reference: string;
    readonly platform: Platform;
  };
  readonly compatibility: {
    readonly config: string;
    readonly databaseSchema: string;
    readonly previousDatabaseSchema: string | null;
    readonly migration: MigrationIndication;
  };
}

export interface ManifestInput {
  readonly version: string;
  readonly commit: string;
  readonly repository: string;
  readonly digest: string;
  readonly platform: string;
  /** Ultima migracao da release anterior. Ausente = compatibilidade desconhecida. */
  readonly previousSchema?: string;
  readonly migrationsDir: string;
}

export class ManifestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ManifestError';
  }
}

const STABLE_VERSION = /^\d+\.\d+\.\d+$/;
const COMMIT = /^[0-9a-f]{40}$/;
const DIGEST = /^sha256:[0-9a-f]{64}$/;
const REPOSITORY = /^[a-z0-9]+([.-][a-z0-9]+)*(:\d{1,5})?(\/[a-z0-9]+([._-][a-z0-9]+)*)+$/;
const MIGRATION_FILE = /^(\d{4})_[a-z0-9_]+\.sql$/;
const SCHEMA = /^\d{4}$/;

/** Numero da ultima migracao em migrationsDir ("0000" se nao houver nenhuma). */
export function latestSchemaVersion(migrationsDir: string): string {
  let latest = '0000';
  for (const name of readdirSync(migrationsDir)) {
    const match = MIGRATION_FILE.exec(name);
    if (match?.[1] !== undefined && match[1] > latest) latest = match[1];
  }
  return latest;
}

export function buildManifest(input: ManifestInput): ReleaseManifest {
  // Canal estavel: somente versoes finais (sem pre-release).
  if (!STABLE_VERSION.test(input.version)) throw new ManifestError('versao invalida: use X.Y.Z (sem pre-release)');
  if (!COMMIT.test(input.commit)) throw new ManifestError('commit invalido: informe o SHA completo (40 hex)');
  if (!REPOSITORY.test(input.repository)) throw new ManifestError('repositorio invalido: use host/org/repo em minusculas, sem tag');
  if (!DIGEST.test(input.digest)) throw new ManifestError('digest invalido: use sha256:<64 hex>');
  if (!(PLATFORMS as readonly string[]).includes(input.platform)) throw new ManifestError('plataforma nao suportada');
  if (input.previousSchema !== undefined && !SCHEMA.test(input.previousSchema)) {
    throw new ManifestError('previous-schema invalido: use 4 digitos (ex.: 0001)');
  }

  const databaseSchema = latestSchemaVersion(input.migrationsDir);
  let migration: MigrationIndication;
  if (input.previousSchema === undefined) migration = 'unknown';
  else migration = input.previousSchema === databaseSchema ? 'none' : 'required';

  return {
    manifestVersion: 1,
    product: 'controlplane',
    channel: 'stable',
    version: input.version,
    commit: input.commit,
    image: {
      repository: input.repository,
      digest: input.digest,
      reference: `${input.repository}@${input.digest}`,
      platform: input.platform as Platform,
    },
    compatibility: {
      config: CONFIG_CONTRACT,
      databaseSchema,
      previousDatabaseSchema: input.previousSchema ?? null,
      migration,
    },
  };
}

/** Serializacao estavel (ordem fixa de chaves, LF final): o mesmo conteudo gera os mesmos bytes. */
export function serializeManifest(manifest: ReleaseManifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}
