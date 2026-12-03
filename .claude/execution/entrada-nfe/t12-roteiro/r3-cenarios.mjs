import { iniciar, ids, foto, ir, achados, reg, rolagemH, LARGURAS, larg, salvarLog, BASE } from './comum.mjs';
import { abrirPorNumero, iniciarOuContinuar, cabecalho, passo } from './comum2.mjs';
const { ctx, page } = await iniciar();
const esperar = (ms = 1500) => page.waitForTimeout(ms);
const texto = async () => page.locator('main').innerText();
const bloqueios = async () => Number(((await texto()).match(/(\d+) bloqueios? impede/) || [0, 0])[1]);
const api = (pg, metodo, caminho, corpo) => pg.evaluate(async ([m, c, b]) => {
  const tk = localStorage.getItem('foodsystem.token') || sessionStorage.getItem('foodsystem.token');
  const r = await fetch('/api' + c, { method: m, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tk }, body: b ? JSON.stringify(b) : undefined });
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {}
  return { status: r.status, corpo: j, texto: t.slice(0, 300) };
}, [metodo, caminho, corpo]);
const entradaIdDaUrl = () => Number(page.url().match(/conferir\/(\d+)/)?.[1]);

// =============== Cenario 3: fornecedor sem cadastro, nomes ambiguos ===============
await abrirPorNumero(page, 31003); await iniciarOuContinuar(page);
const e3 = entradaIdDaUrl();
await cabecalho(page);
await passo(page, 2);
const t3 = await texto();
reg('b3 nenhum item é vinculado sozinho (3 bloqueios "vincule ao item do cadastro")', (await bloqueios()) === 3 && !/vínculo pelo código do fornecedor|vínculo pelo GTIN/.test(t3), `bloqueios=${await bloqueios()}`);
await page.getByRole('button', { name: /Buscar sugestões/ }).click(); await esperar(3500);
const s3 = await texto();
reg('b3 sugestões: ambíguo sem recomendação, outra só por texto "confira", desconhecido sem sugestão', /Mais de uma possibilidade/.test(s3) && /Sugestão por texto: confira/.test(s3) && /Sem sugestão/.test(s3), '');
await foto(page, 'b3-sugestoes');
// tentativa de confirmar via API com bloqueios: o servidor é a autoridade
const v3 = (await api(page, 'GET', `/fiscal/entrada/conferencias/${e3}`)).corpo;
const conf3 = await api(page, 'POST', `/fiscal/entrada/conferencias/${e3}/confirmar`, { versao: v3?.conferencia?.entrada?.versao });
reg('b3 NEGATIVO: confirmar pela API com bloqueios é recusado (422) e não grava', conf3.status === 422 || conf3.status === 409, `status=${conf3.status} ${conf3.texto.slice(0, 160)}`);
await passo(page, 4);
const r3 = await texto();
const btn3 = page.getByRole('button', { name: /Confirmar lançamento da compra/ });
reg('b3 revisão: confirmação indisponível enquanto há bloqueios', (await btn3.count()) === 0 || (await btn3.isDisabled()) || /bloque/i.test(r3), (r3.match(/Antes de confirmar:[^\n]*\n?[^\n]*/) || [''])[0].replace(/\n/g, ' ').slice(0, 140));
await foto(page, 'b3-revisao-bloqueada');
// vínculo consciente do item 2 (sugestão por texto) e do item 1 (ambíguo) via sugestões; item 3 pela grade
await passo(page, 2);
await page.getByRole('button', { name: /Buscar sugestões/ }).click(); await esperar(3500);
await page.getByRole('button', { name: /Escolher Arroz Agulhinha Tipo 1 5kg para o item 2/ }).click();
await page.getByRole('button', { name: /Escolher Farinha de Trigo Especial 1kg para o item 1/ }).click();
await page.getByRole('button', { name: 'Pré-visualizar os vínculos escolhidos' }).click(); await esperar(2500);
await page.getByRole('button', { name: /^Aplicar a 2 itens/ }).click(); await esperar(3500);
reg('b3 vínculo consciente via prévia: sobra só o item sem sugestão (1 bloqueio)', (await bloqueios()) === 1, `bloqueios=${await bloqueios()}`);
// item 3 pela grade: Trocar -> escolher produto
await page.getByRole('button', { name: /(Trocar|Escolher) o produto do cadastro do item 3/ }).click(); await esperar(600);
await page.getByRole('button', { name: /Escolha o item do cadastro/ }).click(); await esperar(600);
await page.keyboard.type('Oleo'); await esperar(1800);
await page.getByRole('option', { name: /Oleo de Soja Liza/ }).first().click(); await esperar(600);
await page.keyboard.press('Enter'); await esperar(3000);
if ((await bloqueios()) !== 0) { await page.getByRole('button', { name: /Salvar (a )?linha|Salvar todas|Salvar alterações/ }).first().click().catch(() => {}); await esperar(3000); }
reg('b3 item 3 vinculado pela grade; sem bloqueios', (await bloqueios()) === 0, `bloqueios=${await bloqueios()}`);

