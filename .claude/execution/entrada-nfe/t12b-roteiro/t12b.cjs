// T12b: XMLs reais em banco isolado. Uso (em apps/restaurant/server):
//   DB_NAME_TESTE=restaurante_teste_entrada_t12b npx tsx <este arquivo> <pasta-icp> <pasta-xml-raiz>
const fs = require('node:fs'); const path = require('node:path');
const SRC = 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src';
if (process.env.DB_NAME_TESTE !== 'restaurante_teste_entrada_t12b') throw new Error('DB_NAME_TESTE errado');
require(SRC + '/testes/ambiente'); require(SRC + '/testes/cofre-fiscal');
const { prepararBanco } = require(SRC + '/testes/banco');
const { AnSimulado } = require(SRC + '/testes/an-simulado');
const fx = require(SRC + '/testes/fixtures');
const { prepararAmbienteEntrada } = require(SRC + '/testes/ambiente-entrada');
const pacotes = require(SRC + '/modulos/fiscal/aplicacao/pacote-oficial.servico');
const { conferirXml } = require(SRC + '/modulos/fiscal/aplicacao/distribuicao/processamento-dfe.servico');
const { importarXml } = require(SRC + '/modulos/fiscal/aplicacao/entrada/importacao-xml.servico');
const { configInicial, configurarEntrada } = require(SRC + '/modulos/fiscal/aplicacao/distribuicao/distribuicao.servico');
const rep = require(SRC + '/modulos/fiscal/persistencia/distribuicao.repositorio');
const cert = require(SRC + '/modulos/fiscal/infra/xml/certificado-assinante');
const { X509Certificate } = require('node:crypto');
const [ICP, RAIZ] = process.argv.slice(2);
const red = (s) => String(s ?? '').replace(/\d{44}/g, (m) => m.slice(0, 6) + '…[chave]');
const achar = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? achar(path.join(d, e.name)) : e.name.endsWith('.xml') ? [path.join(d, e.name)] : []));

