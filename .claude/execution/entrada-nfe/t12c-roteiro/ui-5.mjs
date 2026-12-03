// T12c pela tela: caso d (ui-d, 30 itens): importar, manifestar, conferir (sugestoes + lote), reconhecer, confirmar. Tempos medidos.
import path from 'node:path';
import { iniciar, ids, foto, ir, achados, reg, rolagemH, larg, salvarLog } from './comum.mjs';
import { abrirPorNumero, iniciarOuContinuar, cabecalho } from './comum2.mjs';
const { ctx, page } = await iniciar();
const esperar = (ms = 1500) => page.waitForTimeout(ms);
const texto = async () => page.locator('main').innerText();
const nota = ids.notas['ui-d'];
const marcas = {};
const passo = async (n) => { await page.getByRole('button', { name: new RegExp('^' + n + '\\.') }).click(); await esperar(1200); };
await larg(page, 1366, 768);
const R = !!process.env.RESUME;
let t0 = Date.now();
if (!R) {
await page.locator('input[aria-label="XML da NF-e"]').setInputFiles(path.join(process.env.SAIDA, 'xml', nota.arquivo));
await page.getByText(/Aceita/).first().waitFor({ timeout: 20000 }).catch(() => {});
marcas.importar = Date.now() - t0;
reg('ui-d.1 importacao pela caixa: aceita', /Aceita/.test(await texto()), `${marcas.importar} ms`);
await abrirPorNumero(page, nota.numero);
const dlg = page.locator('[role=dialog]');
t0 = Date.now();
await page.getByRole('button', { name: 'Ciência da operação' }).click(); await esperar(800);
await dlg.last().getByRole('button', { name: /Enviar/ }).click(); await page.getByText('Ciência da operação registrada').waitFor({ timeout: 20000 }).catch(() => {});
marcas.ciencia = Date.now() - t0; await esperar(1500);
t0 = Date.now();
await page.getByRole('button', { name: 'Confirmar a operação' }).click(); await esperar(800);
await dlg.last().getByRole('checkbox').first().check();
await dlg.last().getByRole('button', { name: /Enviar/ }).click(); await page.getByText('Confirmação da operação registrada').waitFor({ timeout: 20000 }).catch(() => {});
marcas.confirmacaoOperacao = Date.now() - t0; await esperar(1500);
const g = await dlg.first().innerText();
reg('ui-d.2 ciencia e confirmacao da operacao pela tela', /Manifestação vigente\s*\n?\s*Confirmada/.test(g), `${marcas.ciencia} ms + ${marcas.confirmacaoOperacao} ms`);
}
// conferencia
const tConf = Date.now();
if (R) { await ir(page, '/fiscal/entrada/conferir/6'); await esperar(3500); } else { await iniciarOuContinuar(page);
await cabecalho(page); }
marcas.abrirECabecalho = Date.now() - tConf;
await passo(1);
if (await page.getByRole('button', { name: /reconhecer/i }).count()) {
await page.getByRole('button', { name: /reconhecer/i }).first().click(); await esperar(800);
const dr = page.locator('[role=dialog]').last();
await dr.locator('textarea').fill('Reconhecimento de teste T12c: XML derivado de nota real, conferido no AN simulado, sem SEFAZ.');
const ck = dr.getByRole('checkbox'); if (await ck.count()) await ck.first().check();
await dr.getByRole('button').filter({ hasText: /Reconhecer|Registrar|Confirmar/ }).last().click(); await esperar(2500); }
await passo(2);
let t = await texto();
const pend0 = Number((t.match(/Só com pendência \((\d+)\)/) || [0, -1])[1]);
await foto(page, 'ui-d-1-itens-1366');
reg('ui-d.3 30 itens; 28 sem vinculo (cProd novos), os 2 primeiros reaproveitam o vinculo', pend0 === 28, `pendentes=${pend0}`);
const tV = Date.now();
await page.getByRole('button', { name: /Buscar sugestões/ }).click();
await esperar(5000);
marcas.buscarSugestoes = Date.now() - tV;
for (let k = 0; k < 4; k++) { const mais = page.getByRole('button', { name: 'Carregar mais sugestões' }); if (!(await mais.count())) break; await mais.click(); await esperar(2500); }
let escolhidos = 0;
{
  const rotulos = await page.getByRole('button', { name: /^Escolher .* para o item \d+/ }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
  const vistos = new Set();
  for (const r of rotulos) {
    const n = r.match(/item (\d+)$/)[1]; if (vistos.has(n)) continue; vistos.add(n);
    await page.getByRole('button', { name: r, exact: true }).click(); escolhidos++;
    await page.getByLabel(`Fator de conversão do item ${n}`, { exact: true }).fill(Number(n) % 2 === 1 ? '1' : '50');
  }
}
await foto(page, 'ui-d-2-sugestoes-escolhidas');
console.log('escolhidos (cliques)', escolhidos);
const tP = Date.now();
await page.getByRole('button', { name: 'Pré-visualizar os vínculos escolhidos' }).click();
await page.getByRole('button', { name: /^Aplicar a \d+ itens?/ }).waitFor({ timeout: 30000 });
marcas.previa = Date.now() - tP;
await foto(page, 'ui-d-3-previa');
const ap = page.getByRole('button', { name: /^Aplicar a \d+ itens?/ });
const rotulo = await ap.innerText();
const tA = Date.now(); await ap.click(); await esperar(3500); marcas.aplicar = Date.now() - tA;
t = await texto();
const pend1 = Number((t.match(/Só com pendência \((\d+)\)/) || [0, -1])[1]);
reg('ui-d.4 vinculos pela tela via sugestoes (previa + aplicar)', pend1 === 0, `${rotulo}; pendentes depois=${pend1}; cliques=${escolhidos}`);
marcas.conferenciaItens = Date.now() - tV;
await passo(4); t = await texto();
await foto(page, 'ui-d-4-revisao-1366');
reg('ui-d.5 revisao: 30 de 30 itens, custo R$ 5.580,00, sem bloqueios', /30 de 30/.test(t) && /5\.580,00/.test(t) && /Pendências que bloqueiam\s*\n?\s*0/.test(t), (t.match(/Itens que entram no estoque\s*\n?[^\n]*/) || [''])[0].replace(/\n/g, ' '));
t0 = Date.now();
await page.getByLabel(/Revisei este resumo/).check(); await esperar(300);
await page.getByRole('button', { name: /Confirmar lançamento da compra/ }).click(); await esperar(700);
const d2 = page.locator('[role=dialog]').last();
await d2.getByLabel(/Entendo que/).check();
await d2.getByRole('button', { name: /Confirmar lançamento da compra/ }).click();
await page.getByText(/já recebeu/).first().waitFor({ timeout: 40000 }).catch(() => {});
marcas.confirmar = Date.now() - t0; await esperar(2000);
t = await texto();
await foto(page, 'ui-d-5-confirmada');
reg('ui-d.6 entrada de 30 itens confirmada pela tela, estoque recebido', /já recebeu/.test(t), `${marcas.confirmar} ms`);
for (const [w, h] of [[390, 844], [1366, 768]]) { await larg(page, w, h); reg(`ui-d final em ${w}px sem rolagem horizontal`, (await rolagemH(page)) <= 1, 'delta=' + (await rolagemH(page))); await foto(page, `ui-d-6-final-${w}`); }
console.log('TEMPOS_UI', JSON.stringify(marcas));
await ctx.close();
salvarLog('ui-5'); console.log(achados.filter((a) => a.tipo !== 'console' || !/404/.test(a.texto)));
