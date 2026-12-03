// Cenario completo PELA TELA para uma celula da matriz (largura x tamanho da nota).
// Uso: SAIDA=<pasta> node matriz.mjs <largura> <itens>   (a API/estatico do ambiente isolado precisam estar de pe)
// importar -> caixa (Precisam de acao) -> ciencia -> confirmar a operacao -> conferencia (cabecalho, vinculos, fator, grade) ->
// revisao -> confirmar -> estoque recebido (Core: saldo/custo) -> Concluidas; reimportar (idempotencia).
import * as U from './ui.mjs';
import * as L from './api.mjs';
const { reg, esperar, texto, foto, ids } = U;
const W = Number(process.argv[2]); const N = Number(process.argv[3]);
const rotulo = `ui-${N}-${W}`;
const nota = ids.notas[rotulo];
const tag = `${N}x${W}`;
const t = (k) => `${rotulo} ${k}`;
const marcas = {};
const { ctx, page } = await U.iniciar({ largura: W });
const esperado = (() => { const o = []; for (let i = 1; i <= N; i++) { const sc = i % 5 === 0; const q = sc ? 2 : 1 + (i % 7); const v = sc ? 72 : 5 + (i % 9); o.push({ numero_item: i, quantidade: q * (sc ? 50 : 1), custo_total: q * v }); } return o; })();
const dlg = () => page.locator('[role=dialog]').last();
let eid = null;
async function passo(n) { await page.getByRole('button', { name: new RegExp('^' + n + '\\.') }).click(); await esperar(page, 1200); }

async function medirGrade() {
  return page.evaluate(() => {
    const doc = document.documentElement;
    const sc = document.querySelector('.conf-grade .fiscal__tabela-scroll');
    if (!sc) return { erro: 'grade nao encontrada' };
    const scR = sc.getBoundingClientRect();
    const linhas = [...sc.querySelectorAll('tbody tr.conf-linha')];
    const cartao = getComputedStyle(sc.querySelector('thead')).position === 'absolute';
    const dentro = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= scR.left - 0.5 && r.right <= scR.right + 0.5 && r.right <= innerWidth + 0.5; };
    const acoesFora = linhas.filter((tr) => { const b = tr.querySelector('.conf-acoes button'); return !b || !dentro(b); }).length;
    const fatores = [...sc.querySelectorAll('input[data-col=fator]')];
    const cortados = fatores.filter((i) => i.scrollWidth > i.clientWidth + 1);
    // sobreposicao: celulas/controles de uma mesma linha que se cobrem
    let sobrepostos = 0;
    for (const tr of linhas.slice(0, 25)) {
      const els = [...tr.querySelectorAll('button, input, select, a')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.getBoundingClientRect());
      for (let a = 0; a < els.length; a++) for (let b = a + 1; b < els.length; b++) {
        const A = els[a], B = els[b];
        const ox = Math.min(A.right, B.right) - Math.max(A.left, B.left), oy = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top);
        if (ox > 2 && oy > 2) sobrepostos++;
      }
    }
    return { paginaRolaH: doc.scrollWidth - doc.clientWidth, regiaoRolaH: sc.scrollWidth - sc.clientWidth, modoCartao: cartao, linhasNaPagina: linhas.length, acoesForaDaTela: acoesFora, fatores: fatores.length, fatoresCortados: cortados.length, larguraFator: fatores[0] ? Math.round(fatores[0].getBoundingClientRect().width) : null, amostraFator: fatores.slice(0, 6).map((i) => i.value), controlesSobrepostos: sobrepostos };
  });
}

