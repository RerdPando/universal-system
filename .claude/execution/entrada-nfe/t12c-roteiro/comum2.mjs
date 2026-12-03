export async function abrirPorNumero(page, numero) {
  await page.evaluate(() => { location.hash = '#/fiscal/entrada?aba=todas'; });
  await page.waitForTimeout(1500);
  await page.getByLabel('Buscar notas').fill(String(numero)); await page.waitForTimeout(2200);
  await page.getByRole('button', { name: /^Abrir a NF-e/ }).first().click(); await page.waitForTimeout(1500);
}
export async function iniciarOuContinuar(page) {
  const b = page.getByRole('button', { name: /Conferir a entrada|Continuar a conferência|Continuar conferência/ }).first();
  await b.click(); await page.waitForURL(/conferir\/\d+/, { timeout: 15000 }); await page.waitForTimeout(3000);
}
export async function cabecalho(page, perfilTxt = /COMPRA_REVENDA/, estoqueTxt = /EST1/) {
  const g = page.locator('.conf-cabecalho__grade');
  await g.getByRole('button', { name: 'Perfil de operação', exact: true }).click(); await page.getByRole('option', { name: perfilTxt }).click();
  await g.getByRole('button', { name: 'Estoque', exact: true }).click(); await page.getByRole('option', { name: estoqueTxt }).click();
  await page.getByRole('button', { name: 'Salvar cabeçalho' }).click();
  await page.getByText(/Alterações do cabeçalho ainda não salvas/).waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForTimeout(1200);
}
export const passo = async (page, n) => { await page.getByRole('button', { name: new RegExp('^' + n + '\.') }).click(); await page.waitForTimeout(1200); };
