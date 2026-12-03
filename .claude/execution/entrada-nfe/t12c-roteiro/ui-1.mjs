// T12c pela tela (1366 e 390): caso a (ui-a): importar, manifestar, conferir (vinculos reaproveitados), confirmar.
import path from 'node:path';
import { iniciar, ids, foto, achados, reg, rolagemH, larg, salvarLog } from './comum.mjs';
import { abrirPorNumero, iniciarOuContinuar, cabecalho, passo } from './comum2.mjs';
const { ctx, page } = await iniciar();
const esperar = (ms = 1500) => page.waitForTimeout(ms);
const texto = async () => page.locator('main').innerText();
const nota = ids.notas['ui-a'];
const t0 = Date.now();
await larg(page, 1366, 768);
// 1. importar pela caixa
await page.locator('input[aria-label="XML da NF-e"]').setInputFiles(path.join(process.env.SAIDA, 'xml', nota.arquivo));
await esperar(3000);
let t = await texto();
await foto(page, 'ui-a-1-importado');
reg('ui-a.1 importacao pela caixa: aceita', /aceit|importad/i.test(t), (t.match(/[^\n]*(aceit|importad)[^\n]*/i) || [''])[0].slice(0, 120));
// 2. abre pela busca e a gaveta
await abrirPorNumero(page, nota.numero);
await foto(page, 'ui-a-2-gaveta', false);
const botoes = await page.getByRole('button').allInnerTexts();
console.log('BOTOES', JSON.stringify(botoes.filter((b) => /ci[eê]ncia|confirm|manifest|conferir|reconhec/i.test(b))));
const gav = await page.locator('[role=dialog]').first().innerText().catch(() => '');
console.log('GAVETA', gav.replace(/\s+/g, ' ').slice(0, 600));
await ctx.close();
salvarLog('ui-1'); console.log(achados.filter((a) => a.tipo !== 'console' || !/404/.test(a.texto)));
