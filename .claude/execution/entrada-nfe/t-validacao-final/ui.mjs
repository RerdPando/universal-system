// Biblioteca do navegador (Chrome headless + playwright-core): somente o estatico local (5812) -> API isolada (3812).
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { ids, SAIDA, red } from './api.mjs';
const PW = path.join(SAIDA, '..', '..', 'pw', 'x.js');
const req = createRequire(PW);
export const { chromium } = req('playwright-core');
export const AXE_SRC = fs.readFileSync(req.resolve('axe-core/axe.min.js'), 'utf8');
export const BASE = process.env.BASE_URL || 'http://127.0.0.1:5812';
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(BASE)) throw new Error('so local');
export const AQUI = path.dirname(new URL(import.meta.url).pathname.replace(/^\//, ''));
export const SHOTS = path.join(AQUI, 'shots');
export const achados = [];
export { ids, red };
export const ALTURA = { 390: 844, 768: 1024, 1366: 768, 1920: 1080 };

export async function abrir(nomePerfil = 'perfil-admin', largura = 1366) {
  const dir = path.join(SAIDA, 'perfis', nomePerfil + '-' + Date.now());
  return chromium.launchPersistentContext(dir, {
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, viewport: { width: largura, height: ALTURA[largura] || 900 }, locale: 'pt-BR',
    args: ['--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage'],
  });
}
export function vigiar(page, rotulo) {
  const onde = () => rotulo + ' @ ' + page.url().replace(BASE, '');
  page.on('console', (m) => { if (m.type() === 'error') achados.push({ tipo: 'console', onde: onde(), texto: red(m.text().slice(0, 300)) }); });
  page.on('pageerror', (e) => achados.push({ tipo: 'pageerror', onde: onde(), texto: red(String(e).slice(0, 300)) }));
  page.on('response', (r) => { const s = r.status(); if (s >= 400 && r.url().includes('/api/')) achados.push({ tipo: 'http' + s, onde: onde(), texto: r.request().method() + ' ' + red(r.url().replace(BASE, '').slice(0, 160)) }); });
}
export async function login(page, email = ids.usuarios.admin, senha = ids.usuarios.senha) {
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
/** Abre um navegador ja logado, na largura pedida, com a filial A fixa e a caixa em /fiscal/entrada. */
export async function iniciar({ largura = 1366, email = ids.usuarios.admin, perfil = 'perfil-admin' } = {}) {
  const ctx = await abrir(perfil, largura);
  const page = await ctx.newPage(); vigiar(page, perfil);
  await login(page, email);
  await page.evaluate((f) => localStorage.setItem('foodsystem.filial', String(f)), ids.filialA);
  await ir(page, '/fiscal/entrada'); await page.reload(); await page.waitForTimeout(2500);
  return { ctx, page };
}
export const ir = (page, hash) => page.goto(BASE + '/#' + hash, { waitUntil: 'domcontentloaded' });
export const foto = async (page, nome, cheia = false) => { const f = path.join(SHOTS, nome + '.png'); await page.screenshot({ path: f, fullPage: cheia }); return f; };
export const rolagemH = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
export const esperar = (page, ms = 1200) => page.waitForTimeout(ms);
export const larg = async (page, w) => { await page.setViewportSize({ width: w, height: ALTURA[w] || 900 }); await page.waitForTimeout(600); };
export const log = [];
export const reg = (cenario, ok, nota = '') => { log.push({ cenario, ok, nota: red(nota) }); console.log(`${ok ? 'PASSOU' : 'FALHOU'} | ${cenario} | ${red(nota)}`); };
export const salvarLog = (nome) => fs.writeFileSync(path.join(AQUI, nome + '.json'), JSON.stringify({ log, achados }, null, 1));
export const texto = (page) => page.locator('main').innerText();

export async function axe(page, rotulo) {
  await page.evaluate(AXE_SRC);
  const r = await page.evaluate(async () => {
    const res = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } });
    return res.violations.map((v) => ({ id: v.id, impacto: v.impact, nos: v.nodes.map((n) => n.target.join(' ')).slice(0, 6), total: v.nodes.length }));
  });
  return { rotulo, violacoes: r };
}
// Violacoes fora do shell global (menu, topo, avatar, selos, trilha)
export const SHELL = /support-card|company-switcher|sidebar|topbar|avatar|status-badge|breadcrumb|suporte|empresa|nav|\.layout/i;
export const soEntrada = (vs) => vs.map((v) => ({ ...v, nos: v.nos.filter((n) => !SHELL.test(n)) })).filter((v) => v.nos.length);

/** Importa o XML pela caixa (campo de arquivo) e devolve a pagina na gaveta da nota. */
export async function importarPelaCaixa(page, rotulo) {
  const nota = ids.notas[rotulo];
  await page.locator('input[aria-label="XML da NF-e"]').setInputFiles(path.join(SAIDA, 'xml', nota.arquivo));
  await page.getByText(/Aceita/).first().waitFor({ timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1200);
}
export async function abrirPorNumero(page, numero) {
  await page.evaluate(() => { location.hash = '#/fiscal/entrada?aba=todas'; });
  await page.waitForTimeout(1500);
  await page.getByLabel('Buscar notas').fill(String(numero)); await page.waitForTimeout(2200);
  await page.getByRole('button', { name: /^Abrir a NF-e/ }).first().click(); await page.waitForTimeout(1500);
}
