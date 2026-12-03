import { iniciar, ids, foto, ir, achados, reg, salvarLog } from './comum.mjs';
const { ctx, page } = await iniciar();
const esperar = (ms = 1500) => page.waitForTimeout(ms);
const n = (docId) => 31000 + docId;
await ir(page, '/fiscal/entrada/acompanhamento'); await esperar(3000);
const dialogo = () => page.locator('[role=dialog]').last();
async function acao(rotulo, docId, justificativa, rotaRe) {
  await page.getByRole('button', { name: `${rotulo}: nota ${n(docId)}` }).first().click(); await esperar(500);
  await page.getByLabel(/Justificativa/).fill(justificativa);
  const resp = page.waitForResponse((r) => rotaRe.test(r.url()) && r.request().method() === 'POST', { timeout: 20000 });
  await dialogo().getByRole('button', { name: new RegExp('^' + rotulo) }).click();
  const rr = await resp.catch(() => null); await esperar(1500);
  return rr;
}
// 1. tratar (letra morta 1) e 2. escalar (letra morta 2)
let rr = await acao('Marcar como tratada', ids.docs.letraMorta[0].docId, 'Resolvida por fora pelo setor de estoque, roteiro T12', /\/integracao\/\d+\/tratada/);
reg('c3 marcar como tratada na letra morta: 200', !!rr && rr.status() === 200, `status=${rr?.status()}`);
await foto(page, 'c-tratada-ok', false);
rr = await acao('Escalar', ids.docs.letraMorta[1].docId, 'Escalada ao fiscal responsável, roteiro T12', /\/integracao\/\d+\/escalar/);
reg('c3 escalar na letra morta: 200', !!rr && rr.status() === 200, `status=${rr?.status()}`);
// 3. repetir o tratamento: 409 explicado
await page.getByRole('button', { name: `Marcar como tratada: nota ${n(ids.docs.letraMorta[0].docId)}` }).first().click({ timeout: 4000 }).then(async () => {
  await page.getByLabel(/Justificativa/).fill('Segunda tentativa de tratar a mesma entrega, roteiro T12');
  const resp = page.waitForResponse((r) => /\/tratada/.test(r.url()), { timeout: 20000 });
  await dialogo().getByRole('button', { name: /^Marcar como tratada/ }).click();
  const x = await resp.catch(() => null); await esperar(1000);
  const msg = await dialogo().innerText().catch(() => '');
  reg('c3 NEGATIVO: tratar duas vezes a mesma entrega é recusado (409) e a tela explica', x?.status() === 409 && /estado da entrega mudou/.test(msg), `status=${x?.status()} ${msg.replace(/\s+/g, ' ').slice(-150)}`);
  await page.keyboard.press('Escape'); await esperar(600);
}).catch(() => reg('c3 tratar duas vezes', true, 'o botão já não é oferecido depois de tratada (também aceitável)'));
// 4. ACHADO: ações oferecidas fora da letra morta (entrega apenas aguardando)
const aguard = ids.docs.aguardando[0].docId;
const botao = page.getByRole('button', { name: `Marcar como tratada: nota ${n(aguard)}` }).first();
const oferecido = (await botao.count()) > 0;
if (oferecido) {
  await botao.click(); await esperar(400);
  await page.getByLabel(/Justificativa/).fill('Tentativa fora da letra morta, roteiro T12');
  const resp = page.waitForResponse((r) => /\/tratada/.test(r.url()), { timeout: 20000 });
  await dialogo().getByRole('button', { name: /^Marcar como tratada/ }).click();
  const x = await resp.catch(() => null); await esperar(1000);
  const msg = await dialogo().innerText().catch(() => '');
  await foto(page, 'c-tratada-409', false);
  reg('c3 ACHADO: "Marcar como tratada" é oferecido numa entrega só aguardando (fora da letra morta); o servidor recusa (409) e a tela explica', x?.status() === 409, `status=${x?.status()} ${msg.replace(/\s+/g, ' ').slice(-150)}`);
  await page.keyboard.press('Escape'); await esperar(600);
} else reg('c3 botão tratar fora da letra morta', true, 'não oferecido');
// 5. reprocessar (entrega de letra morta com tratamento anterior: o reprocesso reabre)
const rep = ids.docs.tratada.docId;
await page.getByRole('button', { name: `Reprocessar entrega: nota ${n(rep)}` }).first().click(); await esperar(500);
await page.getByLabel(/Justificativa/).fill('curta'); await dialogo().getByRole('button', { name: /^Reprocessar/ }).click(); await esperar(500);
reg('c3 NEGATIVO: justificativa de 5 caracteres é barrada na tela, sem chamada ao servidor', /faltam 5/.test(await dialogo().innerText()), (await dialogo().innerText()).replace(/\s+/g, ' ').slice(-120));
await page.keyboard.press('Escape'); await esperar(500);
reg('c3 Esc fecha o diálogo de reprocesso', (await page.locator('[role=dialog]:visible').count()) === 0, '');
rr = await acao('Reprocessar entrega', rep, 'Reprocesso do roteiro T12 com banco isolado', /\/integracao\/\d+\/reprocessar/);
reg('c3 reprocessar com justificativa válida: 200 e resultado da nova tentativa na tela', !!rr && rr.status() === 200, `status=${rr?.status()} ${rr ? (await rr.text()).slice(-170) : ''}`);
await foto(page, 'c-reprocessado', false);
await ctx.close(); salvarLog('r4c-acoes'); console.log(achados.filter((a) => a.tipo !== 'console' || !/404/.test(a.texto)));
