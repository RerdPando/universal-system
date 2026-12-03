// Para arquivos do backoffice cujo blob no HEAD MISTURA CRLF e LF: reconstrói o arquivo da working tree como
// HEAD + só as mudanças reais (git diff --ignore-space-at-eol -U0), mantendo o EOL original de cada linha
// inalterada; linhas novas recebem o EOL majoritário do HEAD. Uso: node eol-misto.cjs [--aplicar]
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const REPO = 'c:/rerd/foodsystem/foodsystem';
const aplicar = process.argv.includes('--aplicar');
const sh = (c) => execSync(c, { cwd: REPO, encoding: 'utf8', maxBuffer: 1 << 28 });
const lista = sh('git diff --name-only -- apps/restaurant/backoffice/src').split('\n').map((s) => s.trim()).filter(Boolean);
const linhas = (s) => s.match(/[^\n]*\n|[^\n]+$/g) || [];
let n = 0;
for (const rel of lista) {
  const abs = path.join(REPO, rel);
  if (!fs.existsSync(abs)) continue;
  const head = execSync(`git show HEAD:${rel}`, { cwd: REPO, maxBuffer: 1 << 28 }).toString('utf8');
  const crlf = (head.match(/\r\n/g) || []).length, lf = (head.match(/(?<!\r)\n/g) || []).length;
  if (!crlf || !lf) continue; // só arquivos mistos
  const maj = crlf >= lf ? '\r\n' : '\n';
  const patch = sh(`git diff --ignore-space-at-eol -U0 --no-color -- "${rel}"`);
  const hl = linhas(head);
  const out = [];
  let pos = 0; // índice (0-based) da próxima linha do HEAD ainda não copiada
  const re = /^@@ -(\d+)(?:,(\d+))? \+\d+(?:,\d+)? @@/;
  const pl = patch.split('\n');
  for (let i = 0; i < pl.length; i++) {
    const m = re.exec(pl[i]);
    if (!m) continue;
    const a = Number(m[1]), b = m[2] === undefined ? 1 : Number(m[2]);
    const ini = b === 0 ? a : a - 1; // com b=0 a inserção vem DEPOIS da linha a
    while (pos < ini) out.push(hl[pos++]);
    pos += b; // linhas removidas/substituídas do HEAD
    for (let j = i + 1; j < pl.length && !pl[j].startsWith('@@'); j++) {
      if (pl[j].startsWith('+')) out.push(pl[j].slice(1).replace(/\r$/, '') + maj);
      if (pl[j].startsWith('\\')) { const u = out.pop(); if (u !== undefined) out.push(u.replace(/\r?\n$/, '')); }
    }
  }
  while (pos < hl.length) out.push(hl[pos++]);
  const novo = out.join('');
  const atual = fs.readFileSync(abs, 'utf8');
  if (novo.replace(/\r\n/g, '\n') !== atual.replace(/\r\n/g, '\n')) { console.log(`ERRO conteúdo divergiria: ${rel} (não alterado)`); continue; }
  if (novo === atual) continue;
  n++;
  console.log(`${rel}: misto (CRLF ${crlf}/LF ${lf}) -> ${aplicar ? 'reconstruído' : 'precisa reconstruir'}`);
  if (aplicar) fs.writeFileSync(abs, novo, 'utf8');
}
console.log(`${n} arquivo(s) ${aplicar ? 'reconstruído(s)' : 'a reconstruir'}.`);
