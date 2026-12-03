// Reprocesso PELA TELA (acompanhamento): contador, espera, limite, motivo (Parte 1), tratar/escalar auditados, recuperacao
// (falha -> letra morta -> reprocessar -> RECEBIDO) e 2 abas simultaneas. Notas rec-4 (progressivo) e rec-5 (2 abas).
// ATENCAO: liga a falha do Core NO BANCO ISOLADO; rodar depois da matriz. Uso: SAIDA=<pasta> node reprocesso-ui.mjs
import { spawnSync } from 'node:child_process';
import * as U from './ui.mjs';
import * as L from './api.mjs';
const { reg, esperar, texto, foto, ids } = U;
const coreFalha = (acao) => { const r = spawnSync('npx', ['tsx', U.AQUI.replace(/\/$/, '') + '/core-falha.cjs', acao], { cwd: 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server', env: { ...process.env, DB_NAME_TESTE: 'restaurante_teste_entrada_fv' }, shell: true, encoding: 'utf8' }); if (r.status !== 0) throw new Error('core-falha ' + acao + ' ' + r.stdout + r.stderr); };
async function confirmarEmFalha(rotulo) {
  const { eid } = await L.prepararAteItens(rotulo);
  await L.vincularTodos(eid, 5);
  const cf = await L.conf(eid);
  const c = await L.api('admin', 'POST', `/fiscal/entrada/conferencias/${eid}/confirmar`, { versao: cf.entrada.versao });
  if (c.status !== 200 && c.status !== 201) throw new Error('confirmar: ' + c.status + ' ' + c.texto);
  await L.espera(1500);
  await L.ctl({ op: 'letraMorta', entradaId: eid });
  return eid;
}
let e4, e5;
if (process.env.E4) { e4 = Number(process.env.E4); e5 = Number(process.env.E5); } else { coreFalha('quebrar'); e4 = await confirmarEmFalha('rec-4'); e5 = await confirmarEmFalha('rec-5'); }
const n4 = ids.notas['rec-4'].numero; const n5 = ids.notas['rec-5'].numero;
console.log('preparadas rec-4 entrada', e4, 'rec-5 entrada', e5);
const { ctx, page } = await U.iniciar({ largura: 1366 });
const dlg = () => page.locator('[role=dialog]').last();
const contador = async (n) => (await page.locator('tr', { hasText: String(n) }).locator('[data-testid=contador-reprocesso]').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
const botaoRep = (n) => page.getByRole('button', { name: new RegExp(`^Reprocessar entrega: nota ${n}`) }).first();
async function agir(rotuloBotao, n, justificativa, pessoa = page) {
  await pessoa.getByRole('button', { name: new RegExp(`^${rotuloBotao}: nota ${n}`) }).first().click(); await pessoa.waitForTimeout(600);
  const d = pessoa.locator('[role=dialog]').last();
  await d.locator('textarea').fill(justificativa);
  await d.getByRole('button', { name: new RegExp(`^${rotuloBotao}$`) }).click();
  await pessoa.waitForTimeout(3500);
}
try {
  await U.ir(page, '/fiscal/entrada/acompanhamento'); await esperar(page, 3500);
  let tx = await texto(page);
  reg('rp.1 acompanhamento lista as duas entregas (letra morta, "Falha de entrega")', tx.includes(String(n4)) && tx.includes(String(n5)), (tx.match(/Falha[^\n]*/) || [''])[0].slice(0, 80));
  await foto(page, 'rp-1-letra-morta-1366');
  const c0 = await contador(n4);
  reg('rp.2 contador "Reprocessos manuais: 0 de 2 (2 restantes)"', /0 de 2 \(2 restantes\)/.test(c0), c0);
  // justificativa curta
  await botaoRep(n4).click(); await esperar(page, 600);
  await dlg().locator('textarea').fill('curta');
  await dlg().getByRole('button', { name: /^Reprocessar entrega$/ }).click(); await esperar(page, 600);
  reg('rp.3 justificativa curta e recusada na tela (10 a 500 caracteres), nada enviado', /10/.test(await dlg().innerText()) && (await L.api('admin', 'GET', `/fiscal/entrada/integracao/${e4}`)).corpo?.reprocesso?.manuais === 0, '');
  await foto(page, 'rp-2-justificativa-curta', false);
  await page.keyboard.press('Escape'); await esperar(page, 500);
  // 1o reprocesso: Core ainda quebrado -> falha
  await agir('Reprocessar entrega', n4, 'Primeira tentativa pela tela, Core ainda fora');
  const c1 = await contador(n4);
  const b1 = await botaoRep(n4);
  const label1 = (await b1.getAttribute('aria-label')) ?? '';
  reg('rp.4 apos 1 reprocesso: contador 1 de 2, espera e botao desabilitado com o motivo', /1 de 2 \(1 restante\)/.test(c1) && /Aguarde/.test(c1 + label1) && (await b1.isDisabled()), `${c1} | ${label1.slice(0, 90)}`);
  await foto(page, 'rp-3-espera');
  // a espera passa sozinha (20 s) sem recarregar
  await page.waitForFunction((n) => { const b = [...document.querySelectorAll('button')].find((x) => (x.getAttribute('aria-label') || '').startsWith('Reprocessar entrega: nota ' + n)); return b && !b.disabled; }, n4, { timeout: 40000 }).catch(() => {});
  reg('rp.5 passada a espera, o botao habilita sozinho (sem recarregar)', !(await botaoRep(n4).isDisabled()), '');
  // 2o reprocesso -> esgotado
  await agir('Reprocessar entrega', n4, 'Segunda tentativa pela tela, ultima do limite');
  const c2 = await contador(n4);
  const b2 = botaoRep(n4);
  reg('rp.6 limite atingido: contador "limite atingido" e Reprocessar desabilitado', /limite atingido/.test(c2) && (await b2.isDisabled()), `${c2}`);
  const motivoLinha = await page.locator('tr', { hasText: String(n4) }).locator('[data-testid=motivo-reprocesso-esgotado]').first().innerText().catch(() => '');
  reg('rp.7 PARTE 1: a linha mostra reprocesso.motivo.mensagem do servidor quando esgotado', /limite de 2 reprocessos manuais foi atingido/.test(motivoLinha), motivoLinha.trim().slice(0, 140));
  await foto(page, 'rp-4-esgotado-linha');
  // gaveta
  await page.getByRole('button', { name: `Ver detalhe da nota ${n4}` }).first().click(); await esperar(page, 2000);
  const motivoGaveta = await page.getByTestId('motivo-reprocesso-gaveta').innerText().catch(() => '');
  reg('rp.8 PARTE 1: a gaveta mostra "Motivo do bloqueio" com a mensagem', /limite de 2 reprocessos manuais foi atingido/.test(motivoGaveta), motivoGaveta.trim().slice(0, 140));
  await foto(page, 'rp-5-esgotado-gaveta', false);
  await page.keyboard.press('Escape'); await esperar(page, 600);
  // tratar e escalar, auditados
  await agir('Escalar', n4, 'Escalado ao fiscal pela validacao final da tela');
  await agir('Marcar como tratada', n4, 'Tratada manualmente pela validacao final da tela');
  const d = (await L.api('admin', 'GET', `/fiscal/entrada/integracao/${e4}`)).corpo;
  const acoes = (d?.historico ?? []).map((h) => h.acao);
  reg('rp.9 escalar e tratar pela tela: auditados (autor e justificativa) e o contador nao zera', acoes.includes('INTEGRACAO_ESCALADA') && acoes.includes('INTEGRACAO_TRATADA') && d.reprocesso.manuais === 2 && (d.historico ?? []).every((h) => h.usuario_id === ids.usuarios.adminId), `acoes=${acoes.join(',')} manuais=${d?.reprocesso?.manuais}`);
  await page.getByRole('button', { name: `Ver detalhe da nota ${n4}` }).first().click().catch(() => {}); await esperar(page, 2000);
  await foto(page, 'rp-6-historico-gaveta', false);
  reg('rp.10 historico na gaveta com datas legiveis (sem ISO cru) e acoes', !/\d{4}-\d{2}-\d{2}T\d{2}/.test(await page.locator('[role=dialog]').first().innerText().catch(() => '')), '');
  await page.keyboard.press('Escape'); await esperar(page, 600);

  // ---- 2 abas simultaneas no reprocesso (rec-5), Core de volta
  coreFalha('consertar');
  await U.ir(page, '/fiscal/entrada/acompanhamento'); await page.reload(); await esperar(page, 3500);
  const p2 = await ctx.newPage(); U.vigiar(p2, 'aba2');
  await p2.goto(U.BASE + '/#/fiscal/entrada/acompanhamento', { waitUntil: 'domcontentloaded' }); await p2.waitForTimeout(4000);
  for (const p of [page, p2]) {
    await p.getByRole('button', { name: new RegExp(`^Reprocessar entrega: nota ${n5}`) }).first().click(); await p.waitForTimeout(600);
    await p.locator('[role=dialog]').last().locator('textarea').fill('Reprocesso simultaneo em duas abas, validacao final');
  }
  await Promise.all([page, p2].map((p) => p.locator('[role=dialog]').last().getByRole('button', { name: /^Reprocessar entrega$/ }).click()));
  await esperar(page, 5000);
  const t1 = (await texto(page)).replace(/\s+/g, ' '); const t2 = (await texto(p2)).replace(/\s+/g, ' ');
  const nRec = Number((await L.sql('core', 'SELECT count(*)::int AS n FROM estoque_recebimento WHERE origem_id = ?', [e5]))[0].n);
  const nMov = Number((await L.sql('core', 'SELECT count(*)::int AS n FROM estoque_recebimento_item i JOIN estoque_recebimento r ON r.id = i.recebimento_id WHERE r.origem_id = ?', [e5]))[0].n);
  const d5 = (await L.api('admin', 'GET', `/fiscal/entrada/integracao/${e5}`)).corpo;
  const msg = (t) => (t.match(/Entrega reprocessada\.|já foi|não está mais|Há um reprocesso recente[^.]*\.|limite[^.]*\.|[^.]*(não é possível|não permite|erro)[^.]*\./i) || [''])[0].slice(0, 100);
  reg('rp.11 DUAS ABAS reprocessam ao mesmo tempo (Core ok): 1 recebimento, 5 movimentos, 1 reprocesso contado', nRec === 1 && nMov === 5 && d5?.reprocesso?.manuais === 1 && d5.status_estoque === 'RECEBIDO', `recebimentos=${nRec} movimentos=${nMov} manuais=${d5?.reprocesso?.manuais} status=${d5?.status_estoque}; aba1="${msg(t1)}" aba2="${msg(t2)}"`);
  await foto(page, 'rp-7-duas-abas-aba1'); await foto(p2, 'rp-7-duas-abas-aba2');
  const h5 = (d5?.historico ?? []).filter((h) => h.acao === 'INTEGRACAO_REPROCESSADA').length;
  reg('rp.12 recuperacao: falha -> letra morta -> reprocesso -> RECEBIDO, 1 auditoria', h5 === 1, `auditorias=${h5}`);
  await p2.close();
} catch (e) {
  reg('rp EXCECAO', false, String((e && e.stack) || e).slice(0, 600));
  await foto(page, 'rp-excecao').catch(() => {});
}
try { coreFalha('consertar'); } catch (e) { console.log('consertar:', e.message); }
await ctx.close();
U.salvarLog('reprocesso-ui');
const f = U.log.filter((l) => !l.ok).length;
console.log(`reprocesso-ui: ${U.log.length - f} passou, ${f} falhou`);
console.log(U.achados.filter((a) => !/404/.test(a.texto)).map((a) => `${a.tipo} ${a.texto.slice(0, 90)}`));