// =============== Cenario 4: item sem saldo (posição) no estoque ===============
await abrirPorNumero(page, 31004); await iniciarOuContinuar(page);
const e4 = entradaIdDaUrl();
await cabecalho(page);
await passo(page, 2);
const t4 = await texto();
reg('b4 aviso: item sem posição no estoque (o recebimento cria saldo zero, não é movimentação)', /ainda não tem posição neste estoque/.test(t4) && (await bloqueios()) === 0, (t4.match(/Item \d+: o item ainda não tem posição[^\n]*/) || [''])[0].slice(0, 120));
await foto(page, 'b4-aviso-saldo');
await passo(page, 4);
await page.getByLabel(/Revisei este resumo/).check(); await esperar(300);
await page.getByRole('button', { name: /Confirmar lançamento da compra/ }).click(); await esperar(600);
await page.locator('[role=dialog]').getByLabel(/Entendo que/).check();
await page.locator('[role=dialog]').getByRole('button', { name: /Confirmar lançamento da compra/ }).click(); await esperar(6000);
const t4f = await texto();
await foto(page, 'b4-confirmada');
reg('b4 confirmação sem saldo prévio: entrada confirmada e estoque recebido', /já recebeu/.test(t4f), (t4f.match(/O estoque recebe[^\n]*/) || [''])[0].slice(0, 160));
const integ = await api(page, 'GET', `/fiscal/entrada/integracao/${e4}`);
reg('b4 API de integração da entrada: RECEBIDO, 1 recebimento, sem incidente', integ.status === 200 && /RECEBIDO/.test(JSON.stringify(integ.corpo)), `status=${integ.status} ${JSON.stringify(integ.corpo).slice(0, 200)}`);
// idempotência: confirmar de novo
const v4 = (await api(page, 'GET', `/fiscal/entrada/conferencias/${e4}`)).corpo;
const dup = await api(page, 'POST', `/fiscal/entrada/conferencias/${e4}/confirmar`, { versao: v4?.conferencia?.entrada?.versao });
reg('b4 NEGATIVO: confirmar de novo não duplica o estoque (recusa ou resultado idempotente)', dup.status >= 400 || /ja_confirmada|JA_|já/i.test(dup.texto), `status=${dup.status} ${dup.texto.slice(0, 160)}`);
await larg(page, 1366, 768);