let t0, tx;
const ativo = () => page.evaluate(() => { const e = document.activeElement; return { tag: e?.tagName, rotulo: (e?.getAttribute('aria-label') || e?.innerText || e?.id || '').replace(/s+/g, ' ').slice(0, 70), dentroDoDialogo: !!e?.closest('[role=dialog]') }; });
async function a11yGaveta() {
  // axe da caixa e da gaveta; Tab preso na gaveta; Esc fecha so o dialogo sobre a gaveta; foco volta ao abridor
  const a = await U.axe(page, 'gaveta-aberta');
  const r = U.soEntrada(a.violacoes);
  reg(t('A1 axe (WCAG A/AA) com a gaveta aberta: sem violacao fora do shell global'), r.length === 0, JSON.stringify(a.violacoes.map((v) => v.id + ':' + v.total)) + ' | da entrada: ' + JSON.stringify(r.map((v) => v.id + ':' + v.nos.length + ' ' + v.nos.slice(0, 2).join(' ; '))));
  const dentro = [];
  for (let i = 0; i < 25; i++) { await page.keyboard.press('Tab'); dentro.push((await ativo()).dentroDoDialogo); }
  reg(t('A2 Tab: 25 de 25 ficam dentro da gaveta (foco preso)'), dentro.every(Boolean), 'fora=' + dentro.filter((x) => !x).length);
  await page.keyboard.press('Shift+Tab');
  reg(t('A3 Shift+Tab continua dentro da gaveta'), (await ativo()).dentroDoDialogo, '');
  const ci = page.locator('aside[role=dialog]').getByRole('button', { name: 'Ciência da operação' });
  await ci.focus(); await page.keyboard.press('Enter'); await esperar(page, 700);
  const abertos = await page.locator('[role=dialog]').count();
  const foco = await ativo();
  await page.keyboard.press('Escape'); await esperar(page, 600);
  const depois = { gavetas: await page.locator('aside[role=dialog]').count(), foco: await ativo() };
  reg(t('A4 dialogo sobre a gaveta: Esc fecha SO o dialogo, a gaveta continua e o foco volta a "Ciencia da operacao"'), abertos >= 2 && depois.gavetas === 1 && /Ciência da operação/.test(depois.foco.rotulo), `abertos=${abertos} foco no dialogo=${foco.dentroDoDialogo} depois: gavetas=${depois.gavetas} foco="${depois.foco.rotulo}"`);
  // fecha a gaveta por Esc e confere o foco no abridor
  await page.keyboard.press('Escape'); await esperar(page, 700);
  const f2 = await ativo();
  reg(t('A5 Esc fecha a gaveta e o foco volta ao botao que a abriu ("Abrir a NF-e ...")'), (await page.locator('aside[role=dialog]').count()) === 0 && /Abrir a NF-e/.test(f2.rotulo), `foco="${f2.rotulo}"`);
  // regiao rolavel da caixa por Tab
  const reg1 = await page.evaluate(() => { const e = document.querySelector('.caixa__tabela')?.closest('.fiscal__tabela-scroll'); return e ? { role: e.getAttribute('role'), label: e.getAttribute('aria-label'), tabindex: e.getAttribute('tabindex') } : null; });
  reg(t('A6 regiao rolavel da caixa: role=region, aria-label e tabindex=0'), reg1 && reg1.role === 'region' && !!reg1.label && reg1.tabindex === '0', JSON.stringify(reg1));
  const leitor = await page.evaluate(() => ({ botoesSemNome: [...document.querySelectorAll('main button')].filter((b) => !(b.innerText || '').trim() && !b.getAttribute('aria-label') && !b.getAttribute('aria-labelledby')).length, tabsRole: document.querySelectorAll('main [role=tab]').length, tabpanel: document.querySelectorAll('main [role=tabpanel]').length, selecionadas: [...document.querySelectorAll('main [role=tab][aria-selected=true]')].map((x) => x.innerText.replace(/s+/g, ' ').slice(0, 30)) }));
  reg(t('A7 leitor de tela: botoes com nome acessivel, abas com role=tab/aria-selected'), leitor.botoesSemNome === 0 && leitor.tabsRole >= 5, JSON.stringify(leitor));
  await U.abrirPorNumero(page, nota.numero);
}
async function a11yGrade() {
  // axe da grade de 100 itens; Tab pela 1a linha sem cair sob a coluna fixa; regiao rolavel por teclado; Esc desfaz
  const a = await U.axe(page, 'grade-100');
  const r = U.soEntrada(a.violacoes);
  reg(t('B1 axe na grade de 100 itens: sem violacao fora do shell global'), r.length === 0, JSON.stringify(a.violacoes.map((v) => v.id + ':' + v.total)) + ' | da entrada: ' + JSON.stringify(r.map((v) => v.id + ':' + v.nos.length + ' ' + v.nos.slice(0, 2).join(' ; '))));
  const rg = await page.evaluate(() => { const e = document.querySelector('.conf-grade .fiscal__tabela-scroll'); return { role: e.getAttribute('role'), label: e.getAttribute('aria-label'), tabindex: e.getAttribute('tabindex') }; });
  reg(t('B2 regiao rolavel da grade: role=region, aria-label e tabindex=0'), rg.role === 'region' && !!rg.label && rg.tabindex === '0', JSON.stringify(rg));
  await page.locator('.conf-grade .fiscal__tabela-scroll').focus();
  const visiveis = []; const vistos = [];
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    const x = await page.evaluate(() => { const e = document.activeElement; const r = e.getBoundingClientRect(); const topo = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))); return { rotulo: (e.getAttribute('aria-label') || e.innerText || e.tagName).replace(/s+/g, ' ').slice(0, 50), visivel: r.width > 0 && (e === topo || e.contains(topo) || topo?.contains(e)) }; });
    vistos.push(x.rotulo); visiveis.push(x.visivel);
  }
  reg(t('B3 Tab pela grade (12 paradas): todos os controles ficam visiveis, nenhum sob a coluna fixa'), visiveis.every(Boolean), vistos.filter((_, i) => !visiveis[i]).join(' | ') || 'todos visiveis');
  await page.locator('.conf-grade .fiscal__tabela-scroll').focus();
  const antes = await page.evaluate(() => document.querySelector('.conf-grade .fiscal__tabela-scroll').scrollLeft);
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  const depois = await page.evaluate(() => document.querySelector('.conf-grade .fiscal__tabela-scroll').scrollLeft);
  reg(t('B4 foco na regiao + setas rolam para os lados'), depois > antes, `scrollLeft ${antes} -> ${depois}`);
  await page.evaluate(() => { document.querySelector('.conf-grade .fiscal__tabela-scroll').scrollLeft = 0; });
}
const RET = process.env.EID ? Number(process.env.EID) : null;
try {
  if (RET) { eid = RET; await U.ir(page, `/fiscal/entrada/conferir/${eid}`); await esperar(page, 3500); await passo(2); }
  else {
  // 1. importar pela caixa
  t0 = Date.now();
  await U.importarPelaCaixa(page, rotulo);
  marcas.importar = Date.now() - t0;
  tx = await texto(page);
  reg(t('1 importar pela caixa (campo de arquivo): aceita'), /Aceita/.test(tx), `${marcas.importar} ms`);
  await foto(page, `m-${tag}-1-importada`);
  // 2. precisa de acao
  await U.abrirPorNumero(page, nota.numero);
  const gav = (await page.locator('[role=dialog]').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
  reg(t('2 abre a gaveta da nota (Precisam de acao) com Ciencia/Confirmar a operacao'), /Ciência da operação/.test(gav) && /Confirmar a operação/.test(gav), gav.slice(0, 100));
  await foto(page, `m-${tag}-2-gaveta`);
  if (tag === '30x1366') await a11yGaveta();
  // 3. ciencia e confirmacao
  t0 = Date.now();
  await page.getByRole('button', { name: 'Ciência da operação' }).click(); await esperar(page, 800);
  await dlg().getByRole('button', { name: /Enviar/ }).click(); await page.getByText('Ciência da operação registrada').waitFor({ timeout: 20000 }).catch(() => {});
  await esperar(page, 1200);
  await page.getByRole('button', { name: 'Confirmar a operação' }).click(); await esperar(page, 800);
  await dlg().getByRole('checkbox').first().check();
  await dlg().getByRole('button', { name: /Enviar/ }).click(); await page.getByText('Confirmação da operação registrada').waitFor({ timeout: 20000 }).catch(() => {});
  marcas.manifestacao = Date.now() - t0; await esperar(page, 1200);
  const g2 = (await page.locator('[role=dialog]').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
  reg(t('3 ciencia e confirmacao da operacao (AN simulado)'), /Manifestação vigente\s*Confirmada/.test(g2), `${marcas.manifestacao} ms`);
  // 4. conferencia
  await page.getByRole('button', { name: /Conferir a entrada|Continuar a conferência|Continuar conferência/ }).first().click();
  await page.waitForURL(/conferir\/\d+/, { timeout: 20000 }); await esperar(page, 3000);
  eid = Number(page.url().match(/conferir\/(\d+)/)[1]);
  reg(t('4 abre a conferencia em pagina inteira'), !!eid, page.url().replace(/.*#/, ''));
  await foto(page, `m-${tag}-3-conferencia-abre`);
  // cabecalho
  const g = page.locator('.conf-cabecalho__grade');
  await g.getByRole('button', { name: 'Perfil de operação', exact: true }).click(); await page.getByRole('option', { name: /COMPRA_REVENDA/ }).click();
  await g.getByRole('button', { name: 'Estoque', exact: true }).click(); await page.getByRole('option', { name: /EST1/ }).click();
  await page.getByRole('button', { name: 'Salvar cabeçalho' }).click();
  await page.getByText(/Alterações do cabeçalho ainda não salvas/).waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});
  await esperar(page, 1200);
  // reconhecimento do risco (nota enviada por upload = autorizacao nao verificada)
  await passo(1);
  if (await page.getByRole('button', { name: /reconhecer/i }).count()) {
    await page.getByRole('button', { name: /reconhecer/i }).first().click(); await esperar(page, 800);
    const dr = page.locator('[role=dialog]').last();
    await dr.locator('textarea').fill('Reconhecimento de teste da validacao final: XML de teste, AN simulado, sem SEFAZ.');
    const ck = dr.getByRole('checkbox'); if (await ck.count()) await ck.first().check();
    await dr.getByRole('button').filter({ hasText: /Reconhecer|Registrar|Confirmar/ }).last().click(); await esperar(page, 2500);
  }
  await foto(page, `m-${tag}-4-cabecalho`);
  // 5. itens: vinculos
  await passo(2);
  tx = await texto(page);
  const pend0 = Number((tx.match(/Só com pendência \((\d+)\)/) || [0, -1])[1]);
  const esperadoPend = N > 5 ? N - 5 : N; // os itens 1 a 5 reaproveitam os vinculos da nota de 5 itens da mesma largura (mesmos cProd)
  reg(t(`5 grade de itens: ${N} itens; sem vinculo = ${esperadoPend} (os 5 primeiros reaproveitam o vinculo da nota de 5 itens da mesma largura, pelo codigo do fornecedor)`), pend0 === esperadoPend, `pendentes no contador=${pend0} de ${N} itens`);
  const porTela = N === 5 || (N === 30 && W === 1366);
  if (porTela) {
    t0 = Date.now();
    await page.getByRole('button', { name: /Buscar sugestões/ }).click(); await esperar(page, 5000);
    for (let k = 0; k < 4; k++) { const mais = page.getByRole('button', { name: 'Carregar mais sugestões' }); if (!(await mais.count())) break; await mais.click(); await esperar(page, 2500); }
    const rotulos = await page.getByRole('button', { name: /^Escolher .* para o item \d+/ }).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
    const vistos = new Set(); let escolhidos = 0;
    for (const r of rotulos) {
      const n = r.match(/item (\d+)$/)[1]; if (vistos.has(n)) continue; vistos.add(n);
      await page.getByRole('button', { name: r, exact: true }).click(); escolhidos++;
      await page.getByLabel(`Fator de conversão do item ${n}`, { exact: true }).fill(Number(n) % 5 === 0 ? '50' : '1');
    }
    await foto(page, `m-${tag}-5-sugestoes-escolhidas`);
    await page.getByRole('button', { name: 'Pré-visualizar os vínculos escolhidos' }).click();
    await page.getByRole('button', { name: /^Aplicar a \d+ itens?/ }).waitFor({ timeout: 30000 });
    const ap = page.getByRole('button', { name: /^Aplicar a \d+ itens?/ });
    const rot = await ap.innerText(); await ap.click(); await esperar(page, 3500);
    marcas.vinculosTela = Date.now() - t0;
    tx = await texto(page);
    const pend1 = Number((tx.match(/Só com pendência \((\d+)\)/) || [0, -1])[1]);
    reg(t('5b vinculos pela tela: Buscar sugestoes, escolher, fator, previa e aplicar'), pend1 === 0, `escolhidos=${escolhidos}; "${rot}"; pendentes depois=${pend1}; ${marcas.vinculosTela} ms`);
  } else {
    const r = await L.vincularTodos(eid, N, { operacao: 'FVUI' });
    reg(t('5b vinculos aplicados em lote pela API (a tela de sugestoes foi exercitada nas notas de 5 itens e na de 30 a 1366)'), r.ap.status === 200, `status=${r.ap.status}`);
    await page.reload(); await esperar(page, 3500); await passo(2);
  }
  }
  await page.evaluate(() => document.querySelector('.conf-grade')?.scrollIntoView({ block: 'start' })); await esperar(page, 500);
  const m = await medirGrade();
  reg(t('6 grade: acoes visiveis, fator completo, sem sobreposicao, sem rolagem da pagina'), !m.erro && m.paginaRolaH <= 1 && m.acoesForaDaTela === 0 && m.fatoresCortados === 0 && m.controlesSobrepostos === 0, JSON.stringify(m));
  marcas.grade = m;
  if (tag === '100x1366') await a11yGrade();
  await foto(page, `m-${tag}-6-grade`);
  // fator editado pela tela na 1a linha (digitar e Esc desfaz)
  const f1 = page.locator('input[data-col=fator]').first();
  const orig = await f1.inputValue();
  await f1.fill('12.345678'); await f1.press('Escape'); await esperar(page, 300);
  reg(t('6b fator digitado e Esc desfaz'), (await f1.inputValue()) === orig, `${orig} -> ${await f1.inputValue()}`);
  // detalhe da linha (Lotes e custo)
  const lc = page.getByRole('button', { name: 'Abrir lotes, ajuste e custo do item 1', exact: true });
  await lc.click(); await esperar(page, 1500);
  const aberto = await page.locator('#conf-detalhe-1').isVisible().catch(() => false);
  await foto(page, `m-${tag}-7-lotes-e-custo`);
  reg(t('6c "Lotes e custo" abre o detalhe da linha (inline, aria-expanded)'), aberto && (await page.getByRole('button', { name: 'Fechar lotes, ajuste e custo do item 1', exact: true }).getAttribute('aria-expanded')) === 'true', `detalhe visivel=${aberto}`);
  await page.getByRole('button', { name: 'Fechar lotes, ajuste e custo do item 1', exact: true }).click(); await esperar(page, 600);
  // 7. revisao e confirmacao
  await passo(4); tx = await texto(page);
  const custoBR = Number(nota.valor).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  reg(t('7 revisao: todos os itens entram, custo da nota, 0 bloqueios'), new RegExp(`${N} de ${N}`).test(tx) && tx.includes(custoBR) && /Pendências que bloqueiam\s*\n?\s*0/.test(tx), `custo esperado ${custoBR}; ${(tx.match(/Itens que entram no estoque\s*\n?[^\n]*/) || [''])[0].replace(/\n/g, ' ')}`);
  await foto(page, `m-${tag}-8-revisao`);
  t0 = Date.now();
  await page.getByLabel(/Revisei este resumo/).check(); await esperar(page, 300);
  await page.getByRole('button', { name: /Confirmar lançamento da compra/ }).click(); await esperar(page, 700);
  await foto(page, `m-${tag}-9-dialogo-confirmar`);
  const d2 = page.locator('[role=dialog]').last();
  await d2.getByLabel(/Entendo que/).check();
  let p2 = null;
  if (tag === '5x768') { // DUAS ABAS: a segunda aba abre a mesma conferencia e confirma no mesmo instante
    p2 = await ctx.newPage(); U.vigiar(p2, 'aba2');
    await p2.goto(U.BASE + '/#/fiscal/entrada/conferir/' + eid, { waitUntil: 'domcontentloaded' }); await p2.waitForTimeout(3500);
    await p2.getByRole('button', { name: /^4./ }).click(); await p2.waitForTimeout(1200);
    await p2.getByLabel(/Revisei este resumo/).check(); await p2.waitForTimeout(300);
    await p2.getByRole('button', { name: /Confirmar lançamento da compra/ }).click(); await p2.waitForTimeout(700);
    await p2.locator('[role=dialog]').last().getByLabel(/Entendo que/).check();
  }
  if (p2) {
    await Promise.all([d2.getByRole('button', { name: /Confirmar lançamento da compra/ }).click(), p2.locator('[role=dialog]').last().getByRole('button', { name: /Confirmar lançamento da compra/ }).click()]);
    await esperar(page, 6000);
    const ta = (await texto(page)).replace(/s+/g, ' '); const tb = (await texto(p2)).replace(/s+/g, ' ');
    await foto(p2, `m-${tag}-aba2`);
    const r1 = Number((await L.sql('core', 'SELECT count(*)::int AS n FROM estoque_recebimento WHERE origem_id = ?', [eid]))[0].n);
    reg(t('7b DUAS ABAS confirmam ao mesmo tempo: 1 recebimento; as duas telas terminam em estado coerente (recebeu / ja confirmada / aviso), sem tela de erro generica'), r1 === 1 && /já recebeu|já foi confirmada|confirmada/i.test(ta + tb), `recebimentos=${r1}; aba1="${(ta.match(/já recebeu|já foi confirmada|[^.]*erro[^.]*/i) || [''])[0].slice(0, 80)}"; aba2="${(tb.match(/já recebeu|já foi confirmada|[^.]*erro[^.]*/i) || [''])[0].slice(0, 80)}"`);
    await p2.close();
  } else {
  await d2.getByRole('button', { name: /Confirmar lançamento da compra/ }).click();
  }
  await page.getByText(/já recebeu/).first().waitFor({ timeout: 60000 }).catch(() => {});
  marcas.confirmar = Date.now() - t0; await esperar(page, 1500);
  tx = await texto(page);
  await foto(page, `m-${tag}-10-confirmada`);
  reg(t('8 confirmar pela tela: "O estoque ja recebeu"'), /já recebeu/.test(tx), `${marcas.confirmar} ms`);
  // 9. Core
  const integ = await L.esperarRecebido(eid, 30);
  reg(t('9 integracao RECEBIDO'), /RECEBIDO/.test(JSON.stringify(integ ?? {})), '');
  const rec = await L.sql('core', 'SELECT id, valor_total FROM estoque_recebimento WHERE origem_id = ?', [eid]);
  const itens = rec[0] ? await L.sql('core', 'SELECT numero_item, quantidade, custo_unitario, custo_total FROM estoque_recebimento_item WHERE recebimento_id = ? ORDER BY numero_item', [rec[0].id]) : [];
  const erros = esperado.filter((e) => { const x = itens.find((i) => i.numero_item === e.numero_item); return !x || !L.quase(x.quantidade, e.quantidade, 0.001) || !L.quase(x.custo_total, e.custo_total, 0.011); });
  reg(t('10 Core: 1 recebimento, itens com quantidade (x fator) e custo total corretos'), rec.length === 1 && itens.length === N && erros.length === 0 && L.quase(rec[0]?.valor_total, nota.valor, 0.011), `recebimentos=${rec.length} itens=${itens.length} divergentes=${erros.length} valor_total=${rec[0]?.valor_total} nota=${nota.valor}`);
  // 10. Concluidas
  await U.ir(page, '/fiscal/entrada?aba=concluidas'); await esperar(page, 2500);
  await page.getByRole('tab', { name: /Concluídas/ }).click().catch(() => {}); await esperar(page, 1500);
  await page.getByLabel('Buscar notas').fill(String(nota.numero)); await esperar(page, 2500);
  tx = await texto(page);
  reg(t('11 aparece na aba Concluidas com o estoque Recebido'), tx.includes(String(nota.numero)) && /Recebido/i.test(tx), (tx.match(/[^\n]*Recebido[^\n]*/i) || [''])[0].slice(0, 80));
  await foto(page, `m-${tag}-11-concluidas`);
  // 11. reimportar (idempotencia)
  await U.ir(page, '/fiscal/entrada'); await esperar(page, 2000);
  await page.locator('input[aria-label="XML da NF-e"]').setInputFiles(L.SAIDA + '/xml/' + nota.arquivo); await esperar(page, 3500);
  tx = await texto(page);
  const qtdDocs = Number((await L.sql('fiscal', 'SELECT count(*)::int AS n FROM fiscal_documento_recebido WHERE chave_acesso = ?', [nota.chave]))[0].n);
  reg(t('12 reimportar o mesmo XML: tela avisa repetida, 1 documento'), /Repetid/i.test(tx) && qtdDocs === 1, `documentos=${qtdDocs} ${(tx.match(/[^\n]*Repetid[^\n]*/i) || [''])[0].slice(0, 80)}`);
  const c2 = await L.api('admin', 'POST', `/fiscal/entrada/conferencias/${eid}/confirmar`, { versao: (await L.conf(eid)).entrada.versao });
  const rec2 = Number((await L.sql('core', 'SELECT count(*)::int AS n FROM estoque_recebimento WHERE origem_id = ?', [eid]))[0].n);
  reg(t('13 confirmar de novo: nao duplica o recebimento'), rec2 === 1, `status=${c2.status} recebimentos=${rec2}`);
} catch (e) {
  reg(t('EXCECAO'), false, String((e && e.stack) || e).slice(0, 600));
  await foto(page, `m-${tag}-excecao`).catch(() => {});
}
await ctx.close();
U.salvarLog(`matriz-${tag}`);
const fal = U.log.filter((l) => !l.ok).length;
console.log(`${tag}: ${U.log.length - fal} passou, ${fal} falhou; marcas`, JSON.stringify({ ...marcas, grade: undefined }));
console.log(U.achados.filter((a) => !/404/.test(a.texto)));
