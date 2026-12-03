// Teclado e linha alterada na grade a 1366: foco nao some atras da coluna Acoes; Salvar/Desfazer visiveis.
import fs from 'node:fs';
import { abrir, vigiar, login, ids, ir, AQUI, SHOTS } from './lib.mjs';
const TAG = process.env.TAG || 'depois';
const entradas = JSON.parse(fs.readFileSync(AQUI + '/entradas.json', 'utf8'));
const ctx = await abrir('perfil-admin', { w: 1366, h: 900 });
const page = await ctx.newPage(); vigiar(page, 'admin');
const esperar = (ms = 800) => page.waitForTimeout(ms);
await login(page, ids.usuarios.admin);
await ir(page, `/fiscal/entrada/conferir/${entradas['30']}`);
await page.getByRole('button', { name: /^2\./ }).click();
await page.locator('.conf-grade tbody tr.conf-linha').first().waitFor();
await esperar();
const out = {};
const reg = page.locator('.conf-grade .fiscal__tabela-scroll');
out.regiao = { role: await reg.getAttribute('role'), label: await reg.getAttribute('aria-label'), tabindex: await reg.getAttribute('tabindex') };
await reg.focus();
out.focoRegiao = await page.evaluate(() => { const e = document.activeElement; const cs = getComputedStyle(e); return { outline: cs.outlineStyle + ' ' + cs.outlineWidth, ehARegiao: e.classList.contains('fiscal__tabela-scroll') }; });
const antes = await reg.evaluate((e) => e.scrollLeft);
await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await esperar(300);
out.arrowRight = { antes, depois: await reg.evaluate((e) => e.scrollLeft), max: await reg.evaluate((e) => e.scrollWidth - e.clientWidth) };
await reg.evaluate((e) => (e.scrollLeft = 0));
await page.screenshot({ path: `${SHOTS}/${TAG}-regiao-focada-1366.png` });
await page.locator('.conf-grade tbody tr.conf-linha').first().locator('input[type=checkbox]').first().focus();
const passos = [];
for (let i = 0; i < 9; i++) {
  await page.keyboard.press('Tab'); await esperar(150);
  passos.push(await page.evaluate(() => {
    const e = document.activeElement; const r = e.getBoundingClientRect();
    const topo = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const sc = document.querySelector('.conf-grade .fiscal__tabela-scroll');
    return { el: (e.getAttribute('aria-label') || e.innerText || e.tagName).slice(0, 40), visivel: topo === e || e.contains(topo), esq: Math.round(r.left), scrollLeft: Math.round(sc.scrollLeft) };
  }));
}
out.tabLinha1 = passos;
const fator = page.locator('.conf-grade tbody tr.conf-linha').first().locator('input[data-col=fator]');
await fator.fill('12.345678');
await esperar(400);
await page.evaluate(() => document.querySelector('.conf-grade').scrollIntoView());
out.suja = await page.evaluate(() => {
  const tr = document.querySelector('.conf-grade tbody tr.conf-linha');
  const sc = document.querySelector('.conf-grade .fiscal__tabela-scroll'); const scR = sc.getBoundingClientRect();
  const bs = [...tr.querySelectorAll('.conf-acoes button')].map((b) => { const r = b.getBoundingClientRect(); return { t: b.innerText.trim(), dentro: r.left >= scR.left && r.right <= scR.right + 0.5, x: Math.round(r.left) }; });
  const td = tr.querySelector('.conf-acoes');
  return { botoes: bs, fundoAcoes: getComputedStyle(td).backgroundColor, fundoLinha: getComputedStyle(tr).backgroundColor, alturaLinha: Math.round(tr.getBoundingClientRect().height), larguraAcoes: Math.round(td.getBoundingClientRect().width) };
});
await page.screenshot({ path: `${SHOTS}/${TAG}-linha-alterada-1366.png` });
await reg.evaluate((e) => (e.scrollLeft = e.scrollWidth));
await esperar(300);
await page.screenshot({ path: `${SHOTS}/${TAG}-rolado-ao-fim-1366.png` });
await fator.focus(); await page.keyboard.press('Escape'); await esperar(500);
out.desfezComEsc = await fator.inputValue();
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(`${AQUI}/teclado-${TAG}.json`, JSON.stringify(out, null, 1));
await ctx.close();
