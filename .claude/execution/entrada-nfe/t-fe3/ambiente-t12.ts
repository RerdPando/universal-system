type ResultSetHeader = any; type RowDataPacket = any;
import conexao from 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src/banco/conexao';
import conexaoFiscal from 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src/banco/conexao-fiscal';
import { atualizarCabecalho, Conferencia, iniciarConferencia } from 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src/modulos/fiscal/aplicacao/entrada/conferencia.servico';
import { importarXml } from 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src/modulos/fiscal/aplicacao/entrada/importacao-xml.servico';
import { criarRegra, criarVersao, editarRascunho, publicarVersao } from 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src/modulos/fiscal/aplicacao/entrada/regra-custo.servico';
import * as perfis from 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src/modulos/fiscal/aplicacao/perfil-operacao.servico';
import { abrirEstoque } from 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src/modulos/estoque/estoque.servico';
import { COMPONENTES_ITEM } from 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src/modulos/fiscal/dominio/entrada/componentes-xml';
import type { ItemEntrada } from 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src/modulos/fiscal/dominio/dfe/nota-dfe';
import { DocumentoRecebido } from 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src/modulos/fiscal/persistencia/documento-recebido.repositorio';
import { prepararAmbienteEntrada } from 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src/testes/ambiente-entrada';
import { AnSimulado } from 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src/testes/an-simulado';
import { emitirCertificadoTeste, gerarAcTeste } from 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src/testes/certificado-teste';
import { Contexto, criarContexto } from 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src/testes/fixtures';
import { itemNfe } from 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src/testes/nfe-entrada';
import { nfeRecebidaTeste } from 'C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src/testes/nfe-recebida-teste';

// O cenário dos testes do lote e das sugestões da conferência (ENF-006/ENF-007): a filial com a entrada ligada, o
// estoque, os itens do cadastro, o perfil e a regra de custo publicada. `documento(n)` importa uma NF-e de n itens e
// `abrir(n)` abre a conferência dela com o cabeçalho pronto.

export const CNPJ_DEST = '11222333000181';
export const EMITENTE = '11444777000242';
export const PERFIL = 'COMPRA_REVENDA';
const HORA = 60 * 60_000;
export const ac = gerarAcTeste();
export const fornecedor = emitirCertificadoTeste(ac, { cnpj: EMITENTE });
export const estado = { numero: 31000 };

const dez = { VALOR_PRODUTO: '10.00', FRETE: '0.00', SEGURO: '0.00', OUTROS: '0.00', DESCONTO: '0.00' };
const brasilia = (ms: number) => new Date(ms - 3 * HORA).toISOString().replace(/\.\d{3}Z$/, '-03:00');

export interface ItemXmlTeste {
  codigo?: string;
  descricao?: string;
  gtin?: string | null;
  quantidade?: string;
  unidade?: string;
}

export interface Cenario {
  ctx: Contexto;
  filiais: number[];
  estoqueId: number;
  siglaUnidade: string;
  // Itens do cadastro
  itemUn: number; // o do contexto, unidade de estoque U
  itemOutro: number;
  itemLote: number; // controla lote no estoque
  itemInativo: number;
  itemArroz: number;
  itemArrozIntegral: number;
  itemOleo: number;
  itemFarinhaEspecial: number;
  itemFarinhaTradicional: number;
  core: (sql: string, valores?: unknown[]) => Promise<ResultSetHeader>;
  coreLinhas: (sql: string, valores?: unknown[]) => Promise<RowDataPacket[]>;
  fiscal: (sql: string, valores?: unknown[]) => Promise<RowDataPacket[]>;
  documento(itens: number | ItemXmlTeste[], rastro?: Record<number, { nLote: string; qLote: string; dFab: string; dVal: string }[]>): Promise<DocumentoRecebido>;
  abrir(itens: number | ItemXmlTeste[], rastro?: Record<number, { nLote: string; qLote: string; dFab: string; dVal: string }[]>): Promise<Conferencia>;
  publicarRegra(vigenciaInicio: string, fundamento?: string): Promise<void>;
}

