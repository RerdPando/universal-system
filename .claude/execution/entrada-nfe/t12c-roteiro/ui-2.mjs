// T12c pela tela: caso a (ui-a) continuacao: manifestar (AN simulado), conferir, confirmar. 1366 e 390.
import { iniciar, ids, foto, achados, reg, rolagemH, larg, salvarLog } from './comum.mjs';
import { abrirPorNumero, iniciarOuContinuar, cabecalho, passo } from './comum2.mjs';
const { ctx, page } = await iniciar();
const esperar = (ms = 1500) => page.waitForTimeout(ms);
const texto = async () => page.locator('main').innerText();
const nota = ids.notas['ui-a'];
const marcas = {};
const T = (k, t0) => { marcas[k] = Date.now() - t0; };
await larg(page, 1366, 768);
await abrirPorNumero(page, nota.numero);
const dlg = page.locator('[role=dialog]');
// manifestacao: ciencia
let t0 = Date.now();
await page.getByRole('button', { name: 'Ciência da operação' }).click(); await esperar(800);
await foto(page, 'ui-a-3-dialogo-ciencia', false);
await dlg.last().getByRole('button', { name: /Ciência|Enviar|Confirmar|Registrar/ }).last().click(); await esperar(3500);
T('ciencia', t0);
let g = await page.locator('main').innerText();
reg('ui-a.2 ciencia da operacao pela tela (AN simulado)', /Ciência/.test(g) && !/erro/i.test((await page.locator('[role=alert]').allInnerTexts()).join()), (g.match(/Manifestação vigente\s*\n?[^\n]*/) || [''])[0]);
await foto(page, 'ui-a-4-pos-ciencia', false);
const gav = await page.locator('[role=dialog]').first().innerText().catch(() => '');
console.log('GAVETA', gav.replace(/\s+/g, ' ').slice(300, 700));
// confirmacao da operacao
t0 = Date.now();
await page.getByRole('button', { name: 'Confirmar a operação' }).click(); await esperar(800);
await foto(page, 'ui-a-5-dialogo-confirmacao', false);
const ck = dlg.last().getByRole('checkbox'); if (await ck.count()) await ck.first().check();
await dlg.last().getByRole('button', { name: /Confirmar|Enviar|Registrar/ }).last().click(); await esperar(3500);
T('confirmacaoOperacao', t0);
g = await page.locator('[role=dialog]').first().innerText().catch(() => '');
reg('ui-a.3 confirmacao da operacao pela tela', /Confirmação da operação|Confirmação/.test(g), (g.replace(/\s+/g, ' ').match(/Manifestação vigente[^A-Z]*\S+( \S+)?/) || [''])[0]);
await foto(page, 'ui-a-6-pos-confirmacao', false);
// conferencia
t0 = Date.now();
await iniciarOuContinuar(page);
reg('ui-a.4 abre a conferencia', /conferir\/\d+/.test(page.url()), page.url().replace(/.*#/, ''));
await foto(page, 'ui-a-7-conferencia-abre');
let t = await texto();
console.log('CONF0', t.replace(/\s+/g, ' ').slice(0, 800));
await cabecalho(page);
T('cabecalho', t0);
await passo(page, 2);
t = await texto();
console.log('ITENS', t.replace(/\s+/g, ' ').slice(0, 1200));
await foto(page, 'ui-a-8-itens');
await ctx.close();
salvarLog('ui-2'); console.log(JSON.stringify(marcas)); console.log(achados.filter((a) => a.tipo !== 'console' || !/404/.test(a.texto)));
