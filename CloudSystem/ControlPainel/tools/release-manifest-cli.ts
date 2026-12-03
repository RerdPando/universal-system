import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { buildManifest, ManifestError, serializeManifest } from './release-manifest.js';

/**
 * Uso: node dist/tools/release-manifest-cli.js --version X.Y.Z --commit <sha40> --repository <host/org/repo>
 *        --digest sha256:<64hex> --platform linux/amd64 [--previous-schema 0001] --out release.json
 * Codigos de saida: 0 ok · 1 uso · 2 entrada invalida. A versao deve coincidir com a de package.json.
 */
function main(argv: readonly string[]): number {
  let values: Record<string, string | undefined>;
  try {
    ({ values } = parseArgs({
      args: [...argv],
      options: {
        version: { type: 'string' },
        commit: { type: 'string' },
        repository: { type: 'string' },
        digest: { type: 'string' },
        platform: { type: 'string' },
        'previous-schema': { type: 'string' },
        'migrations-dir': { type: 'string' },
        out: { type: 'string' },
      },
      strict: true,
      allowPositionals: false,
    }));
  } catch {
    console.error('Uso invalido. Veja o cabecalho de tools/release-manifest-cli.ts');
    return 1;
  }

  const { version, commit, repository, digest, platform, out } = values;
  if (
    version === undefined ||
    commit === undefined ||
    repository === undefined ||
    digest === undefined ||
    platform === undefined ||
    out === undefined
  ) {
    console.error('Faltam argumentos obrigatorios: --version --commit --repository --digest --platform --out');
    return 1;
  }

  try {
    const pkg = JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as { version?: unknown };
    if (pkg.version !== version) {
      throw new ManifestError('a versao informada difere da versao de package.json');
    }
    const previousSchema = values['previous-schema'];
    const manifest = buildManifest({
      version,
      commit,
      repository,
      digest,
      platform,
      ...(previousSchema === undefined ? {} : { previousSchema }),
      migrationsDir: resolve(values['migrations-dir'] ?? 'migrations'),
    });
    writeFileSync(resolve(out), serializeManifest(manifest), { encoding: 'utf8', flag: 'wx' });
    console.log(`ok ${manifest.image.reference} migration=${manifest.compatibility.migration}`);
    return 0;
  } catch (error) {
    if (error instanceof ManifestError) {
      console.error(error.message);
      return 2;
    }
    console.error('Erro inesperado');
    return 1;
  }
}

process.exitCode = main(process.argv.slice(2));
