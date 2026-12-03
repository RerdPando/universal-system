// T12c pela tela: caso a (ui-a) conferencia ate a confirmacao; 1366 e 390.
import { iniciar, ids, foto, ir, achados, reg, rolagemH, larg, salvarLog } from './comum.mjs';
const { ctx, page } = await iniciar();
const esperar = (ms = 1500) => page.waitForTimeout(ms);
const texto = async () => page.locator('main').innerText();
const marcas = {};
await larg(page, 1366, 768);
await ir(page, '/fiscal/entrada/conferir/5'); await esperar(3500);
const passo = async (n) => { await page.getByRole('button', { name: new RegExp('^' + n + '\\.') }).click(); await esperar(1200); };
await passo(2);
let t = await texto();
reg('ui-a.5 itens ja vinculados (vinculos criados pelo caso a da API reaproveitados), sem pendencia', /sem pendências/i.test(t) && (t.match(/vínculo pelo código do fornecedor/g) || []).length === 2, (t.match(/vínculo pelo código[^\n]*/g) || []).join(' | ').slice(0, 160));
await foto(page, 'ui-a-9-itens-1366');
await passo(3); t = await texto();
reg('ui-a.6 custo do servidor R$ 540,00 (so vProd)', /540,00/.test(t), (t.match(/Custo total[^\n]*\n?[^\n]*/) || [''])[0]);
await passo(4); t = await texto();
await foto(page, 'ui-a-10-revisao-1366');
console.log('REV', t.replace(/\s+/g, ' ').slice(0, 1600));
const btns = await page.getByRole('button').allInnerTexts(); console.log('BTNS', JSON.stringify(btns.filter((b) => /reconhec|confirmar|revisei/i.test(b))));
const cks = await page.getByRole('checkbox').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || e.closest('label')?.innerText)); console.log('CKS', JSON.stringify(cks));
for (const [w, h] of [[390, 844]]) { await larg(page, w, h); reg(`ui-a revisao em ${w}px sem rolagem horizontal`, (await rolagemH(page)) <= 1, 'delta=' + (await rolagemH(page))); await foto(page, `ui-a-11-revisao-${w}`); await larg(page, 1366, 768); }
await ctx.close();
salvarLog('ui-3'); console.log(achados.filter((a) => a.tipo !== 'console' || !/404/.test(a.texto)));
