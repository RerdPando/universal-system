// Procura mojibake (UTF-8 lido como Latin-1/CP1252) nos arquivos modificados do backoffice, comparando com o HEAD.
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const REPO = 'c:/rerd/foodsystem/foodsystem';
const lista = execSync('git diff --name-only -- apps/restaurant/backoffice/src', { cwd: REPO, encoding: 'utf8' })
  .split('\n').map((s) => s.trim()).filter(Boolean);
// sequências típicas: Ã seguido de símbolo (Ã§ Ã£ Ã© Ã¡ Ãª Ã³ Ãº Ã­ Ã´ Ã¢ Ã ), â€” â€“ â€œ â€ , �
const RE = /(Ã[\u0080-\u00BF\u00A0-\u00FF€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]|â€[\u0080-\u00BF“”™œ”–—¦¢]|\uFFFD)/g;
let ruins = 0;
for (const rel of lista) {
  const abs = path.join(REPO, rel);
  if (!fs.existsSync(abs)) continue;
  const wt = fs.readFileSync(abs, 'utf8');
  let head = '';
  try { head = execSync(`git show HEAD:${rel}`, { cwd: REPO, maxBuffer: 1 << 27, encoding: 'utf8' }); } catch { continue; }
  const nWt = (wt.match(RE) || []).length;
  const nHead = (head.match(RE) || []).length;
  if (nWt > nHead) {
    ruins++;
    const linhas = wt.split(/\r?\n/).map((l, i) => [i + 1, l]).filter(([, l]) => RE.test(l) && (RE.lastIndex = 0, true)).slice(0, 3);
    console.log(`${rel}: mojibake HEAD=${nHead} WT=${nWt}`);
    for (const [n, l] of linhas) console.log(`   ${n}: ${l.trim().slice(0, 100)}`);
  }
}
console.log(ruins ? `${ruins} arquivo(s) com mojibake NOVO.` : 'Nenhum mojibake novo nos arquivos modificados.');
