import { iniciar, ids, foto, ir, achados, reg, rolagemH, LARGURAS, larg, salvarLog } from './comum.mjs';
import { abrirPorNumero, iniciarOuContinuar, cabecalho, passo } from './comum2.mjs';
const { ctx, page } = await iniciar();
const esperar = (ms = 1500) => page.waitForTimeout(ms);
const larguras = async (nome, cenario) => {
  const orig = page.viewportSize();
  for (const [w, h] of LARGURAS) {
    await larg(page, w, h);
    const sc = await rolagemH(page);
    const f = await foto(page, `${nome}-${w}`);
    reg(`${cenario} ${nome} em ${w}px: sem rolagem horizontal da página`, sc <= 1, `delta=${sc} ${f}`);
  }
  await larg(page, orig.width, orig.height);
};
const texto = async () => page.locator('main').innerText();
const bloqueios = async () => Number(((await texto()).match(/(\d+) bloqueios? impede/) || [0, 0])[1]);

await abrirPorNumero(page, 31002); await iniciarOuContinuar(page); await passo(page, 2);
// lote do XML (item 3)
await page.getByRole('button', { name: 'Limpar seleção' }).click().catch(() => {}); await esperar(500);
await page.getByLabel('Selecionar o item 3 para o lote').check();
await page.locator('.conf-lote__acao select').selectOption('ACEITAR_LOTES_XML'); await page.getByRole('button', { name: 'Pré-visualizar', exact: true }).click(); await esperar(2500);
const tl = await texto();
await foto(page, 'b2-previa-lotes');
reg('b2 prévia "Aceitar os lotes do XML" no item 3', /Aceitar os lotes do XML/.test(tl) && /LOTE-A1/.test(tl), (tl.match(/Prévia:[^\n]*/) || [''])[0]);
const aplicarLote = page.getByRole('button', { name: /^Aplicar a 1 item/ });
if (await aplicarLote.count()) { await aplicarLote.click(); await esperar(3000); }
await passo(page, 4);
await larguras('b2-revisao', 'b2');
const tr = await texto();
reg('b2 revisão: 37 de 45 itens entram no estoque; 8 fora, custo total do servidor', /Itens que entram no estoque\s*\n?\s*37 de 45/.test(tr) || /37 de 45/.test(tr), (tr.match(/Itens que entram no estoque\s*\n?[^\n]*/) || [''])[0] + ' | ' + (tr.match(/Custo total previsto\s*\n?[^\n]*/) || [''])[0]);
await page.getByLabel(/Revisei este resumo/).check(); await esperar(300);
await page.getByRole('button', { name: /Confirmar lançamento da compra/ }).click(); await esperar(600);
await page.locator('[role=dialog]').getByLabel(/Entendo que/).check();
await page.locator('[role=dialog]').getByRole('button', { name: /Confirmar lançamento da compra/ }).click(); await esperar(6000);
const tf = await texto();
await foto(page, 'b2-confirmada');
reg('b2 confirmação da nota longa', /confirmad/i.test(tf), tf.replace(/\s+/g, ' ').slice(300, 500));
await ctx.close();
salvarLog('r2b-conferencia'); console.log(achados.filter((a) => a.tipo !== 'console' || !/404/.test(a.texto)));
