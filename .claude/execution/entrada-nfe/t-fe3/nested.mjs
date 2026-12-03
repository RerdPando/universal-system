// Esc com um dialogo aberto sobre uma gaveta: fecha so o dialogo? (TAG, BASE_URL, PERFIL_SUF)
import { abrir, login, ids, ir } from './lib.mjs';
const ctx = await abrir('perfil-admin', { w: 1366, h: 900 }); const page = await ctx.newPage();
await login(page, ids.usuarios.admin); await ir(page, '/fiscal/entrada'); await page.locator('.caixa__tabela').waitFor({ timeout: 20000 }); await page.waitForTimeout(1500);
await page.locator('.caixa__tabela tbody tr').first().getByRole('button').first().click(); await page.waitForTimeout(1500);
const b = page.locator('aside[role=dialog]').getByRole('button', { name: 'Ciência da operação' });
await b.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(700);
const antes = await page.locator('[role=dialog]').count();
await page.keyboard.press('Escape'); await page.waitForTimeout(800);
console.log(process.env.TAG, JSON.stringify({ dialogosAntesDoEsc: antes, dialogosDepoisDoEsc: await page.locator('[role=dialog]').count(), gavetaAberta: (await page.locator('aside[role=dialog]').count()) === 1 }));
await ctx.close();
