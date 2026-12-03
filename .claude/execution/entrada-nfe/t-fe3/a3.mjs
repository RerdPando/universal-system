// axe (WCAG A/AA) + foco/teclado em gavetas e dialogos. TAG=antes|depois  (BASE_URL, PERFIL_SUF para o build antigo)
import fs from 'node:fs';
import { abrir, vigiar, login, ids, ir, AQUI, SHOTS, AXE_SRC, achados } from './lib.mjs';
const TAG = process.env.TAG || 'depois';
const entradas = JSON.parse(fs.readFileSync(AQUI + '/entradas.json', 'utf8'));
const ctx = await abrir('perfil-admin', { w: 1366, h: 900 });
const page = await ctx.newPage(); vigiar(page, 'admin');
const esperar = (ms = 900) => page.waitForTimeout(ms);
const GLOBAL = /sidebar|support-card|company-switcher|topbar|avatar|status-badge|breadcrumb|kbd|notificac/;
const res = { axe: {}, foco: {} };
async function axe(nome) {
  await page.evaluate(AXE_SRC);
  const r = await page.evaluate(async () => {
    const x = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] });
    return x.violations.map((v) => ({ id: v.id, impacto: v.impact, nos: v.nodes.map((nn) => ({ alvo: nn.target.join(' ').slice(0, 110), html: nn.html.slice(0, 120), resumo: (nn.any[0]?.message || nn.all[0]?.message || '').slice(0, 140) })) }));
  });
  const daEntrada = r.map((v) => ({ ...v, nos: v.nos.filter((n) => !GLOBAL.test(n.alvo + n.html)) })).filter((v) => v.nos.length);
  res.axe[nome] = { total: r.map((v) => `${v.id}:${v.nos.length}`), daEntrada: daEntrada.map((v) => ({ id: v.id, impacto: v.impacto, n: v.nos.length, amostra: v.nos.slice(0, 3).map((n) => n.alvo + ' => ' + n.resumo) })) };
  console.log(TAG, 'AXE', nome, 'total', res.axe[nome].total.join(' '), '| da entrada:', daEntrada.map((v) => `${v.id}:${v.nos.length}`).join(' ') || 'nenhuma');
}
const ativo = () => page.evaluate(() => { const e = document.activeElement; return { tag: e?.tagName, label: (e?.getAttribute('aria-label') || e?.innerText || e?.id || '').slice(0, 60), dentroDoDialogo: !!e?.closest('[role=dialog]') }; });
const tentar = async (nome, fn) => { try { await fn(); } catch (e) { res.foco[nome + '_ERRO'] = String(e).slice(0, 200); console.log(TAG, 'ERRO em', nome, String(e).slice(0, 160)); } };

await login(page, ids.usuarios.admin);
await ir(page, '/fiscal/entrada'); await esperar(2500);
{ const sel = page.getByRole('button', { name: 'Filial da configuração' });
  if (await sel.count()) { const t = await sel.first().innerText(); if (!/Restaurante/.test(t)) { await sel.first().click(); await page.getByRole('option', { name: /Restaurante/ }).click(); await esperar(2000); } } }
