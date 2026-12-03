// Validacao final da entrada fiscal: API REAL em banco ISOLADO (restaurante_teste_entrada_fv + _fiscal) + AN simulado.
// Nao toca no dev nem na producao; nada vai a SEFAZ. Uso (em apps/restaurant/server):
//   DB_NAME_TESTE=restaurante_teste_entrada_fv SAIDA=<pasta> npx tsx <este arquivo>
// SAIDA recebe xml/*.xml (derivados de teste), ids.json e pronto.txt. Controle (so teste): POST http://127.0.0.1:PORTA_CTL/cmd
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const SRC = 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src';
const PORTA = Number(process.env.PORTA || 3812);
const PORTA_CTL = Number(process.env.PORTA_CTL || 3813);
const SAIDA = process.env.SAIDA;
if (process.env.DB_NAME_TESTE !== 'restaurante_teste_entrada_fv') throw new Error('DB_NAME_TESTE deve ser restaurante_teste_entrada_fv');
if (!SAIDA) throw new Error('Defina SAIDA');
process.env.FISCAL_REPROCESSO_MANUAL_MAX = '2';
process.env.FISCAL_REPROCESSO_MANUAL_ESPERA_MS = '20000';

require(SRC + '/testes/ambiente');
require(SRC + '/testes/cofre-fiscal');
const { prepararBanco } = require(SRC + '/testes/banco');
const { AnSimulado } = require(SRC + '/testes/an-simulado');
const fx = require(SRC + '/testes/fixtures');
const { DESCRICOES_TODAS_PERMISSOES } = require(SRC + '/modulos/usuario/permissoes.catalogo');
const { prepararAmbienteEntrada } = require(SRC + '/testes/ambiente-entrada');
const { emitirCertificadoTeste, gerarAcTeste } = require(SRC + '/testes/certificado-teste');
const { nfeRecebidaTeste, resumoNfeTeste, CNPJ_FORNECEDOR_TESTE } = require(SRC + '/testes/nfe-recebida-teste');
const { itemNfe } = require(SRC + '/testes/nfe-entrada');
const { lerNfeProcessada } = require(SRC + '/modulos/fiscal/infra/xml/leitor-nfe-recebida');
const perfis = require(SRC + '/modulos/fiscal/aplicacao/perfil-operacao.servico');
const { criarRegra, criarVersao, editarRascunho, publicarVersao } = require(SRC + '/modulos/fiscal/aplicacao/entrada/regra-custo.servico');
const { COMPONENTES_ITEM } = require(SRC + '/modulos/fiscal/dominio/entrada/componentes-xml');
const { abrirEstoque } = require(SRC + '/modulos/estoque/estoque.servico');
const { assinarToken } = require(SRC + '/modulos/autenticacao/autenticacao.servico');
const conexao = require(SRC + '/banco/conexao').default;
const conexaoFiscal = require(SRC + '/banco/conexao-fiscal').default;
const SENHA = 'Senha-FV-123';
const CNPJ_DEST = '11222333000181';
const COMPONENTES_REGRA = () => COMPONENTES_ITEM.map((componente) => ({ componente, efeito_custo: componente === 'prod.vProd' ? 'SOMA' : 'IGNORA', registra_credito: false }));
const LARGURAS = [390, 768, 1366, 1920];
const TAMANHOS = [5, 30, 100];

