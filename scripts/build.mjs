// build.mjs — zero-dep packager: inline all src modules into one double-clickable HTML.
// Discipline it relies on (see CLAUDE.md): imports only as whole `import ... from './x.mjs'`
// lines; exports only as `export const/function/class` prefixes; no name collisions across files.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ORDER = ['core.mjs', 'levels.mjs', 'sprites.mjs', 'render.mjs', 'audio.mjs', 'shell.mjs'];

let js = '';
for (const f of ORDER) {
  const src = readFileSync(join(root, 'src', f), 'utf8')
    .replace(/^import .*$/gm, '')
    .replace(/^export /gm, '');
  js += `\n// ===== src/${f} =====\n${src}\n`;
}
if (/^import |[^.]import\s*\(/m.test(js)) throw new Error('unstripped import remains');

const html = readFileSync(join(root, 'index.html'), 'utf8');
const out = html.replace(
  /<script type="module" src="src\/shell\.mjs"><\/script>/,
  `<script type="module">\n'use strict';\n${js}\n</script>`
);
if (out === html) throw new Error('script tag not found in index.html');

const targets = [
  join(root, '..', '成片-交付', '坦克大战.html'),
];
for (const t of targets) { mkdirSync(dirname(t), { recursive: true }); writeFileSync(t, out); }
console.log(`built ${(out.length / 1024).toFixed(0)}KB ->`, targets.join(', '));