// ---- caixa
await page.setViewportSize({ width: 1366, height: 900 });
await ir(page, '/fiscal/entrada');
await page.locator('.caixa__tabela').waitFor({ timeout: 20000 });
await esperar();
await tentar('caixa', async () => {
  await axe('caixa-1366');
  res.foco.caixaRegiao = await page.evaluate(() => { const e = document.querySelector('.caixa__tabela').closest('.fiscal__tabela-scroll'); return { role: e.getAttribute('role'), label: e.getAttribute('aria-label'), tabindex: e.getAttribute('tabindex'), rolavel1366: e.scrollWidth > e.clientWidth }; });
  // alcanca a regiao rolavel so com Tab e ve o anel de foco?
  await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
  let achou = null;
  for (let i = 0; i < 80 && !achou; i++) { await page.keyboard.press('Tab'); achou = await page.evaluate(() => { const e = document.activeElement; if (e?.classList.contains('fiscal__tabela-scroll')) { const cs = getComputedStyle(e); return { aria: e.getAttribute('aria-label'), outline: cs.outlineStyle + ' ' + cs.outlineWidth + ' ' + cs.outlineColor }; } return null; }); }
  res.foco.caixaRegiaoPorTab = achou ?? 'nao alcancada em 80 Tabs';
  await page.setViewportSize({ width: 390, height: 800 }); await esperar(600);
  await axe('caixa-390');
  res.foco.caixaRegiao390 = await page.evaluate(() => { const e = document.querySelector('.caixa__tabela').closest('.fiscal__tabela-scroll'); return { rolavel: e.scrollWidth > e.clientWidth, tabindex: e.getAttribute('tabindex') }; });
  await page.setViewportSize({ width: 1366, height: 900 }); await esperar(600);
});
// ---- ControleCaixaNova: dialogo e foco
await tentar('dialogoFlag', async () => {
  const alt = page.getByTestId('alternar-caixa-nova').first();
  await alt.focus(); await page.keyboard.press('Enter'); await esperar(600);
  res.foco.dialogoFlagAbre = await ativo();
  await axe('dialogo-flag');
  await page.keyboard.press('Escape'); await esperar(500);
  res.foco.dialogoFlagFecha = { ...(await ativo()), testid: await page.evaluate(() => document.activeElement?.getAttribute('data-testid')) };
});
// ---- gaveta da caixa
await tentar('gavetaCaixa', async () => {
  const abrirLinha = page.locator('.caixa__tabela tbody tr').first().getByRole('button').first();
  const nomeAbridor = (await abrirLinha.getAttribute('aria-label')) ?? (await abrirLinha.innerText());
  await abrirLinha.focus(); await page.keyboard.press('Enter'); await esperar(1500);
  res.foco.gavetaCaixaAbre = { ...(await ativo()), gavetas: await page.locator('aside[role=dialog]').count() };
  await axe('caixa-gaveta');
  const tabs = [];
  for (let i = 0; i < 25; i++) { await page.keyboard.press('Tab'); tabs.push((await ativo()).dentroDoDialogo); }
  res.foco.gavetaCaixaTab25 = { sempreDentro: tabs.every(Boolean), foraDaGaveta: tabs.filter((x) => !x).length };
  await page.keyboard.press('Shift+Tab');
  res.foco.gavetaCaixaShiftTab = (await ativo()).dentroDoDialogo;
  // dialogo (ciencia da operacao) por cima da gaveta: Esc fecha SO o dialogo e devolve o foco ao botao
  const ciencia = page.locator('aside[role=dialog]').getByRole('button', { name: 'Ciência da operação' });
  await ciencia.focus(); await page.keyboard.press('Enter'); await esperar(700);
  res.foco.dialogoSobreGavetaCaixa = { dialogosAbertos: await page.locator('[role=dialog]').count(), foco: await ativo() };
  await page.keyboard.press('Escape'); await esperar(700);
  res.foco.dialogoSobreGavetaCaixaAposEsc = { gavetaAindaAberta: (await page.locator('aside[role=dialog]').count()) === 1, dialogosAbertos: await page.locator('[role=dialog]').count(), foco: await ativo() };
  await page.keyboard.press('Escape'); await esperar(900);
  res.foco.gavetaCaixaFecha = { ...(await ativo()), abridorEsperado: nomeAbridor, gavetaFechou: (await page.locator('aside[role=dialog]').count()) === 0 };
});
// ---- acompanhamento
await ir(page, '/fiscal/entrada/acompanhamento');
await page.locator('.acomp__tabela').first().waitFor({ timeout: 20000 });
await esperar();
await tentar('acomp', async () => {
  await axe('acomp-1366');
  res.foco.acompRegiao = await page.evaluate(() => { const e = document.querySelector('.acomp__tabela').closest('.fiscal__tabela-scroll'); return { role: e.getAttribute('role'), label: e.getAttribute('aria-label'), tabindex: e.getAttribute('tabindex'), rolavel1366: e.scrollWidth > e.clientWidth }; });
  await page.setViewportSize({ width: 390, height: 800 }); await esperar(600);
  await axe('acomp-390');
  res.foco.acompRegiao390 = await page.evaluate(() => { const e = document.querySelector('.acomp__tabela').closest('.fiscal__tabela-scroll'); return { rolavel: e.scrollWidth > e.clientWidth, tabindex: e.getAttribute('tabindex') }; });
  await page.setViewportSize({ width: 1366, height: 900 }); await esperar(600);
});
await tentar('gavetaAcomp', async () => {
  const ver = page.getByRole('button', { name: /^Ver detalhe da nota/ }).first();
  const nomeVer = await ver.getAttribute('aria-label');
  await ver.focus(); await page.keyboard.press('Enter'); await esperar(1500);
  res.foco.gavetaAcompAbre = { ...(await ativo()), gavetas: await page.locator('aside[role=dialog]').count() };
  await axe('acomp-gaveta');
  const acao = page.locator('aside[role=dialog]').getByRole('button', { name: /Reprocessar|Tratar|Escalar/ }).first();
  if (await acao.count()) {
    const nomeAcao = await acao.innerText();
    await acao.focus(); await page.keyboard.press('Enter'); await esperar(700);
    res.foco.dialogoSobreGaveta = { acao: nomeAcao, dialogosAbertos: await page.locator('[role=dialog]').count(), foco: await ativo() };
    await page.keyboard.press('Escape'); await esperar(700);
    res.foco.dialogoSobreGavetaAposEsc = { gavetaAindaAberta: (await page.locator('aside[role=dialog]').count()) === 1, dialogosAbertos: await page.locator('[role=dialog]').count(), foco: await ativo() };
  } else res.foco.dialogoSobreGaveta = 'sem acao com dialogo nesta gaveta';
  if ((await page.locator('aside[role=dialog]').count()) === 0) { /* o Esc do dialogo ja fechou a gaveta junto: registrado acima */ }
  else { await page.keyboard.press('Escape'); await esperar(700); }
  res.foco.gavetaAcompFecha = { ...(await ativo()), abridorEsperado: nomeVer, gavetaFechou: (await page.locator('aside[role=dialog]').count()) === 0 };
});
await tentar('reprocessar', async () => {
  await ir(page, '/fiscal/entrada/acompanhamento'); await page.locator('.acomp__tabela').first().waitFor({ timeout: 20000 }); await esperar();
  const rep = page.getByRole('button', { name: /^Reprocessar entrega: nota/ }).first();
  if ((await rep.count()) && (await rep.isEnabled())) {
    const nomeRep = await rep.getAttribute('aria-label');
    await rep.focus(); await page.keyboard.press('Enter'); await esperar(600);
    res.foco.reprocessarAbre = await ativo();
    await axe('acomp-dialogo-reprocessar');
    await page.keyboard.press('Escape'); await esperar(500);
    res.foco.reprocessarFecha = { ...(await ativo()), abridorEsperado: nomeRep };
  } else res.foco.reprocessarAbre = 'sem botao habilitado';
});
// ---- conferencia
await tentar('conferencia', async () => {
  await ir(page, `/fiscal/entrada/conferir/${entradas['30']}`);
  await page.getByRole('button', { name: /^2\./ }).waitFor({ timeout: 20000 }); await esperar(1500);
  await axe('conf-cabecalho-1366');
  await page.getByRole('button', { name: /^2\./ }).click(); await page.locator('.conf-grade tbody tr.conf-linha').first().waitFor(); await esperar(600);
  await axe('conf-itens-1366');
  await page.getByRole('button', { name: /^3\./ }).click(); await esperar(1200); await axe('conf-escrituracao-1366');
  await page.getByRole('button', { name: /^4\./ }).click(); await esperar(1200); await axe('conf-revisao-1366');
  await page.setViewportSize({ width: 390, height: 800 }); await esperar(600);
  await page.getByRole('button', { name: /^2\./ }).click(); await esperar(900); await axe('conf-itens-390');
  await page.setViewportSize({ width: 1366, height: 900 }); await esperar(600);
  await page.getByRole('button', { name: /^2\./ }).click(); await esperar(900);
  await page.locator('.conf-grade tbody tr.conf-linha').first().getByRole('button', { name: /^Abrir lotes/ }).click(); await esperar(900);
  await axe('conf-itens-detalhe-linha');
});
await tentar('sugestoes', async () => {
  const r = await page.evaluate(async (docId) => {
    const t = localStorage.getItem('foodsystem.token');
    const x = await fetch(`/api/fiscal/entrada/documentos/${docId}/conferencia`, { method: 'POST', headers: { Authorization: `Bearer ${t}` } });
    return (await x.json()).entrada?.id;
  }, ids.docs.longa.id);
  await ir(page, `/fiscal/entrada/conferir/${r}`);
  await page.getByRole('button', { name: /^2\./ }).waitFor({ timeout: 20000 }); await page.getByRole('button', { name: /^2\./ }).click(); await esperar(1200);
  await page.getByRole('button', { name: /Buscar sugestões para os itens sem vínculo/ }).click(); await esperar(2500);
  await axe('conf-sugestoes');
  await page.screenshot({ path: `${SHOTS}/${TAG}-sugestoes-1366.png` });
});
res.achados = achados.slice(0, 20);
fs.writeFileSync(`${AQUI}/a11y-${TAG}.json`, JSON.stringify(res, null, 1));
console.log(JSON.stringify(res.foco, null, 1));
await ctx.close();
