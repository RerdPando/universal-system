// Ambiente do roteiro T12 (entrada fiscal): API REAL em banco isolado + AN simulado. Nao toca no dev nem na producao.
// Uso (em apps/restaurant/server): DB_NAME_TESTE=restaurante_teste_entrada_fe3 PORTA=3712 npx tsx <este arquivo>
const fs = require('node:fs');
const path = require('node:path');
const SRC = 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src';
const AQUI = __dirname;
const PORTA = Number(process.env.PORTA || 3712);
if (!/_teste_entrada_fe3$/.test(process.env.DB_NAME_TESTE || '')) throw new Error('DB_NAME_TESTE deve terminar em _teste_entrada_fe3');

require(SRC + '/testes/ambiente');
require(SRC + '/testes/cofre-fiscal');
const { prepararBanco } = require(SRC + '/testes/banco');
const { AnSimulado } = require(SRC + '/testes/an-simulado');
const amb = require(AQUI + '/ambiente-t12.ts');
const fx = require(SRC + '/testes/fixtures');
const { DESCRICOES_TODAS_PERMISSOES } = require(SRC + '/modulos/usuario/permissoes.catalogo');
const { confirmarAutorizacaoPeloAn } = require(SRC + '/testes/autorizacao-an');
const { criarVinculo } = require(SRC + '/modulos/fiscal/aplicacao/entrada/vinculo-fornecedor.servico');
const { iniciarConferencia } = require(SRC + '/modulos/fiscal/aplicacao/entrada/conferencia.servico');
const { importarXml } = require(SRC + '/modulos/fiscal/aplicacao/entrada/importacao-xml.servico');
const ent = require(SRC + '/testes/entrada-estoque');
const { nfeRecebidaTeste } = require(SRC + '/testes/nfe-recebida-teste');
const { itemNfe } = require(SRC + '/testes/nfe-entrada');
const { emitirCertificadoTeste } = require(SRC + '/testes/certificado-teste');
const { prepararAmbienteEntrada } = require(SRC + '/testes/ambiente-entrada');
const conexao = require(SRC + '/banco/conexao').default;
const conexaoFiscal = require(SRC + '/banco/conexao-fiscal').default;
const { publicarNoCore } = require(SRC + '/modulos/fiscal/integracoes/publicador-core');
const { atualizarEstadoDaCaixa } = require(SRC + '/modulos/fiscal/aplicacao/entrada/estoque-estado.servico');
const SENHA = 'Senha-T12-123';
const HORA = 3600_000;
const brasilia = (ms) => new Date(ms - 3 * HORA).toISOString().replace(/\.\d{3}Z$/, '-03:00');
const dez = { VALOR_PRODUTO: '10.00', FRETE: '0.00', SEGURO: '0.00', OUTROS: '0.00', DESCONTO: '0.00' };

