import { abrir, vigiar, login, ids, foto, ir, achados, reg, log, rolagemH, BASE, AQUI } from './lib.mjs';
import fs from 'node:fs';
export { ids, foto, ir, achados, reg, log, rolagemH, BASE, AQUI };
export const LARGURAS = [[1920, 1080], [1366, 768], [1024, 768], [390, 844]];
export async function iniciar(perfil = 'perfil-admin', email = ids.usuarios.admin, filialId = ids.filialA, { caixaNova = true, fixarFilial = true } = {}) {
  const ctx = await abrir(perfil);
  const page = await ctx.newPage(); vigiar(page, perfil);
  await login(page, email);
  await page.evaluate(([f, nova, fixar]) => { if (fixar) localStorage.setItem('foodsystem.filial', String(f)); if (nova) localStorage.setItem('fiscal.entrada.caixaNova.filial.' + f, '1'); }, [filialId, caixaNova, fixarFilial]);
  await ir(page, '/fiscal/entrada'); await page.reload(); await page.waitForTimeout(2500);
  return { ctx, page };
}
export async function ligarCaixa(page, filialId) { await page.evaluate((f) => localStorage.setItem(`fiscal.entrada.caixaNova.filial.${f}`, '1'), filialId); }
export const salvarLog = (nome) => fs.writeFileSync(`${AQUI}/${nome}.json`, JSON.stringify({ log, achados }, null, 1));
export async function larg(page, w, h) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500); }
