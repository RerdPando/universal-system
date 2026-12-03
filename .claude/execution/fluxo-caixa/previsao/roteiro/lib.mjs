import { createRequire } from 'node:module';
import path from 'node:path';
// playwright-core instalado numa pasta própria (npm i playwright-core), indicada em PW_CORE_DIR; Chrome em CHROME_EXE.
const requerer = createRequire(path.resolve(process.env.PW_CORE_DIR ?? '.', 'x.js'));
const { chromium } = requerer('playwright-core');
import fs from 'node:fs';
export const SP = process.env.ROTEIRO_TMP ?? path.resolve('roteiro-tmp'); // pasta de trabalho (info.json, shots, perfis, relatórios)
export const info = JSON.parse(fs.readFileSync(`${SP}/info.json`, 'utf8'));
export const BASE = 'http://127.0.0.1:5517';
export const API = `http://127.0.0.1:${info.porta}`;
export const TAMANHOS = [[1920, 1080], [1366, 768], [1024, 768], [390, 844]];
export const relatorio = [];
export const log = (...a) => { const l = a.join(' '); console.log(l); relatorio.push(l); };
fs.mkdirSync(`${SP}/shots`, { recursive: true });
export const hostsBloqueados = new Set();
export const externos = [];

export async function iniciar() {
  const ctx = await chromium.launchPersistentContext(`${SP}/perfil-${Date.now()}`, { executablePath: process.env.CHROME_EXE ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (['127.0.0.1', 'localhost'].includes(u.hostname) || u.protocol === 'data:' || u.protocol === 'blob:') return r.continue();
    hostsBloqueados.add(u.host);
    return r.abort();
  });
  return ctx;
}

export async function abrir(ctx, { token = info.tokens.gerente, w, h, query = '' }) {
  const page = await ctx.newPage();
  await page.setViewportSize({ width: w, height: h });
  await page.addInitScript((t) => localStorage.setItem('foodsystem.token', t), token);
  const reqs = [];
  page.on('requestfinished', async (r) => { try { const resp = await r.response(); reqs.push({ m: r.method(), u: r.url(), s: resp?.status() }); } catch {} });
  page.__reqs = reqs;
  page.__erros = [];
  page.on('console', (m) => { if (m.type() === 'error') page.__erros.push(m.text()); });
  page.on('pageerror', (e) => page.__erros.push('PAGEERROR ' + e.message));
  await page.goto(`${BASE}/#/financeiro/fluxo-caixa?aba=previsao${query}`);
  return page;
}

export function duplicados(reqs) {
  const vistos = new Set();
  const dup = [];
  for (const r of reqs) {
    if (r.m !== 'GET') { vistos.clear(); continue; }
    if (!r.u.startsWith(API) && !r.u.includes('/api/')) continue;
    if (vistos.has(r.u)) dup.push(r.u.replace(/^.*\/api/, ''));
    vistos.add(r.u);
  }
  return dup;
}

export async function medir(page, rotulo, w) {
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  // alvos <44px apenas dentro da aba (.prev) e de dialogs/drawers abertos; shell compartilhado fica de fora
  const pequenos = w <= 480 ? await page.evaluate(() => {
    const out = [];
    const raizes = [...document.querySelectorAll('.prev, [role=dialog]')];
    for (const raiz of raizes) {
      for (const el of raiz.querySelectorAll('button, select, input:not([type=hidden]), textarea, a[href], summary, [role=tab]')) {
        if (el.closest('[role=dialog]') && !raiz.matches('[role=dialog]')) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none') continue;
        if (r.height < 43.5 || r.width < 43.5) out.push(`${el.tagName.toLowerCase()}:${(el.getAttribute('aria-label') || el.textContent || el.name || '').trim().slice(0, 28)}(${Math.round(r.width)}x${Math.round(r.height)})`);
      }
    }
    return [...new Set(out)];
  }) : [];
  log(`  [${rotulo}] rolagem horizontal: ${m.sw > m.iw + 1 ? 'SIM ' + m.sw + '>' + m.iw : 'nao'}${w <= 480 ? ' | alvos<44px: ' + (pequenos.length ? pequenos.join('; ') : 'nenhum') : ''}`);
}

export async function fim(page, rotulo) {
  const dup = duplicados(page.__reqs);
  const erros = page.__erros.filter((e) => !/ERR_FAILED|net::|status of 4\d\d|status of 5\d\d/.test(e));
  log(`  [${rotulo}] GET duplicado: ${dup.length ? dup.join(' | ') : 'nenhum'} | erros console relevantes: ${erros.length ? erros.slice(0, 3).join(' || ') : 'nenhum'}`);
}

export async function esperarPrevisao(p) {
  await p.getByText('Saldo projetado em').first().waitFor({ timeout: 30000 });
  await p.waitForTimeout(900);
}
export async function shot(p, nome, full = true) {
  const w = p.viewportSize().width;
  if (!full || w > 480) return p.screenshot({ path: `${SP}/shots/${nome}.png`, fullPage: full });
  // 390 px: fatias de 1500 px para dar para ler o detalhe
  const H = await p.evaluate(() => document.documentElement.scrollHeight);
  let n = 0;
  for (let y = 0; y < H; y += 1500) {
    n++;
    await p.screenshot({ path: `${SP}/shots/${nome}-${n}.png`, fullPage: true, clip: { x: 0, y, width: w, height: Math.min(1500, H - y) } });
  }
  fs.writeFileSync(`${SP}/shots/${nome}.fatias`, String(n));
}
