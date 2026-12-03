// Teclado e foco nos dialogos: ligar/desligar a caixa nova (ControleCaixaNova) e acao do acompanhamento (justificativa).
// Abre com Enter, confere o foco inicial, o Tab preso, Esc fecha e o foco volta ao abridor; axe com o dialogo aberto.
import * as U from './ui.mjs';
import * as L from './api.mjs';
const { reg, esperar, texto, foto, ids } = U;
const { ctx, page } = await U.iniciar({ largura: 1366 });
const ativo = () => page.evaluate(() => { const e = document.activeElement; return { tag: e?.tagName, testid: e?.getAttribute('data-testid'), rotulo: (e?.getAttribute('aria-label') || e?.innerText || '').replace(/\s+/g, ' ').slice(0, 70), dentro: !!e?.closest('[role=dialog]') }; });
// ---- dialogo da flag (caixa nova ligada: botao "Voltar a tela anterior")
await U.ir(page, '/fiscal/entrada'); await esperar(page, 3000);
const alt = page.getByTestId('alternar-caixa-nova').first();
await alt.focus(); await page.keyboard.press('Enter'); await esperar(page, 700);
const f0 = await ativo();
reg('d1 dialogo da flag: ao abrir o foco entra no dialogo', f0.dentro, `foco="${f0.rotulo}"`);
const a = await U.axe(page, 'dialogo-flag'); const r = U.soEntrada(a.violacoes).filter((v) => v.id !== 'color-contrast');
reg('d2 axe com o dialogo da flag aberto: sem violacao estrutural fora do shell', r.length === 0, JSON.stringify(a.violacoes.map((v) => v.id + ':' + v.total)));
const dentro = []; for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); dentro.push((await ativo()).dentro); }
reg('d3 Tab: 12 de 12 ficam dentro do dialogo', dentro.every(Boolean), `fora=${dentro.filter((x) => !x).length}`);
await page.keyboard.press('Escape'); await esperar(page, 600);
const f1 = await ativo();
reg('d4 Esc fecha o dialogo e o foco volta ao botao da flag', (await page.locator('[role=dialog]').count()) === 0 && f1.testid === 'alternar-caixa-nova', `foco testid=${f1.testid} "${f1.rotulo}"`);
const g = (await L.api('admin', 'GET', `/fiscal/entrada/caixa-nova?filial_id=${L.A}`)).corpo;
reg('d5 Esc nao altera a flag (continua ligada)', g?.caixa_nova === true, JSON.stringify(g));
// ---- desligar e ligar pelo teclado (Enter no foco), reversao e retorno
await alt.focus(); await page.keyboard.press('Enter'); await esperar(page, 600);
await page.locator('[role=dialog]').last().getByRole('button', { name: /^(Voltar|Desligar|Confirmar)/ }).last().focus();
await page.keyboard.press('Enter'); await esperar(page, 2500);
let g1 = (await L.api('admin', 'GET', `/fiscal/entrada/caixa-nova?filial_id=${L.A}`)).corpo;
reg('d6 desligar so pelo teclado (Enter): tela anterior e servidor com caixa_nova=false', g1?.caixa_nova === false && /Ligar a nova caixa de entrada/.test(await texto(page)), JSON.stringify(g1));
await page.getByTestId('alternar-caixa-nova').first().focus(); await page.keyboard.press('Enter'); await esperar(page, 600);
await page.locator('[role=dialog]').last().getByRole('button', { name: /^(Ligar|Confirmar)/ }).last().focus(); await page.keyboard.press('Enter'); await esperar(page, 2500);
g1 = (await L.api('admin', 'GET', `/fiscal/entrada/caixa-nova?filial_id=${L.A}`)).corpo;
reg('d7 ligar so pelo teclado: caixa nova de volta (flag deixada LIGADA)', g1?.caixa_nova === true, JSON.stringify(g1));
// ---- dialogo de acao do acompanhamento
await U.ir(page, '/fiscal/entrada/acompanhamento'); await esperar(page, 3500);
const botao = page.getByRole('button', { name: /^Marcar como tratada: nota/ }).first();
if (await botao.count()) {
  await botao.focus(); const nome = await botao.getAttribute('aria-label');
  await page.keyboard.press('Enter'); await esperar(page, 700);
  const fa = await ativo();
  reg('d8 dialogo de acao: foco entra no dialogo ao abrir', fa.dentro, `foco="${fa.rotulo}"`);
  const aa = await U.axe(page, 'dialogo-acao'); const ra = U.soEntrada(aa.violacoes).filter((v) => v.id !== 'color-contrast');
  reg('d9 axe com o dialogo de acao aberto: sem violacao estrutural', ra.length === 0, JSON.stringify(aa.violacoes.map((v) => v.id + ':' + v.total)));
  await page.keyboard.press('Escape'); await esperar(page, 600);
  const fb = await ativo();
  reg('d10 Esc fecha e o foco volta ao botao que abriu', (await page.locator('[role=dialog]').count()) === 0 && fb.rotulo === nome.replace(/\s+/g, ' ').slice(0, 70), `foco="${fb.rotulo}"`);
} else reg('d8 dialogo de acao', false, 'nenhuma entrada com acao Marcar como tratada disponivel');
await ctx.close();
U.salvarLog('a11y-dialogos');
const f = U.log.filter((l) => !l.ok).length;
console.log(`a11y-dialogos: ${U.log.length - f} passou, ${f} falhou`);
console.log(U.achados.filter((a) => !/404/.test(a.texto)).map((a) => `${a.tipo} ${a.texto.slice(0, 90)}`));
