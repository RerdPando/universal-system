// T12c: fluxo POSITIVO completo pela API real (HTTP) com as notas derivadas, mais os negativos de permissao/tenant/idempotencia.
// Uso: SAIDA=<pasta> node fluxo-api.mjs [a b c d]   (a API e o controle sobem com api-t12c.cjs)
import fs from 'node:fs';
import path from 'node:path';
const SAIDA = process.env.SAIDA;
const API = process.env.API || 'http://127.0.0.1:3512';
const CTL = process.env.CTL || 'http://127.0.0.1:3513';
const ids = JSON.parse(fs.readFileSync(path.join(SAIDA, 'ids.json'), 'utf8'));
const A = ids.filialA;
const casos = process.argv.slice(2).length ? process.argv.slice(2) : ['a', 'b', 'c', 'd'];
const log = [];
const red = (s) => String(s ?? '').replace(/\d{44}/g, (m) => m.slice(0, 6) + '...[chave]');
const reg = (cenario, ok, nota = '') => { log.push({ cenario, ok, nota: red(nota) }); console.log(`${ok ? 'PASSOU' : 'FALHOU'} | ${cenario} | ${red(nota)}`); };
const info = (...a) => console.log('  ' + red(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')));
const ctl = async (corpo) => (await fetch(CTL + '/cmd', { method: 'POST', body: JSON.stringify(corpo) })).json();
const tokens = {};
const token = async (quem) => (tokens[quem] ??= (await ctl({ op: 'token', usuarioId: ids.usuarios[quem + 'Id'] })).token);
const sql = async (db, q, params) => { const r = await ctl({ op: 'sql', db, sql: q, params }); if (r.erro) throw new Error(r.erro); return r.linhas; };
async function api(quem, metodo, caminho, corpo) {
  const t0 = performance.now();
  const r = await fetch(API + caminho, { method: metodo, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + (await token(quem)) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch {}
  return { status: r.status, corpo: j, texto: txt.slice(0, 500), ms: Math.round(performance.now() - t0) };
}
async function upload(quem, arquivo, filial = A) {
  const f = new FormData(); f.append('filial_id', String(filial));
  f.append('xml', new Blob([fs.readFileSync(path.join(SAIDA, 'xml', arquivo))], { type: 'text/xml' }), arquivo);
  const t0 = performance.now();
  const r = await fetch(API + '/fiscal/entrada/importacoes', { method: 'POST', headers: { authorization: 'Bearer ' + (await token(quem)) }, body: f });
  const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch {}
  return { status: r.status, corpo: j, texto: txt.slice(0, 500), ms: Math.round(performance.now() - t0) };
}
const tempos = {};
const marca = (caso, passo, ms) => { (tempos[caso] ??= {})[passo] = ms; };
const q = (o) => new URLSearchParams(o).toString();
const lista = async (g) => { const r = await api('admin', 'GET', `/fiscal/entrada/documentos?${q({ filial_id: A, grupo: g, limite: 100, pagina: 1 })}`); return r.corpo; };
const num = (x) => Number(x);
const quase = (a, b, tol = 0.0001) => Math.abs(num(a) - num(b)) <= tol;

async function prontidaoERegra() {
  const p0 = await api('admin', 'GET', `/fiscal/entrada/prontidao-conferencia?filial_id=${A}`);
  const cks = p0.corpo?.checagens ?? [];
  const custo = cks.find((c) => /CUSTO/i.test(c.codigo) && !c.ok);
  info('checagens com falha:', cks.filter((c) => !c.ok).map((c) => `${c.codigo}/${c.nivel}`));
  reg('T10 prontidao ANTES: a filial A nao tem regra de custo publicada (bloqueio)', p0.status === 200 && p0.corpo.pronta === false && !!custo, `pronta=${p0.corpo?.pronta} custo=${custo?.codigo} nivel=${custo?.nivel} detalhe=${String(JSON.stringify(custo?.detalhe)).slice(0, 200)}`);
  const r = await api('admin', 'POST', '/fiscal/entrada/regras-custo/rascunho-sugerido', { filial_id: A, perfil_codigo: 'COMPRA_REVENDA', vigencia_inicio: '2026-01-01' });
  info('rascunho-sugerido', r.status, Object.keys(r.corpo ?? {}), r.texto.slice(0, 300));
  const v = r.corpo?.versao ?? r.corpo;
  reg('T10 rascunho sugerido criado (201) a partir do modelo publicado da filial B, SEM publicar', r.status === 201 && (v?.situacao ?? '') === 'RASCUNHO', `status=${r.status} situacao=${v?.situacao} fundamento=${String(v?.fundamento ?? '').slice(0, 90)}`);
  const p1 = await api('admin', 'GET', `/fiscal/entrada/prontidao-conferencia?filial_id=${A}`);
  reg('T10 com so o rascunho a prontidao continua bloqueada (nao se publica sozinho)', p1.corpo?.pronta === false, `pronta=${p1.corpo?.pronta}`);
  const pub = await api('admin', 'POST', `/fiscal/entrada/regras-custo/versoes/${v?.id}/publicar`, { versao: v?.versao });
  reg('T10 revisao e publicacao por quem tem a permissao do fiscal', pub.status === 200, `status=${pub.status} ${pub.status !== 200 ? pub.texto : ''}`);
  const leitorTenta = await api('leitor', 'POST', '/fiscal/entrada/regras-custo/rascunho-sugerido', { filial_id: A, perfil_codigo: 'COMPRA_REVENDA' });
  reg('NEG o leitor (sem publicar custo) nao cria rascunho de regra (403)', leitorTenta.status === 403, `status=${leitorTenta.status}`);
  const p2 = await api('admin', 'GET', `/fiscal/entrada/prontidao-conferencia?filial_id=${A}`);
  info('checagens com falha depois:', (p2.corpo?.checagens ?? []).filter((c) => !c.ok).map((c) => `${c.codigo}/${c.nivel}`));
  reg('T10 prontidao DEPOIS: pronta', p2.corpo?.pronta === true, `pronta=${p2.corpo?.pronta} bloqueios=${p2.corpo?.resumo?.bloqueios}`);
}

async function conf(entradaId) {
  const r = await api('admin', 'GET', `/fiscal/entrada/conferencias/${entradaId}`);
  return r.corpo?.conferencia;
}

// O fluxo de uma nota: upload ate o estoque recebido
async function fluxo(c, prepararItens) {
  const nota = ids.notas['api-' + c];
  console.log(`\n===== caso ${c} (${nota.itens} itens, valor ${nota.valor}) =====`);
  const t = {};
  const T = (p, ms) => { t[p] = ms; marca(c, p, ms); };
  const tCaso = performance.now();
  // 1. upload
  const up = await upload('admin', nota.arquivo);
  const doc = up.corpo?.documento;
  reg(`${c}.1 upload (201): autentica, a filial e a destinataria`, up.status === 201 && up.corpo?.importacao?.situacao === 'ACEITA' && doc?.autenticidade === 'VERIFICADA' && doc?.papel === 'DESTINATARIO', `status=${up.status} ${up.corpo?.importacao?.situacao} aut=${doc?.autenticidade} papel=${doc?.papel} sefaz=${doc?.situacao_sefaz} status_doc=${doc?.status} ${up.status !== 201 ? up.texto : ''}`);
  T('upload', up.ms);
  if (!doc) return null;
  // 2. caixa
  const pa = await lista('precisa_acao');
  reg(`${c}.2 aparece na caixa, aba Precisam de acao`, (pa.itens ?? []).some((d) => d.id === doc.id), `total da aba=${pa.total}`);
  // 3. manifestacao
  const antes = (await ctl({ op: 'anPedidos' })).recepcao;
  const ci = await api('admin', 'POST', `/fiscal/entrada/documentos/${doc.id}/manifestacao`, { tipo_evento: '210210' });
  reg(`${c}.3a ciencia da operacao (210210) registrada pelo AN simulado`, ci.status === 200 && ci.corpo?.manifestacao?.situacao === 'REGISTRADA', `status=${ci.status} ${ci.corpo?.manifestacao?.situacao} cStat=${ci.corpo?.manifestacao?.sefaz_codigo_status} ${ci.status !== 200 ? ci.texto : ''}`);
  T('ciencia', ci.ms);
  const co = await api('admin', 'POST', `/fiscal/entrada/documentos/${doc.id}/manifestacao`, { tipo_evento: '210200' });
  reg(`${c}.3b confirmacao da operacao (210200) registrada`, co.status === 200 && co.corpo?.manifestacao?.situacao === 'REGISTRADA', `status=${co.status} ${co.corpo?.manifestacao?.situacao} ${co.status !== 200 ? co.texto : ''}`);
  const depois = (await ctl({ op: 'anPedidos' })).recepcao;
  reg(`${c}.3c o AN simulado recebeu exatamente 2 pedidos de evento`, depois - antes === 2, `delta=${depois - antes}`);
  // 3d. distribuicao: o resumo do AN confirma a autorizacao do upload
  // A distribuicao (rodada do AN) exige a entrada habilitada (fiscal_distribuicao); com a filial em habilitada=false o caminho e o reconhecimento manual
  let d1 = (await api('admin', 'GET', `/fiscal/entrada/documentos/${doc.id}`)).corpo?.documento;
  reg(`${c}.3d upload fica NAO_VERIFICADA (so a distribuicao do AN marca AUTORIZADA)`, d1?.situacao_sefaz === 'NAO_VERIFICADA', `situacao_sefaz=${d1?.situacao_sefaz} manifestacao_vigente=${d1?.manifestacao_vigente} status=${d1?.status}`);
  // 4. conferencia
  const ab = await api('admin', 'POST', `/fiscal/entrada/documentos/${doc.id}/conferencia`);
  reg(`${c}.4 abre a conferencia (201)`, ab.status === 201 || ab.status === 200, `status=${ab.status} ${ab.status >= 300 ? ab.texto : ''}`);
  T('abrirConferencia', ab.ms);
  const eid = ab.corpo?.entrada?.id;
  let cf = await conf(eid);
  {
    const dd = (await api('admin', 'GET', `/fiscal/entrada/documentos/${doc.id}`)).corpo?.documento;
    const rec = await api('admin', 'POST', `/fiscal/entrada/documentos/${doc.id}/reconhecimento-nao-verificada`, { versao: dd.versao, justificativa: 'Reconhecimento de teste T12c: XML derivado, conferido no AN simulado.' });
    reg(`${c}.4c reconhecimento do risco da autorizacao nao verificada (permissao propria, justificativa), feito na conferencia`, rec.status === 200 || rec.status === 201, `status=${rec.status} ${rec.status >= 300 ? rec.texto.slice(0, 200) : ''}`);
  }
  cf = await conf(eid);
  const cab = await api('admin', 'PUT', `/fiscal/entrada/conferencias/${eid}`, { versao: cf.entrada.versao, perfil_codigo: 'COMPRA_REVENDA', estoque_id: ids.estoqueId, data_entrada: new Date().toISOString().slice(0, 10) });
  reg(`${c}.4b cabecalho salvo (perfil COMPRA_REVENDA, estoque EST1)`, cab.status === 200, `status=${cab.status} ${cab.status !== 200 ? cab.texto : ''}`);
  cf = await conf(eid);
  info('pendencias iniciais:', cf.pendencias.length, cf.pendencias.slice(0, 3));
  // 5. conferencia dos itens (varia por caso)
  const tItens = performance.now();
  await prepararItens({ eid, doc, nota, conf, T });
  T('itensTotal', Math.round(performance.now() - tItens));
  cf = await conf(eid);
  reg(`${c}.5 sem pendencias; pode confirmar`, cf.pode_confirmar === true && cf.pendencias.length === 0, `pode=${cf.pode_confirmar} pendencias=${cf.pendencias.length} ${cf.pendencias.slice(0, 3).join(' | ')} avisos=${cf.avisos.length}`);
  const somaVProd = cf.itens.filter((i) => i.movimenta).reduce((s, i) => s + num(i.valor_produto), 0);
  reg(`${c}.5b custo total do servidor = soma dos produtos (regra: so vProd soma)`, quase(cf.valor_custo_total, somaVProd, 0.011), `valor_custo_total=${cf.valor_custo_total} soma vProd=${somaVProd.toFixed(2)} itens=${cf.itens.length}`);
  // 6. confirmar
  const cfm = await api('admin', 'POST', `/fiscal/entrada/conferencias/${eid}/confirmar`, { versao: cf.entrada.versao });
  reg(`${c}.6 confirmacao (200)`, cfm.status === 200 || cfm.status === 201, `status=${cfm.status} ${cfm.status >= 300 ? cfm.texto : JSON.stringify(Object.keys(cfm.corpo ?? {}))}`);
  T('confirmar', cfm.ms);
  // 7. integracao: RECEBIDO
  let integ = null;
  for (let i = 0; i < 40; i++) {
    integ = (await api('admin', 'GET', `/fiscal/entrada/integracao/${eid}`)).corpo;
    if (integ?.estoque?.situacao === 'RECEBIDO' || integ?.eixos?.estoque?.situacao === 'RECEBIDO' || /RECEBIDO/.test(JSON.stringify(integ ?? {}).slice(0, 2000))) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  info('integracao', JSON.stringify(integ).slice(0, 700));
  reg(`${c}.7 acompanhamento da integracao: RECEBIDO`, /RECEBIDO/.test(JSON.stringify(integ ?? {})), '');
  T('ateRecebido', Math.round(performance.now() - tCaso));
  // 8. aba Concluidas
  const cl = await lista('concluidas');
  reg(`${c}.8 aparece na aba Concluidas`, (cl.itens ?? []).some((d) => d.id === doc.id), `total da aba=${cl.total}`);
  // 9. Core: recebimento, itens, custo
  const rec = await sql('core', 'SELECT id, valor_total, confirmado_em FROM estoque_recebimento WHERE origem_id = ?', [eid]);
  reg(`${c}.9 o Core tem exatamente 1 recebimento desta entrada`, rec.length === 1, `n=${rec.length} valor_total=${rec[0]?.valor_total}`);
  const itens = await sql('core', 'SELECT numero_item, item_id, quantidade, custo_unitario, custo_total, lote, data_validade FROM estoque_recebimento_item WHERE recebimento_id = ? ORDER BY numero_item', [rec[0]?.id]);
  return { eid, doc, nota, cf, itens, rec: rec[0] };
}

// --- as quatro variantes -------------------------------------------------------------------------------------------
const vinc = async (eid, numero, itemId, fator, extra = {}) => {
  const cf = await conf(eid);
  return api('admin', 'PUT', `/fiscal/entrada/conferencias/${eid}/itens/${numero}`, { versao: cf.entrada.versao, movimenta: true, item_id: itemId, fator_conversao: fator, ...extra });
};

async function casoA() {
  const r = await fluxo('a', async ({ eid }) => {
    const r1 = await vinc(eid, 1, ids.itens.sal, '1');
    const r2 = await vinc(eid, 2, ids.itens.milho, '50');
    reg('a.5a vinculo do item 1 (UN->UN, fator 1) e do item 2 (SC0050->KG, fator 50)', r1.status === 200 && r2.status === 200, `${r1.status} ${r1.status !== 200 ? r1.texto : ''} | ${r2.status} ${r2.status !== 200 ? r2.texto : ''}`);
  });
  if (!r) return;
  const [i1, i2] = r.itens;
  reg('a.9b item 1: 10 UN a R$ 18,00 -> 10 em estoque, custo unitario 18,00, total 180,00', i1 && quase(i1.quantidade, 10) && quase(i1.custo_unitario, 18) && quase(i1.custo_total, 180, 0.01), JSON.stringify(i1));
  reg('a.9c item 2: 5 sacos de 50 kg a R$ 72,00 -> 250 KG, custo unitario 1,44, total 360,00', i2 && quase(i2.quantidade, 250) && quase(i2.custo_unitario, 1.44) && quase(i2.custo_total, 360, 0.01), JSON.stringify(i2));
  const saldo = await sql('core', 'SELECT item_id, quantidade FROM item_estoque WHERE estoque_id = ? AND item_id IN (?, ?) ORDER BY item_id', [ids.estoqueId, ids.itens.sal, ids.itens.milho]).catch((e) => ({ erro: String(e) }));
  info('saldos (item_estoque)', saldo);
  return r;
}

async function casoB() {
  const r = await fluxo('b', async ({ eid }) => {
    const cf0 = await conf(eid);
    info('item 1 antes:', { un: cf0.itens[0].unidade_comercial, vinculo: cf0.itens[0].origem_vinculo, item: cf0.itens[0].item_id }, 'item 2 antes:', { un: cf0.itens[1].unidade_comercial, vinculo: cf0.itens[1].origem_vinculo, item: cf0.itens[1].item_id, fator: cf0.itens[1].fator_conversao });
    info('vinculos nao persistem entre notas pela PUT da conferencia (item2 vinculo antes:', cf0.itens[1].item_id, ')');
    await vinc(eid, 2, ids.itens.milho, '50');
    const r1 = await vinc(eid, 1, ids.itens.sal, '12');
    reg('b.5b vinculo do item 1 (CX->UN, fator de conversao 12)', r1.status === 200, `${r1.status} ${r1.status !== 200 ? r1.texto : ''}`);
  });
  if (!r) return;
  const i1 = r.itens[0];
  reg('b.9b item 1: 10 CX x 12 = 120 UN, custo unitario 18/12 = 1,50, total 180,00', i1 && quase(i1.quantidade, 120) && quase(i1.custo_unitario, 1.5) && quase(i1.custo_total, 180, 0.01), JSON.stringify(i1));
  return r;
}

async function casoC() {
  const r = await fluxo('c', async ({ eid }) => {
    await vinc(eid, 2, ids.itens.milho, '50');
    const r1 = await vinc(eid, 1, ids.itens.salLote, '1');
    reg('c.5a item 1 trocado para o produto que controla lote', r1.status === 200, `${r1.status} ${r1.status !== 200 ? r1.texto : ''}`);
    let cf = await conf(eid);
    info('lotes do item 1 antes:', cf.itens[0].lotes, 'pendencias:', cf.itens[0].pendencias);
    const base = { versao: cf.entrada.versao, selecao: { numeros_item: [1] }, acao: { tipo: 'ACEITAR_LOTES_XML' } };
    const pv = await api('admin', 'PATCH', `/fiscal/entrada/conferencias/${eid}/itens/lote`, { ...base, modo: 'PREVISUALIZAR' });
    info('previa lotes', pv.status, JSON.stringify(pv.corpo).slice(0, 400));
    if (pv.status === 200 && pv.corpo?.token_previa) {
      const ap = await api('admin', 'PATCH', `/fiscal/entrada/conferencias/${eid}/itens/lote`, { ...base, modo: 'VALIDAR_E_APLICAR', operacao_id: 'T12C-LOTES-' + Date.now(), token_previa: pv.corpo.token_previa });
      reg('c.5b lote do XML (rastro) aceito pela previa + aplicacao', ap.status === 200, `${ap.status} ${ap.status !== 200 ? ap.texto : ''}`);
    }
    cf = await conf(eid);
    reg('c.5c item 1 com o lote do XML (LT2611A, 10 un)', cf.itens[0].lotes.length === 1 && cf.itens[0].lotes[0].numero === 'LT2611A', JSON.stringify(cf.itens[0].lotes));
  });
  if (!r) return;
  const i1 = r.itens[0];
  reg('c.9b o Core gravou o lote LT2611A com a validade do XML', i1 && i1.lote === 'LT2611A' && String(i1.data_validade).startsWith('2027-06-30') && quase(i1.quantidade, 10), JSON.stringify(i1));
  return r;
}

async function casoD() {
  const r = await fluxo('d', async ({ eid, T }) => {
    let cf = await conf(eid);
    const t0 = performance.now();
    const sg = await api('admin', 'POST', `/fiscal/entrada/conferencias/${eid}/sugestoes`, { limite: 50 });
    T('sugestoes', sg.ms);
    const escolhidos = []; const sem = [];
    for (const it of sg.corpo?.itens ?? []) {
      const s1 = (it.sugestoes ?? [])[0];
      const unid = it.unidade_comercial === 'UN' ? 'UN' : 'KG';
      if (s1 && s1.unidade_estoque_sigla === unid) escolhidos.push({ numero_item: it.numero_item, item_id: s1.item_id, fator_conversao: unid === 'UN' ? '1' : '50' });
      else sem.push(it.numero_item);
    }
    reg('d.5a sugestoes (texto): uma por item sem vinculo (28; os itens 1 e 2 reaproveitam os vinculos criados ao confirmar a nota a), na unidade certa', escolhidos.length === 28, `escolhidos=${escolhidos.length} sem=${sem.join(',')} situacoes=${[...new Set((sg.corpo?.itens ?? []).map((x) => x.situacao))].join(',')}`);
    cf = await conf(eid);
    const base = { versao: cf.entrada.versao, selecao: { numeros_item: escolhidos.map((e) => e.numero_item) }, acao: { tipo: 'APLICAR_VINCULOS', vinculos: escolhidos } };
    const pv = await api('admin', 'PATCH', `/fiscal/entrada/conferencias/${eid}/itens/lote`, { ...base, modo: 'PREVISUALIZAR' });
    T('previaLote', pv.ms);
    reg('d.5b previa do lote de 30 vinculos: pode aplicar, nada gravado', pv.status === 200 && pv.corpo?.pode_aplicar === true && pv.corpo.total_ok === 28, `status=${pv.status} ok=${pv.corpo?.total_ok} erro=${pv.corpo?.total_com_erro} ${pv.status !== 200 ? pv.texto : ''}`);
    const ap = await api('admin', 'PATCH', `/fiscal/entrada/conferencias/${eid}/itens/lote`, { ...base, modo: 'VALIDAR_E_APLICAR', operacao_id: 'T12C-D-' + Date.now(), token_previa: pv.corpo?.token_previa });
    T('aplicarLote', ap.ms);
    reg('d.5c lote aplicado (30 vinculos)', ap.status === 200, `status=${ap.status} ${ap.status !== 200 ? ap.texto : ''}`);
  });
  if (!r) return;
  const soma = r.itens.reduce((x, i) => x + num(i.custo_total), 0);
  reg('d.9b o Core recebeu 30 itens e o custo total soma 5580,00', r.itens.length === 30 && quase(soma, 5580, 0.05), `itens=${r.itens.length} soma=${soma.toFixed(2)}`);
  const un = r.itens.find((i) => i.numero_item === 4); const kg = r.itens.find((i) => i.numero_item === 3);
  info('amostra item 3 e 4', kg, un);
  return r;
}

async function negativos() {
  console.log('\n===== negativos / idempotencia =====');
  const a = ids.notas['api-a'];
  // reimportar a mesma nota
  const re = await upload('admin', a.arquivo);
  reg('NEG reimportar a mesma nota: 200 REPETIDA, sem novo documento', re.status === 200 && re.corpo?.importacao?.situacao === 'REPETIDA', `status=${re.status} ${re.corpo?.importacao?.situacao}`);
  const docs = await sql('fiscal', "SELECT count(*)::int AS n FROM fiscal_documento_recebido WHERE chave_acesso = ?", [a.chave]);
  reg('NEG so existe 1 documento para a chave', docs[0].n === 1, `n=${docs[0].n}`);
  const docA = (await sql('fiscal', 'SELECT id FROM fiscal_documento_recebido WHERE chave_acesso = ?', [a.chave]))[0].id;
  const ent = (await sql('fiscal', 'SELECT id, versao, situacao FROM fiscal_entrada WHERE documento_recebido_id = ? ORDER BY id DESC LIMIT 1', [docA]))[0];
  const nRec0 = (await sql('core', 'SELECT count(*)::int AS n FROM estoque_recebimento WHERE origem_id = ?', [ent.id]))[0].n;
  const c2 = await api('admin', 'POST', `/fiscal/entrada/conferencias/${ent.id}/confirmar`, { versao: ent.versao });
  const nRec1 = (await sql('core', 'SELECT count(*)::int AS n FROM estoque_recebimento WHERE origem_id = ?', [ent.id]))[0].n;
  reg('NEG confirmar de novo uma entrada ja confirmada nao duplica o recebimento no Core', nRec0 === 1 && nRec1 === 1, `status=${c2.status} ${c2.status >= 300 ? c2.texto.slice(0, 160) : ''} recebimentos antes=${nRec0} depois=${nRec1}`);
  const c3 = await api('admin', 'POST', `/fiscal/entrada/conferencias/${ent.id}/confirmar`, { versao: 1 });
  info('confirmar com versao velha:', c3.status, c3.texto.slice(0, 160));
  const alt = await api('admin', 'PUT', `/fiscal/entrada/conferencias/${ent.id}`, { versao: ent.versao, perfil_codigo: 'COMPRA_REVENDA', estoque_id: ids.estoqueId, data_entrada: '2026-11-16' });
  reg('NEG a entrada confirmada nao muda (PUT do cabecalho recusado, 409)', alt.status === 409, `status=${alt.status} ${alt.texto.slice(0, 120)}`);
  // permissoes e tenant
  const lc = await api('leitor', 'POST', `/fiscal/entrada/conferencias/${ent.id}/confirmar`, { versao: ent.versao });
  reg('NEG o leitor nao confirma (403)', lc.status === 403, `status=${lc.status}`);
  const lm = await api('leitor', 'POST', `/fiscal/entrada/documentos/${docA}/manifestacao`, { tipo_evento: '210210' });
  reg('NEG o leitor nao manifesta (403)', lm.status === 403, `status=${lm.status}`);
  const lu = await upload('leitor', ids.notas['api-a'].arquivo);
  reg('NEG o leitor nao importa XML (403)', lu.status === 403, `status=${lu.status}`);
  const tb = await api('lojaB', 'GET', `/fiscal/entrada/documentos/${docA}`);
  const tb2 = await api('lojaB', 'GET', `/fiscal/entrada/conferencias/${ent.id}`);
  const tb3 = await api('lojaB', 'POST', `/fiscal/entrada/conferencias/${ent.id}/confirmar`, { versao: ent.versao });
  const tb4 = await upload('lojaB', ids.notas['ui-a'].arquivo, A);
  reg('NEG usuario so da filial B nao ve nem altera a filial A (documento, conferencia, confirmar e upload: 404/403)', [tb.status, tb2.status, tb3.status].every((s) => s === 404) && [403, 404].includes(tb4.status), `doc=${tb.status} conf=${tb2.status} confirmar=${tb3.status} upload=${tb4.status}`);
  const tb5 = await upload('lojaB', ids.notas['ui-a'].arquivo, ids.filialB);
  reg('NEG o XML da filial A enviado para a filial B e recusado (a filial B nao e a destinataria)', tb5.status === 422 && /destinat|Configure a entrada/i.test(tb5.texto), `status=${tb5.status} ${tb5.corpo?.importacao?.motivo ?? tb5.texto.slice(0, 160)}`);
  // XML adulterado: um digito do valor
  const xml = fs.readFileSync(path.join(SAIDA, 'xml', ids.notas['ui-a'].arquivo), 'utf8');
  const adulterado = xml.replace('<vNF>540.00</vNF>', '<vNF>541.00</vNF>');
  fs.writeFileSync(path.join(SAIDA, 'xml', 'adulterado.xml'), adulterado);
  const ad = await upload('admin', 'adulterado.xml');
  reg('NEG XML adulterado depois de assinado e recusado (422), sem criar documento', ad.status === 422 && /assinatura/i.test(ad.texto), `status=${ad.status} ${ad.corpo?.importacao?.motivo ?? ''}`);
  // ambiente e destinatario: mensagens (P3)
  const x1 = xml.replace('<tpAmb>2</tpAmb>', '<tpAmb>1</tpAmb>');
  info('ambiente 1 na nota e 2 na filial exigiria reassinar; a mensagem e coberta pelo teste de dominio');
}

const saida = {};
(async () => {
  if (!process.env.SKIP_T10) await prontidaoERegra();
  const fns = { a: casoA, b: casoB, c: casoC, d: casoD };
  for (const c of casos) saida[c] = await fns[c]().catch((e) => { reg(`caso ${c} (excecao)`, false, String(e && e.stack || e)); return null; });
  if (casos.includes('a')) await negativos();
  fs.writeFileSync(path.join(SAIDA, 'fluxo-api.json'), JSON.stringify({ log, tempos }, null, 1));
  console.log('\nTEMPOS (ms)', JSON.stringify(tempos));
  const f = log.filter((l) => !l.ok).length;
  console.log(`\n${log.length - f} passou, ${f} falhou`);
  process.exit(0);
})();