async function main() {
  const an = new AnSimulado();
  await prepararBanco(); await an.iniciar();
  const ctx = await fx.criarContexto();
  await prepararAmbienteEntrada(ctx, an, { config: { habilitada: false } });
  const todos = achar(RAIZ);
  const nfe = todos.filter((f) => /nfe_venda/.test(f));
  const nfces = todos.filter((f) => /nfce/.test(f));
  console.log('XMLs', todos.length, 'nfe', nfe.length, 'nfce', nfces.length);
  const xmlNfe = fs.readFileSync(nfe[0], 'utf8');

  // --- item 2 antes da cadeia ICP
  const filial = { cnpj: '11222333000181' };
  const resumo = (c) => ({ resultado: c.autenticidade.resultado, motivos: (c.autenticidade.motivos || []).map(red), avisos: c.autenticidade.avisos });
  console.log('ANTES_ICP amb2', JSON.stringify(resumo(await conferirXml(xmlNfe, { ...filial, ambiente: 2, chaveEsperada: null, resumo: null }))));

  // --- item 1: cadeia ICP
  const arquivos = fs.readdirSync(ICP).filter((n) => /\.crt$/i.test(n));
  const bons = []; const ruins = [];
  for (const nome of arquivos) {
    const conteudo = fs.readFileSync(path.join(ICP, nome));
    try { pacotes.certificadosDoArquivo(conteudo); bons.push({ nome, conteudo }); } catch (e) { ruins.push(nome + ': ' + e.message); }
  }
  console.log('ICP arquivos', arquivos.length, 'validos', bons.length, 'recusados', ruins.length, ruins.slice(0, 5));
  let pac;
  try { pac = await pacotes.importar({ tipo: 'CADEIA_CERTIFICADORA', versao: 'ICP-Brasil T12b', fonte: 'ACcompactado.zip (SHA-512 conferido pelo usuario)', usuarioId: ctx.usuarioId, arquivos: bons }); console.log('IMPORTADO pacote', pac.id, 'situacao', pac.situacao ?? pac.status); }
  catch (e) { console.log('IMPORTACAO_FALHOU', e.status, e.message); }
  const nCerts = bons.flatMap((b) => pacotes.certificadosDoArquivo(b.conteudo)).length; console.log('certificados X.509 na cadeia', nCerts);

  // --- item 2: assinatura e cadeia
  const lido = require(SRC + '/modulos/fiscal/infra/xml/leitor-nfe-recebida').lerNfeProcessada(xmlNfe);
  const ass = cert.conferirAssinaturaNfe(xmlNfe);
  const c = cert.certificadoDaAssinatura(lido.assinatura.certificado);
  const x = new X509Certificate(c);
  console.log('NFE modelo', lido.modelo, 'tpAmb', lido.ambiente, 'emissao', lido.emitido_em, 'protocolo cStat', lido.protocolo && lido.protocolo.cStat);
  console.log('assinatura_valida', ass.valida, ass.motivo);
  console.log('cert valido de', x.validFrom, 'ate', x.validTo, '| emissor CN:', (/CN=([^\n]+)/.exec(x.issuer) || [])[1], '| tamanho do emissor O:', (/O=([^\n]+)/.exec(x.issuer) || [])[1]);
  const { carregarCadeia } = pacotes; const cad = (await carregarCadeia()).certificados;
  const na = new Date(lido.emitido_em);
  console.log('cadeia_icp', JSON.stringify(cert.conferirCadeiaIcp(c, cad, na)));
  const emissorNaPasta = cad.some((p) => { try { return new X509Certificate(p).subject === x.issuer; } catch { return false; } });
  console.log('AC emissora (subject == issuer do emitente) presente na cadeia importada:', emissorNaPasta);
  for (const amb of [2, 1]) console.log('DEPOIS_ICP conferirXml filial CNPJ !== dest, amb', amb, JSON.stringify(resumo(await conferirXml(xmlNfe, { ...filial, ambiente: amb, chaveEsperada: null, resumo: null }))));
  // mesmo cenario, mas simulando a filial como destinataria apenas na conferencia em memoria (sem gravar nada): usa o documento do proprio destinatario PJ? nao existe (CPF)
  // --- item 3
  const amostra = [...nfe];
  const mes = (m) => nfces.filter((f) => f.includes(m));
  const m10 = mes('2026-10'), m11 = mes('2026-11');
  amostra.push(...m10.slice(0, 3), ...m11.slice(0, 2), m10[m10.length - 1], m11[m11.length - 1]);
  console.log('amostra', amostra.length, 'NFC-e out', m10.length, 'nov', m11.length);
  for (const amb of [2, 1]) {
    const atual = await rep.buscarConfig(ctx.filialId);
    await configurarEntrada(ctx.usuarioId, ctx.filialId, { ...configInicial(), habilitada: false, ambiente: amb, tempo_resposta_segundos: 5, versao: atual.versao });
    console.log('--- filial em ambiente', amb);
    for (const f of amostra) {
      const buf = fs.readFileSync(f);
      const r = await importarXml(ctx.usuarioId, [ctx.filialId], { filialId: ctx.filialId, nomeArquivo: 'x.xml', conteudo: buf });
      const k = r.importacao.chave_acesso;
      console.log(/nfce/.test(f) ? 'NFC-e' : 'NF-e ', k ? k.slice(0, 6) + '…' : '-', 'mod', k ? k.slice(20, 22) : '?', r.importacao.situacao, '|', red(r.importacao.motivo), '| doc', r.documento ? 'sim' : 'nao');
    }
  }
  const { apagarBanco } = require('C:/rerd/foodsystem/foodsystem/packages/banco/src/index.ts');
  process.exit(0);
}
main().catch((e) => { console.error('FALHA', e); process.exit(2); });
