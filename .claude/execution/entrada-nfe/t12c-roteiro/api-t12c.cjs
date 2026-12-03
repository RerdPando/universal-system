// Ambiente do roteiro T12c (entrada fiscal com a estrutura de uma NF-e real adaptada): API REAL em banco isolado + AN simulado.
// Nao toca no dev nem na producao; nada vai a SEFAZ. Uso (em apps/restaurant/server):
//   DB_NAME_TESTE=restaurante_teste_entrada_t12c NFE_ORIGINAL=<pasta com o -procNfe.xml> SAIDA=<pasta de saida> npx tsx <este arquivo>
// SAIDA recebe: xml/*.xml (derivados), ids.json (usuarios, itens, notas) e pronto.txt. Controle (so teste): POST http://127.0.0.1:PORTA_CTL/cmd
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const SRC = 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src';
const AQUI = __dirname;
const PORTA = Number(process.env.PORTA || 3512);
const PORTA_CTL = Number(process.env.PORTA_CTL || 3513);
const SAIDA = process.env.SAIDA;
if (!/_teste_entrada_t12c$/.test(process.env.DB_NAME_TESTE || '')) throw new Error('DB_NAME_TESTE deve terminar em _teste_entrada_t12c');
if (!SAIDA || !process.env.NFE_ORIGINAL) throw new Error('Defina SAIDA e NFE_ORIGINAL');

require(SRC + '/testes/ambiente');
require(SRC + '/testes/cofre-fiscal');
const { prepararBanco } = require(SRC + '/testes/banco');
const { AnSimulado } = require(SRC + '/testes/an-simulado');
const fx = require(SRC + '/testes/fixtures');
const { DESCRICOES_TODAS_PERMISSOES } = require(SRC + '/modulos/usuario/permissoes.catalogo');
const { prepararAmbienteEntrada } = require(SRC + '/testes/ambiente-entrada');
const { emitirCertificadoTeste, gerarAcTeste } = require(SRC + '/testes/certificado-teste');
const { resumoNfeTeste } = require(SRC + '/testes/nfe-recebida-teste');
const { lerNfeProcessada } = require(SRC + '/modulos/fiscal/infra/xml/leitor-nfe-recebida');
const perfis = require(SRC + '/modulos/fiscal/aplicacao/perfil-operacao.servico');
const { criarRegra, criarVersao, editarRascunho, publicarVersao } = require(SRC + '/modulos/fiscal/aplicacao/entrada/regra-custo.servico');
const { COMPONENTES_ITEM } = require(SRC + '/modulos/fiscal/dominio/entrada/componentes-xml');
const { abrirEstoque } = require(SRC + '/modulos/estoque/estoque.servico');
const { consultarDistribuicao } = require(SRC + '/modulos/fiscal/aplicacao/distribuicao/distribuicao.servico');
const repDistribuicao = require(SRC + '/modulos/fiscal/persistencia/distribuicao.repositorio');
const { assinarToken } = require(SRC + '/modulos/autenticacao/autenticacao.servico');
const { ambienteEmissao } = require(SRC + '/modulos/fiscal/aplicacao/emissao/ambiente-emissao');
const conexao = require(SRC + '/banco/conexao').default;
const conexaoFiscal = require(SRC + '/banco/conexao-fiscal').default;
const { lerOriginal, derivar } = require(AQUI + '/derivar.cjs');
const SENHA = 'Senha-T12c-123';
const CNPJ_DEST = '11222333000181';

const COMPONENTES_REGRA = (soma) => COMPONENTES_ITEM.map((componente) => ({ componente, efeito_custo: componente === 'prod.vProd' ? 'SOMA' : 'IGNORA', registra_credito: false }));

