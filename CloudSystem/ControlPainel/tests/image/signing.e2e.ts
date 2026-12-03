import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';

/**
 * Assinatura/verificacao de imagem OCI e de manifesto de release com Cosign (chave local).
 * Usa SOMENTE um registry local descartavel em container (rede Docker propria); nada vai a registry real.
 * Limitacao: keyless/identidade OIDC do GitHub nao e testavel aqui (tlog desligado, chave local).
 * Sem Docker ou sem as imagens fixadas (registry/cosign) o teste falha como BLOCKED.
 */
const REGISTRY_IMAGE = 'registry@sha256:a3d8aaa63ed8681a604f1dea0aa03f100d5895b6a58ace528858a7b332415373';
const COSIGN_IMAGE = 'gcr.io/projectsigstore/cosign@sha256:f1946d0f30fc8e3777b02f2201e02efdba9fe38f4918162f937052fac98e083f';
const BASE_IMAGE = 'node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f';

const SUFFIX = randomBytes(4).toString('hex');
const NET = `cp-sign-net-${SUFFIX}`;
const REG = `cp-sign-reg-${SUFFIX}`;
const REPO = 'cp-sign-app';
const REG_HOST = 'registry:5000';
// Valor efemero, so no ambiente do processo (nunca na linha de comando nem em log).
const KEY_PASSWORD = randomBytes(12).toString('hex');

function docker(args: string[], timeout = 180_000, input?: string): string {
  const r = spawnSync('docker', args, { encoding: 'utf8', timeout, input, env: { ...process.env, COSIGN_PASSWORD: KEY_PASSWORD } });
  if (r.status !== 0) {
    throw new Error(`docker ${args[0] ?? ''} falhou: ${(r.stderr ?? '').split('\n').slice(0, 2).join(' | ')}`);
  }
  return `${r.stdout}`.trim();
}

function dockerResult(args: string[]): { code: number; out: string } {
  const r = spawnSync('docker', args, { encoding: 'utf8', timeout: 180_000, env: { ...process.env, COSIGN_PASSWORD: KEY_PASSWORD } });
  return { code: r.status ?? -1, out: `${r.stdout}${r.stderr}` };
}

let work = '';
const cosignBase = (): string[] => [
  'run', '--rm', '--network', NET, '-e', 'COSIGN_PASSWORD', '--user', '0',
  '-v', `${work}:/work`, '-w', '/work', COSIGN_IMAGE,
];
function cosign(args: string[]): { code: number; out: string } {
  return dockerResult([...cosignBase(), ...args]);
}

