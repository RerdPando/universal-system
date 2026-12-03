// T12c: deriva NF-e de TESTE a partir da estrutura de uma NF-e real (lida somente; nada do original e copiado para o
// repositorio). Troca destinatario (CNPJ da filial de teste), numero/chave/data, ambiente, replica itens, recalcula
// totais, reassina com o certificado da AC de TESTE e monta o protocolo de teste. NAO sao notas autenticas.
const fs = require('node:fs');
const SRC = 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src';
const { montarChave } = require(SRC + '/modulos/fiscal/dominio/dfe/chave-acesso');
const { assinar } = require(SRC + '/modulos/fiscal/infra/xml/assinador');
const NS = 'http://www.portalfiscal.inf.br/nfe';
const r2 = (n) => (Math.round((n + Number.EPSILON) * 100) / 100).toFixed(2);

function lerOriginal(caminho) {
  const x = fs.readFileSync(caminho, 'utf8');
  const inf = x.match(/<infNFe[\s\S]*<\/infNFe>/)[0];
  const dets = [...inf.matchAll(/<det nItem="\d+">[\s\S]*?<\/det>/g)].map((m) => m[0]);
  const cnpjEmit = inf.match(/<emit><CNPJ>(\d{14})<\/CNPJ>/)[1];
  return { inf, dets, cnpjEmit };
}

const brasilia = (d) => new Date(d.getTime() - 3 * 3600_000).toISOString().replace(/\.\d{3}Z$/, '-03:00');

function ajustarDet(det, n, { cProd, xProd, qCom, gtin, rastro }) {
  const vUn = Number(det.match(/<vUnCom>([\d.]+)<\/vUnCom>/)[1]);
  const q = qCom ?? Number(det.match(/<qCom>([\d.]+)<\/qCom>/)[1]);
  const vProd = Number((q * vUn).toFixed(2));
  let d = det.replace(/<det nItem="\d+">/, `<det nItem="${n}">`);
  if (cProd) d = d.replace(/<cProd>[^<]*<\/cProd>/, `<cProd>${cProd}</cProd>`);
  if (xProd) d = d.replace(/<xProd>[^<]*<\/xProd>/, `<xProd>${xProd}</xProd>`);
  if (gtin) d = d.replace(/<cEAN>[^<]*<\/cEAN>/, `<cEAN>${gtin}</cEAN>`).replace(/<cEANTrib>[^<]*<\/cEANTrib>/, `<cEANTrib>${gtin}</cEANTrib>`);
  d = d.replace(/<qCom>[^<]*<\/qCom>/, `<qCom>${q.toFixed(4)}</qCom>`).replace(/<qTrib>[^<]*<\/qTrib>/, `<qTrib>${q.toFixed(4)}</qTrib>`);
  d = d.replace(/<vProd>[^<]*<\/vProd>/, `<vProd>${r2(vProd)}</vProd>`);
  // IBS/CBS reais (aliquotas do XML) sobre a nova base
  const pUF = Number(d.match(/<pIBSUF>([\d.]+)<\/pIBSUF>/)[1]);
  const pCBS = Number(d.match(/<pCBS>([\d.]+)<\/pCBS>/)[1]);
  const vUF = Number(r2((vProd * pUF) / 100));
  const vCBS = Number(r2((vProd * pCBS) / 100));
  d = d.replace(/<IBSCBS>[\s\S]*<\/IBSCBS>/, (b) =>
    b
      .replace(/<vBC>[^<]*<\/vBC>/, `<vBC>${r2(vProd)}</vBC>`)
      .replace(/<vIBSUF>[^<]*<\/vIBSUF>/, `<vIBSUF>${r2(vUF)}</vIBSUF>`)
      .replace(/<vIBS>[^<]*<\/vIBS>/, `<vIBS>${r2(vUF)}</vIBS>`)
      .replace(/<vCBS>[^<]*<\/vCBS>/, `<vCBS>${r2(vCBS)}</vCBS>`),
  );
  if (rastro) d = d.replace('</prod>', `<rastro><nLote>${rastro.nLote}</nLote><qLote>${Number(rastro.qLote ?? q).toFixed(3)}</qLote><dFab>${rastro.dFab}</dFab><dVal>${rastro.dVal}</dVal></rastro></prod>`);
  return { xml: d, vProd, vUF, vCBS };
}

/**
 * opcoes: { numero, emitidoEm (Date), destinatario (CNPJ), ambiente (1|2), assinante {chavePrivadaPem, certificadoPem},
 *   variante: 'a'|'b'|'c'|'d', itens (variante d) }
 */
