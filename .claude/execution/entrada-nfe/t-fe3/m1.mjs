// Medicao da grade de itens da conferencia: larguras x notas. TAG=antes|depois  (BASE_URL, PERFIL_SUF para o build antigo)
import fs from 'node:fs';
import { abrir, vigiar, login, ids, ir, AQUI, SHOTS } from './lib.mjs';
const TAG = process.env.TAG || 'depois';
const entradas = JSON.parse(fs.readFileSync(AQUI + '/entradas.json', 'utf8'));
const ctx = await abrir('perfil-admin', { w: 1366, h: 900 });
const page = await ctx.newPage(); vigiar(page, 'admin');
const esperar = (ms = 1200) => page.waitForTimeout(ms);
await login(page, ids.usuarios.admin);
const resultados = [];
for (const w of [390, 768, 1366, 1920]) {
  for (const q of ['5', '30', '100']) {
    await page.setViewportSize({ width: w, height: 900 });
    await ir(page, `/fiscal/entrada/conferir/${entradas[q]}`);
    await page.getByRole('button', { name: /^2\./ }).waitFor({ timeout: 20000 });
    await page.getByRole('button', { name: /^2\./ }).click();
    await page.locator('.conf-grade table tbody tr.conf-linha').first().waitFor({ timeout: 20000 });
    await esperar(600);
    const m = await page.evaluate(() => {
      const doc = document.documentElement;
      const sc = document.querySelector('.conf-grade .fiscal__tabela-scroll');
      const scR = sc.getBoundingClientRect();
      const linhas = [...sc.querySelectorAll('tbody tr.conf-linha')];
      const cartao = getComputedStyle(sc.querySelector('thead')).position === 'absolute';
      const dentro = (el) => { const r = el.getBoundingClientRect(); return r.left >= scR.left - 0.5 && r.right <= scR.right + 0.5 && r.right <= innerWidth + 0.5 && r.width > 0; };
      const acoesFora = linhas.filter((tr) => { const b = tr.querySelector('.conf-acoes button'); return !b || !dentro(b); }).length;
      const fatores = [...sc.querySelectorAll('input[data-col=fator]')];
      const cortados = fatores.filter((i) => i.scrollWidth > i.clientWidth + 1);
      const th = [...sc.querySelectorAll('thead th')].map((t) => ({ t: t.innerText.trim() || '(sel)', w: Math.round(t.getBoundingClientRect().width) }));
      const amostra = fatores.slice(0, 12).map((i) => i.value);
      const linha1 = linhas[0].getBoundingClientRect();
      return {
        paginaRolaH: doc.scrollWidth - doc.clientWidth,
        regiaoScrollW: sc.scrollWidth, regiaoClientW: sc.clientWidth, regiaoRolaH: sc.scrollWidth - sc.clientWidth,
        modoCartao: cartao, linhasNaPagina: linhas.length, acoesForaDaTela: acoesFora,
        fatores: fatores.length, fatoresCortados: cortados.length, maiorCorteFator: Math.max(0, ...cortados.map((i) => i.scrollWidth - i.clientWidth)),
        larguraFator: fatores[0] ? Math.round(fatores[0].getBoundingClientRect().width) : null, amostraFator: amostra,
        alturaLinha1: Math.round(linha1.height), colunas: th,
      };
    });
    let sticky = null;
    if (!m.modoCartao && m.regiaoRolaH > 0) {
      sticky = await page.evaluate(() => {
        const sc = document.querySelector('.conf-grade .fiscal__tabela-scroll');
        const b = sc.querySelector('tbody tr.conf-linha .conf-acoes button');
        const antes = Math.round(b.getBoundingClientRect().left);
        sc.scrollLeft = sc.scrollWidth; const fim = Math.round(b.getBoundingClientRect().left);
        sc.scrollLeft = 0; return { esquerdaSemRolar: antes, esquerdaRoladoAoFim: fim };
      });
    }
    await page.evaluate(() => document.querySelector('.conf-grade').scrollIntoView({ block: 'start' }));
    await esperar(300);
    const arq = `${SHOTS}/${TAG}-grade-${q}itens-${w}.png`;
    await page.screenshot({ path: arq });
    resultados.push({ largura: w, itens: Number(q), ...m, sticky, captura: arq });
    console.log(TAG, w, q, 'paginaRolaH', m.paginaRolaH, 'regiao', m.regiaoScrollW + '/' + m.regiaoClientW, 'cartao', m.modoCartao, 'acoesFora', m.acoesForaDaTela, 'fatorCortado', m.fatoresCortados, 'larg', m.larguraFator, JSON.stringify(sticky));
  }
}
fs.writeFileSync(`${AQUI}/medidas-${TAG}.json`, JSON.stringify(resultados, null, 1));
await ctx.close();