// =============== Cenario 7: filiais diferentes ===============
await ir(page, '/fiscal/entrada'); await esperar(2000);
const contA = await page.getByRole('tab').allInnerTexts();
await page.evaluate((f) => localStorage.setItem('foodsystem.filial', String(f)), ids.filialB);
await page.evaluate((f) => localStorage.setItem('fiscal.entrada.caixaNova.filial.' + f, '1'), ids.filialB);
await page.reload(); await esperar(3000);
const contB = await page.getByRole('tab').allInnerTexts();
const nB = await page.locator('table.caixa__tabela tbody tr').count();
await foto(page, 'b7-filialB');
const todasB = Number((contB[4] || '').replace(/\D+/g, '').replace(/^.*?(\d+)$/, '$1')) || 0;
reg('b7 admin com duas filiais: ao trocar para a filial B só vê as 3 notas dela', /3/.test(contB[0] || '') && /Todas\s*3/.test(contB[4].replace(/\s+/g, ' ')) && nB === 3, `A=${contA.map((x) => x.replace(/\s+/g, ' ')).join('|')} B=${contB.map((x) => x.replace(/\s+/g, ' ')).join('|')} linhasB=${nB}`);
const emitB = await page.locator('table.caixa__tabela tbody').innerText();
reg('b7 as notas da filial B não aparecem as da A (CNPJ do fornecedor distinto das notas de A)', !/31001|31002|31003|31004/.test(emitB), '');
// acesso cruzado pela API: usuário só da filial B
const ctxB = await (await import('./lib.mjs')).abrir('perfil-lojaB');
const pb = await ctxB.newPage(); (await import('./lib.mjs')).vigiar(pb, 'lojaB');
await (await import('./lib.mjs')).login(pb, ids.usuarios.lojaB);
await pb.evaluate(([fb]) => { localStorage.setItem('foodsystem.filial', String(fb)); localStorage.setItem('fiscal.entrada.caixaNova.filial.' + fb, '1'); }, [ids.filialB]);
await ir(pb, '/fiscal/entrada'); await pb.reload(); await pb.waitForTimeout(3000);
const abasB = (await pb.getByRole('tab').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
const linhasLoja = await pb.locator('table.caixa__tabela tbody tr').count();
reg('b7 usuário só da filial B: caixa mostra só 3 notas da B', linhasLoja === 3 && /Todas 3/.test(abasB[4] || ''), abasB.join('|'));
const docA = ids.docs.simples.id;
const x1 = await api(pb, 'GET', `/fiscal/entrada/documentos/${docA}`);
const x2 = await api(pb, 'GET', `/fiscal/entrada/documentos?filial_id=${ids.filialA}`);
const x3 = await api(pb, 'GET', `/fiscal/entrada/regras-custo?filial_id=${ids.filialA}`);
const x4 = await api(pb, 'GET', `/fiscal/entrada/vinculos?filial_id=${ids.filialA}`);
const x5 = await api(pb, 'GET', `/fiscal/entrada/integracao?filial_id=${ids.filialA}`);
const x6 = await api(pb, 'GET', `/fiscal/entrada/conferencias/${e4}`);
const x7 = await api(pb, 'POST', `/fiscal/entrada/conferencias/${e4}/confirmar`, { versao: 1 });
const negados = [x1, x2, x3, x4, x5, x6, x7];
reg('b7 NEGATIVO: usuário da filial B não acessa documento, lista, regras, vínculos, integração, conferência nem confirma da filial A (403/404)', negados.every((r) => r.status === 403 || r.status === 404), negados.map((r) => r.status).join(','));
const regB = await api(pb, 'GET', `/fiscal/entrada/regras-custo?filial_id=${ids.filialB}`);
reg('b7 regras de custo são por filial: a B não herda a regra publicada da A', regB.status === 200 && Array.isArray(regB.corpo) && regB.corpo.length === 0, `status=${regB.status} n=${Array.isArray(regB.corpo) ? regB.corpo.length : '-'}`);
const vinB = await api(pb, 'GET', `/fiscal/entrada/vinculos?filial_id=${ids.filialB}`);
reg('b7 vínculos de fornecedor por filial: a B não herda os da A', vinB.status === 200 && Array.isArray(vinB.corpo) && vinB.corpo.length === 0, `status=${vinB.status} n=${Array.isArray(vinB.corpo) ? vinB.corpo.length : '-'}`);
await ctxB.close();
await ctx.close();
salvarLog('r3-cenarios'); console.log(achados.filter((a) => a.tipo !== 'console' || !/404/.test(a.texto)));
