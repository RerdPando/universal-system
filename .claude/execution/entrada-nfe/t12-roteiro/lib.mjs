import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
const require = createRequire(import.meta.url + '/../pw/');
const { chromium } = createRequire(path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\//, '')), 'pw', 'x.js'))('playwright-core');
export const AQUI = path.dirname(new URL(import.meta.url).pathname.replace(/^\//, ''));
export const ids = JSON.parse(fs.readFileSync(path.join(AQUI, 'ids.json'), 'utf8'));
export const BASE = 'http://127.0.0.1:5412';
export const SHOTS = path.join(AQUI, 'shots');
export const achados = [];   // { tipo, onde, texto }
export const log = [];
export const reg = (cenario, ok, nota = '') => { log.push({ cenario, ok, nota }); console.log(`${ok ? 'PASSOU' : 'FALHOU'} | ${cenario} | ${nota}`); };

export async function abrir(nomePerfil = 'perfil-admin', { w = 1366, h = 900 } = {}) {
  const dir = path.join(AQUI, nomePerfil);
  const ctx = await chromium.launchPersistentContext(dir, {
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, viewport: { width: w, height: h }, locale: 'pt-BR',
    args: ['--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage'],
  });
  return ctx;
}
export function vigiar(page, rotulo) {
  const ctxo = () => rotulo + ' @ ' + page.url().replace(BASE, '');
  page.on('console', (m) => { if (m.type() === 'error') achados.push({ tipo: 'console', onde: ctxo(), texto: m.text().slice(0, 300) }); });
  page.on('pageerror', (e) => achados.push({ tipo: 'pageerror', onde: ctxo(), texto: String(e).slice(0, 300) }));
  page.on('response', (r) => { const s = r.status(); if (s >= 400 && (r.url().includes('/api/') || s === 404)) achados.push({ tipo: 'http' + s, onde: ctxo(), texto: r.request().method() + ' ' + r.url().replace(BASE, '').slice(0, 160) }); });
}
export async function login(page, email, senha = ids.usuarios.senha) {
  await page.goto(BASE + '/#/', { waitUntil: 'domcontentloaded' });
  const campo = page.locator('input[name="login"]');
  await Promise.race([campo.waitFor({ timeout: 20000 }).catch(() => {}), page.locator('nav, aside').first().waitFor({ timeout: 20000 }).catch(() => {})]);
  if (await campo.isVisible().catch(() => false)) {
    await campo.fill(email);
    await page.locator('input[name="senha"]').fill(senha);
    await page.locator('button[type="submit"]').click();
    await campo.waitFor({ state: 'detached', timeout: 20000 });
  }
}
export const foto = async (page, nome, cheia = true) => { const f = path.join(SHOTS, nome + '.png'); await page.screenshot({ path: f, fullPage: cheia }); return f; };
export const ir = async (page, hash) => { await page.goto(BASE + '/#' + hash, { waitUntil: 'domcontentloaded' }); };
export const rolagemH = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
