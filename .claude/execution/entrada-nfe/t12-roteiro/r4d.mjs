import { iniciar, ids, foto, ir, achados, reg, rolagemH, LARGURAS, larg, salvarLog, AQUI } from './comum.mjs';
import { abrirPorNumero } from './comum2.mjs';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const axeFonte = createRequire(AQUI + '/pw/x.js').resolve('axe-core/axe.min.js');
const { ctx, page } = await iniciar();
const esperar = (ms = 1500) => page.waitForTimeout(ms);
const texto = async () => page.locator('main').innerText();
const larguras = async (nome, cenario) => {
  const orig = page.viewportSize();
  for (const [w, h] of LARGURAS) { await larg(page, w, h); const sc = await rolagemH(page); const f = await foto(page, `${nome}-${w}`); reg(`${cenario} ${nome} em ${w}px: sem rolagem horizontal da página`, sc <= 1, `delta=${sc} ${f}`); }
  await larg(page, orig.width, orig.height);
};
const axe = async (nome, regras = ['wcag2a', 'wcag2aa']) => {
  await page.addScriptTag({ path: axeFonte });
  const r = await page.evaluate(async (tags) => { const x = await window.axe.run(document, { runOnly: { type: 'tag', values: tags } }); return x.violations.map((v) => ({ id: v.id, impacto: v.impact, n: v.nodes.length, ex: v.nodes[0].target.join(' ').slice(0, 90), alvos: v.nodes.map((n) => n.target.join(' ').slice(0, 110)) })); }, regras);
  fs.writeFileSync(`${AQUI}/axe-${nome}.json`, JSON.stringify(r, null, 1));
  return r;
};

// permissão: usuário sem fiscal.entrada.integracao.operar
const { abrir, vigiar, login } = await import('./lib.mjs');
const ctxC = await abrir('perfil-conf'); const pc = await ctxC.newPage(); vigiar(pc, 'conferente');
await login(pc, ids.usuarios.conferente);
await pc.evaluate((f) => { localStorage.setItem('foodsystem.filial', String(f)); }, ids.filialA);
await ir(pc, '/fiscal/entrada/acompanhamento'); await pc.reload(); await pc.waitForTimeout(3500);
const tc = await pc.locator('main').innerText();
const botoesAcao = await pc.getByRole('button', { name: /^(Reprocessar|Marcar como tratada|Escalar)/ }).count();
await foto(pc, 'c-acompanhamento-conferente');
reg('c4 NEGATIVO: conferente sem a permissão de operar a integração vê a tela mas SEM botões de ação', /Acompanhamento das entradas/.test(tc) && botoesAcao === 0, `botoes=${botoesAcao}`);
const idLm = ids.docs.letraMorta[1].entradaId;
const direto = await pc.evaluate(async (id) => { const tk = localStorage.getItem('foodsystem.token'); const r = await fetch(`/api/fiscal/entrada/integracao/${id}/reprocessar`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tk }, body: JSON.stringify({ justificativa: 'tentativa direta sem permissão do roteiro' }) }); return r.status; }, idLm);
reg('c4 NEGATIVO: o servidor recusa o reprocesso do conferente sem a permissão (403)', direto === 403, `status=${direto}`);
// leitor: nem a página
const ctxL = await abrir('perfil-leitor'); const pl = await ctxL.newPage(); vigiar(pl, 'leitor');
await login(pl, ids.usuarios.leitor);
await pl.evaluate((f) => localStorage.setItem('foodsystem.filial', String(f)), ids.filialA);
await ir(pl, '/fiscal/entrada/acompanhamento'); await pl.reload(); await pl.waitForTimeout(3500);
const tl = await pl.locator('main').innerText();
reg('c4 leitor (só visualizar): acompanhamento abre em leitura sem ações', (await pl.getByRole('button', { name: /^(Reprocessar|Marcar como tratada|Escalar)/ }).count()) === 0, tl.replace(/\s+/g, ' ').slice(0, 120));
await ctxL.close();

// ======================== Prontidão ========================
await ir(page, '/fiscal/entrada/prontidao-conferencia'); await esperar(3000);
const tp = await texto();
console.log(tp.slice(0, 1200));
await foto(page, 'c-prontidao-1366');
reg('c5 prontidão da conferência carrega com os itens de verificação', tp.length > 200 && !/Não foi possível/.test(tp), tp.replace(/\s+/g, ' ').slice(0, 200));
await larguras('c-prontidao', 'c5');
const btnRascunho = page.getByRole('button', { name: /rascunho|modelo de custo|sugerid/i });
console.log('botões rascunho:', await btnRascunho.count());

