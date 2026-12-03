// API real em banco isolado fluxo_previsao_p56_vis_teste, semeada para a validação integrada da aba "Próximos dias".
const S = process.env.SERVER_SRC_URL ?? 'file:///C:/rerd/foodsystem/foodsystem/apps/restaurant/server/src'; // URL file:// de apps/restaurant/server/src
const PORTA = Number(process.env.PORTA_API ?? 3517);

async function main() {
  process.env.DB_NAME_TESTE = 'fluxo_previsao_p56_vis_teste';
  await import(`${S}/testes/ambiente.ts`);
  const { prepararBanco, encerrarBanco } = await import(`${S}/testes/banco.ts`);
  const { criarContexto, criarUsuario, vincularFilial, concederPermissoes } = await import(`${S}/testes/fixtures.ts`);
  const { hojeBR, somarDias } = await import(`${S}/modulos/fluxo-caixa/fluxo-caixa.datas.ts`);
  const { PERMISSOES_FLUXO_CAIXA: P } = await import(`${S}/modulos/fluxo-caixa/fluxo-caixa.permissoes.ts`);
  const { definirOrigensSemAdaptadorParaTeste } = await import(`${S}/modulos/fluxo-caixa/fluxo-caixa.tipos.ts`);
  const T = await import(`${S}/modulos/fluxo-caixa/previsao/previsao.teste-banco.ts`);
  const { postar } = await import(`${S}/modulos/fluxo-caixa/fluxo-caixa-postagem.servico.ts`);
  const { congelarVersaoBaseDoDia } = await import(`${S}/modulos/fluxo-caixa/previsao/previsao.snapshot.servico.ts`);
  const { assinarToken } = await import(`${S}/modulos/autenticacao/autenticacao.servico.ts`);
  const { default: aplicacao } = await import(`${S}/aplicacao.ts`);
  const fs = await import('node:fs');

  definirOrigensSemAdaptadorParaTeste([]);
  await prepararBanco();
  const ctx = await criarContexto();
  const hoje = hojeBR();
  const dia = (n: number) => somarDias(hoje, n);

  const A = await T.novaEmpresa(ctx, hoje, { filiais: 2, saldoBanco: '5000.00', saldoCaixa: '100.00' });
  // passado (para o snapshot de 3 dias atrás e o comparativo)
  const p1 = await T.inserirTitulo(A, { total: '400.00', filial: A.filiais[0] });
  await T.inserirBoleto(A, { tituloId: p1, documento: '400.00', vencimento: dia(-2), emissao: dia(-6), filial: A.filiais[0] });
  const p2 = await T.inserirTitulo(A, { total: '250.00', filial: A.filiais[1] });
  await T.inserirBoleto(A, { tituloId: p2, documento: '250.00', vencimento: dia(-1), emissao: dia(-6), filial: A.filiais[1] });
  const snap = await congelarVersaoBaseDoDia(A.empresaId, { agora: new Date(`${dia(-3)}T15:00:00Z`), usuarioId: ctx.usuarioId });
  // realizado: o de 400 foi pago em D+1 e entrou 80 que ninguém previu
  const b1 = await T.um('SELECT id FROM boleto WHERE empresa_id = ? AND valor_original = 400', [A.empresaId]);
  const liq = await T.inserirLiquidacaoBoleto(A, Number(b1.id), '400.00', dia(-2));
  await postar({ empresa_id: A.empresaId, tipo: 'BOLETO_LIQUIDACAO', origem_sistema: 'boleto_liquidacao', origem_id: liq, source_key: `p56:liq:${process.pid}`, effective_at: new Date(`${dia(-2)}T12:00:00-03:00`), linhas: [{ conta_id: A.banco.id, valor: '-400.00' }, { contrapartida: 'BOLETO_PAGAR', valor: '400.00' }] });
  await postar({ empresa_id: A.empresaId, tipo: 'TESTE', origem_sistema: 'teste', source_key: `p56:extra:${process.pid}`, effective_at: new Date(`${dia(-1)}T12:00:00-03:00`), linhas: [{ conta_id: A.banco.id, valor: '80.00' }, { contrapartida: 'TESTE', valor: '-80.00' }] });

  // futuro
  const t1 = await T.inserirTitulo(A, { total: '700.00', filial: A.filiais[0] });
  await T.inserirBoleto(A, { tituloId: t1, documento: '700.00', vencimento: dia(2), emissao: dia(-2), filial: A.filiais[0] });
  const t2 = await T.inserirTitulo(A, { total: '1800.00', filial: A.filiais[1] });
  await T.inserirBoleto(A, { tituloId: t2, documento: '1800.00', vencimento: dia(5), emissao: dia(-2), filial: A.filiais[1] });
  const t3 = await T.inserirTitulo(A, { total: '9000.00', filial: A.filiais[0] });
  await T.inserirBoleto(A, { tituloId: t3, documento: '9000.00', vencimento: dia(12), emissao: dia(-2), filial: A.filiais[0] });
  const t4 = await T.inserirTitulo(A, { tipo: 'RECEBER', total: '1200.00', filial: A.filiais[0] });
  await T.inserirBoleto(A, { tituloId: t4, tipo: 'RECEBER', documento: '1200.00', vencimento: dia(8), emissao: dia(-3), filial: A.filiais[0] });
  await T.inserirRecebivel(A, { dataPrevista: dia(3), bruto: '400.00', taxa: '12.00' });
  await T.inserirCheque(A, { valor: '300.00', vencimento: dia(6) });
  await T.inserirAntecipacao(A, { original: '800.00', custo: '30.00', dataCredito: dia(4), status: 'PROCESSANDO' });

  const B = await T.novaEmpresa(ctx, hoje, { filiais: 1, saldoBanco: '500.00', saldoCaixa: '50.00' });
  const tb = await T.inserirTitulo(B, { total: '900.00' });
  await T.inserirBoleto(B, { tituloId: tb, documento: '900.00', vencimento: dia(3), emissao: dia(-2) });

  const mk = async (filiais: number[], perms: string[]) => {
    const u = await criarUsuario();
    for (const f of filiais) await vincularFilial(u, f);
    await concederPermissoes(u, perms);
    return u;
  };
  const todas = [...A.filiais, ...B.filiais];
  const tk = assinarToken;
  const tokens = {
    gerente: tk(await mk(todas, [P.visualizar, P.gerenciar])),
    leitor: tk(await mk(todas, [P.visualizar])),
    semPerm: tk(await mk(todas, [])),
    filialA1: tk(await mk([A.filiais[0]], [P.visualizar, P.gerenciar])),
    soB: tk(await mk(B.filiais, [P.visualizar, P.gerenciar])),
  };
  const servidor = aplicacao.listen(PORTA);
  await new Promise((r) => servidor.once('listening', r));
  const info = {
    porta: PORTA, snapshotDia: dia(-3), snapshot: snap.situacao,
    A: { empresaId: A.empresaId, filiais: A.filiais, banco: A.banco.id, caixas: A.caixas.map((c: { id: number }) => c.id) },
    B: { empresaId: B.empresaId, filiais: B.filiais, banco: B.banco.id },
    tokens,
  };
  fs.writeFileSync(process.env.SAIDA_INFO!, JSON.stringify(info, null, 2));
  console.log('PRONTO', PORTA);
  const encerrar = async () => {
    servidor.closeAllConnections();
    servidor.close();
    await encerrarBanco().catch(() => undefined);
    process.exit(0);
  };
  process.on('SIGINT', encerrar);
  process.on('SIGTERM', encerrar);
  fs.watchFile(process.env.SAIDA_INFO! + '.parar', (c) => { if (c.mtimeMs > 0) void encerrar(); });
}
main().catch((e) => { console.error(e); process.exit(1); });
