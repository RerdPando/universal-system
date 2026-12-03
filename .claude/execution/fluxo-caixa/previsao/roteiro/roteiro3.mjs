import fs from 'node:fs';
import { SP, info, log, relatorio, iniciar, abrir, medir, fim, esperarPrevisao, shot, hostsBloqueados, TAMANHOS } from './lib.mjs';
const A = info.A;
const ESC = `&escopo=legal_entity:${A.empresaId}`;
const ctx = await iniciar();
const nomes = process.argv.slice(2);
const rolarDrawerAoFim = (p) => p.evaluate(() => { for (const el of document.querySelectorAll('[role=dialog] *')) if (el.scrollHeight > el.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(el).overflowY)) el.scrollTop = el.scrollHeight; });
const cen = {
  async minimo() {
    const p = await abrir(ctx, { w: 1366, h: 768, query: ESC });
    await esperarPrevisao(p);
    await p.getByRole('button', { name: 'Limites e premissas' }).click();
    await p.getByText('Saldo mínimo por conta e meta de liquidez').waitFor();
    await p.getByRole('button', { name: 'Definir' }).first().click();
    await p.getByLabel('Novo valor (R$)').fill('6.000,00');
    await p.getByLabel(/Justificativa/).fill('Minimo operacional da conta do roteiro visual');
    await p.getByRole('button', { name: 'Salvar' }).click();
    await p.waitForTimeout(1500);
    log('minimo definido; textos "Definido/6.000":', await p.getByText(/6\.000,00/).count());
    await p.close();
    for (const [w, h] of TAMANHOS) {
      for (const [rot, q] of [['conta', `&pconta=${A.banco}${ESC}`], ['empresa', ESC]]) {
        const pg = await abrir(ctx, { w, h, query: q });
        await esperarPrevisao(pg);
        await shot(pg, `minimo-${rot}-${w}`);
        log(`== minimo ${rot} ${w}: legenda minimo:`, await pg.getByText(/Saldo mínimo configurado \(/).count(), '| alertas abaixo do minimo:', await pg.getByText('Abaixo do saldo mínimo').count());
        await medir(pg, `minimo-${rot}`, w);
        await pg.close();
      }
    }
  },
  async cen390() {
    for (const pc of ['CONSERVADOR', 'OTIMISTA']) {
      const p = await abrir(ctx, { w: 390, h: 844, query: `${ESC}&pc=${pc}&ph=30` });
      await esperarPrevisao(p);
      await shot(p, `cenario-${pc}-390-full`);
      await p.close();
    }
  },
  async drawers390() {
    for (const [w, h] of [[390, 844], [1024, 768]]) {
      let p = await abrir(ctx, { w, h, query: `${ESC}&ph=7` });
      await esperarPrevisao(p);
      await p.getByRole('button', { name: /Ver composição de/ }).nth(2).click();
      await p.getByText('Compromissos do dia').waitFor({ timeout: 20000 });
      await p.waitForTimeout(500);
      await rolarDrawerAoFim(p); await p.waitForTimeout(400);
      await shot(p, `dia-fim-${w}`, false);
      await p.close();
      p = await abrir(ctx, { w, h, query: ESC });
      await esperarPrevisao(p);
      await p.getByRole('button', { name: 'Simular cenário' }).click();
      await p.getByText('Novo pressuposto').waitFor();
      await rolarDrawerAoFim(p); await p.waitForTimeout(400);
      await shot(p, `sim-form-fim-${w}`, false);
      await p.close();
      p = await abrir(ctx, { w, h, query: ESC });
      await esperarPrevisao(p);
      await p.getByRole('button', { name: 'Limites e premissas' }).click();
      await p.getByText('Saldo mínimo por conta e meta de liquidez').waitFor();
      await p.waitForTimeout(600);
      await rolarDrawerAoFim(p); await p.waitForTimeout(400);
      await shot(p, `config-fim-${w}`, false);
      await medir(p, 'config-fim', w);
      await p.close();
    }
  },
};
for (const n of nomes) { try { await cen[n](); } catch (e) { log(`FALHA em ${n}: ${e.message.split('\n')[0]}`); } }
log('hosts nao locais bloqueados:', [...hostsBloqueados].join(',') || 'nenhum');
fs.writeFileSync(`${SP}/relatorio3-${nomes.join('+')}.txt`, relatorio.join('\n'));
await ctx.close();
