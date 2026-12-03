// Contraste do .cfg-fiscal__link nas telas consumidoras (que existem neste banco): axe so da regra color-contrast.
import { abrir, login, ids, ir, AXE_SRC } from './lib.mjs';
const TAG = process.env.TAG;
const ctx = await abrir('perfil-admin', { w: 1366, h: 900 }); const page = await ctx.newPage();
await login(page, ids.usuarios.admin);
await ir(page, '/fiscal/entrada'); await page.waitForTimeout(2000);
const sel = page.getByRole('button', { name: 'Filial da configuração' });
if (await sel.count()) { const t = await sel.first().innerText(); if (!/Restaurante/.test(t)) { await sel.first().click(); await page.getByRole('option', { name: /Restaurante/ }).click(); await page.waitForTimeout(1500); } }
const rotas = ['/fiscal', '/fiscal/entrada', '/fiscal/entrada/acompanhamento', '/fiscal/entrada/regras-custo', '/fiscal/entrada/de-para-efd', '/fiscal/beneficios-fiscais', '/fiscal/configuracoes/perfis-operacao', '/fiscal/configuracoes/conversao-v2', '/fiscal/configuracoes/cenarios-tributarios', '/fiscal/produtos', '/fiscal/apuracao-icms', '/fiscal/configuracoes/entrada', '/fiscal/configuracoes/documentos'];
for (const r of rotas) {
  await ir(page, r); await page.waitForTimeout(2500);
  await page.evaluate(AXE_SRC);
  const o = await page.evaluate(async () => {
    const links = [...document.querySelectorAll('.cfg-fiscal__link')];
    const x = await window.axe.run(document, { runOnly: ['color-contrast'] });
    const ruins = x.violations.flatMap((v) => v.nodes).filter((n) => /cfg-fiscal__link/.test(n.html + n.target.join(' '))).map((n) => (n.any[0]?.message || '').slice(0, 80));
    const passou = x.passes.flatMap((v) => v.nodes).filter((n) => /cfg-fiscal__link/.test(n.html)).length;
    return { links: links.length, reprovados: ruins.length, aprovados: passou, amostra: ruins[0] || null };
  });
  console.log(TAG, r.padEnd(46), JSON.stringify(o));
}
await ctx.close();