async function main() {
  const an = new AnSimulado();
  await prepararBanco();
  await an.iniciar();
  const cen = await amb.montarCenario(an);
  const { ctx } = cen;
  const A = ctx.filialId;
  const sigla = cen.siglaUnidade;
  const ids = { filialA: A, estoqueId: cen.estoqueId, docs: {}, usuarios: {} };

  // ---- usuarios
  const todas = Object.keys(DESCRICOES_TODAS_PERMISSOES);
  const filialB = await fx.criarOutraFilial(ctx);
  ids.filialB = filialB;
  await fx.vincularFilial(ctx.usuarioId, filialB);
  const admin = await fx.criarUsuarioComSenha(SENHA, { permissoes: todas, filiais: [A, filialB] });
  const P = require(SRC + '/modulos/fiscal/fiscal.permissoes').PERMISSOES_FISCAL;
  const conf = await fx.criarUsuarioComSenha(SENHA, { permissoes: [P.visualizar, P.visualizarEntrada, P.conferirEntrada], filiais: [A] });
  const leitor = await fx.criarUsuarioComSenha(SENHA, { permissoes: [P.visualizar, P.visualizarEntrada], filiais: [A] });
  const lojaB = await fx.criarUsuarioComSenha(SENHA, { permissoes: todas, filiais: [filialB] });
  ids.usuarios = { admin: admin.login, conferente: conf.login, leitor: leitor.login, lojaB: lojaB.login, senha: SENHA, adminId: admin.id };

  // ---- filial B com estabelecimento fiscal proprio (mesma AC de teste)
  { const { criarEstabelecimento } = require(SRC + '/testes/fixtures-fiscal'); const cert = require(SRC + '/modulos/fiscal/aplicacao/certificado-fiscal.servico'); const { PFX_OPENSSL3, SENHA_PFX_OPENSSL3 } = require(SRC + '/testes/certificado-teste'); const { configInicial, configurarEntrada } = require(SRC + '/modulos/fiscal/aplicacao/distribuicao/distribuicao.servico');
    await criarEstabelecimento(ctx.usuarioId, filialB, { razao: 'Filial B Ltda', nome_fantasia: 'Filial B', logradouro: 'Rua B', numero: '200', complemento: null, bairro: 'Centro', cep: '74000000', telefone: null });
    await cert.enviar(ctx.usuarioId, { filialId: filialB, apelido: 'A1 B', senha: SENHA_PFX_OPENSSL3, arquivo: PFX_OPENSSL3, padrao: true });
    await configurarEntrada(ctx.usuarioId, filialB, { ...configInicial(), habilitada: false, tempo_resposta_segundos: 5, versao: null }); }

  // ---- vinculos conhecidos (antes de importar: a importacao vincula)
  const vinc = (codigo, itemId, unidade = sigla, fator = '1') =>
    criarVinculo(ctx.usuarioId, cen.filiais, A, { chave_tipo: 'CODIGO_FORNECEDOR', emitente_documento: amb.EMITENTE, codigo_produto: codigo, unidade_fornecedor: unidade, item_id: itemId, fator_conversao: fator, vigencia_inicio: new Date('2026-01-01T00:00:00Z'), origem: 'MANUAL' });
  const autorizar = async (doc) => { await confirmarAutorizacaoPeloAn(doc.id); return doc; };
  const um = async (spec, rastro) => autorizar(await cen.documento(spec, rastro));

  // Cenario 1: nota simples (todos os vinculos conhecidos)
  await vinc('S1-1', cen.itemUn); await vinc('S1-2', cen.itemOutro); await vinc('S1-3', cen.itemArroz);
  const d1 = await um([{ codigo: 'S1-1', descricao: 'Item simples 1' }, { codigo: 'S1-2', descricao: 'Item simples 2' }, { codigo: 'S1-3', descricao: 'Item simples 3' }]);
  ids.docs.simples = { id: d1.id, chave: d1.chave_acesso };

  // Cenario 2: nota longa (45 itens; 12 sem vinculo; 1 com lote; 1 com conversao CX->U fator 12)
  for (let i = 1; i <= 33; i++) {
    if (i === 3) await vinc('L-3', cen.itemLote);
    else if (i === 4) await vinc('L-4', cen.itemUn, 'CX', '12');
    else await vinc(`L-${i}`, i % 2 ? cen.itemOutro : cen.itemArroz);
  }
  const longa = [];
  for (let i = 1; i <= 45; i++) {
    const x = { codigo: `L-${i}`, descricao: `Mercadoria longa ${i}` };
    if (i === 4) x.unidade = 'CX';
    if (i === 34) { x.descricao = 'Arroz agulhinha 5kg'; }
    if (i === 35) { x.descricao = 'Arroz integral 1 kg'; }
    if (i === 36) { x.descricao = 'Oleo de soja 900ml'; }
    if (i === 37) { x.descricao = 'Farinha de trigo 1kg'; }
    if (i > 37) x.descricao = `Produto sem correspondente ${i}`;
    longa.push(x);
  }
  const d2 = await um(longa, { 3: [{ nLote: 'LOTE-A1', qLote: '2.000', dFab: '2026-10-01', dVal: '2027-04-01' }] });
  ids.docs.longa = { id: d2.id, chave: d2.chave_acesso };

  // Cenario 3: fornecedor nao cadastrado (outro emitente, sem vinculo algum), nomes ambiguos
  const CNPJ_NOVO = '33000167000101';
  const novoForn = emitirCertificadoTeste(amb.ac, { cnpj: CNPJ_NOVO });
  const itX = (n, cod, desc, gtin) => itemNfe(n, { codigo_produto: cod, descricao: desc, gtin: gtin ?? null, unidade: sigla, quantidade: '3.000000', valor_unitario: '5.00', valor_bruto: '15.00' }, { componentes: { ...dez, VALOR_PRODUTO: '15.00' } });
  const importar = async (nota, filialId, filiais) => {
    const r = await importarXml(ctx.usuarioId, filiais, { filialId, nomeArquivo: null, conteudo: Buffer.from(nota.xml) });
    if (r.importacao.situacao !== 'ACEITA') throw new Error('importacao recusada: ' + r.importacao.motivo);
    return autorizar(r.documento);
  };
  const d3 = await importar(nfeRecebidaTeste({ assinante: novoForn, destinatario: amb.CNPJ_DEST, emitente: CNPJ_NOVO, numero: ++amb.estado.numero, emitidoEm: brasilia(Date.now() - 2 * HORA), itens: [itX(1, 'N-1', 'Farinha de Trigo 1kg'), itX(2, 'N-2', 'Arroz Agulhinha Tipo 1 5kg'), itX(3, 'N-3', 'Produto totalmente desconhecido', '7891234567895')] }), A, cen.filiais);
  ids.docs.fornecedorNovo = { id: d3.id, chave: d3.chave_acesso };

  // Cenario 4: item sem posicao de saldo no estoque (arroz integral e farinha especial nao foram abertos)
  await vinc('Z-1', cen.itemArrozIntegral); await vinc('Z-2', cen.itemFarinhaEspecial);
  const d4 = await um([{ codigo: 'Z-1', descricao: 'Arroz integral sem saldo' }, { codigo: 'Z-2', descricao: 'Farinha especial sem saldo' }]);
  ids.docs.semSaldo = { id: d4.id, chave: d4.chave_acesso };

  // Notas para medir a grade da conferencia: 5, 30 e 100 itens (vinculos conhecidos; alguns com fator 12/0.5/1.25)
  ids.docs.grade = {};
  for (const qtd of [5, 30, 100]) {
    const spec = [];
    for (let i = 1; i <= qtd; i++) {
      const cod = `G${qtd}-${i}`;
      const alvo = i % 2 ? cen.itemOutro : cen.itemArroz;
      let un = sigla, fator = '1';
      const x = { codigo: cod, descricao: `Mercadoria da grade ${qtd} numero ${i} com nome um pouco longo para medir a quebra` };
      if (i % 5 === 0) { un = 'CX'; fator = '12'; x.unidade = 'CX'; }
      else if (i % 7 === 0) { fator = '0.5'; }
      else if (i % 11 === 0) { fator = '1.25'; }
      if (i % 13 !== 0) await vinc(cod, alvo, un, fator);
      spec.push(x);
    }
    const dg = await um(spec);
    ids.docs.grade[qtd] = { id: dg.id, chave: dg.chave_acesso };
  }

  // Enchimento da aba "Precisam de acao" (paginacao: 20 por pagina)
  ids.docs.enchimento = [];
  for (let i = 1; i <= 24; i++) ids.docs.enchimento.push((await um([{ codigo: `F-${i}`, descricao: `Mercadoria avulsa ${i}` }])).id);

  // Em andamento: 2 em conferencia (iniciada) + 2 confirmadas aguardando entrega
  ids.docs.emConferencia = [];
  for (let i = 0; i < 2; i++) { const d = await um(1); await iniciarConferencia(ctx.usuarioId, cen.filiais, d.id); ids.docs.emConferencia.push(d.id); }
  const empresaId = Number((await cen.coreLinhas('SELECT empresa_id FROM empresa_filial WHERE id = ?', [A]))[0].empresa_id);
  const base = await ent.prepararBaseEntrada(empresaId, A, ctx.usuarioId);
  const confirmada = async (opcoes, estadoCore) => {
    const d = await um(1);
    await conexaoFiscal.query("UPDATE fiscal_documento_recebido SET status = 'EM_CONFERENCIA' WHERE id = ?", [d.id]);
    await conexaoFiscal.query("UPDATE fiscal_documento_recebido SET status = 'CONFIRMADO' WHERE id = ?", [d.id]);
    const e = await ent.confirmarEntradaSintetica(base, d.id, opcoes);
    if (estadoCore === 'recebido') await ent.receberNoCore(base, e);
    if (estadoCore === 'incidente') { await ent.receberNoCore(base, e); await ent.incidenteNoCore(base, e); }
    return { docId: d.id, entradaId: e.entradaId };
  };
  ids.docs.aguardando = [await confirmada({}), await confirmada({ tentativas: 2 })];
  // Concluidas (recebidas no Core)
  ids.docs.concluidas = [await confirmada({ publicado: true }, 'recebido'), await confirmada({ publicado: true }, 'recebido'), await confirmada({ publicado: true }, 'recebido')];
  // Acompanhamento: letra morta, incidente, tratada, escalada, excecoes fiscais
  ids.docs.letraMorta = [await confirmada({ letraMorta: true }), await confirmada({ letraMorta: true })];
  ids.docs.incidente = await confirmada({ publicado: true }, 'incidente');
  ids.docs.tratada = await confirmada({ letraMorta: true, tratamento: 'TRATADA' });
  ids.docs.escalada = await confirmada({ letraMorta: true, tratamento: 'ESCALADA' });
  const exAberta = await confirmada({ publicado: true }, 'recebido');
  await ent.excecaoFiscal(base, exAberta.docId, exAberta.entradaId, false);
  const exRes = await confirmada({ publicado: true }, 'recebido');
  await ent.excecaoFiscal(base, exRes.docId, exRes.entradaId, true);
  ids.docs.excecoes = [exAberta, exRes];

  // Encerradas sem entrada (documentos sinteticos sem XML, como a distribuicao os deixaria)
  ids.docs.encerradas = [];
  { const repo = require(SRC + '/modulos/fiscal/persistencia/documento-recebido.repositorio'); const { emTransacaoFiscal } = require(SRC + '/modulos/fiscal/persistencia/transacao-fiscal');
    let k = 0;
    for (const st of ['RECUSADO', 'RECUSADO', 'CANCELADO_PELO_EMITENTE']) {
      const numero = 700 + (++k);
      const id = await emTransacaoFiscal(undefined, (c) => repo.inserir(c, { empresa_id: empresaId, filial_id: A, ambiente: 2, chave_acesso: '52261011222333000181' + '55001' + String(numero).padStart(9, '0') + '1' + String(k).padStart(9, '0'), modelo: '55', serie: 1, numero, emitente_documento: '11444777000242', status: st === 'RECUSADO' ? 'AGUARDANDO_MANIFESTACAO' : st, origem: 'DISTRIBUICAO', emitente_nome: 'Fornecedor sem XML ' + k, emitido_em: new Date('2026-10-01T12:00:00Z'), data_emissao: '2026-10-01' }));
      if (st === 'RECUSADO') await conexaoFiscal.query("UPDATE fiscal_documento_recebido SET status = 'RECUSADO' WHERE id = ?", [id]);
      ids.docs.encerradas.push({ id, st });
    } }

  // Em andamento sem entrada: descobertos pela distribuicao (o sistema segue sozinho)
  { const repo = require(SRC + '/modulos/fiscal/persistencia/documento-recebido.repositorio'); const { emTransacaoFiscal } = require(SRC + '/modulos/fiscal/persistencia/transacao-fiscal');
    ids.docs.descobertos = [];
    for (let k = 1; k <= 2; k++) { const numero = 800 + k;
      ids.docs.descobertos.push(await emTransacaoFiscal(undefined, (c) => repo.inserir(c, { empresa_id: empresaId, filial_id: A, ambiente: 2, chave_acesso: '52261011222333000181' + '55001' + String(numero).padStart(9, '0') + '1' + String(k).padStart(9, '0'), modelo: '55', serie: 1, numero, emitente_documento: '11444777000242', status: 'DESCOBERTO', origem: 'DISTRIBUICAO', emitente_nome: 'Fornecedor descoberto ' + k, emitido_em: new Date('2026-10-02T12:00:00Z'), data_emissao: '2026-10-02' }))); } }

  // Cenario 7: filial B (CNPJ proprio, estabelecimento proprio) com notas dela
  const cnpjB = '11444777000161';
  const itB = (n, cod) => itemNfe(n, { codigo_produto: cod, descricao: `Produto da filial B ${cod}`, unidade: sigla, quantidade: '1.000000', valor_unitario: '10.00', valor_bruto: '10.00' }, { componentes: dez });
  ids.docs.filialB = [];
  for (let i = 1; i <= 3; i++) {
    const d = await importar(nfeRecebidaTeste({ assinante: amb.fornecedor, destinatario: cnpjB, emitente: amb.EMITENTE, numero: ++amb.estado.numero, emitidoEm: brasilia(Date.now() - 2 * HORA), itens: [itB(1, `B-${i}`)] }), filialB, [filialB]);
    ids.docs.filialB.push(d.id);
  }

  // Arquivos XML para o upload pela tela (um valido novo, um repetido, um invalido)
  const pastaXml = path.join(AQUI, 'xml'); fs.mkdirSync(pastaXml, { recursive: true });
  const novo = nfeRecebidaTeste({ assinante: amb.fornecedor, destinatario: amb.CNPJ_DEST, emitente: amb.EMITENTE, numero: ++amb.estado.numero, emitidoEm: brasilia(Date.now() - 2 * HORA), itens: [itX(1, 'U-1', 'Item do upload pela tela')] });
  fs.writeFileSync(path.join(pastaXml, 'nova.xml'), novo.xml);
  const rep = nfeRecebidaTeste({ assinante: amb.fornecedor, destinatario: amb.CNPJ_DEST, emitente: amb.EMITENTE, numero: ++amb.estado.numero, emitidoEm: brasilia(Date.now() - 2 * HORA), itens: [itX(1, 'U-2', 'Repetida')] });
  fs.writeFileSync(path.join(pastaXml, 'repetida.xml'), rep.xml);
  await importar(rep, A, cen.filiais);
  fs.writeFileSync(path.join(pastaXml, 'invalida.xml'), '<nao-e-nfe>lixo</nao-e-nfe>');

  await atualizarEstadoDaCaixa(A);
  fs.writeFileSync(path.join(AQUI, 'ids.json'), JSON.stringify(ids, null, 1));

  const aplicacao = require(SRC + '/aplicacao').default;
  const servidor = aplicacao.listen(PORTA);
  await new Promise((r) => servidor.once('listening', r));
  const ciclo = setInterval(() => {}, 100000);
  fs.writeFileSync(path.join(AQUI, 'pronto.txt'), String(process.pid));
  console.log('PRONTO porta', PORTA, 'pid', process.pid);
  const sair = async () => { clearInterval(ciclo); servidor.close(); await an.parar().catch(() => {}); process.exit(0); };
  process.on('SIGINT', sair); process.on('SIGTERM', sair);
}
main().catch((e) => { console.error('FALHA', e); process.exit(2); });
