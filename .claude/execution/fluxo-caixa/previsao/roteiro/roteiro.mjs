import fs from 'node:fs';
import { SP, info, TAMANHOS, log, relatorio, iniciar, abrir, medir, fim, esperarPrevisao, shot, hostsBloqueados } from './lib.mjs';

const nomes = process.argv.slice(2);
const A = info.A;
const ESC = `&escopo=legal_entity:${A.empresaId}`;
const ctx = await iniciar();

const cen = {
  async base() {
    for (const [w, h] of TAMANHOS) {
      log(`== base grupo 30d ${w}`);
      const p = await abrir(ctx, { w, h });
      await esperarPrevisao(p);
      await shot(p, `base-${w}`);
      await medir(p, 'base', w);
      await fim(p, 'base');
      await p.close();
    }
  },
  async empresa() {
    for (const [w, h] of TAMANHOS) {
      log(`== empresa A (alertas reais, comparativo sem calculo) ${w}`);
      const p = await abrir(ctx, { w, h, query: ESC });
      await esperarPrevisao(p);
      await p.getByText('Alertas da previsão').waitFor();
      await p.waitForTimeout(800);
      await shot(p, `empresa-${w}`);
      log('  grupos de alerta:', await p.locator('.prev__grupo').count(), '| tags de escopo:', await p.locator('.prev__escopo-tag').allInnerTexts().then((t) => t.join(' / ')));
      await medir(p, 'empresa', w);
      await fim(p, 'empresa');
      await p.close();
    }
  },
  async conta() {
    for (const [w, h] of TAMANHOS) {
      log(`== escopo conta ${w}`);
      const p = await abrir(ctx, { w, h, query: `&pconta=${A.banco}${ESC}` });
      await esperarPrevisao(p);
      await shot(p, `conta-${w}`);
      log('  minimo nao configurado:', await p.getByText('Saldo mínimo não configurado').count());
      await medir(p, 'conta', w);
      await fim(p, 'conta');
      await p.close();
    }
  },
  async dia() {
    for (const [w, h] of TAMANHOS) {
      log(`== drawer do dia ${w}`);
      const p = await abrir(ctx, { w, h, query: `${ESC}&ph=7` });
      await esperarPrevisao(p);
      const botao = p.getByRole('button', { name: /Ver composição de/ }).nth(2);
      const rotulo = await botao.getAttribute('aria-label');
      await botao.click();
      await p.getByText('Compromissos do dia').waitFor({ timeout: 20000 });
      await p.waitForTimeout(600);
      const foco = await p.evaluate(() => { const a = document.activeElement; const d = a?.closest('[role=dialog]'); return { dentro: !!d, tag: a?.tagName, rot: a?.getAttribute('aria-label') || a?.textContent?.slice(0, 20) }; });
      log('  foco ao abrir:', JSON.stringify(foco), '| botao:', rotulo);
      await shot(p, `dia-${w}`, false);
      await medir(p, 'dia', w);
      await p.keyboard.press('Escape');
      await p.waitForTimeout(500);
      const volta = await p.evaluate(() => ({ tag: document.activeElement?.tagName, rot: document.activeElement?.getAttribute('aria-label') }));
      log('  foco ao fechar volta para:', JSON.stringify(volta));
      await fim(p, 'dia');
      await p.close();
    }
  },
  async simular() {
    for (const [w, h] of TAMANHOS) {
      log(`== simulacao ${w}`);
      const p = await abrir(ctx, { w, h, query: `${ESC}&ph=30` });
      await esperarPrevisao(p);
      await p.getByRole('button', { name: 'Simular cenário' }).click();
      await p.getByText('Novo pressuposto').waitFor();
      await p.waitForTimeout(500);
      await shot(p, `sim-form-${w}`, false);
      await medir(p, 'sim-form', w);
      await p.locator('.prev__sim').getByLabel('Dias úteis (1 a 90)').fill('3');
      await p.getByRole('button', { name: 'Adicionar pressuposto' }).click();
      const d = p.locator('.prev__sim');
      await d.getByLabel('Tipo').selectOption('item');
      await d.getByLabel('Natureza').selectOption('SAIDA');
      await p.waitForTimeout(800);
      await d.locator('select').nth(3).selectOption({ index: 1 });
      await d.getByLabel('Valor (R$)').fill('2.500,00');
      await d.getByLabel('Descrição').fill('Compra extra de insumos');
      await p.getByRole('button', { name: 'Adicionar pressuposto' }).click();
      await p.getByLabel(/Justificativa/).fill('curta');
      await p.getByRole('button', { name: 'Simular', exact: true }).click();
      await p.waitForTimeout(300);
      log('  erro de justificativa curta:', await p.getByText(/Explique em pelo menos/).count());
      await p.getByLabel(/Justificativa/).fill('Simulando atraso do cartao e compra extra de fim de ano');
      await p.getByRole('button', { name: 'Simular', exact: true }).click();
      await p.getByText('Base × simulado').waitFor({ timeout: 30000 });
      await p.waitForTimeout(500);
      await shot(p, `sim-resultado-${w}`, false);
      log('  rotulo SIMULADO:', await p.getByText(/SIMULADO — não efetiva/).count());
      await medir(p, 'sim', w);
      await fim(p, 'sim');
      await p.close();
    }
  },
};

for (const n of nomes) {
  if (!cen[n]) { log('cenario desconhecido', n); continue; }
  try { await cen[n](); } catch (e) { log(`FALHA em ${n}: ${e.message.split('\n')[0]}`); }
}
log('hosts nao locais bloqueados:', [...hostsBloqueados].join(',') || 'nenhum');
fs.writeFileSync(`${SP}/relatorio-${nomes.join('+')}.txt`, relatorio.join('\n'));
await ctx.close();
