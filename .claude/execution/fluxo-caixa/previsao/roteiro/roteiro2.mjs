import fs from 'node:fs';
import { SP, info, log, relatorio, iniciar, abrir, medir, fim, esperarPrevisao, shot, hostsBloqueados, TAMANHOS } from './lib.mjs';

const nomes = process.argv.slice(2);
const A = info.A;
const ESC = `&escopo=legal_entity:${A.empresaId}`;
const ctx = await iniciar();
const cartoes = (p) => p.locator('.prev__cartoes, .prev__resumo').first().innerText().catch(() => '');
const resumo = async (p) => { const l = (await p.locator('.prev').innerText()).split(String.fromCharCode(10)).map((x) => x.trim()).filter(Boolean); const v = (rot) => { const k = l.findIndex((x) => x.startsWith(rot)); return k < 0 ? '?' : l[k + 1]; }; return `saldo fim ${v('Saldo projetado em')} | entradas ${v('Entradas previstas')} | saidas ${v('Saídas previstas')} | menor ${v('Menor saldo')}`; };

const cen = {
  async config() {
    for (const [w, h] of TAMANHOS) {
      log(`== configuracao ${w}`);
      const p = await abrir(ctx, { w, h, query: `${ESC}` });
      await esperarPrevisao(p);
      await p.getByRole('button', { name: 'Limites e premissas' }).click();
      await p.getByText('Saldo mínimo por conta e meta de liquidez').waitFor();
      await p.waitForTimeout(800);
      await shot(p, `config-${w}`, false);
      await medir(p, 'config', w);
      if (w === 1366) {
        // premissas
        for (const [cenario, tipo, dias, chave] of [['CONSERVADOR', 'delay', '3', 'atraso-recebiveis-p56'], ['OTIMISTA', 'advance', '2', 'adianta-recebiveis-p56']]) {
          await p.locator('section[aria-labelledby=prev-cfg-premissas]').getByLabel('Cenário').selectOption(cenario);
          await p.getByRole('button', { name: 'Adicionar premissa' }).click();
          await p.getByLabel('Chave (identifica a premissa e as próximas versões)').fill(chave);
          await p.getByLabel('Tipo').selectOption(tipo);
          await p.getByLabel('Dias úteis (1 a 90)').fill(dias);
          await p.getByLabel('Fonte da premissa').fill('Planejamento financeiro');
          await p.getByLabel(/Justificativa \(mínimo/).last().fill(`Premissa ${cenario} do roteiro de validacao`);
          await p.getByRole('button', { name: 'Salvar premissa' }).click();
          try { await p.getByText(new RegExp(`Premissa ${chave} salva`)).waitFor({ timeout: 15000 }); log(`  premissa ${cenario} salva`); }
          catch { log(`  premissa ${cenario} NAO salva; erro visivel:`, await p.locator('[role=alert]').allInnerTexts().then((t) => t.join(' / '))); }
        }
        await p.waitForTimeout(500);
        await shot(p, `config-premissas-${w}`, false);
      }
      await fim(p, 'config');
      await p.close();
    }
  },
  async cenarios() {
    for (const [w, h] of [[1366, 768], [390, 844]]) {
      for (const pc of ['BASE', 'CONSERVADOR', 'OTIMISTA']) {
        const p = await abrir(ctx, { w, h, query: `${ESC}&pc=${pc}&ph=30` });
        await esperarPrevisao(p);
        log(`== cenario ${pc} ${w}:`, await resumo(p));
        if (pc !== 'BASE') await shot(p, `cenario-${pc}-${w}`, w > 480 ? true : false);
        await p.close();
      }
    }
    const p = await abrir(ctx, { w: 1366, h: 768, query: `${ESC}&pconta=${A.banco}` });
    await esperarPrevisao(p);
    await shot(p, 'com-minimo-conta-1366');
    log('  legenda minimo configurado (conta):', await p.getByText(/Saldo mínimo configurado \(/).count());
    log('  alertas de saldo minimo visiveis:', await p.getByText('Abaixo do saldo mínimo').count());
    await p.close();
  },
  async alertas() {
    const [w, h] = [1366, 768];
    const p = await abrir(ctx, { w, h, query: `${ESC}` });
    await esperarPrevisao(p);
    await p.getByText('Alertas da previsão').waitFor();
    const lista = () => p.locator('.prev__alerta').count();
    log('== alertas reais: total de cartoes', await lista());
    // reconhecer o primeiro aberto
    await p.getByRole('button', { name: 'Reconhecer' }).first().click();
    await p.waitForTimeout(1200);
    log('  reconhecido (badge):', await p.getByText('Reconhecido').count());
    // resolver o segundo
    // "Resolver…" abre um diálogo que exige justificativa (>= 10 caracteres) e confirmação
    await p.getByRole('button', { name: /^Resolver/ }).first().click();
    const dlgResolver = p.getByRole('dialog', { name: 'Resolver alerta' });
    await dlgResolver.waitFor();
    log('  confirmar Resolver desabilitado sem justificativa:', await dlgResolver.getByRole('button', { name: 'Resolver', exact: true }).isDisabled());
    await dlgResolver.getByLabel(/O que foi feito/).fill('curto');
    log('  confirmar Resolver desabilitado com justificativa curta (<10):', await dlgResolver.getByRole('button', { name: 'Resolver', exact: true }).isDisabled());
    await dlgResolver.getByLabel(/O que foi feito/).fill('Conferido com o contador e regularizado');
    await dlgResolver.getByRole('button', { name: 'Resolver', exact: true }).click();
    await dlgResolver.waitFor({ state: 'detached' });
    await p.waitForTimeout(1200);
    log('  resolvido (badge):', await p.getByText('Resolvido').count(), '| total apos:', await lista());
    // suprimir o ultimo aberto (fonte desatualizada)
    const alvo = p.locator('.prev__alerta').filter({ hasText: 'Fonte desatualizada' }).first();
    log('  botoes no alvo:', await alvo.getByRole('button').allInnerTexts().then((t) => t.join(',')));
    await alvo.getByRole('button', { name: /Suprimir/ }).click({ timeout: 8000 });
    await p.getByText('Suprimir não esconde o risco').waitFor();
    log('  confirmar desabilitado sem justificativa:', await p.getByRole('button', { name: 'Suprimir', exact: true }).isDisabled());
    await shot(p, 'supressao-dialogo-1366', false);
    await p.getByLabel(/Justificativa/).fill('Divergencia conhecida, em conciliacao com o contador');
    await p.getByRole('button', { name: 'Suprimir', exact: true }).click();
    await p.waitForTimeout(1500);
    log('  suprimido visivel com justificativa:', await p.getByText(/Divergencia conhecida/).count(), '| ainda listado:', await p.locator('.prev__alerta').filter({ hasText: 'Fonte desatualizada' }).count());
    await shot(p, 'alertas-apos-acoes-1366');
    // cancelar a supressao
    await p.locator('.prev__alerta').filter({ hasText: 'Fonte desatualizada' }).first().getByRole('button', { name: /Cancelar supressão/ }).click();
    const dlgCancelar = p.getByRole('dialog', { name: 'Cancelar supressão' });
    await dlgCancelar.getByLabel(/Justificativa/).fill('Contador confirmou que nao e mais necessario');
    await dlgCancelar.getByRole('button', { name: 'Cancelar supressão', exact: true }).click();
    await p.waitForTimeout(1500);
    log('  supressao cancelada (texto sumiu):', (await p.getByText(/Divergencia conhecida/).count()) === 0);
    await fim(p, 'alertas');
    // 390 com a tela atual
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForTimeout(500);
    await shot(p, 'alertas-apos-acoes-390');
    await medir(p, 'alertas', 390);
    await p.close();
    // leitor
    const l = await abrir(ctx, { token: info.tokens.leitor, w, h, query: ESC });
    await esperarPrevisao(l);
    await l.getByText('Alertas da previsão').waitFor();
    log('== leitor: Reconhecer/Resolver/Suprimir/Cancelar/Limites/Calcular visiveis:', await l.getByRole('button', { name: /^(Reconhecer|Resolver|Suprimir…|Cancelar supressão…|Limites e premissas|Calcular comparativo|Recalcular comparativo)/ }).count());
    await shot(l, 'leitor-1366');
    await l.setViewportSize({ width: 390, height: 844 });
    await l.waitForTimeout(400);
    await shot(l, 'leitor-390');
    await fim(l, 'leitor');
    await l.close();
  },
  async comparativo() {
    for (const [w, h] of TAMANHOS) {
      const p = await abrir(ctx, { w, h, query: ESC });
      await esperarPrevisao(p);
      await p.getByText('Previsto × realizado').waitFor();
      if (w === 1920) {
        log('== comparativo: antes', await p.getByText(/ainda não foi comparado/).count());
        await p.getByRole('button', { name: 'Calcular comparativo' }).click();
        await p.getByText(/Período de/).waitFor({ timeout: 20000 });
      }
      await p.getByText('Previsto × realizado').scrollIntoViewIfNeeded();
      await p.waitForTimeout(700);
      if (w === 1920) {
        log('  apos calcular:', (await p.locator('.prev').innerText()).split('Previsto × realizado')[1]?.slice(0, 700).replace(/\n+/g, ' | '));
        await p.getByRole('button', { name: 'Recalcular comparativo' }).click();
        await p.waitForTimeout(1500);
        log('  apos recalcular:', await p.locator('select').filter({ hasText: /cálculos/ }).first().innerText());
      }
      await shot(p, `comparativo-${w}`);
      await medir(p, 'comparativo', w);
      await fim(p, 'comparativo');
      await p.close();
    }
  },
  async escopos() {
    const [w, h] = [1366, 768];
    const API = `http://127.0.0.1:${info.porta}/financeiro/fluxo-caixa/forecast`;
    const get = async (tk, q) => { const r = await fetch(`${API}${q}`, { headers: { authorization: `Bearer ${tk}` } }); return { s: r.status, t: await r.text() }; };
    const A1 = A.filiais[0], B1 = info.B.filiais[0];
    log('== usuario so da filial A1 (API real): ids de outras empresas/filiais nos corpos');
    for (const [rot, q] of [['forecast branch A1', `?scope_type=branch&scope_id=${A1}&horizon=30`], ['alerts branch A1', `/alerts?scope_type=branch&scope_id=${A1}`], ['forecast empresa A', `?scope_type=legal_entity&scope_id=${A.empresaId}&horizon=30`], ['forecast empresa B', `?scope_type=legal_entity&scope_id=${info.B.empresaId}&horizon=30`], ['alerts empresa B', `/alerts?scope_type=legal_entity&scope_id=${info.B.empresaId}`], ['snapshots empresa A', `/snapshots?scope_type=legal_entity&scope_id=${A.empresaId}`], ['forecast grupo', `?scope_type=group&horizon=30`]]) {
      const r = await get(info.tokens.filialA1, q);
      const vazaB = new RegExp(`"(company_id|legal_entity_id)":\\s*"?${info.B.empresaId}"?[,}]|"branch_id":\\s*"?${B1}"?[,}]`).test(r.t) || r.t.includes(`"id":"${info.B.empresaId}"`);
      const vazaA2 = r.t.includes(`"branch_id":${A.filiais[1]}`) || r.t.includes(`"branch_id":"${A.filiais[1]}"`);
      log(`  ${rot}: HTTP ${r.s} | cita empresa/filial de B: ${vazaB} | cita filial A2: ${vazaA2} | ${r.s !== 200 ? r.t.slice(0, 110) : ''}`);
    }
    log('  soB vendo empresa A:', (await get(info.tokens.soB, `?scope_type=legal_entity&scope_id=${A.empresaId}&horizon=30`)).s, (await get(info.tokens.soB, `/alerts?scope_type=legal_entity&scope_id=${A.empresaId}`)).s);
    for (const [nome, token] of [['filialA1', info.tokens.filialA1], ['soB', info.tokens.soB]]) {
      for (const [ww, hh] of TAMANHOS) {
        const p = await abrir(ctx, { token, w: ww, h: hh });
        try { await esperarPrevisao(p); } catch { await p.waitForTimeout(2000); }
        await p.waitForTimeout(800);
        const txt = await p.locator('body').innerText();
        log(`== ${nome} ${ww}: cita empresa B/A na tela? A:${/Empresa previsão 1 22000/.test(txt)} B:${/Empresa previsão 2/.test(txt)} | ${txt.match(/Previsão de [^\n]+/)?.[0] ?? 'sem rotulo'}`);
        await shot(p, `usuario-${nome}-${ww}`);
        await medir(p, nome, ww);
        await fim(p, nome);
        await p.close();
      }
    }
    // opcoes do seletor de empresa/filial para a filialA1
    const p = await abrir(ctx, { token: info.tokens.filialA1, w, h });
    await p.waitForTimeout(2500);
    log('  seletor de escopo do usuario filialA1:', (await p.locator('select').first().innerText()).replace(/\n+/g, ' | '));
    await p.close();
  },
  async estados() {
    const [w, h] = [1366, 768];
    for (const [ww, hh] of TAMANHOS) {
      const p = await abrir(ctx, { token: info.tokens.semPerm, w: ww, h: hh });
      await p.waitForTimeout(2500);
      await shot(p, `sem-permissao-${ww}`, false);
      log(`== sem permissao ${ww}:`, (await p.locator('main, body').first().innerText()).replace(/\n+/g, ' | ').slice(-160));
      await p.close();
    }
    log('== 13 semanas');
    for (const [ww, hh] of TAMANHOS) {
      const p = await abrir(ctx, { w: ww, h: hh, query: `&ph=13w${ESC}` });
      await esperarPrevisao(p);
      await shot(p, `13w-${ww}`);
      await medir(p, '13w', ww);
      await fim(p, '13w');
      await p.close();
    }
    log('== vazio (sem projecao)');
    for (const [ww, hh] of TAMANHOS) {
      const p = await abrir(ctx, { w: ww, h: hh });
      await p.route('**/forecast?**', async (r) => { const resp = await r.fetch(); const j = await resp.json(); j.summary = null; j.series = []; j.weeks = []; j.minimum_balance = null; await r.fulfill({ response: resp, body: JSON.stringify(j) }); });
      await p.reload();
      await p.getByText('Sem projeção neste escopo').waitFor({ timeout: 30000 }); await p.getByText('Alertas da previsão').waitFor({ timeout: 30000 }).catch(() => {}); await p.waitForTimeout(2500);
      await shot(p, `vazio-${ww}`);
      await medir(p, 'vazio', ww);
      await p.close();
    }
    log('== fonte ausente: resposta REAL ja vem PARTIAL (ver base); aqui API com status 500 no forecast');
    for (const [ww, hh] of TAMANHOS) {
      const p = await abrir(ctx, { w: ww, h: hh });
      await p.route('**/forecast?**', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":{"code":"INTERNAL","message":"x","retryable":true}}' }));
      await p.reload();
      await p.getByText('Não foi possível carregar').first().waitFor({ timeout: 30000 });
      await shot(p, `erro-${ww}`);
      await medir(p, 'erro', ww);
      await p.close();
    }
  },
  async quedaApi() {
    // abre com a API de pé e derruba a rota estática de /api (conexão recusada) ao atualizar
    const p = await abrir(ctx, { w: 1366, h: 768, query: ESC });
    await esperarPrevisao(p);
    await p.route('**/api/**', (r) => r.abort('connectionrefused'));
    await p.getByRole('button', { name: 'Atualizar', exact: true }).click();
    await p.waitForTimeout(3000);
    const txt = await p.locator('body').innerText();
    log('== queda da API ao atualizar: mensagem de erro visivel:', /Não foi possível|tente de novo|sem conexão|Tentar/i.test(txt), '| ainda mostra "Previsão incompleta/Saldo":', /Saldo hoje/.test(txt));
    await shot(p, 'queda-api-1366', false);
    await p.close();
  },
};

for (const n of nomes) {
  if (!cen[n]) { log('cenario desconhecido', n); continue; }
  try { await cen[n](); } catch (e) { log(`FALHA em ${n}: ${e.message.split('\n')[0]}`); }
}
log('hosts nao locais bloqueados:', [...hostsBloqueados].join(',') || 'nenhum');
fs.writeFileSync(`${SP}/relatorio2-${nomes.join('+')}.txt`, relatorio.join('\n'));
await ctx.close();
