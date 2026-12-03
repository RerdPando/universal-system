import { iniciar, ids, foto, ir, achados, reg, rolagemH, LARGURAS, larg, salvarLog } from './comum.mjs';
import { abrirPorNumero, iniciarOuContinuar, cabecalho, passo } from './comum2.mjs';
const { ctx, page } = await iniciar();
const esperar = (ms = 1500) => page.waitForTimeout(ms);
const larguras = async (nome, cenario) => {
  const orig = page.viewportSize();
  for (const [w, h] of LARGURAS) {
    await larg(page, w, h);
    const sc = await rolagemH(page);
    const f = await foto(page, `${nome}-${w}`);
    reg(`${cenario} ${nome} em ${w}px: sem rolagem horizontal da página`, sc <= 1, `delta=${sc} ${f}`);
  }
  await larg(page, orig.width, orig.height);
};
const texto = async () => page.locator('main').innerText();
const bloqueios = async () => Number(((await texto()).match(/(\d+) bloqueios? impede/) || [0, 0])[1]);

// =============== Cenario 1: nota simples ===============
await abrirPorNumero(page, 31001);
await foto(page, 'b1-drawer', false);
await iniciarOuContinuar(page);
reg('b1 abre a conferência nova em página inteira (#/fiscal/entrada/conferir/:id)', /#\/fiscal\/entrada\/conferir\/\d+/.test(page.url()), page.url().replace(/.*#/, ''));
const t0 = await texto();
reg('b1 painel de pendências mostra 2 bloqueios (perfil e estoque) com "Ir para o cabeçalho"', /2 bloqueios impedem/.test(t0) && /Ir para o cabeçalho/.test(t0), (t0.match(/\d+ bloqueios? impedem[^\n]*/) || [''])[0]);
await larguras('b1-cabecalho', 'b1');
await page.getByRole('button', { name: /Ir para o cabeçalho: Escolha o perfil/ }).click(); await esperar(600);
const foco = await page.evaluate(() => document.activeElement?.id || document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName);
reg('b1 "Ir para o cabeçalho" move o foco ao campo do perfil', /perfil/i.test(String(foco)) || /_r_/.test(String(foco)), `foco=${foco}`);
await cabecalho(page);
reg('b1 após salvar o cabeçalho não há bloqueios', (await bloqueios()) === 0 && /Nenhum bloqueio/.test(await texto()), (await texto()).match(/Nenhum bloqueio\.?|\d+ bloqueios? impedem/)?.[0]);
await passo(page, 2);
const linhas1 = await page.locator('main table tbody tr').count();
reg('b1 grade de itens: 3 linhas prontas, vínculos pelo código do fornecedor', linhas1 >= 3 && (await texto()).match(/vínculo pelo código do fornecedor/g)?.length === 3, `linhas=${linhas1}`);
await passo(page, 3);
reg('b1 passo custo e escrituração mostra custo total do servidor (R$ 30,00)', /R\$ 30,00/.test(await texto()), '');
await passo(page, 4);
await larguras('b1-revisao', 'b1');
const botaoConf = page.getByRole('button', { name: /Confirmar lançamento da compra/ });
const desab = await botaoConf.isDisabled().catch(() => null);
reg('b1 revisão: "Confirmar lançamento da compra" desabilitado até marcar "Revisei este resumo"', desab === true, `disabled=${desab}`);
reg('b1 revisão: aviso de que NÃO é a manifestação do destinatário', /NÃO é a Manifestação do Destinatário/.test(await texto()), '');
await page.getByLabel(/Revisei este resumo/).check(); await esperar(400);
reg('b1 revisão: botão habilita após o aceite', await botaoConf.isEnabled(), '');
await botaoConf.click(); await esperar(800);
const dlg = page.locator('[role=dialog]');
reg('b1 confirmação abre um diálogo de segurança com checkbox "Entendo que..."', (await dlg.count()) === 1 && /Entendo que a entrada confirmada não muda/.test(await dlg.innerText()), '');
await page.keyboard.press('Escape'); await esperar(500);
reg('b1 Esc fecha o diálogo sem confirmar', (await dlg.count()) === 0 && /Confirmar lançamento da compra/.test(await texto()), 'dialogos=' + (await dlg.count()));
await botaoConf.click(); await esperar(600);
const btnDlg = dlg.getByRole('button', { name: /Confirmar lançamento da compra/ });
reg('b1 no diálogo o botão fica desabilitado até marcar o entendimento', await btnDlg.isDisabled(), '');
await dlg.getByLabel(/Entendo que/).check();
await btnDlg.click(); await esperar(5500);
const tFim = await texto();
await foto(page, 'b1-confirmada');
reg('b1 confirmação: entrada confirmada e entregue ao estoque', /confirmad/i.test(tFim) && !/falha/i.test(tFim.slice(0, 400)), tFim.replace(/\s+/g, ' ').slice(300, 520));

// =============== Cenario 2: nota longa ===============
await abrirPorNumero(page, 31002);
await iniciarOuContinuar(page);
await cabecalho(page);
await passo(page, 2);
reg('b2 nota longa: 45 itens, 25 por página, 12 bloqueios de vínculo', /Itens da nota \(45\)/.test(await texto()) && (await bloqueios()) === 12, `bloqueios=${await bloqueios()} linhas=${await page.locator('main table tbody tr').count()}`);
await larguras('b2-itens', 'b2');
await page.getByRole('button', { name: /Buscar sugestões/ }).click(); await esperar(3500);
const ts = await texto();
reg('b2 sugestões: 12 de 12 itens com sugestão carregados; ambíguo (farinha) sem recomendação', /12 de 12 itens com sugestão carregados/.test(ts) && /Mais de uma possibilidade/.test(ts), '');
await foto(page, 'b2-sugestoes');
for (const n of [/Escolher Arroz Agulhinha Tipo 1 5kg para o item 34/, /Escolher Arroz Integral 1kg para o item 35/, /Escolher Oleo de Soja Liza 900ml para o item 36/, /Escolher Farinha de Trigo Especial 1kg para o item 37/]) await page.getByRole('button', { name: n }).click();
await page.getByRole('button', { name: 'Pré-visualizar os vínculos escolhidos' }).click(); await esperar(2500);
const tp = await texto();
reg('b2 prévia dos vínculos escolhidos: 4 aplicáveis, 0 erros, bloqueios antes 12 → depois 8', /4 podem ser aplicados e 0 têm erro/.test(tp) && /12 antes, 8 depois/.test(tp), (tp.match(/Bloqueios da nota[^\n]*/) || [''])[0]);
await foto(page, 'b2-previa-vinculos');
await larguras('b2-previa', 'b2');
reg('b2 a prévia não gravou (bloqueios do painel seguem 12)', (await bloqueios()) === 12, `bloqueios=${await bloqueios()}`);
await page.getByRole('button', { name: /^Aplicar a 4 itens/ }).click(); await esperar(3500);
reg('b2 aplicar a prévia: bloqueios caem a 8', (await bloqueios()) === 8, `bloqueios=${await bloqueios()}`);
// negativo: lote misto com itens sem vínculo + fator
await page.getByRole('button', { name: /Selecionar pendentes/ }).click(); await esperar(400);
await page.locator('.conf-lote__acao select').selectOption('APLICAR_FATOR'); await page.getByLabel(/Fator \(unidades/).fill('1');
await page.getByRole('button', { name: 'Pré-visualizar', exact: true }).click(); await esperar(2500);
const tn = await texto();
await foto(page, 'b2-previa-negativa');
const aplicarMisto = page.getByRole('button', { name: /^Aplicar a \d+ itens?/ });
reg('b2 NEGATIVO: lote com itens sem vínculo mostra erros por item e não permite aplicar (tudo ou nada)', /têm erro/.test(tn) && !/0 têm erro/.test(tn) && (await aplicarMisto.count() === 0 || await aplicarMisto.isDisabled()), (tn.match(/\d+ itens?: [^\n]*/) || [''])[0]);
await page.getByRole('button', { name: /Descartar a prévia/ }).click().catch(() => {}); await esperar(400);
// não movimenta com motivo
await page.locator('.conf-lote__acao select').selectOption('MARCAR_NAO_MOVIMENTA'); await esperar(300);
const prev = page.getByRole('button', { name: 'Pré-visualizar', exact: true });
reg('b2 NEGATIVO: "Marcar como não movimenta" sem motivo não deixa pré-visualizar', await prev.isDisabled().catch(() => false) || /motivo/i.test(await texto()), `disabled=${await prev.isDisabled()}`);
await page.locator('.conf-lote__param input').fill('Brinde do fornecedor, sem entrada em estoque');
await prev.click(); await esperar(2500);
const tm = await texto();
reg('b2 prévia "não movimenta" para 8 itens (38 a 45)', /8 itens: 8 podem ser aplicados e 0 têm erro/.test(tm), (tm.match(/\d+ itens?: [^\n]*/) || [''])[0]);
await page.getByRole('button', { name: /^Aplicar a 8 itens/ }).click(); await esperar(3500);
reg('b2 aplicar: sem bloqueios', (await bloqueios()) === 0 && /Nenhum bloqueio/.test(await texto()), (await texto()).match(/Nenhum bloqueio\.?|\d+ bloqueios? impedem/)?.[0]);
// lote do XML (item 3)
await page.getByRole('button', { name: 'Limpar seleção' }).click().catch(() => {}); await esperar(500);
await page.getByLabel('Selecionar o item 3 para o lote').check();
await page.locator('.conf-lote__acao select').selectOption('ACEITAR_LOTES_XML'); await page.getByRole('button', { name: 'Pré-visualizar', exact: true }).click(); await esperar(2500);
const tl = await texto();
await foto(page, 'b2-previa-lotes');
reg('b2 prévia "Aceitar os lotes do XML" no item 3', /Aceitar os lotes do XML/.test(tl) && /LOTE-A1/.test(tl), (tl.match(/Prévia:[^\n]*/) || [''])[0]);
const aplicarLote = page.getByRole('button', { name: /^Aplicar a 1 item/ });
if (await aplicarLote.count()) { await aplicarLote.click(); await esperar(3000); }
await passo(page, 4);
await larguras('b2-revisao', 'b2');
const tr = await texto();
reg('b2 revisão: 37 de 45 itens entram no estoque; 8 fora, custo total do servidor', /Itens que entram no estoque\s*\n?\s*37 de 45/.test(tr) || /37 de 45/.test(tr), (tr.match(/Itens que entram no estoque\s*\n?[^\n]*/) || [''])[0] + ' | ' + (tr.match(/Custo total previsto\s*\n?[^\n]*/) || [''])[0]);
await page.getByLabel(/Revisei este resumo/).check(); await esperar(300);
await page.getByRole('button', { name: /Confirmar lançamento da compra/ }).click(); await esperar(600);
await page.locator('[role=dialog]').getByLabel(/Entendo que/).check();
await page.locator('[role=dialog]').getByRole('button', { name: /Confirmar lançamento da compra/ }).click(); await esperar(6000);
const tf = await texto();
await foto(page, 'b2-confirmada');
reg('b2 confirmação da nota longa', /confirmad/i.test(tf), tf.replace(/\s+/g, ' ').slice(300, 500));
await ctx.close();
salvarLog('r2-conferencia'); console.log(achados.filter((a) => a.tipo !== 'console' || !/404/.test(a.texto)));
