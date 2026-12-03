// Regressivo das 4 larguras nas telas alteradas: caixa (com a flag ligada), acompanhamento e prontidao.
// Mede rolagem horizontal da pagina, regioes rolaveis acessiveis, controles fora da tela, axe fora do shell e captura.
import * as U from './ui.mjs';
import * as L from './api.mjs';
const { reg, esperar, texto, foto } = U;
const telas = [
  ['caixa', '/fiscal/entrada', async (p) => { await p.getByRole('tab', { name: /Todas/ }).click().catch(() => {}); await p.waitForTimeout(1500); }],
  ['acompanhamento', '/fiscal/entrada/acompanhamento', async () => {}],
  ['prontidao', '/fiscal/entrada/prontidao-conferencia', async () => {}],
];
const { ctx, page } = await U.iniciar({ largura: 1366 });
for (const w of [390, 768, 1366, 1920]) {
  await U.larg(page, w);
  for (const [nome, rota, antes] of telas) {
    await U.ir(page, rota); await esperar(page, 3000); await antes(page); await esperar(page, 600);
    const m = await page.evaluate(() => {
      const doc = document.documentElement;
      const regioes = [...document.querySelectorAll('main .fiscal__tabela-scroll')].map((e) => ({ rola: e.scrollWidth > e.clientWidth + 1, role: e.getAttribute('role'), tabindex: e.getAttribute('tabindex'), label: !!e.getAttribute('aria-label') }));
      const todos = [...document.querySelectorAll('main button, main a, main input, main select')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1); });
      const fora = todos.filter((e) => !e.closest('.fiscal__tabela-scroll')).length; const foraEmRegiao = todos.length - fora;
      return { paginaRolaH: doc.scrollWidth - doc.clientWidth, regioes, controlesForaDaTela: fora, controlesAlemDaBordaNaRegiaoRolavel: foraEmRegiao };
    });
    const a = await U.axe(page, `${nome}-${w}`);
    const ent = U.soEntrada(a.violacoes);
    const regOk = m.regioes.every((r) => !r.rola || (r.role === 'region' && r.tabindex === '0' && r.label));
    const so = ent.filter((v) => v.id !== 'color-contrast');
    reg(`reg ${nome} ${w}px: sem rolagem horizontal da pagina, regioes rolaveis acessiveis, nada fora da tela, axe sem violacao estrutural`, m.paginaRolaH <= 1 && regOk && m.controlesForaDaTela === 0 && so.length === 0, `${JSON.stringify({ ...m, regioes: m.regioes.length + ' regioes (' + m.regioes.filter((r) => r.rola).length + ' rolam)' })} axeEntrada=${JSON.stringify(ent.map((v) => v.id + ':' + v.nos.length))}`);
    await foto(page, `reg-${nome}-${w}`);
  }
}
await ctx.close();
U.salvarLog('regressivo');
const f = U.log.filter((l) => !l.ok).length;
console.log(`regressivo: ${U.log.length - f} passou, ${f} falhou`);
console.log(U.achados.filter((a) => !/404/.test(a.texto)).map((a) => `${a.tipo} ${a.texto.slice(0, 90)}`));
