// Alinha a quebra de linha (CRLF/LF) de cada arquivo MODIFICADO do backoffice ao estilo do blob do HEAD.
// Uso: node alinhar-eol.cjs [--aplicar]   (sem a flag = só lista). Só mexe em EOL, nunca no conteúdo.
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const REPO = 'c:/rerd/foodsystem/foodsystem';
const aplicar = process.argv.includes('--aplicar');
const lista = execSync('git diff --name-only -- apps/restaurant/backoffice/src', { cwd: REPO, encoding: 'utf8' })
  .split('\n').map((s) => s.trim()).filter(Boolean);

const estilo = (buf) => {
  const s = buf.toString('latin1');
  const crlf = (s.match(/\r\n/g) || []).length;
  const lf = (s.match(/(?<!\r)\n/g) || []).length;
  if (crlf === 0 && lf === 0) return 'nenhum';
  return crlf > lf ? 'CRLF' : 'LF';
};

let ajustados = 0;
for (const rel of lista) {
  const abs = path.join(REPO, rel);
  if (!fs.existsSync(abs)) continue; // apagado (ex.: ui-v2.css)
  const head = execSync(`git show HEAD:${rel}`, { cwd: REPO, maxBuffer: 1 << 27 });
  const sHead = estilo(head);
  const wt = fs.readFileSync(abs);
  const sWt = estilo(wt);
  if (sHead === 'nenhum' || sWt === 'nenhum' || sHead === sWt) continue;
  console.log(`${rel}: HEAD=${sHead} WT=${sWt} -> ${aplicar ? 'convertendo para ' + sHead : 'precisa converter para ' + sHead}`);
  if (aplicar) {
    let txt = wt.toString('utf8').replace(/\r\n/g, '\n');
    if (sHead === 'CRLF') txt = txt.replace(/\n/g, '\r\n');
    fs.writeFileSync(abs, txt, 'utf8');
  }
  ajustados++;
}
console.log(`${ajustados} arquivo(s) ${aplicar ? 'convertido(s)' : 'a converter'} de ${lista.length} modificados.`);
