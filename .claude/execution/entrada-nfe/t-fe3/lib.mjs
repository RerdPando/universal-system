import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
const { chromium } = createRequire('C:/Users/Usuario/AppData/Local/Temp/claude/35fd4325b70e4ebd/82255936-e986-4e91-b0e1-cdf0f99bdf68/scratchpad/pw/x.js')('playwright-core');
export const AXE_SRC = fs.readFileSync(createRequire('C:/Users/Usuario/AppData/Local/Temp/claude/35fd4325b70e4ebd/82255936-e986-4e91-b0e1-cdf0f99bdf68/scratchpad/pw/x.js').resolve('axe-core/axe.min.js'), 'utf8');
export const AQUI = path.dirname(new URL(import.meta.url).pathname.replace(/^\//, ''));
export const PERFIS = 'C:/Users/Usuario/AppData/Local/Temp/claude/35fd4325b70e4ebd/82255936-e986-4e91-b0e1-cdf0f99bdf68/scratchpad/perfis';
export const ids = JSON.parse(fs.readFileSync(path.join(AQUI, 'ids.json'), 'utf8'));
export const BASE = process.env.BASE_URL || 'http://127.0.0.1:5712';
export const SHOTS = path.join(AQUI, 'shots');
export const achados = [];
export async function abrir(nomePerfil = 'perfil-admin', { w = 1366, h = 900 } = {}) {
  return chromium.launchPersistentContext(path.join(PERFIS, nomePerfil + (process.env.PERFIL_SUF || '')), {
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, viewport: { width: w, height: h }, locale: 'pt-BR',
    args: ['--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage'],
  });
}
export function vigiar(page, rotulo) {
  const onde = () => rotulo + ' @ ' + page.url().replace(BASE, '');
  page.on('console', (m) => { if (m.type() === 'error') achados.push({ tipo: 'console', onde: onde(), texto: m.text().slice(0, 300) }); });
  page.on('pageerror', (e) => achados.push({ tipo: 'pageerror', onde: onde(), texto: String(e).slice(0, 300) }));
  page.on('response', (r) => { const s = r.status(); if (s >= 400 && r.url().includes('/api/')) achados.push({ tipo: 'http' + s, onde: onde(), texto: r.request().method() + ' ' + r.url().replace(BASE, '').slice(0, 160) }); });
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
export const ir = (page, hash) => page.goto(BASE + '/#' + hash, { waitUntil: 'domcontentloaded' });
export const foto = (page, nome, cheia = false) => page.screenshot({ path: path.join(SHOTS, nome + '.png'), fullPage: cheia });
