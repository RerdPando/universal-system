import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { loadDatabaseConfig } from '../../src/config/database-config.js';
import { Database } from '../../src/database/database.js';
import { runMigrations } from '../../src/database/migrations.js';
import { CredentialAdmin } from '../../src/security/credential-admin.js';
import { countConnections, createThrowawayDatabase, envWith, requireEnv } from '../helpers/pg.js';

/**
 * CP04-A01: a imagem real inicia, atende, encerra por SIGTERM e nao leva segredos.
 * Roda o container contra o PostgreSQL real. Sem Docker/PostgreSQL falha como BLOCKED.
 *
 * Topologia de teste: o container CP compartilha a rede do container PostgreSQL
 * (--network container:<nome>); assim DB e HTTP ficam em loopback, como exige a configuracao
 * (TLS pode ser desligado so em loopback; o backend escuta so em loopback). As requisicoes
 * HTTP partem de dentro do proprio container (docker exec).
 * CP_E2E_NETWORK=host usa a rede do host (Linux/CI, com PostgreSQL em 127.0.0.1:DB_PORT).
 */
const PG_CONTAINER = process.env['CP_E2E_PG_CONTAINER'] ?? 'cp-dev-postgres';
const NETWORK = process.env['CP_E2E_NETWORK'] ?? `container:${PG_CONTAINER}`;
const DB_PORT_IN_NETWORK = NETWORK === 'host' ? requireEnvPort() : '5432';
const IMAGE = process.env['CP_E2E_IMAGE'] ?? `cp-e2e:${randomBytes(4).toString('hex')}`;
const BUILD_IMAGE = process.env['CP_E2E_IMAGE'] === undefined;
const VERSION = '9.9.9-e2e';

function requireEnvPort(): string {
  return requireEnv('DB_PORT');
}

function docker(args: string[], extraEnv: Record<string, string> = {}, timeout = 120_000): string {
  try {
    return execFileSync('docker', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout,
      env: { ...process.env, ...extraEnv },
    }).trim();
  } catch (error) {
    const e = error as { stderr?: string };
    // Nunca ecoar argumentos nem ambiente: podem carregar nomes de segredos.
    throw new Error(`docker ${args[0] ?? ''} falhou: ${(e.stderr ?? '').split('\n')[0] ?? ''}`);
  }
}

function runResult(args: string[], extraEnv: Record<string, string> = {}): { code: number; out: string } {
  const r = spawnSync('docker', args, {
    encoding: 'utf8',
    timeout: 120_000,
    env: { ...process.env, ...extraEnv },
  });
  return { code: r.status ?? -1, out: `${r.stdout}${r.stderr}` };
}