async function main() {
  fs.mkdirSync(path.join(SAIDA, 'xml'), { recursive: true });
  const an = new AnSimulado();
  await prepararBanco();
  await an.iniciar();
  const ctx = await fx.criarContexto();
  const A = ctx.filialId;
  const core = async (sql, v = []) => (await conexao.query(sql, v))[0];
  const ac = gerarAcTeste();
  const orig = fs.readdirSync(process.env.NFE_ORIGINAL).filter((n) => /procNfe\.xml$/i.test(n))[0];
  const original = lerOriginal(path.join(process.env.NFE_ORIGINAL, orig));
  const fornecedor = emitirCertificadoTeste(ac, { cnpj: original.cnpjEmit });
  await prepararAmbienteEntrada(ctx, an, { cadeia: [ac.certificadoPem], config: { habilitada: false } });

  // ---- filial B (para o modelo da regra de custo e o isolamento)
  const filialB = await fx.criarOutraFilial(ctx);
  await fx.vincularFilial(ctx.usuarioId, filialB);
  const { criarEstabelecimento } = require(SRC + '/testes/fixtures-fiscal');
  const cert = require(SRC + '/modulos/fiscal/aplicacao/certificado-fiscal.servico');
  const { PFX_OPENSSL3, SENHA_PFX_OPENSSL3 } = require(SRC + '/testes/certificado-teste');
  await criarEstabelecimento(ctx.usuarioId, filialB, { razao: 'Filial B Ltda', nome_fantasia: 'Filial B', logradouro: 'Rua B', numero: '200', complemento: null, bairro: 'Centro', cep: '74000000', telefone: null });
  await cert.enviar(ctx.usuarioId, { filialId: filialB, apelido: 'A1 B', senha: SENHA_PFX_OPENSSL3, arquivo: PFX_OPENSSL3, padrao: true });

  // ---- cadastro do Core: deposito, estoque, unidades, produtos
  const deposito = (await core('INSERT INTO deposito (filial_id, codigo, nome) VALUES (?, ?, ?)', [A, 'DEP1', 'Depósito principal'])).insertId;
  const estoqueId = (await core('INSERT INTO estoque (deposito_id, codigo, nome) VALUES (?, ?, ?)', [deposito, 'EST1', 'Estoque de mercadorias'])).insertId;
  const unidade = async (sigla, descricao) => (await core('INSERT INTO unidade_medida (sigla, descricao) VALUES (?, ?)', [sigla, descricao])).insertId;
  const uUN = await unidade('UN', 'Unidade T12c');
  const uKG = await unidade('KG', 'Quilograma T12c');
  const novoItem = async (descricao, un) => (await core('INSERT INTO item (descricao, unidade_estoque_id) VALUES (?, ?)', [descricao, un])).insertId;
  const ids = { filialA: A, filialB, estoqueId, uUN, uKG, itens: {}, notas: {}, usuarios: {}, cnpjDest: CNPJ_DEST, emitente6: original.cnpjEmit.slice(0, 6) };
  const nomeDe = (det) => det.match(/<xProd>([^<]*)<\/xProd>/)[1];
  ids.itens.sal = await novoItem(nomeDe(original.dets[0]), uUN);
  ids.itens.milho = await novoItem(nomeDe(original.dets[1]), uKG);
  ids.itens.salLote = await novoItem(nomeDe(original.dets[0]) + ' (COM LOTE)', uUN);
  for (const i of [ids.itens.sal, ids.itens.milho]) await abrirEstoque({ estoqueId, itemId: i, unidadeMedidaId: i === ids.itens.milho ? uKG : uUN, usuarioId: ctx.usuarioId });
  await abrirEstoque({ estoqueId, itemId: ids.itens.salLote, unidadeMedidaId: uUN, usuarioId: ctx.usuarioId, controlaLote: true });

  // ---- perfil de entrada (global) e regra de custo SO na filial B (modelo do rascunho sugerido da filial A)
  await perfis.criar(ctx.usuarioId, { codigo: 'COMPRA_REVENDA', nome: 'Compra para revenda', descricao_natureza: 'Compra para comercializacao', direcao: 'ENTRADA', finalidade: 'NORMAL', tipo_operacao: 'COMPRA', efeito_estoque: 'ENTRADA', efeito_financeiro: 'PAGAR', vigencia_inicio: '2026-01-01', modelos: ['NFE'] });
  {
    const fil = [A, filialB];
    const regra = await criarRegra(ctx.usuarioId, fil, filialB, { perfil_codigo: 'COMPRA_REVENDA', nome: 'Compra para revenda (modelo da filial B)' });
    let v = await criarVersao(ctx.usuarioId, fil, regra.id, { vigencia_inicio: '2026-01-01', fundamento: 'Modelo de teste T12c (custo = valor do produto)' });
    v = await editarRascunho(ctx.usuarioId, fil, v.id, { versao: v.versao, vigencia_inicio: '2026-01-01', fundamento: v.fundamento, componentes: COMPONENTES_REGRA() });
    await publicarVersao(ctx.usuarioId, fil, v.id, v.versao);
  }

  // ---- usuarios
  const todas = Object.keys(DESCRICOES_TODAS_PERMISSOES);
  const P = require(SRC + '/modulos/fiscal/fiscal.permissoes').PERMISSOES_FISCAL;
  const admin = await fx.criarUsuarioComSenha(SENHA, { permissoes: todas, filiais: [A, filialB] });
  const leitor = await fx.criarUsuarioComSenha(SENHA, { permissoes: [P.visualizar, P.visualizarEntrada], filiais: [A] });
  const lojaB = await fx.criarUsuarioComSenha(SENHA, { permissoes: todas, filiais: [filialB] });
  ids.usuarios = { admin: admin.login, adminId: admin.id, leitor: leitor.login, leitorId: leitor.id, lojaB: lojaB.login, lojaBId: lojaB.id, senha: SENHA };

  // ---- produtos de cadastro para a nota de ~30 itens (nomes iguais aos das linhas replicadas): UI e API usam as mesmas
  const gerar = (variante, numero, extra = {}) => {
    const r = derivar(original, { numero, emitidoEm: new Date(Date.now() - 2 * 3600_000), destinatario: CNPJ_DEST, ambiente: 2, assinante: fornecedor, variante, ...extra });
    const arq = `${extra.rotulo || variante}-${numero}.xml`;
    fs.writeFileSync(path.join(SAIDA, 'xml', arq), r.xml);
    const lido = lerNfeProcessada(r.xml);
    const resumo = resumoNfeTeste({ chave: r.chave, emitente: r.emitente, digest: r.digest, valor: lido.valor_total, protocolo: r.protocolo, autorizadoEm: r.autorizadoEm });
    an.nfes.set(r.chave, { situacao: 'AUTORIZADA', chave: r.chave, emitente: r.emitente, destinatario: CNPJ_DEST, procNFe: r.xml, resumo });
    ids.notas[`${extra.rotulo || variante}`] = { arquivo: arq, numero, chave: r.chave, itens: r.itens, valor: r.valor, resumo };
    return r;
  };
  const dReplicas = (suf) => {
    // os nomes das linhas replicadas viram produtos do cadastro (para exercitar "Buscar sugestoes")
    const nomes = [];
    for (let i = 3; i <= 30; i++) nomes.push({ i, nome: `${nomeDe(original.dets[(i - 1) % 2])} V${String(i).padStart(2, '0')}`, un: (i - 1) % 2 === 0 ? uUN : uKG });
    return nomes;
  };
  for (const n of dReplicas()) { const it = await novoItem(n.nome, n.un); await abrirEstoque({ estoqueId, itemId: it, unidadeMedidaId: n.un, usuarioId: ctx.usuarioId }); ids.itens['rep' + n.i] = it; }

  // ---- notas derivadas: API (a b c d) e tela (a d)
  gerar('a', 900101, { rotulo: 'api-a' });
  gerar('b', 900102, { rotulo: 'api-b' });
  gerar('c', 900103, { rotulo: 'api-c' });
  gerar('d', 900104, { rotulo: 'api-d', itens: 30 });
  gerar('a', 900201, { rotulo: 'ui-a' });
  gerar('d', 900204, { rotulo: 'ui-d', itens: 30, sufixo: 'U' });

  fs.writeFileSync(path.join(SAIDA, 'ids.json'), JSON.stringify(ids, null, 1));

  const aplicacao = require(SRC + '/aplicacao').default;
  const servidor = aplicacao.listen(PORTA);
  await new Promise((r) => servidor.once('listening', r));

  // ---- controle de teste (so consultas e a rodada da distribuicao simulada)
  const ctl = http.createServer((req, res) => {
    const partes = [];
    req.on('data', (c) => partes.push(c));
    req.on('end', async () => {
      let saida = { erro: 'op desconhecida' };
      try {
        const b = JSON.parse(Buffer.concat(partes).toString() || '{}');
        if (b.op === 'token') saida = { token: assinarToken(b.usuarioId) };
        else if (b.op === 'publicarResumo') { const n = an.nfes.get(b.chave); saida = { nsu: an.publicar(CNPJ_DEST, 2, 'resNFe_v1.01.xsd', n.resumo) }; }
        else if (b.op === 'rodada') {
          const d = await repDistribuicao.daFilial(A, 2);
          let r; let n = 0;
          do { r = await consultarDistribuicao(d.id); n++; } while (r.tipo === 'CONTINUAR' && n < 20);
          saida = { desfecho: r, paginas: n };
        } else if (b.op === 'sql') {
          if (!/^\s*select\b/i.test(b.sql) || /;\s*\S/.test(b.sql)) throw new Error('so SELECT');
          const [linhas] = await (b.db === 'fiscal' ? conexaoFiscal : conexao).query(b.sql, b.params || []);
          saida = { linhas };
        } else if (b.op === 'anPedidos') saida = { recepcao: an.daServico('RECEPCAO_EVENTO').length, distribuicao: an.daServico('DISTRIBUICAO_DFE').length };
        else if (b.op === 'sair') { saida = { ok: true }; setTimeout(() => process.emit('SIGTERM'), 100); }
      } catch (e) { saida = { erro: String(e && e.message || e), status: e && e.status }; }
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(saida, (k, v) => (typeof v === 'bigint' ? Number(v) : v)));
    });
  });
  await new Promise((r) => ctl.listen(PORTA_CTL, '127.0.0.1', r));
  const ciclo = setInterval(() => {}, 100000);
  fs.writeFileSync(path.join(SAIDA, 'pronto.txt'), String(process.pid));
  console.log('PRONTO porta', PORTA, 'ctl', PORTA_CTL, 'pid', process.pid);
  const sair = async () => { clearInterval(ciclo); ctl.close(); servidor.close(); await an.parar().catch(() => {}); process.exit(0); };
  process.on('SIGINT', sair);
  process.on('SIGTERM', sair);
}
main().catch((e) => { console.error('FALHA', e); process.exit(2); });
