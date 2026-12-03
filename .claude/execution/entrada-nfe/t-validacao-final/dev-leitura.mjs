// PARTE 3: leituras (GET) no servelocal do DEV, em http://127.0.0.1:3000 (config local). Nunca producao.
// Credencial: o administrador de bootstrap da configuracao LOCAL do servidor (ADMIN_EMAIL/ADMIN_PASSWORD do .env do dev), lida em
// memoria e jamais impressa. UMA tentativa de login; se falhar, a parte para. Nao cria usuario nem altera senha.
// Uso: node dev-leitura.mjs [--alternar <filial_id>]   (a alternancia so roda com o id de uma filial de teste nao operacional)
import fs from 'node:fs';
const BASE = 'http://127.0.0.1:3000';
const env = Object.fromEntries(fs.readFileSync('C:/rerd/foodsystem/foodsystem/apps/restaurant/server/.env', 'utf8').split(/\r?\n/).filter((l) => /^\s*[A-Z_]+\s*=/.test(l)).map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
const get = async (t, c) => { const r = await fetch(BASE + c, { headers: { authorization: 'Bearer ' + t, connection: 'close' } }); const x = await r.text(); let j = null; try { j = JSON.parse(x); } catch {} return { status: r.status, corpo: j, texto: x.slice(0, 300) }; };
if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) { console.log('SEM CREDENCIAL DE DEV na configuracao local: parar a Parte 3'); process.exit(3); }
const rl = await fetch(BASE + '/autenticacao/entrar', { method: 'POST', headers: { 'content-type': 'application/json', connection: 'close' }, body: JSON.stringify({ login: env.ADMIN_EMAIL, senha: env.ADMIN_PASSWORD }) });
const tl = await rl.text(); let jl = null; try { jl = JSON.parse(tl); } catch {}
console.log('login status', rl.status, 'chaves da resposta:', Object.keys(jl ?? {}).join(','));
const token = jl?.token ?? jl?.accessToken ?? jl?.dados?.token;
if (rl.status !== 200 || !token) { console.log('login nao autorizado: PARAR a Parte 3 (nao criar usuario nem alterar senha). Texto:', tl.slice(0, 120).replace(env.ADMIN_EMAIL, '<email>')); process.exit(4); }
const usuario = jl?.usuario ?? jl?.dados?.usuario ?? {};
console.log('usuario autenticado: id', usuario.id, 'permissoes:', Array.isArray(usuario.permissoes) ? usuario.permissoes.length : '?');
// filiais acessiveis
let filiais = null;
for (const c of ['/filiais', '/filial', '/usuarios/me/filiais', '/autenticacao/eu']) { const r = await get(token, c); console.log('GET', c, r.status, r.texto.slice(0, 160).replace(env.ADMIN_EMAIL, '<email>')); if (r.status === 200 && Array.isArray(r.corpo)) { filiais = r.corpo; break; } if (r.status === 200 && Array.isArray(r.corpo?.filiais)) { filiais = r.corpo.filiais; break; } }
console.log('FILIAIS', JSON.stringify((filiais ?? []).map((f) => ({ id: f.id, nome: f.nome_fantasia ?? f.nome ?? f.razao_social, ativo: f.ativo ?? f.situacao })), null, 0));
for (const f of filiais ?? []) {
  const fl = await get(token, `/fiscal/entrada/caixa-nova?filial_id=${f.id}`);
  console.log('flag filial', f.id, fl.status, JSON.stringify(fl.corpo ?? fl.texto));
  const pr = await get(token, `/fiscal/entrada/prontidao-conferencia?filial_id=${f.id}`);
  console.log('prontidao filial', f.id, pr.status, pr.corpo ? `pronta=${pr.corpo.pronta} bloqueios=${pr.corpo.resumo?.bloqueios}` : pr.texto);
  const ct = await get(token, `/fiscal/entrada/documentos?filial_id=${f.id}&grupo=precisa_acao&limite=1&pagina=1`);
  console.log('lista precisa_acao filial', f.id, ct.status, ct.corpo ? `total=${ct.corpo.total}` : ct.texto);
  const ac = await get(token, `/fiscal/entrada/integracao?filial_id=${f.id}&limite=1&pagina=1`);
  console.log('acompanhamento filial', f.id, ac.status, ac.corpo ? `total=${ac.corpo.total ?? (ac.corpo.itens ?? []).length}` : ac.texto);
}