/** Argumentos de execucao equivalentes ao Compose de referencia (somente leitura, sem capacidades). */
function hardening(): string[] {
  return ['--init', '--read-only', '--tmpfs', '/tmp', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges:true'];
}

function dbEnvArgs(dbName: string): { args: string[]; env: Record<string, string> } {
  return {
    args: [
      '-e', 'DB_HOST=127.0.0.1',
      '-e', `DB_PORT=${DB_PORT_IN_NETWORK}`,
      '-e', `DB_NAME=${dbName}`,
      '-e', 'DB_SSL_MODE=disable',
      '-e', 'DB_USER',
      '-e', 'DB_PASSWORD', // sem valor: o docker le do ambiente do processo, nunca da linha de comando
    ],
    env: { DB_USER: requireEnv('DB_USER'), DB_PASSWORD: requireEnv('DB_PASSWORD') },
  };
}

/** Chamada HTTP feita de dentro do container (loopback dele). */
function callInside(container: string, headers: Record<string, string>): { status: number; body: string } {
  const script =
    "const h = JSON.parse(process.env.HDRS);" +
    "fetch('http://127.0.0.1:3010/api/v1/services/auth/check', { headers: h })" +
    ".then(async (r) => console.log(JSON.stringify({ status: r.status, body: await r.text() })))";
  const out = docker(['exec', '-e', 'HDRS', container, 'node', '-e', script], { HDRS: JSON.stringify(headers) });
  return JSON.parse(out) as { status: number; body: string };
}

describe('Imagem do CP em container real', () => {
  let tempDb: Awaited<ReturnType<typeof createThrowawayDatabase>>;
  let token = '';
  const container = `cp-e2e-${randomBytes(4).toString('hex')}`;

  before(async () => {
    docker(['version', '--format', '{{.Server.Version}}']);
    if (NETWORK !== 'host') docker(['inspect', '--format', '{{.State.Running}}', PG_CONTAINER]);

    if (BUILD_IMAGE) {
      docker(
        ['build', '--provenance=false', '--build-arg', `APP_VERSION=${VERSION}`, '--build-arg', 'GIT_COMMIT=e2e', '-t', IMAGE, '.'],
        {},
        600_000,
      );
    }

    tempDb = await createThrowawayDatabase();
    const migrator = await Database.start(loadDatabaseConfig(envWith({ DB_NAME: tempDb.name }), 'migration'));
    try {
      await runMigrations(migrator, resolve('migrations'));
      token = (await new CredentialAdmin(migrator).issue({ serviceType: 'CMC', instanceId: 'cmc-e2e-01', ttlDays: 1 })).token.reveal();
    } finally {
      await migrator.close();
    }
  });

  after(async () => {
    try {
      docker(['rm', '-f', container]);
    } catch {
      /* ja removido */
    }
    if (BUILD_IMAGE) {
      try {
        docker(['image', 'rm', '-f', IMAGE]);
      } catch {
        /* ignorar */
      }
    }
    await tempDb?.drop();
  });

  it('roda sem root, com identidade de versao e sem arquivos sensiveis', () => {
    assert.equal(docker(['image', 'inspect', IMAGE, '--format', '{{.Config.User}}']), 'node');
    assert.notEqual(docker(['run', '--rm', '--entrypoint', 'id', IMAGE, '-u']), '0');
    if (BUILD_IMAGE) {
      assert.equal(docker(['image', 'inspect', IMAGE, '--format', '{{index .Config.Labels "org.opencontainers.image.version"}}']), VERSION);
      assert.equal(docker(['image', 'inspect', IMAGE, '--format', '{{index .Config.Labels "org.opencontainers.image.revision"}}']), 'e2e');
    }
    const listing = docker(['run', '--rm', '--entrypoint', 'sh', IMAGE, '-c', 'cd /app && ls -A; ls -A /app/dist']);
    for (const forbidden of ['.env', '.git', 'tests', 'docs', 'deploy', '.claude']) {
      assert.ok(!listing.split('\n').includes(forbidden), `${forbidden} nao deve estar na imagem`);
    }
    assert.ok(listing.includes('migrations') && listing.includes('node_modules'));
  });

  it('nenhuma senha do ambiente de teste esta na imagem (arquivos nem ENV)', () => {
    const config = docker(['image', 'inspect', IMAGE, '--format', '{{json .Config}}']);
    for (const name of ['DB_PASSWORD', 'MIGRATION_DB_PASSWORD', 'PG_ADMIN_PASSWORD']) {
      const value = process.env[name];
      if (value === undefined || value.length < 8) continue; // BLOCKED-like: sem valor nao ha o que varrer
      assert.ok(!config.includes(value), `${name} vazou para a configuracao da imagem`);
      // O valor entra no container por variavel de ambiente (nome na linha de comando, nunca o valor).
      const scan = runResult(
        ['run', '--rm', '-e', 'NEEDLE', '--entrypoint', 'sh', IMAGE, '-c', 'grep -rIlF -- "$NEEDLE" /app /etc /home /usr/local/lib 2>/dev/null | head -1'],
        { NEEDLE: value },
      );
      assert.equal(scan.out.trim(), '', `${name} encontrado em arquivo da imagem`);
    }
  });

  it('inicia contra o PostgreSQL real, autentica e encerra por SIGTERM com exit 0', () => {
    const { args, env } = dbEnvArgs(tempDb.name);
    docker(['run', '-d', '--name', container, '--network', NETWORK, ...hardening(), ...args, IMAGE], env);

    let started = false;
    for (let i = 0; i < 40 && !started; i++) {
      started = docker(['logs', container]).includes('[cp] escutando em 127.0.0.1:3010');
      if (!started) execFileSync('node', ['-e', 'setTimeout(()=>{},250)']);
    }
    assert.ok(started, 'o CP nao iniciou a tempo');
    assert.equal(docker(['inspect', '--format', '{{.State.Running}}', container]), 'true');

    const ok = callInside(container, { Authorization: `Bearer ${token}`, 'X-Forwarded-Proto': 'https' });
    assert.equal(ok.status, 200, ok.body);
    assert.deepEqual(JSON.parse(ok.body), { instanceId: 'cmc-e2e-01', serviceType: 'CMC' });
    assert.equal(callInside(container, { 'X-Forwarded-Proto': 'https' }).status, 401);
    assert.equal(callInside(container, { Authorization: `Bearer ${token}` }).status, 400);

    // Sem socket Docker nem volumes montados.
    assert.equal(docker(['inspect', '--format', '{{len .Mounts}}', container]), '0');
    assert.equal(docker(['inspect', '--format', '{{.HostConfig.Privileged}}', container]), 'false');

    const t0 = Date.now();
    docker(['stop', '-t', '20', container], {}, 60_000);
    const elapsedMs = Date.now() - t0;
    assert.equal(docker(['inspect', '--format', '{{.State.ExitCode}}', container]), '0', 'encerramento gracioso exige exit 0');
    assert.ok(elapsedMs < 15_000, `encerramento levou ${elapsedMs} ms`);
    const logs = docker(['logs', container]);
    assert.ok(logs.includes('SIGTERM recebido'), 'o handler de SIGTERM nao rodou');
    assert.ok(!logs.includes(token) && !logs.includes(requireEnv('DB_PASSWORD')), 'segredo nos logs do container');
  });

  it('apos o encerramento nao resta conexao do CP no PostgreSQL', async () => {
    assert.equal(await countConnections('controlplane'), 0);
  });

  it('configuracao invalida interrompe a inicializacao (exit 2) sem expor valores', () => {
    const r = runResult(['run', '--rm', '--network', NETWORK, ...hardening(), '-e', 'HTTP_HOST=0.0.0.0', ...dbEnvArgs(tempDb.name).args, IMAGE], dbEnvArgs(tempDb.name).env);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /HTTP_HOST/);
    assert.ok(!r.out.includes(requireEnv('DB_PASSWORD')));
  });

  it('banco indisponivel interrompe a inicializacao (exit 3), sem laco de retentativa', () => {
    const { args, env } = dbEnvArgs(tempDb.name);
    const t0 = Date.now();
    const r = runResult(['run', '--rm', '--network', NETWORK, ...hardening(), ...args, '-e', 'DB_PORT=1', IMAGE], env);
    assert.equal(r.code, 3, r.out);
    assert.match(r.out, /DB_UNAVAILABLE/);
    assert.ok(Date.now() - t0 < 30_000);
    assert.ok(!r.out.includes(requireEnv('DB_PASSWORD')));
  });
});