function derivar(original, o) {
  const { inf, dets, cnpjEmit } = original;
  const dh = brasilia(o.emitidoEm);
  const aamm = dh.slice(2, 4) + dh.slice(5, 7);
  const cNF = String(10000000 + ((o.numero * 7919) % 89999999)).slice(0, 8);
  const { chave, digito } = montarChave({ cUF: '17', aamm, cnpj: cnpjEmit, modelo: '55', serie: 21, numero: o.numero, tipoEmissao: 1, codigoNumerico: cNF });

  let itens = [];
  if (o.variante === 'd') {
    const total = o.itens || 30;
    for (let i = 1; i <= total; i++) {
      const t = dets[(i - 1) % dets.length];
      const cProdOrig = t.match(/<cProd>([^<]*)<\/cProd>/)[1];
      const xOrig = t.match(/<xProd>([^<]*)<\/xProd>/)[1];
      itens.push(ajustarDet(t, i, i <= dets.length ? {} : { cProd: `${cProdOrig}-${o.sufixo || ""}${i}`, xProd: `${xOrig} V${String(i).padStart(2, '0')}`, qCom: 1 + (i % 7), gtin: 'SEM GTIN' }));
    }
  } else {
    itens = dets.map((t, i) => ajustarDet(t, i + 1, o.variante === 'c' && i === 0 ? { rastro: { nLote: 'LT2611A', qLote: 10, dFab: '2026-10-05', dVal: '2027-06-30' } } : {}));
    if (o.variante === 'b') {
      // item 1 em CAIXA (CX) no lugar de UN; o fator de conversao da conferencia leva a unidade do estoque
      itens[0].xml = itens[0].xml.replace(/<uCom>[^<]*<\/uCom>/, '<uCom>CX</uCom>').replace(/<uTrib>[^<]*<\/uTrib>/, '<uTrib>CX</uTrib>');
    }
  }
  const vProdTotal = itens.reduce((s, i) => s + i.vProd, 0);
  const vUF = itens.reduce((s, i) => s + i.vUF, 0);
  const vCBS = itens.reduce((s, i) => s + i.vCBS, 0);

  let corpo = inf.replace(/<det nItem="\d+">[\s\S]*<\/det>/, () => itens.map((i) => i.xml).join(''));
  const iTotal = corpo.indexOf('<total>');
  const cabeca = corpo
    .slice(0, iTotal)
    .replace(/<infNFe Id="NFe\d{44}"/, `<infNFe Id="NFe${chave}"`)
    .replace(/<cNF>\d+<\/cNF>/, `<cNF>${cNF}</cNF>`)
    .replace(/<nNF>\d+<\/nNF>/, `<nNF>${o.numero}</nNF>`)
    .replace(/<cDV>\d<\/cDV>/, `<cDV>${digito}</cDV>`)
    .replace(/<dhEmi>[^<]*<\/dhEmi>/, `<dhEmi>${dh}</dhEmi>`)
    .replace(/<dhSaiEnt>[^<]*<\/dhSaiEnt>/, `<dhSaiEnt>${dh}</dhSaiEnt>`)
    .replace(/<tpAmb>\d<\/tpAmb>/, `<tpAmb>${o.ambiente}</tpAmb>`)
    // destinatario: o documento do dado pessoal sai, entra o CNPJ da filial de teste e um nome generico, sem endereco
    .replace(/<dest>[\s\S]*?<\/dest>/, `<dest><CNPJ>${o.destinatario}</CNPJ><xNome>RESTAURANTE DESTINATARIO DE TESTE LTDA</xNome><indIEDest>9</indIEDest></dest>`);
  const cauda = corpo
    .slice(iTotal)
    .replace(/(<ICMSTot>[\s\S]*?)<vProd>[^<]*<\/vProd>/, `$1<vProd>${r2(vProdTotal)}</vProd>`)
    .replace(/<vNF>[^<]*<\/vNF>/, `<vNF>${r2(vProdTotal)}</vNF>`)
    .replace(/<vBCIBSCBS>[^<]*<\/vBCIBSCBS>/, `<vBCIBSCBS>${r2(vProdTotal)}</vBCIBSCBS>`)
    .replace(/(<gIBSUF><vDif>[^<]*<\/vDif><vDevTrib>[^<]*<\/vDevTrib>)<vIBSUF>[^<]*<\/vIBSUF>/, `$1<vIBSUF>${r2(vUF)}</vIBSUF>`)
    .replace(/(<\/gIBSMun>)<vIBS>[^<]*<\/vIBS>/, `$1<vIBS>${r2(vUF)}</vIBS>`)
    .replace(/<vCBS>[^<]*<\/vCBS>(<vCredPres>)/, `<vCBS>${r2(vCBS)}</vCBS>$1`)
    .replace(/<vPag>[^<]*<\/vPag>/, `<vPag>${r2(vProdTotal)}</vPag>`);
  corpo = cabeca + cauda;
  // O texto livre do original (referencia a outra nota, tributos aproximados) sai: nao e do teste
  corpo = corpo
    .replace(/<infAdic>[\s\S]*<\/infAdic>/, '<infAdic><infCpl>NOTA DERIVADA PARA TESTE (T12c): estrutura de NF-e real adaptada; nao e autentica.</infCpl></infAdic>')
    .replace(/<NFref>[\s\S]*?<\/NFref>/, '');

  const assinada = assinar(`<NFe xmlns="${NS}">${corpo}</NFe>`, 'infNFe', 'NFe', o.assinante);
  const nProt = `152${String(o.numero).padStart(12, '0')}`;
  const dhRecbto = brasilia(new Date(o.emitidoEm.getTime() + 5000));
  const xml =
    `<?xml version="1.0" encoding="UTF-8"?><nfeProc xmlns="${NS}" versao="4.00">` +
    assinada.xml.replace(/^<\?xml[^>]*\?>/, '') +
    `<protNFe versao="4.00"><infProt><tpAmb>${o.ambiente}</tpAmb><verAplic>DERIVADA-T12C</verAplic><chNFe>${chave}</chNFe><dhRecbto>${dhRecbto}</dhRecbto><nProt>${nProt}</nProt><digVal>${assinada.digest}</digVal><cStat>100</cStat><xMotivo>Autorizado o uso da NF-e</xMotivo></infProt></protNFe></nfeProc>`;
  return { xml, chave, digest: assinada.digest, protocolo: nProt, emitente: cnpjEmit, valor: r2(vProdTotal), itens: itens.length, autorizadoEm: dhRecbto };
}
module.exports = { lerOriginal, derivar };
