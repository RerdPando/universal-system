// Prepara: login, liga a caixa nova da filial A pela tela, abre as conferencias das notas de 5/30/100 itens.
import fs from 'node:fs';
import { abrir, vigiar, login, ids, ir, AQUI } from './lib.mjs';
const ctx = await abrir('perfil-admin', { w: 1366, h: 900 });
const page = await ctx.newPage(); vigiar(page, 'admin');
const esperar = (ms = 1200) => page.waitForTimeout(ms);
await login(page, ids.usuarios.admin);
await ir(page, '/fiscal/entrada'); await esperar(2500);
const sel = page.getByRole('button', { name: 'Filial da configuração' });
if (await sel.count()) { const t = await sel.first().innerText(); console.log('filial:', t); if (!/Restaurante/.test(t)) { await sel.first().click(); await page.getByRole('option', { name: /Restaurante/ }).click(); await esperar(2000); } }
const alt = page.getByTestId('alternar-caixa-nova').first();
await alt.waitFor({ timeout: 15000 });
if (/Ligar/.test(await alt.innerText())) {
  await alt.click(); await esperar(500);
  await page.locator('[role=dialog]').last().getByRole('button', { name: 'Ligar', exact: true }).click(); await esperar(2000);
}
console.log('botao agora:', await page.getByTestId('alternar-caixa-nova').first().innerText());
const entradas = {};
for (const q of ['5', '30', '100']) {
  const r = await page.evaluate(async (docId) => {
    const t = localStorage.getItem('foodsystem.token');
    const x = await fetch(`/api/fiscal/entrada/documentos/${docId}/conferencia`, { method: 'POST', headers: { Authorization: `Bearer ${t}` } });
    return { status: x.status, corpo: await x.json().catch(() => null) };
  }, ids.docs.grade[q].id);
  console.log(q, r.status, r.corpo?.entrada?.id ?? JSON.stringify(r.corpo).slice(0, 200));
  entradas[q] = r.corpo?.entrada?.id;
}
fs.writeFileSync(AQUI + '/entradas.json', JSON.stringify(entradas));
await ctx.close();