export async function montarCenario(an: AnSimulado): Promise<Cenario> {
  const ctx = await criarContexto();
  await prepararAmbienteEntrada(ctx, an, { cadeia: [ac.certificadoPem], config: { habilitada: false } });
  const core = async (sql: string, valores: unknown[] = []) => (await conexao.query<ResultSetHeader>(sql, valores))[0];
  const coreLinhas = async (sql: string, valores: unknown[] = []) => (await conexao.query<RowDataPacket[]>(sql, valores))[0];
  const fiscal = async (sql: string, valores: unknown[] = []) => (await conexaoFiscal.query<RowDataPacket[]>(sql, valores))[0];
  const filiais = [ctx.filialId];
  const deposito = (await core('INSERT INTO deposito (filial_id, codigo, nome) VALUES (?, ?, ?)', [ctx.filialId, 'DEP1', 'Depósito principal'])).insertId;
  const estoqueId = (await core('INSERT INTO estoque (deposito_id, codigo, nome) VALUES (?, ?, ?)', [deposito, 'EST1', 'Estoque de mercadorias'])).insertId;
  const novoItem = async (descricao: string) => (await core('INSERT INTO item (descricao, unidade_estoque_id) VALUES (?, ?)', [descricao, ctx.unidadeId])).insertId;
  const itemOutro = await novoItem('Produto qualquer de teste');
  const itemLote = await novoItem('Item com lote');
  const itemInativo = await novoItem('Item que foi desativado');
  await core("UPDATE item SET situacao = 'inativo' WHERE id = ?", [itemInativo]);
  const itemArroz = await novoItem('Arroz Agulhinha Tipo 1 5kg');
  const itemArrozIntegral = await novoItem('Arroz Integral 1kg');
  const itemOleo = await novoItem('Oleo de Soja Liza 900ml');
  const itemFarinhaEspecial = await novoItem('Farinha de Trigo Especial 1kg');
  const itemFarinhaTradicional = await novoItem('Farinha de Trigo Tradicional 1kg');
  for (const itemId of [ctx.itemId, itemOutro, itemArroz, itemOleo]) await abrirEstoque({ estoqueId, itemId, unidadeMedidaId: ctx.unidadeId, usuarioId: ctx.usuarioId });
  await abrirEstoque({ estoqueId, itemId: itemLote, unidadeMedidaId: ctx.unidadeId, usuarioId: ctx.usuarioId, controlaLote: true });
  const siglaUnidade = String((await coreLinhas('SELECT sigla FROM unidade_medida WHERE id = ?', [ctx.unidadeId]))[0].sigla);
  await perfis.criar(ctx.usuarioId, {
    codigo: PERFIL,
    nome: 'Compra para revenda',
    descricao_natureza: 'Compra para comercializacao',
    direcao: 'ENTRADA',
    finalidade: 'NORMAL',
    tipo_operacao: 'COMPRA',
    efeito_estoque: 'ENTRADA',
    efeito_financeiro: 'PAGAR',
    vigencia_inicio: '2026-01-01',
    modelos: ['NFE'],
  });

  const itensXml = (spec: number | ItemXmlTeste[]): ItemEntrada[] => {
    const lista: ItemXmlTeste[] = typeof spec === 'number' ? Array.from({ length: spec }, () => ({})) : spec;
    return lista.map((x, i) =>
      itemNfe(i + 1, { codigo_produto: x.codigo ?? `COD-${i + 1}`, descricao: x.descricao ?? `Produto do fornecedor ${i + 1}`, gtin: x.gtin ?? null, unidade: x.unidade ?? siglaUnidade, quantidade: x.quantidade ?? '2.000000', valor_unitario: '5.00', valor_bruto: '10.00' }, { componentes: dez }),
    );
  };
  const documento: Cenario['documento'] = async (spec, rastro) => {
    const n = nfeRecebidaTeste({ assinante: fornecedor, destinatario: CNPJ_DEST, emitente: EMITENTE, numero: ++estado.numero, emitidoEm: brasilia(Date.now() - 2 * HORA), itens: itensXml(spec), ...(rastro ? { rastro } : {}) });
    const r = await importarXml(ctx.usuarioId, filiais, { filialId: ctx.filialId, nomeArquivo: null, conteudo: Buffer.from(n.xml) });
    if (r.importacao.situacao !== 'ACEITA') throw new Error(`Importação recusada: ${r.importacao.motivo}`);
    return r.documento!;
  };
  const abrir: Cenario['abrir'] = async (spec, rastro) => {
    const doc = await documento(spec, rastro);
    const c = await iniciarConferencia(ctx.usuarioId, filiais, doc.id);
    return atualizarCabecalho(ctx.usuarioId, filiais, c.entrada.id, { versao: c.entrada.versao, perfil_codigo: PERFIL, estoque_id: estoqueId, data_entrada: '2026-10-24' });
  };
  const publicarRegra: Cenario['publicarRegra'] = async (vigenciaInicio, fundamento = 'Orientação do contador') => {
    const existentes = await fiscal('SELECT id FROM fiscal_regra_custo_entrada WHERE filial_id = ? AND perfil_codigo = ?', [ctx.filialId, PERFIL]);
    const regraId = existentes[0] ? Number(existentes[0].id) : (await criarRegra(ctx.usuarioId, filiais, ctx.filialId, { perfil_codigo: PERFIL, nome: 'Compra para revenda' })).id;
    let v = await criarVersao(ctx.usuarioId, filiais, regraId, { vigencia_inicio: vigenciaInicio, fundamento });
    v = await editarRascunho(ctx.usuarioId, filiais, v.id, {
      versao: v.versao,
      vigencia_inicio: vigenciaInicio,
      fundamento: v.fundamento,
      componentes: COMPONENTES_ITEM.map((componente) => ({ componente, efeito_custo: componente === 'prod.vProd' ? 'SOMA' : 'IGNORA', registra_credito: false })),
    });
    await publicarVersao(ctx.usuarioId, filiais, v.id, v.versao);
  };
  await publicarRegra('2026-01-01');

  return {
    ctx,
    filiais,
    estoqueId,
    siglaUnidade,
    itemUn: ctx.itemId,
    itemOutro,
    itemLote,
    itemInativo,
    itemArroz,
    itemArrozIntegral,
    itemOleo,
    itemFarinhaEspecial,
    itemFarinhaTradicional,
    core,
    coreLinhas,
    fiscal,
    documento,
    abrir,
    publicarRegra,
  };
}