// ======================== (d) acessibilidade por teclado ========================
await ir(page, '/fiscal/entrada'); await esperar(2500);
// Tab até a primeira aba e setas
await page.getByRole('tab').first().focus(); await page.keyboard.press('ArrowRight'); await esperar(900);
const sel = await page.getByRole('tab', { selected: true }).innerText();
reg('d1 caixa: setas movem entre as abas (padrão de tablist)', /Em andamento/.test(sel), `aba=${sel.replace(/\s+/g, ' ')}`);
await page.keyboard.press('End'); await esperar(700);
const sel2 = await page.getByRole('tab', { selected: true }).innerText().catch(() => '');
reg('d1 caixa: End vai à última aba', /Todas/.test(sel2), sel2.replace(/\s+/g, ' '));
await page.keyboard.press('Home'); await esperar(700);
// foco visível em controles
const foco = [];
await page.getByLabel('Buscar notas').focus();
for (let i = 0; i < 8; i++) { await page.keyboard.press('Tab'); foco.push(await page.evaluate(() => { const a = document.activeElement; const c = getComputedStyle(a); return { el: a.tagName + ':' + (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 30), outline: c.outlineStyle + ' ' + c.outlineWidth, sombra: c.boxShadow !== 'none' }; })); }
const semFoco = foco.filter((f) => /none/.test(f.outline) && !f.sombra);
reg('d2 foco visível (outline ou sombra) nos 8 próximos controles após a busca', semFoco.length === 0, semFoco.length ? 'sem foco: ' + semFoco.map((f) => f.el).join(' ; ') : foco.map((f) => f.el).join(' > '));
// diálogo: foco entra e volta
await page.getByRole('button', { name: /^Abrir a NF-e/ }).first().focus(); await page.keyboard.press('Enter'); await esperar(1500);
const dentro = await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'));
reg('d3 drawer da nota: o foco entra no painel ao abrir', dentro, `dentro=${dentro}`);
await page.keyboard.press('Escape'); await esperar(700);
const voltou = await page.evaluate(() => (document.activeElement?.getAttribute('aria-label') || '').startsWith('Abrir a NF-e'));
reg('d3 drawer da nota: Esc fecha e devolve o foco ao botão que abriu', voltou, `foco=${await page.evaluate(() => (document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName))}`);
// teclado na grade da conferência: nota 31001 já confirmada; usar uma em conferência (30 e 29): abrir pela caixa
await abrirPorNumero(page, 31029);
await page.getByRole('button', { name: /Continuar|Conferir a entrada/ }).first().click().catch(() => {}); await esperar(3500);
// axe nas telas
for (const [nome, rota] of [['caixa', '/fiscal/entrada'], ['acompanhamento', '/fiscal/entrada/acompanhamento'], ['prontidao', '/fiscal/entrada/prontidao-conferencia']]) {
  await ir(page, rota); await esperar(2800);
  const v = await axe(nome);
  const graves = v.filter((x) => ['serious', 'critical'].includes(x.impacto)).map((x) => ({ ...x, n: x.alvos.filter((a) => !/sidebar/.test(a)).length, ex: x.alvos.find((a) => !/sidebar/.test(a)) || '' })).filter((x) => x.n > 0);
  reg(`d4 axe (WCAG 2 A/AA) na tela ${nome}: sem violações sérias/críticas`, graves.length === 0, `${v.length} violações; graves: ${graves.map((g) => `${g.id}(${g.n}) ex=${g.ex}`).join(' ; ') || 'nenhuma'}`);
}
// axe na conferência (página inteira) com a nota em conferência
await ir(page, '/fiscal/entrada?aba=todas&status=EM_CONFERENCIA'); await esperar(2500);
await page.getByRole('button', { name: /^Abrir a NF-e/ }).first().click(); await esperar(1500);
await page.getByRole('button', { name: /Conferir a entrada|Continuar/ }).first().click().catch(() => {}); await esperar(3500);
if (/conferir\/\d+/.test(page.url())) {
  for (const p of [1, 2, 3, 4]) { await page.getByRole('button', { name: new RegExp('^' + p + '\\.') }).click(); await esperar(1200); const v = await axe('conferencia-passo' + p); const graves = v.filter((x) => ['serious', 'critical'].includes(x.impacto)).map((x) => ({ ...x, n: x.alvos.filter((a) => !/sidebar/.test(a)).length, ex: x.alvos.find((a) => !/sidebar/.test(a)) || '' })).filter((x) => x.n > 0); reg(`d4 axe na conferência, passo ${p}: sem violações sérias/críticas`, graves.length === 0, `${v.length} violações; graves: ${graves.map((g) => `${g.id}(${g.n}) ex=${g.ex}`).join(' ; ') || 'nenhuma'}`); }
  // teclado na grade (setas e Esc)
  await page.getByRole('button', { name: /^2\./ }).click(); await esperar(800);
  await page.getByLabel(/Selecionar o item 1 para o lote/).focus(); await page.keyboard.press('Space'); await esperar(300);
  const marcado = await page.getByLabel(/Selecionar o item 1 para o lote/).isChecked();
  reg('d5 conferência: checkbox de seleção do item responde à barra de espaço', marcado, `marcado=${marcado}`);
} else reg('d4 conferência', false, 'não abriu a conferência: url=' + page.url());
await ctxC.close();
await ctx.close();
salvarLog('r4d'); console.log(achados.filter((a) => a.tipo !== 'console' || !/404/.test(a.texto)));
