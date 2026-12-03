import * as U from './ui.mjs';
import * as L from './api.mjs';
const { reg, esperar, texto, foto } = U;
const A = L.A;
const { ctx, page } = await U.iniciar({ largura: 1366 });
await U.ir(page, '/fiscal/entrada'); await page.reload(); await esperar(page, 3000);
let t = await texto(page);
reg('f0.9 a caixa nova abre (abas Precisam de ação / Concluídas) e oferece "Voltar à tela anterior"', /Precisam de ação/.test(t) && /Voltar à tela anterior/.test(t), '');
await foto(page, 'f0-caixa-nova-ligada');
await page.reload(); await esperar(page, 3000);
reg('f0.10 recarregar mantem a caixa nova (servidor manda)', /Voltar à tela anterior/.test(await texto(page)), '');
// outra "aba" desliga (409 de versao na primeira)
await page.getByRole('button', { name: 'Voltar à tela anterior' }).click(); await esperar(page, 600);
await foto(page, 'f0-flag-dialogo-desligar');
await page.locator('[role=dialog]').last().getByRole('button', { name: /^(Voltar|Desligar|Confirmar)/ }).last().click(); await esperar(page, 3000);
const g2 = await L.api('admin', 'GET', `/fiscal/entrada/caixa-nova?filial_id=${A}`);
reg('f0.11 desligar pela tela: reversao a tela antiga', g2.corpo?.caixa_nova === false && g2.corpo?.versao === 2 && /Ligar a nova caixa de entrada/.test(await texto(page)), JSON.stringify(g2.corpo));
// sem permissao: leitor e conferente
for (const quem of ['leitor', 'conferente']) {
  const c2 = await U.abrir('perfil-' + quem, 1366);
  const p2 = await c2.newPage(); U.vigiar(p2, quem);
  await U.login(p2, ids_login(quem));
  await p2.evaluate((f) => localStorage.setItem('foodsystem.filial', String(f)), A);
  await U.ir(p2, '/fiscal/entrada'); await p2.reload(); await esperar(p2, 3000);
  const tt = await texto(p2);
  reg(`f0.12 ${quem} (sem fiscal.entrada.configurar) NAO ve o controle de ligar/desligar`, !/Ligar a nova caixa de entrada/.test(tt) && !/Voltar à tela anterior/.test(tt), '');
  const put = await L.api(quem, 'PUT', '/fiscal/entrada/caixa-nova', { filial_id: A, caixa_nova: true, versao: 2 });
  reg(`f0.13 ${quem}: PUT da flag recusado (403)`, put.status === 403, `status=${put.status}`);
  await foto(p2, `f0-sem-permissao-${quem}`);
  await c2.close();
}
// deixa LIGADA para a matriz
const lig = await L.api('admin', 'PUT', '/fiscal/entrada/caixa-nova', { filial_id: A, caixa_nova: true, versao: 2 });
reg('f0.14 flag deixada LIGADA (API) para a matriz', lig.status === 200 && lig.corpo?.caixa_nova === true, `status=${lig.status} ${lig.status !== 200 ? lig.texto : ''}`);
await ctx.close();
U.salvarLog('fase0b');
console.log(U.achados);
function ids_login(q) { return U.ids.usuarios[q]; }
