// Cliente da API real do ambiente isolado (porta 3812) e do controle de teste (3813). Nada aponta para o dev nem para producao.
import fs from 'node:fs';
import path from 'node:path';
export const SAIDA = process.env.SAIDA;
export const API = process.env.API || 'http://127.0.0.1:3812';
export const CTL = process.env.CTL || 'http://127.0.0.1:3813';
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(API) || !/^http:\/\/(127\.0\.0\.1|localhost):/.test(CTL)) throw new Error('so local');
export const ids = JSON.parse(fs.readFileSync(path.join(SAIDA, 'ids.json'), 'utf8'));
export const A = ids.filialA;
export const red = (s) => String(s ?? '').replace(/\d{44}/g, (m) => m.slice(0, 6) + '...[chave]');
export const ctl = async (corpo) => (await fetch(CTL + '/cmd', { method: 'POST', body: JSON.stringify(corpo) })).json();
const tokens = {};
export const token = async (quem) => (tokens[quem] ??= (await ctl({ op: 'token', usuarioId: ids.usuarios[quem + 'Id'] })).token);
export const sql = async (db, q, params) => { const r = await ctl({ op: 'sql', db, sql: q, params }); if (r.erro) throw new Error(r.erro); return r.linhas; };
export async function api(quem, metodo, caminho, corpo) {
  const t0 = performance.now();
  let r; for (let k = 0; ; k++) { try { r = await fetch(API + caminho, { method: metodo, headers: { connection: 'close', 'content-type': 'application/json', authorization: 'Bearer ' + (await token(quem)) }, body: corpo === undefined ? undefined : JSON.stringify(corpo) }); break; } catch (e) { if (metodo !== 'GET' || k >= 3) throw new Error('fetch ' + metodo + ' ' + caminho + ': ' + (e.cause?.code || e.message)); await new Promise((z) => setTimeout(z, 500)); } }
  const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch {}
  return { status: r.status, corpo: j, texto: txt.slice(0, 600), ms: Math.round(performance.now() - t0) };
}
export async function upload(quem, rotulo, filial = A) {
  const arquivo = ids.notas[rotulo].arquivo;
  const f = new FormData(); f.append('filial_id', String(filial));
  f.append('xml', new Blob([fs.readFileSync(path.join(SAIDA, 'xml', arquivo))], { type: 'text/xml' }), arquivo);
  const r = await fetch(API + '/fiscal/entrada/importacoes', { method: 'POST', headers: { authorization: 'Bearer ' + (await token(quem)) }, body: f });
  const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch {}
  return { status: r.status, corpo: j, texto: txt.slice(0, 600) };
}
export const conf = async (eid) => (await api('admin', 'GET', `/fiscal/entrada/conferencias/${eid}`)).corpo?.conferencia;
export const espera = (ms) => new Promise((r) => setTimeout(r, ms));
export const quase = (a, b, tol = 0.0001) => Math.abs(Number(a) - Number(b)) <= tol;
export const log = [];
export const reg = (cenario, ok, nota = '') => { log.push({ cenario, ok, nota: red(nota) }); console.log(`${ok ? 'PASSOU' : 'FALHOU'} | ${cenario} | ${red(nota)}`); };
export const salvar = (nome) => fs.writeFileSync(path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\//, '')), nome), JSON.stringify(log, null, 1));

/** Prepara a nota ate o ponto de conferir: upload, ciencia/confirmacao da operacao, abre a conferencia, reconhece o risco, cabecalho. */
export async function prepararAteItens(rotulo, { quem = 'admin' } = {}) {
  const up = await upload(quem, rotulo);
  const doc = up.corpo?.documento;
  if (!doc) throw new Error('upload falhou ' + up.status + ' ' + up.texto);
  await api(quem, 'POST', `/fiscal/entrada/documentos/${doc.id}/manifestacao`, { tipo_evento: '210210' });
  await api(quem, 'POST', `/fiscal/entrada/documentos/${doc.id}/manifestacao`, { tipo_evento: '210200' });
  const ab = await api(quem, 'POST', `/fiscal/entrada/documentos/${doc.id}/conferencia`);
  const eid = ab.corpo?.entrada?.id;
  const dd = (await api(quem, 'GET', `/fiscal/entrada/documentos/${doc.id}`)).corpo?.documento;
  await api(quem, 'POST', `/fiscal/entrada/documentos/${doc.id}/reconhecimento-nao-verificada`, { versao: dd.versao, justificativa: 'Reconhecimento de teste FV: XML de teste, AN simulado.' });
  const cf = await conf(eid);
  await api(quem, 'PUT', `/fiscal/entrada/conferencias/${eid}`, { versao: cf.entrada.versao, perfil_codigo: 'COMPRA_REVENDA', estoque_id: ids.estoqueId, data_entrada: new Date().toISOString().slice(0, 10) });
  return { doc, eid };
}

/** Vincula todos os itens pelo produto de mesmo numero (FV001 -> p1...); SC (cada 5o) em KG com fator 50. Em lote, pela API. */
export async function vincularTodos(eid, n, { operacao = 'FV' } = {}) {
  const cf = await conf(eid);
  const vinculos = [];
  for (let i = 1; i <= n; i++) vinculos.push({ numero_item: i, item_id: ids.itens['p' + i], fator_conversao: i % 5 === 0 ? '50' : '1' });
  const base = { versao: cf.entrada.versao, selecao: { numeros_item: vinculos.map((v) => v.numero_item) }, acao: { tipo: 'APLICAR_VINCULOS', vinculos } };
  const pv = await api('admin', 'PATCH', `/fiscal/entrada/conferencias/${eid}/itens/lote`, { ...base, modo: 'PREVISUALIZAR' });
  const ap = await api('admin', 'PATCH', `/fiscal/entrada/conferencias/${eid}/itens/lote`, { ...base, modo: 'VALIDAR_E_APLICAR', operacao_id: `${operacao}-${eid}-${Date.now()}`, token_previa: pv.corpo?.token_previa });
  return { pv, ap };
}

/** Espera a integracao da entrada chegar a RECEBIDO (ou ate esgotar o tempo). */
export async function esperarRecebido(eid, tentativas = 40) {
  let integ = null;
  for (let i = 0; i < tentativas; i++) {
    integ = (await api('admin', 'GET', `/fiscal/entrada/integracao/${eid}`)).corpo;
    if (/RECEBIDO/.test(JSON.stringify(integ ?? {}).slice(0, 2000))) return integ;
    await espera(1000);
  }
  return integ;
}