describe('Assinatura Cosign de imagem OCI e manifesto de release', () => {
  let port = '';
  const built: string[] = [];
  let digestA = '';
  let digestB = '';
  const refA = (): string => `${REG_HOST}/${REPO}@${digestA}`;
  const refB = (): string => `${REG_HOST}/${REPO}@${digestB}`;

  function buildAndPush(variant: 'a' | 'b', tag: string): string {
    const dir = join(work, `ctx-${variant}`);
    mkdirSync(dir);
    writeFileSync(join(dir, 'Dockerfile'), `FROM ${BASE_IMAGE}\nCOPY marker.txt /marker.txt\n`);
    writeFileSync(join(dir, 'marker.txt'), `variante-${variant}-${SUFFIX}\n`);
    const local = `cp-sign-build-${variant}:${SUFFIX}`;
    built.push(local);
    docker(['build', '-q', '-t', local, dir]);
    const remote = `127.0.0.1:${port}/${REPO}:${tag}`;
    built.push(remote);
    docker(['tag', local, remote]);
    const out = docker(['push', remote]);
    const m = /digest:\s*(sha256:[0-9a-f]{64})/.exec(out);
    assert.ok(m?.[1], 'digest nao encontrado na saida do push');
    return m[1];
  }

  before(async () => {
    work = mkdtempSync(join(tmpdir(), 'cp-sign-e2e-'));
    try {
      docker(['version', '--format', '{{.Server.Version}}']);
      docker(['image', 'inspect', REGISTRY_IMAGE, COSIGN_IMAGE]);
    } catch (e) {
      throw new Error(`BLOCKED: ambiente sem Docker ou sem imagens fixadas (registry/cosign): ${(e as Error).message}`);
    }
    docker(['network', 'create', NET]);
    // Porta fixa aleatoria em 127.0.0.1 (faixa 5100-5999): o daemon do Docker Desktop so aceita o
    // fallback HTTP para loopback nessa faixa; portas efemeras (>=32768) dao connection refused.
    for (let attempt = 0; attempt < 10 && port === ''; attempt++) {
      const candidate = String(5100 + Math.floor(Math.random() * 900));
      const r = dockerResult(['run', '-d', '--name', REG, '--network', NET, '--network-alias', 'registry', '-p', `127.0.0.1:${candidate}:5000`, REGISTRY_IMAGE]);
      if (r.code === 0) port = candidate;
      else dockerResult(['rm', '-f', '-v', REG]);
    }
    assert.match(port, /^\d+$/, 'nao foi possivel publicar o registry local');
    // espera o registry responder no host (porta publicada) e dentro da rede
    const deadline = Date.now() + 30_000;
    for (;;) {
      const ok = await fetch(`http://127.0.0.1:${port}/v2/`).then((r) => r.ok, () => false);
      if (ok) break;
      if (Date.now() > deadline) throw new Error('registry local nao respondeu');
      await new Promise((r) => setTimeout(r, 500));
    }

    // Caso 1: A e B no registry (A com tag stable; depois reapontada para B).
    digestA = buildAndPush('a', 'stable');
    digestB = buildAndPush('b', 'candidate');
    assert.notEqual(digestA, digestB);
    // Caso 2: duas chaves (K1 confiavel, K2 impostor) em diretorio temporario do SO.
    for (const k of ['k1', 'k2']) {
      mkdirSync(join(work, k));
      const r = cosign(['generate-key-pair', '--output-key-prefix', `${k}/cosign`]);
      assert.equal(r.code, 0, `generate-key-pair ${k}: ${r.out.split('\n')[0]}`);
    }
  });

  after(() => {
    const quiet = (args: string[]): void => {
      spawnSync('docker', args, { stdio: 'ignore', timeout: 60_000 });
    };
    quiet(['rm', '-f', '-v', REG]);
    quiet(['network', 'rm', NET]);
    for (const img of built) quiet(['rmi', '-f', img]);
    if (work) rmSync(work, { recursive: true, force: true });
    // Confirmacao de limpeza: nada criado por este teste pode restar.
    const left = [
      docker(['ps', '-a', '--filter', `name=${SUFFIX}`, '--format', '{{.Names}}']),
      docker(['network', 'ls', '--filter', `name=${SUFFIX}`, '--format', '{{.Name}}']),
      docker(['images', '--format', '{{.Repository}}:{{.Tag}}']).split(String.fromCharCode(10)).filter((l) => l.includes(SUFFIX) || l.includes(REPO)).join(' '),
    ].join('').trim();
    assert.equal(left, '', 'sobraram recursos de teste');
  });

  const sign = (key: string, ref: string): { code: number; out: string } =>
    cosign(['sign', '--key', `${key}/cosign.key`, '--yes', '--tlog-upload=false', '--allow-insecure-registry', ref]);
  const verify = (key: string, ref: string): { code: number; out: string } =>
    cosign(['verify', '--key', `${key}/cosign.pub`, '--insecure-ignore-tlog=true', '--allow-insecure-registry', ref]);

  it('assina A com K1 e verifica com K1 (digest conferido)', () => {
    const s = sign('k1', refA());
    assert.equal(s.code, 0, `sign: ${s.out.split('\n').slice(-3).join(' | ')}`);
    const v = verify('k1', refA());
    assert.equal(v.code, 0, `verify: ${v.out.split('\n').slice(-3).join(' | ')}`);
    const json = JSON.parse(v.out.slice(v.out.indexOf('['))) as Array<{ critical: { image: { 'docker-manifest-digest': string } } }>;
    assert.equal(json.length, 1);
    assert.equal(json[0]?.critical.image['docker-manifest-digest'], digestA);
  });

  it('rejeita A verificada com a chave impostora K2', () => {
    const v = verify('k2', refA());
    assert.notEqual(v.code, 0);
    assert.match(v.out, /no matching signatures|signature verification failed|invalid signature/i);
  });

  it('rejeita B nao assinada verificada com K1', () => {
    const v = verify('k1', refB());
    assert.notEqual(v.code, 0);
    assert.match(v.out, /no signatures found|no matching signatures/i);
  });

  it('rejeita B assinada somente por K2 quando verificada com K1', () => {
    const s = sign('k2', refB());
    assert.equal(s.code, 0, `sign K2: ${s.out.split('\n').slice(-3).join(' | ')}`);
    const v = verify('k1', refB());
    assert.notEqual(v.code, 0);
    assert.match(v.out, /no matching signatures|signature verification failed|invalid signature/i);
    // sanidade: a assinatura de K2 e valida para K2 (o teste nao rejeita por motivo errado).
    assert.equal(verify('k2', refB()).code, 0);
  });

  it('assinatura pertence ao digest, nao a tag mutavel', () => {
    // stable aponta para A; reaponta para B.
    const remoteStable = `127.0.0.1:${port}/${REPO}:stable`;
    built.push(remoteStable);
    docker(['tag', `cp-sign-build-b:${SUFFIX}`, remoteStable]);
    const out = docker(['push', remoteStable]);
    assert.ok(out.includes(digestB), 'stable deveria apontar para o digest de B apos push');
    const viaTag = verify('k1', `${REG_HOST}/${REPO}:stable`);
    assert.notEqual(viaTag.code, 0, 'tag stable agora e B (assinada so por K2): verificar com K1 deve falhar');
    assert.notEqual(verify('k1', refB()).code, 0);
    const a = verify('k1', refA());
    assert.equal(a.code, 0, 'digest de A continua valido com K1');
  });

  it('manifesto de release: assina, verifica, rejeita adulteracao e chave errada', () => {
    const file = join(work, 'release.json');
    writeFileSync(file, JSON.stringify({ version: '9.9.9-e2e', note: 'manifesto de teste' }, null, 2));
    const s = cosign(['sign-blob', '--key', 'k1/cosign.key', '--yes', '--tlog-upload=false', '--output-signature', 'release.sig', 'release.json']);
    assert.equal(s.code, 0, `sign-blob: ${s.out.split('\n').slice(-3).join(' | ')}`);
    const vb = (key: string): { code: number; out: string } =>
      cosign(['verify-blob', '--key', `${key}/cosign.pub`, '--signature', 'release.sig', '--insecure-ignore-tlog=true', 'release.json']);
    assert.equal(vb('k1').code, 0);
    const wrong = vb('k2');
    assert.notEqual(wrong.code, 0);
    assert.match(wrong.out, /invalid signature|verification failed|crypto\/ecdsa/i);
    // adultera 1 byte
    const buf = readFileSync(file);
    buf[buf.length - 3] = (buf[buf.length - 3] ?? 0) ^ 0x01;
    writeFileSync(file, buf);
    const tampered = vb('k1');
    assert.notEqual(tampered.code, 0);
    assert.match(tampered.out, /invalid signature|verification failed|crypto\/ecdsa/i);
  });
});
