import * as U from './ui.mjs';
const { ctx, page } = await U.iniciar({ largura: 1366 });
await U.ir(page, '/fiscal/entrada/prontidao-conferencia'); await U.esperar(page, 3000);
await page.getByRole('button', { name: 'Criar rascunho sugerido da regra de custo' }).click();
await U.esperar(page, 3500);
const t = await U.texto(page);
console.log(t.replace(/\s+/g,' ').slice(0,1800));
console.log(U.achados);
await ctx.close();
