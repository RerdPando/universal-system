// Contraste WCAG 2.x dos pares de tokens do Backoffice (src/estilos/tokens.css).
// Uso: node contraste.mjs   (lê os hex direto do tokens.css; falha com exit 1 se algum par obrigatório reprovar)
import { readFileSync } from 'node:fs';

const CSS = 'c:/rerd/foodsystem/foodsystem/apps/restaurant/backoffice/src/estilos/tokens.css';
const css = readFileSync(CSS, 'utf8');
const tok = {};
for (const m of css.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) tok[m[1]] = m[2];

const lin = (c) => {
  c /= 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const lum = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
// mistura rgba(branco, a) sobre um fundo opaco
const mix = (fg, bg, a) => {
  const f = parseInt(fg.slice(1), 16), b = parseInt(bg.slice(1), 16);
  const ch = (s) => Math.round(((f >> s) & 255) * a + ((b >> s) & 255) * (1 - a));
  return '#' + [16, 8, 0].map((s) => ch(s).toString(16).padStart(2, '0')).join('');
};

const T = (k) => {
  if (!tok[k]) throw new Error('token ausente: ' + k);
  return tok[k];
};
const sidebarAtivoTopo = T('sidebar-active-top');
const sidebarAtivo = T('sidebar-active-bottom');
const sidebarHover = mix('#ffffff', T('sidebar-bg'), 0.06);
const cardBase = '#f6f5f3'; // base do gradiente --surface-raised
const heroClaro = '#3b3837'; // ponto mais claro do --surface-hero

// [descrição, fg, bg, mínimo]
const pares = [
  ['texto primário / canvas', T('text-primary'), T('background'), 4.5],
  ['texto primário / surface', T('text-primary'), T('surface'), 4.5],
  ['texto secundário / surface', T('text-secondary'), T('surface'), 4.5],
  ['texto secundário / canvas', T('text-secondary'), T('background'), 4.5],
  ['texto secundário / surface-subtle', T('text-secondary'), T('surface-subtle'), 4.5],
  ['texto secundário / surface-secondary', T('text-secondary'), T('surface-secondary'), 4.5],
  ['texto muted / surface', T('text-muted'), T('surface'), 4.5],
  ['texto muted / canvas', T('text-muted'), T('background'), 4.5],
  ['texto muted / surface-subtle', T('text-muted'), T('surface-subtle'), 4.5],
  ['texto muted / surface-secondary', T('text-muted'), T('surface-secondary'), 4.5],
  ['text-inverse / primary-action (botão grafite)', T('text-inverse'), T('primary-action'), 4.5],
  ['branco / primary-action-hover', '#ffffff', T('primary-action-hover'), 4.5],
  ['branco / primary-action-pressed', '#ffffff', T('primary-action-pressed'), 4.5],
  ['primary-text / surface', T('primary-text'), T('surface'), 4.5],
  ['primary-text / primary-light', T('primary-text'), T('primary-light'), 4.5],
  ['primary-text / surface-secondary', T('primary-text'), T('surface-secondary'), 4.5],
  ['success-text / success-light', T('success-text'), T('success-light'), 4.5],
  ['warning-text / warning-light', T('warning-text'), T('warning-light'), 4.5],
  ['danger-text / danger-light', T('danger-text'), T('danger-light'), 4.5],
  ['danger-text / surface', T('danger-text'), T('surface'), 4.5],
  ['info-text / info-light', T('info-text'), T('info-light'), 4.5],
  ['sidebar-text / sidebar-bg', T('sidebar-text'), T('sidebar-bg'), 4.5],
  ['sidebar-text-muted / sidebar-bg', T('sidebar-text-muted'), T('sidebar-bg'), 4.5],
  ['text-inverse / pílula ativa (base)', T('text-inverse'), sidebarAtivo, 4.5],
  ['text-inverse / pílula ativa (topo)', T('text-inverse'), sidebarAtivoTopo, 4.5],
  ['sidebar-text / sidebar hover (6% branco)', T('sidebar-text'), sidebarHover, 4.5],
  ['sidebar-text / sidebar-bg-deep', T('sidebar-text'), T('sidebar-bg-deep'), 4.5],
  ['sidebar-text-muted / sidebar-bg-deep', T('sidebar-text-muted'), T('sidebar-bg-deep'), 4.5],
  ['texto primário / base do card elevado', T('text-primary'), cardBase, 4.5],
  ['texto secundário / base do card elevado', T('text-secondary'), cardBase, 4.5],
  ['texto muted / base do card elevado', T('text-muted'), cardBase, 4.5],
  ['texto primário / campo recuado', T('text-primary'), T('surface-inset'), 4.5],
  ['texto muted / campo recuado (placeholder)', T('text-muted'), T('surface-inset'), 4.5],
  ['action-light-text / action-light (CTA claro)', T('action-light-text'), T('action-light'), 4.5],
  ['text-inverse / hero (ponto mais claro)', T('text-inverse'), heroClaro, 4.5],
  ['sidebar-text-muted / hero (ponto mais claro)', T('sidebar-text-muted'), heroClaro, 4.5],
  ['text-inverse / primary-light? (não usado) -> primary-text / primary-light', T('primary-text'), T('primary-light'), 4.5],
  ['branco / danger-solid (confirmar crítico)', '#ffffff', T('danger-solid'), 4.5],
  ['branco / danger-solid-hover', '#ffffff', T('danger-solid-hover'), 4.5],
  ['branco / danger-solid-pressed', '#ffffff', T('danger-solid-pressed'), 4.5],
  ['danger-text / danger-soft-hover', T('danger-text'), T('danger-soft-hover'), 4.5],
  ['danger-text / danger-soft-pressed', T('danger-text'), T('danger-soft-pressed'), 4.5],
  // não textual (1.4.11): contorno de campo, foco
  ['border-control / surface (não textual)', T('border-control'), T('surface'), 3],
  ['border-control / canvas (não textual)', T('border-control'), T('background'), 3],
  ['focus-ring / surface (não textual)', T('focus-ring'), T('surface'), 3],
  ['focus-ring / canvas (não textual)', T('focus-ring'), T('background'), 3],
  ['focus-ring-on-dark / sidebar-bg (não textual)', T('focus-ring-on-dark'), T('sidebar-bg'), 3],
  ['focus-ring-on-dark / primary-action (botão grafite)', T('focus-ring-on-dark'), T('primary-action'), 3],
  ['primary-action / surface (borda ativa não textual)', T('primary-action'), T('surface'), 3],
  ['border-control / campo recuado (não textual)', T('border-control'), T('surface-inset'), 3],
  ['border-control / base do card (não textual)', T('border-control'), cardBase, 3],
  ['focus-ring / base do card (não textual)', T('focus-ring'), cardBase, 3],
  ['focus-ring-on-dark / hero (não textual)', T('focus-ring-on-dark'), heroClaro, 3],
  ['focus-ring-on-dark / pílula ativa topo (não textual)', T('focus-ring-on-dark'), sidebarAtivoTopo, 3],
  ['primary-action / surface-secondary (seleção grafite)', T('primary-action'), T('surface-secondary'), 3],
];

let falhas = 0;
for (const [d, fg, bg, min] of pares) {
  const r = ratio(fg, bg);
  const ok = r >= min;
  if (!ok) falhas++;
  console.log(`${ok ? 'OK  ' : 'FALHA'} ${r.toFixed(2).padStart(5)}:1 (mín ${min})  ${d}  [${fg} sobre ${bg}]`);
}
console.log(falhas ? `\n${falhas} par(es) reprovado(s)` : '\nTodos os pares passam.');
process.exit(falhas ? 1 : 0);
