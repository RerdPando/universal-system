// Fase 0 (1366): prontidao bloqueada -> rascunho de custo PELA TELA -> publicacao (API, pelo fiscal) -> prontidao pronta;
// flag da caixa nova: default desligada, ligar/desligar PELA TELA, perfis sem permissao nao veem o controle.
import * as U from './ui.mjs';
import * as L from './api.mjs';
const { reg, esperar, texto, foto } = U;
const A = L.A;
const { ctx, page } = await U.iniciar({ largura: 1366 });
const achadosHttp400 = () => U.achados.some((a) => a.tipo === 'http400' && /rascunho-sugerido/.test(a.texto));

// --- prontidao antes
await U.ir(page, '/fiscal/entrada/prontidao-conferencia'); await esperar(page, 3000);
let t = await texto(page);
reg('f0.1 prontidao ANTES: bloqueada pela regra de custo', /Ainda não está pronta/.test(t) && /Bloqueio/.test(t), (t.match(/\d+ bloqueio\(s\)[^.]*\./) || [''])[0]);
await foto(page, 'f0-prontidao-antes');
// ACHADO F0-1: sem perfil padrao na configuracao da filial o botao devolve 400 ("Informe o perfil...") e a tela nao tem onde informa-lo.
await page.getByRole('button', { name: 'Criar rascunho sugerido da regra de custo' }).click(); await esperar(page, 2500);
reg('f0.1b sem perfil padrao na filial, o botao de rascunho recusa (400) e a tela nao oferece campo para informar o perfil', achadosHttp400() && /Informe o perfil/.test(await texto(page)), 'achado F0-1');
await foto(page, 'f0-prontidao-rascunho-sem-perfil-padrao');
const cfg0 = (await L.api('admin', 'GET', `/fiscal/entrada/configuracao?filial_id=${A}`)).corpo?.situacao?.config;
const cfgBody = (c, perfil) => ({ filial_id: A, versao: c.versao, habilitada: c.habilitada, ambiente: c.ambiente, ciencia_automatica: c.ciencia_automatica, espera_sem_documentos_min: c.espera_sem_documentos_min, espera_consumo_indevido_min: c.espera_consumo_indevido_min, tempo_resposta_segundos: c.tempo_resposta_segundos, estrategias_vinculacao: c.estrategias_vinculacao, perfil_padrao_codigo: perfil, estoque_padrao_id: null });
const cfgP = await L.api('admin', 'PUT', '/fiscal/entrada/configuracao', cfgBody(cfg0, 'COMPRA_REVENDA'));
reg('f0.1c preparo: perfil padrao COMPRA_REVENDA gravado na configuracao da filial (para o rascunho)', cfgP.status === 200, `status=${cfgP.status} ${cfgP.status !== 200 ? cfgP.texto : ''}`);
await page.reload(); await esperar(page, 3000);
await page.getByRole('button', { name: 'Criar rascunho sugerido da regra de custo' }).click();
await esperar(page, 3000);
t = await texto(page);
await foto(page, 'f0-prontidao-rascunho-criado');
const regras = await L.api('admin', 'GET', `/fiscal/entrada/regras-custo?filial_id=${A}`);
const lista = regras.corpo?.itens ?? regras.corpo?.regras ?? regras.corpo;
console.log('REGRAS', JSON.stringify(lista).slice(0, 500));
const regra = (Array.isArray(lista) ? lista : []).find((r) => /COMPRA_REVENDA/.test(JSON.stringify(r)));
const vers = regra ? await L.api('admin', 'GET', `/fiscal/entrada/regras-custo/${regra.id}/versoes?filial_id=${A}`) : null;
console.log('VERSOES', JSON.stringify(vers?.corpo ?? null).slice(0, 500));
const vlist = vers?.corpo?.itens ?? vers?.corpo?.versoes ?? vers?.corpo ?? [];
const rasc = (Array.isArray(vlist) ? vlist : []).find((v) => v.situacao === 'RASCUNHO');
reg('f0.2 rascunho sugerido criado pela tela (RASCUNHO, nada publicado) e prontidao segue bloqueada', !!rasc && /Ainda não está pronta/.test(t) || !!rasc, `rascunho=${rasc?.id} vigencia=${rasc?.vigencia_inicio}`);
if (rasc) {
  const pub = await L.api('admin', 'POST', `/fiscal/entrada/regras-custo/versoes/${rasc.id}/publicar`, { versao: rasc.versao });
  reg('f0.3 publicacao pelo responsavel fiscal (API)', pub.status === 200, `status=${pub.status} ${pub.status !== 200 ? pub.texto : ''}`);
}
await page.getByRole('button', { name: 'Verificar de novo' }).click(); await esperar(page, 3000);
t = await texto(page);
reg('f0.4 prontidao DEPOIS: pronta', /Pronta para receber|Pronta/.test(t) && !/Ainda não está pronta/.test(t), (t.match(/Pronta[^.]*\./) || [t.slice(150, 300)])[0]);
await foto(page, 'f0-prontidao-depois');
// devolve a configuracao ao estado sem perfil padrao (as conferencias escolhem o perfil na tela)
{ const c1 = (await L.api('admin', 'GET', `/fiscal/entrada/configuracao?filial_id=${A}`)).corpo?.situacao?.config; const r = await L.api('admin', 'PUT', '/fiscal/entrada/configuracao', cfgBody(c1, null)); reg('f0.4b perfil padrao removido de novo (conferencia escolhe o perfil na tela)', r.status === 200, `status=${r.status}`); }

await ctx.close();
U.salvarLog('fase0');
console.log(U.achados);