async function main() {
  fs.mkdirSync(path.join(SAIDA, 'xml'), { recursive: true });
  const an = new AnSimulado();
  await prepararBanco();
  await an.iniciar();
  const ctx = await fx.criarContexto();
  const A = ctx.filialId;
  const core = async (sql, v = []) => (await conexao.query(sql, v))[0];
  const ac = gerarAcTeste();
  const fornecedor = emitirCertificadoTeste(ac, { cnpj: CNPJ_FORNECEDOR_TESTE });
  await prepararAmbienteEntrada(ctx, an, { cadeia: [ac.certificadoPem], config: { habilitada: false } });

  const filialB = await fx.criarOutraFilial(ctx);
  await fx.vincularFilial(ctx.usuarioId, filialB);
  const { criarEstabelecimento } = require(SRC + '/testes/fixtures-fiscal');
  const cert = require(SRC + '/modulos/fiscal/aplicacao/certificado-fiscal.servico');
  const { PFX_OPENSSL3, SENHA_PFX_OPENSSL3 } = require(SRC + '/testes/certificado-teste');
  await criarEstabelecimento(ctx.usuarioId, filialB, { razao: 'Filial B Ltda', nome_fantasia: 'Filial B', logradouro: 'Rua B', numero: '200', complemento: null, bairro: 'Centro', cep: '74000000', telefone: null });
  await cert.enviar(ctx.usuarioId, { filialId: filialB, apelido: 'A1 B', senha: SENHA_PFX_OPENSSL3, arquivo: PFX_OPENSSL3, padrao: true });

  const deposito = (await core('INSERT INTO deposito (filial_id, codigo, nome) VALUES (?, ?, ?)', [A, 'DEP1', 'Depósito principal'])).insertId;
  const estoqueId = (await core('INSERT INTO estoque (deposito_id, codigo, nome) VALUES (?, ?, ?)', [deposito, 'EST1', 'Estoque de mercadorias'])).insertId;
  const unidade = async (sigla, descricao) => (await core('INSERT INTO unidade_medida (sigla, descricao) VALUES (?, ?)', [sigla, descricao])).insertId;
  const uUN = await unidade('UN', 'Unidade FV');
  const uKG = await unidade('KG', 'Quilograma FV');
  const novoItem = async (descricao, un) => (await core('INSERT INTO item (descricao, unidade_estoque_id) VALUES (?, ?)', [descricao, un])).insertId;
  const ids = { filialA: A, filialB, estoqueId, uUN, uKG, itens: {}, notas: {}, usuarios: {}, cnpjDest: CNPJ_DEST, larguras: LARGURAS, tamanhos: TAMANHOS };

  // 100 produtos do Core (cada 5o em KG, comprado em saco de 50 kg) + 1 que controla lote
  for (let i = 1; i <= 100; i++) {
    const kg = i % 5 === 0;
    const it = await novoItem(`Mercadoria FV ${String(i).padStart(3, '0')}`, kg ? uKG : uUN);
    await abrirEstoque({ estoqueId, itemId: it, unidadeMedidaId: kg ? uKG : uUN, usuarioId: ctx.usuarioId });
    ids.itens['p' + i] = it;
  }
  ids.itens.lote = await novoItem('Mercadoria FV LOTE', uUN);
  await abrirEstoque({ estoqueId, itemId: ids.itens.lote, unidadeMedidaId: uUN, usuarioId: ctx.usuarioId, controlaLote: true });

  await perfis.criar(ctx.usuarioId, { codigo: 'COMPRA_REVENDA', nome: 'Compra para revenda', descricao_natureza: 'Compra para comercializacao', direcao: 'ENTRADA', finalidade: 'NORMAL', tipo_operacao: 'COMPRA', efeito_estoque: 'ENTRADA', efeito_financeiro: 'PAGAR', vigencia_inicio: '2026-01-01', modelos: ['NFE'] });
  {
    const fil = [A, filialB];
    const regra = await criarRegra(ctx.usuarioId, fil, filialB, { perfil_codigo: 'COMPRA_REVENDA', nome: 'Compra para revenda (modelo da filial B)' });
    let v = await criarVersao(ctx.usuarioId, fil, regra.id, { vigencia_inicio: '2026-01-01', fundamento: 'Modelo de teste FV (custo = valor do produto)' });
    v = await editarRascunho(ctx.usuarioId, fil, v.id, { versao: v.versao, vigencia_inicio: '2026-01-01', fundamento: v.fundamento, componentes: COMPONENTES_REGRA() });
    await publicarVersao(ctx.usuarioId, fil, v.id, v.versao);
  }

  const todas = Object.keys(DESCRICOES_TODAS_PERMISSOES);
  const P = require(SRC + '/modulos/fiscal/fiscal.permissoes').PERMISSOES_FISCAL;
  const admin = await fx.criarUsuarioComSenha(SENHA, { permissoes: todas, filiais: [A, filialB] });
  const leitor = await fx.criarUsuarioComSenha(SENHA, { permissoes: [P.visualizar, P.visualizarEntrada], filiais: [A] });
  const conferente = await fx.criarUsuarioComSenha(SENHA, { permissoes: [P.visualizar, P.visualizarEntrada, P.conferirEntrada], filiais: [A] });
  ids.usuarios = { admin: admin.login, adminId: admin.id, leitor: leitor.login, leitorId: leitor.id, conferente: conferente.login, conferenteId: conferente.id, senha: SENHA };

  let seq = 0;
  // Nota derivada da estrutura do fixture de NF-e recebida (assinada pela AC de TESTE): n itens, cProd com sufixo `suf`.
  const gerar = (rotulo, n, { suf = '', lote = false, caixa = false } = {}) => {
    const numero = 910000 + ++seq;
    const itens = [];
    for (let i = 1; i <= n; i++) {
      const sc = i % 5 === 0;
      const qtd = sc ? 2 : 1 + (i % 7);
      const vUn = sc ? 72 : 5 + (i % 9);
      const bruto = (qtd * vUn).toFixed(2);
      const un = caixa && i === 1 ? 'CX' : sc ? 'SC' : 'UN';
      itens.push(itemNfe(i, { codigo_produto: `FV${String(i).padStart(3, '0')}${suf}`, descricao: `Mercadoria FV ${String(i).padStart(3, '0')}`, unidade: un, quantidade: qtd.toFixed(6), valor_unitario: vUn.toFixed(2), valor_bruto: bruto }, { componentes: { VALOR_PRODUTO: bruto, FRETE: '0.00', SEGURO: '0.00', OUTROS: '0.00', DESCONTO: '0.00' } }));
    }
    const r = nfeRecebidaTeste({ assinante: fornecedor, destinatario: CNPJ_DEST, ambiente: 2, numero, itens, emitidoEm: '2026-10-30T10:00:00-03:00', ...(lote ? { rastro: { 1: [{ nLote: 'LT2611A', qLote: String(itens[0].quantidade), dFab: '2026-10-05', dVal: '2027-06-30' }] } } : {}) });
    const arq = `${rotulo}.xml`;
    fs.writeFileSync(path.join(SAIDA, 'xml', arq), r.xml);
    const lido = lerNfeProcessada(r.xml);
    const resumo = resumoNfeTeste({ chave: r.chave, emitente: CNPJ_FORNECEDOR_TESTE, digest: r.digest, valor: lido.valor_total, protocolo: r.protocolo, autorizadoEm: '2026-10-30T10:00:05-03:00' });
    an.nfes.set(r.chave, { situacao: 'AUTORIZADA', chave: r.chave, emitente: CNPJ_FORNECEDOR_TESTE, destinatario: CNPJ_DEST, procNFe: r.xml, resumo });
    const total = itens.reduce((s, i) => s + Number(i.valor_bruto), 0).toFixed(2);
    ids.notas[rotulo] = { arquivo: arq, numero, chave: r.chave, itens: n, valor: total };
  };
  // matriz principal: tamanho x largura (cProd distinto por largura, para cada fluxo precisar dos proprios vinculos)
  for (const w of LARGURAS) for (const n of TAMANHOS) gerar(`ui-${n}-${w}`, n, { suf: `w${w}` });
  gerar('lote-5', 5, { suf: 'L', lote: true });
  gerar('caixa-5', 5, { suf: 'X', caixa: true });
  gerar('api-5', 5, { suf: 'A' });
  gerar('api-30', 30, { suf: 'A' });
  gerar('api-100', 100, { suf: 'A' });
  for (const k of ['rec-1', 'rec-2', 'rec-3', 'rec-4', 'rec-5', 'rec-6']) gerar(k, 5, { suf: k });
  gerar('conc-1', 5, { suf: 'C1' });
  gerar('conc-2', 5, { suf: 'C2' });
  fs.writeFileSync(path.join(SAIDA, 'ids.json'), JSON.stringify(ids, null, 1));

  const aplicacao = require(SRC + '/aplicacao').default;
  const servidor = aplicacao.listen(PORTA);
  await new Promise((r) => servidor.once('listening', r));

  const ctl = http.createServer((req, res) => {
    const partes = [];
    req.on('data', (c) => partes.push(c));
    req.on('end', async () => {
      let saida = { erro: 'op desconhecida' };
      try {
        const b = JSON.parse(Buffer.concat(partes).toString() || '{}');
        if (b.op === 'token') saida = { token: assinarToken(b.usuarioId) };
        else if (b.op === 'sql') {
          if (!/^\s*select\b/i.test(b.sql) || /;\s*\S/.test(b.sql)) throw new Error('so SELECT');
          const [linhas] = await (b.db === 'fiscal' ? conexaoFiscal : conexao).query(b.sql, b.params || []);
          saida = { linhas };
        } else if (b.op === 'itemSituacao') { // injeta/remove a falha de entrega (item inativo no Core)
          if (!['ativo', 'inativo'].includes(b.situacao)) throw new Error('situacao');
          await conexao.query('UPDATE item SET situacao = ? WHERE id = ?', [b.situacao, Number(b.itemId)]); saida = { ok: true };
        } else if (b.op === 'letraMorta') { // leva a entrega da entrada (agregado) a letra morta, como o teste de integracao faz
          await conexaoFiscal.query("UPDATE fiscal_outbox SET tentativas = 10, letra_morta_em = statement_timestamp(), ultimo_erro_codigo = 'ERRO_TECNICO' WHERE agregado_id = ? AND letra_morta_em IS NULL AND publicado_em IS NULL", [Number(b.entradaId)]); saida = { ok: true };
        } else if (b.op === 'anPedidos') saida = { recepcao: an.daServico('RECEPCAO_EVENTO').length, distribuicao: an.daServico('DISTRIBUICAO_DFE').length };
        else if (b.op === 'sair') { saida = { ok: true }; setTimeout(() => process.emit('SIGTERM'), 100); }
      } catch (e) { saida = { erro: String((e && e.message) || e) }; }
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
