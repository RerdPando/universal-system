// Cenarios pela API real (banco isolado): fluxo completo 5/30/100 itens, idempotencia, fator CX, lote, recuperacao de falha,
// reprocesso (contador, espera, limite, motivo, tratar/escalar), concorrencia (confirmacao e reprocesso). Uso: SAIDA=<pasta> node cenarios-api.mjs [parte...]
import * as L from './api.mjs';
import { spawnSync } from 'node:child_process';
const { api, ids, A, reg, sql, ctl, conf, quase, espera } = L;
const partes = process.argv.slice(2).length ? process.argv.slice(2) : ['fluxo', 'cx', 'lote', 'recuperacao', 'limite', 'conc'];
const SERVIDOR = 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server';
export function coreFalha(acao) {
  const r = spawnSync('npx', ['tsx', 'C:/rerd/foodsystem/foodsystem/.claude/execution/entrada-nfe/t-validacao-final/core-falha.cjs', acao], { cwd: SERVIDOR, env: { ...process.env, DB_NAME_TESTE: 'restaurante_teste_entrada_fv' }, shell: true, encoding: 'utf8' });
  if (r.status !== 0) throw new Error('core-falha ' + acao + ': ' + r.stdout + r.stderr);
}
const info = (...a) => console.log('  ' + L.red(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')));
const recebimentos = async (eid) => Number((await sql('core', 'SELECT count(*)::int AS n FROM estoque_recebimento WHERE origem_id = ?', [eid]))[0].n);
const movimentos = async (eid) => Number((await sql('core', 'SELECT count(*)::int AS n FROM estoque_recebimento_item i JOIN estoque_recebimento r ON r.id = i.recebimento_id WHERE r.origem_id = ?', [eid]))[0].n);
const confirmar = async (eid) => { const cf = await conf(eid); return api('admin', 'POST', `/fiscal/entrada/conferencias/${eid}/confirmar`, { versao: cf.entrada.versao }); };
const saldoDe = async (itemId) => Number((await sql('core', 'SELECT COALESCE(SUM(quantidade),0) AS q FROM item_estoque WHERE estoque_id = ? AND item_id = ?', [ids.estoqueId, itemId]).catch(() => [{ q: NaN }]))[0].q);

// notas de teste: os itens de nota k (FVnnn) -> produto p<n>; SC (n multiplo de 5) em KG, fator 50
function esperadoDaNota(rotulo) {
  const n = ids.notas[rotulo].itens; const o = [];
  for (let i = 1; i <= n; i++) { const sc = i % 5 === 0; const qtd = sc ? 2 : 1 + (i % 7); const vUn = sc ? 72 : 5 + (i % 9); o.push({ numero_item: i, quantidade: qtd * (sc ? 50 : 1), custo_total: qtd * vUn, custo_unitario: (qtd * vUn) / (qtd * (sc ? 50 : 1)) }); }
  return o;
}

async function fluxo(rotulo) {
  const nota = ids.notas[rotulo]; const n = nota.itens;
  console.log(`\n===== ${rotulo} (${n} itens, valor ${nota.valor}) =====`);
  const saldos0 = {}; for (const i of [1, 2, 3, 5]) saldos0[i] = await saldoDe(ids.itens['p' + i]);
  const t0 = Date.now();
  const { doc, eid } = await L.prepararAteItens(rotulo);
  const pa = await api('admin', 'GET', `/fiscal/entrada/documentos?filial_id=${A}&grupo=precisa_acao&limite=100&pagina=1`);
  reg(`${rotulo}.1 importada; aparece em Precisam de acao`, (pa.corpo?.itens ?? []).some((d) => d.id === doc.id), `total=${pa.corpo?.total}`);
  const { pv, ap } = await L.vincularTodos(eid, n);
  reg(`${rotulo}.2 vinculos em lote (${n}) com fator (UN=1, SC=50)`, pv.status === 200 && pv.corpo?.pode_aplicar === true && ap.status === 200, `previa=${pv.status} aplica=${ap.status} ${ap.status !== 200 ? ap.texto : ''} (${ap.ms} ms)`);
  const cf = await conf(eid);
  reg(`${rotulo}.3 sem pendencias, pode confirmar; custo do servidor = soma dos produtos`, cf.pode_confirmar === true && quase(cf.valor_custo_total, nota.valor, 0.011), `pode=${cf.pode_confirmar} pend=${cf.pendencias.length} custo=${cf.valor_custo_total} nota=${nota.valor}`);
  const c = await confirmar(eid);
  reg(`${rotulo}.4 confirmar (200)`, c.status === 200 || c.status === 201, `status=${c.status} ${c.status >= 300 ? c.texto : ''} (${c.ms} ms)`);
  const integ = await L.esperarRecebido(eid);
  reg(`${rotulo}.5 integracao RECEBIDO`, /RECEBIDO/.test(JSON.stringify(integ ?? {})), `${Math.round((Date.now() - t0) / 1000)} s ate RECEBIDO`);
  const cl = await api('admin', 'GET', `/fiscal/entrada/documentos?filial_id=${A}&grupo=concluidas&limite=100&pagina=1`);
  reg(`${rotulo}.6 aparece em Concluidas`, (cl.corpo?.itens ?? []).some((d) => d.id === doc.id), `total=${cl.corpo?.total}`);
  const rec = await sql('core', 'SELECT id, valor_total FROM estoque_recebimento WHERE origem_id = ?', [eid]);
  reg(`${rotulo}.7 o Core tem 1 recebimento`, rec.length === 1, `n=${rec.length} valor_total=${rec[0]?.valor_total}`);
  const itens = await sql('core', 'SELECT numero_item, item_id, quantidade, custo_unitario, custo_total FROM estoque_recebimento_item WHERE recebimento_id = ? ORDER BY numero_item', [rec[0]?.id]);
  const esp = esperadoDaNota(rotulo);
  const erros = esp.filter((e) => { const g = itens.find((i) => i.numero_item === e.numero_item); return !g || !quase(g.quantidade, e.quantidade, 0.001) || !quase(g.custo_total, e.custo_total, 0.011) || !quase(g.custo_unitario, e.custo_unitario, 0.0001); });
  reg(`${rotulo}.8 Core: ${n} itens, quantidade = qtd x fator, custo total = vProd, custo unitario = total/quantidade`, itens.length === n && erros.length === 0, `itens=${itens.length} divergentes=${erros.map((e) => e.numero_item).join(',') || '0'} exemplo=${JSON.stringify(itens[4] ?? itens[0])}`);
  const somaCusto = itens.reduce((s, i) => s + Number(i.custo_total), 0);
  reg(`${rotulo}.9 custo total no Core = valor da nota`, quase(somaCusto, nota.valor, 0.05), `soma=${somaCusto.toFixed(2)} nota=${nota.valor}`);
  const s1 = await saldoDe(ids.itens.p1);
  info('saldo p1 antes/depois', saldos0[1], s1);
  // idempotencia
  const re = await L.upload('admin', rotulo);
  reg(`${rotulo}.10 reimportar: 200 REPETIDA, 1 documento`, re.status === 200 && re.corpo?.importacao?.situacao === 'REPETIDA' && Number((await sql('fiscal', 'SELECT count(*)::int AS n FROM fiscal_documento_recebido WHERE chave_acesso = ?', [nota.chave]))[0].n) === 1, `status=${re.status} ${re.corpo?.importacao?.situacao}`);
  const c2 = await api('admin', 'POST', `/fiscal/entrada/conferencias/${eid}/confirmar`, { versao: (await conf(eid)).entrada.versao });
  reg(`${rotulo}.11 confirmar de novo nao duplica (recebimento e movimentos iguais)`, (await recebimentos(eid)) === 1 && (await movimentos(eid)) === n, `status=${c2.status} recebimentos=${await recebimentos(eid)} movimentos=${await movimentos(eid)}`);
  return { eid, doc };
}

async function cx() {
  console.log('\n===== caixa-5 (item 1 em CX, fator 12) =====');
  const { eid } = await L.prepararAteItens('caixa-5');
  await L.vincularTodos(eid, 5);
  const cf0 = await conf(eid);
  const r = await api('admin', 'PUT', `/fiscal/entrada/conferencias/${eid}/itens/1`, { versao: cf0.entrada.versao, movimenta: true, item_id: ids.itens.p1, fator_conversao: '12' });
  reg('cx.1 item 1 em CX com fator 12 (CX->UN)', r.status === 200, `status=${r.status} ${r.status !== 200 ? r.texto : ''}`);
  const c = await confirmar(eid); await L.esperarRecebido(eid);
  const rec = await sql('core', 'SELECT id FROM estoque_recebimento WHERE origem_id = ?', [eid]);
  const i1 = (await sql('core', 'SELECT quantidade, custo_unitario, custo_total FROM estoque_recebimento_item WHERE recebimento_id = ? AND numero_item = 1', [rec[0]?.id]))[0];
  // item 1: qtd 2 UN? ver esperadoDaNota: i=1 -> qtd=1+(1%7)=2, vUn=5+1=6 => total 12,00; em CX x12 = 24 UN
  reg('cx.2 Core: 2 CX x 12 = 24 UN, custo total 12,00, unitario 0,50', c.status === 200 && i1 && quase(i1.quantidade, 24) && quase(i1.custo_total, 12, 0.011) && quase(i1.custo_unitario, 0.5, 0.0001), JSON.stringify(i1));
}

async function lote() {
  console.log('\n===== lote-5 (rastro LT2611A no item 1) =====');
  const { eid } = await L.prepararAteItens('lote-5');
  await L.vincularTodos(eid, 5);
  let cf = await conf(eid);
  const r1 = await api('admin', 'PUT', `/fiscal/entrada/conferencias/${eid}/itens/1`, { versao: cf.entrada.versao, movimenta: true, item_id: ids.itens.lote, fator_conversao: '1' });
  reg('lote.1 item 1 trocado para o produto que controla lote', r1.status === 200, `status=${r1.status} ${r1.status !== 200 ? r1.texto : ''}`);
  cf = await conf(eid);
  const base = { versao: cf.entrada.versao, selecao: { numeros_item: [1] }, acao: { tipo: 'ACEITAR_LOTES_XML' } };
  const pv = await api('admin', 'PATCH', `/fiscal/entrada/conferencias/${eid}/itens/lote`, { ...base, modo: 'PREVISUALIZAR' });
  const ap = pv.corpo?.token_previa ? await api('admin', 'PATCH', `/fiscal/entrada/conferencias/${eid}/itens/lote`, { ...base, modo: 'VALIDAR_E_APLICAR', operacao_id: 'FV-LOTE-' + Date.now(), token_previa: pv.corpo.token_previa }) : pv;
  reg('lote.2 lote do XML aceito (previa + aplicar)', ap.status === 200, `status=${ap.status} ${ap.status !== 200 ? ap.texto : ''}`);
  cf = await conf(eid);
  reg('lote.3 item 1 com o lote LT2611A', cf.itens[0].lotes.length === 1 && cf.itens[0].lotes[0].numero === 'LT2611A', JSON.stringify(cf.itens[0].lotes));
  const c = await confirmar(eid); await L.esperarRecebido(eid);
  const rec = await sql('core', 'SELECT id FROM estoque_recebimento WHERE origem_id = ?', [eid]);
  const i1 = (await sql('core', 'SELECT lote, data_validade, quantidade, custo_total FROM estoque_recebimento_item WHERE recebimento_id = ? AND numero_item = 1', [rec[0]?.id]))[0];
  reg('lote.4 Core gravou o lote com a validade do XML', c.status === 200 && i1?.lote === 'LT2611A' && String(i1.data_validade).startsWith('2027-06-30'), JSON.stringify(i1));
}

/** Nota ate "confirmada com a entrega falhando" (item p<k> inativo no Core antes de confirmar). Devolve { eid, doc, itemFalha }. */
export async function confirmarEmFalha(rotulo, k, { letraMorta = true } = {}) {
  const { doc, eid } = await L.prepararAteItens(rotulo);
  await L.vincularTodos(eid, 5);
  coreFalha('quebrar');
  const c = await confirmar(eid);
  if (c.status !== 200 && c.status !== 201) throw new Error('confirmar em falha: ' + c.status + ' ' + c.texto);
  if (letraMorta) { await espera(1500); await ctl({ op: 'letraMorta', entradaId: eid }); }
  return { eid, doc };
}
const reprocessar = (eid, texto = 'Reprocesso de teste da validacao final') => api('admin', 'POST', `/fiscal/entrada/integracao/${eid}/reprocessar`, { justificativa: texto });

async function recuperacao() {
  console.log('\n===== recuperacao de falha (rec-1) =====');
  const { eid } = await confirmarEmFalha('rec-1', 3);
  const det = (await api('admin', 'GET', `/fiscal/entrada/integracao/${eid}`)).corpo;
  info('estado apos falha', det?.status_estoque, det?.entrega?.letra_morta_em ? 'letra_morta' : 'viva', det?.entrega?.ultimo_erro_codigo, det?.reprocesso);
  reg('rec1.1 a entrega falha (Core fora): FALHA_DE_ENTREGA, na letra morta, 0 recebimentos', det?.status_estoque === 'FALHA_DE_ENTREGA' && !!det?.entrega?.letra_morta_em && (await recebimentos(eid)) === 0, `status=${det?.status_estoque} erro=${det?.entrega?.ultimo_erro_codigo} recebimentos=${await recebimentos(eid)}`);
  const fila = await api('admin', 'GET', `/fiscal/entrada/integracao/letra-morta?filial_id=${A}`);
  reg('rec1.2 aparece na fila da letra morta', (fila.corpo?.itens ?? []).some((x) => x.entrada_id === eid), `itens=${fila.corpo?.itens?.length}`);
  const f1 = await reprocessar(eid, 'Primeira tentativa, causa ainda presente');
  reg('rec1.3 reprocessar com a causa presente: tenta, falha, volta a letra morta', f1.status === 200 && !!f1.corpo?.tentativa?.erro, `status=${f1.status} erro=${String(f1.corpo?.tentativa?.erro).slice(0, 80)}`);
  const f1b = await reprocessar(eid, 'Segunda tentativa logo em seguida (dentro da espera)');
  reg('rec1.4 segunda tentativa imediata: 429 (espera), sem consumir', f1b.status === 429, `status=${f1b.status} ${f1b.texto.slice(0, 160)}`);
  coreFalha('consertar');
  info('aguardando a espera de 20 s...'); await espera(21000);
  const ok = await reprocessar(eid, 'Core de volta; reprocessando');
  reg('rec1.5 causa corrigida + reprocesso apos a espera: RECEBIDO', ok.status === 200 && ok.corpo?.integracao?.status_estoque === 'RECEBIDO', `status=${ok.status} ${ok.corpo?.integracao?.status_estoque} ${ok.status !== 200 ? ok.texto : ''}`);
  reg('rec1.6 estoque recebido uma vez so', (await recebimentos(eid)) === 1 && (await movimentos(eid)) === 5, `recebimentos=${await recebimentos(eid)} movimentos=${await movimentos(eid)}`);
  const hist = (await api('admin', 'GET', `/fiscal/entrada/integracao/${eid}`)).corpo?.historico ?? [];
  reg('rec1.7 auditoria: 2 INTEGRACAO_REPROCESSADA com autor e justificativa', hist.filter((h) => h.acao === 'INTEGRACAO_REPROCESSADA' && h.usuario_id === ids.usuarios.adminId && h.justificativa).length === 2, JSON.stringify(hist.map((h) => [h.acao, h.usuario_id])));
}

async function limite() {
  console.log('\n===== limite, motivo, tratar/escalar (rec-2) =====');
  const { eid } = await confirmarEmFalha('rec-2', 4);
  const r1 = await reprocessar(eid, 'Tentativa 1 de 2 do limite'); await espera(21000);
  const r2 = await reprocessar(eid, 'Tentativa 2 de 2 do limite');
  reg('lim.1 duas tentativas manuais consumidas (limite 2), ambas falham', r1.status === 200 && r2.status === 200, `status=${r1.status}/${r2.status}`);
  const d = (await api('admin', 'GET', `/fiscal/entrada/integracao/${eid}`)).corpo;
  reg('lim.2 esgotado: contador 2/2, restantes 0, esgotado=true', d?.reprocesso?.manuais === 2 && d.reprocesso.limite === 2 && d.reprocesso.restantes === 0 && d.reprocesso.esgotado === true, JSON.stringify(d?.reprocesso));
  reg('lim.3 esgotado: motivo { LIMITE_REPROCESSOS_ESGOTADO, mensagem }', d?.reprocesso?.motivo?.codigo === 'LIMITE_REPROCESSOS_ESGOTADO' && !!d.reprocesso.motivo.mensagem, JSON.stringify(d?.reprocesso?.motivo));
  await espera(21000);
  const r3 = await reprocessar(eid, 'Tentativa alem do limite');
  reg('lim.4 terceira tentativa: 409 limite_reprocessos', r3.status === 409, `status=${r3.status} ${r3.texto.slice(0, 160)}`);
  const esc = await api('admin', 'POST', `/fiscal/entrada/integracao/${eid}/escalar`, { justificativa: 'Escalado ao fiscal pela validacao final' });
  const tra = await api('admin', 'POST', `/fiscal/entrada/integracao/${eid}/tratada`, { justificativa: 'Tratada manualmente pela validacao final' });
  info('escalar/tratada', esc.status, tra.status, esc.texto.slice(0, 120), tra.texto.slice(0, 120));
  const d2 = (await api('admin', 'GET', `/fiscal/entrada/integracao/${eid}`)).corpo;
  const acoes = (d2?.historico ?? []).map((h) => h.acao);
  reg('lim.5 escalar e tratar auditados (INTEGRACAO_ESCALADA / INTEGRACAO_TRATADA) e nao zeram o contador', esc.status === 200 && tra.status === 200 && acoes.includes('INTEGRACAO_ESCALADA') && acoes.includes('INTEGRACAO_TRATADA') && d2.reprocesso.manuais === 2, `acoes=${acoes.join(',')} manuais=${d2?.reprocesso?.manuais}`);
  const mal = await api('admin', 'POST', `/fiscal/entrada/integracao/${eid}/reprocessar`, { justificativa: 'Tentando mudar o limite', max: 99, limite: 99, espera_ms: 0 });
  reg('lim.6 operador nao altera limite/espera pelo corpo (400)', mal.status === 400, `status=${mal.status}`);
  reg('lim.7 nenhum recebimento no Core (entrega nunca concluiu)', (await recebimentos(eid)) === 0, '');
}

async function conc() {
  console.log('===== concorrencia =====');
  coreFalha('consertar');
  // confirmacao: 10 chamadas simultaneas com o Core saudavel
  if (!process.env.SKIP_CONC1) {
    const { eid } = await L.prepararAteItens('rec-3'); await L.vincularTodos(eid, 5);
    const versao = (await conf(eid)).entrada.versao;
    const rs = await Promise.all(Array.from({ length: 10 }, () => api('admin', 'POST', `/fiscal/entrada/conferencias/${eid}/confirmar`, { versao })));
    const cont = {}; for (const r of rs) cont[r.status] = (cont[r.status] ?? 0) + 1;
    const erros = rs.filter((r) => r.status >= 500).map((r) => r.texto.slice(0, 160));
    await L.esperarRecebido(eid);
    reg('conc.1 10 confirmacoes simultaneas (Core ok): 1 recebimento e 5 movimentos (nao duplica)', (await recebimentos(eid)) === 1 && (await movimentos(eid)) === 5, `codigos=${JSON.stringify(cont)} recebimentos=${await recebimentos(eid)} movimentos=${await movimentos(eid)} ${erros[0] ?? ''}`);
    reg('conc.1b nenhuma das 10 confirmacoes simultaneas responde 5xx', erros.length === 0, `5xx=${erros.length} ${erros[0] ?? ''}`);
  }
  if (!process.env.SKIP_CONC1)
  // conc-1: ja foi confirmada 10x com o Core QUEBRADO (7x200 e 3x500 na rodada anterior): com o Core de volta, entrega uma vez so
  {
    const doc = (await sql('fiscal', 'SELECT id FROM fiscal_documento_recebido WHERE chave_acesso = ?', [ids.notas['conc-1'].chave]))[0];
    const eid = Number((await sql('fiscal', 'SELECT id FROM fiscal_entrada WHERE documento_recebido_id = ? ORDER BY id DESC LIMIT 1', [doc.id]))[0].id);
    await ctl({ op: 'letraMorta', entradaId: eid });
    const rp = await reprocessar(eid, 'Reprocesso apos o conserto do Core (conc-1)');
    const i = rp.corpo?.integracao;
    reg('conc.1c conc-1 (confirmada 10x com o Core quebrado): depois do conserto e do reprocesso recebe 1 vez so', rp.status === 200 && /RECEBIDO/.test(JSON.stringify(i ?? {})) && (await recebimentos(eid)) === 1 && (await movimentos(eid)) === 5, `recebimentos=${await recebimentos(eid)} movimentos=${await movimentos(eid)}`);
  }
  // reprocesso: 10 chamadas simultaneas com a causa corrigida
  const { eid } = await confirmarEmFalha('rec-6', 7);
  coreFalha('consertar');
  const rs = await Promise.all(Array.from({ length: 10 }, (_, i) => reprocessar(eid, `Reprocesso simultaneo numero ${i + 1} da validacao`)));
  const cont = {}; for (const r of rs) cont[r.status] = (cont[r.status] ?? 0) + 1;
  const hist = (await api('admin', 'GET', `/fiscal/entrada/integracao/${eid}`)).corpo;
  reg('conc.2 10 reprocessos simultaneos: exatamente 1 x 200, 1 recebimento, 5 movimentos', cont[200] === 1 && (await recebimentos(eid)) === 1 && (await movimentos(eid)) === 5, `codigos=${JSON.stringify(cont)} recebimentos=${await recebimentos(eid)} movimentos=${await movimentos(eid)}`);
  reg('conc.3 contador manual = 1 e 1 auditoria de reprocesso', hist?.reprocesso?.manuais === 1 && (hist.historico ?? []).filter((h) => h.acao === 'INTEGRACAO_REPROCESSADA').length === 1, `manuais=${hist?.reprocesso?.manuais} auditorias=${(hist?.historico ?? []).filter((h) => h.acao === 'INTEGRACAO_REPROCESSADA').length}`);
}

const MAPA = { fluxo: async () => { for (const r of ['api-5', 'api-30', 'api-100']) await fluxo(r); }, cx, lote, recuperacao, limite, conc };
for (const p of partes) { await MAPA[p]().catch((e) => reg(`parte ${p} (excecao)`, false, String((e && e.stack) || e).slice(0, 500))); }
L.salvar('cenarios-api-' + partes.join('+') + '.json');
const f = L.log.filter((l) => !l.ok).length;
console.log(`\n${L.log.length - f} passou, ${f} falhou`);
process.exit(0);
