// build.mjs — v2 packager: vendor three.js (plain script) + game modules (module script)
// inlined into one double-clickable HTML. Import/export discipline per CLAUDE.md.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ORDER = ['core2.mjs', 'render3.mjs', 'audio2.mjs', 'shell2.mjs'];

let js = '';
for (const f of ORDER) {
  const src = readFileSync(join(root, 'src', f), 'utf8')
    .replace(/^import .*$/gm, '')
    .replace(/^export /gm, '');
  js += `\n// ===== src/${f} =====\n${src}\n`;
}
if (/^import |[^.]import\s*\(/m.test(js)) throw new Error('unstripped import remains');

const three = readFileSync(join(root, 'vendor', 'three.min.js'), 'utf8');
const html = readFileSync(join(root, 'index2.html'), 'utf8');

let out = html.replace(
  '<script src="vendor/three.min.js"></script>',
  () => `<script>\n${three}\n</script>`
);
if (out === html) throw new Error('three script tag not found in index2.html');
const beforeGame = out;
out = out.replace(
  '<script type="module" src="src/shell2.mjs"></script>',
  () => `<script type="module">\n'use strict';\n${js}\n</script>`
);
if (out === beforeGame) throw new Error('game script tag not found in index2.html');

// smoke: UMD three must come BEFORE the module game script (codex review #2)
const iThree = out.indexOf('THREE.WebGLRenderer'); // usage in game code
const iDef = out.indexOf('<script>');
if (iDef === -1 || out.indexOf('<script type="module">') < iDef) throw new Error('script order wrong: three must precede game module');

const targets = [
  join(root, '..', '成片-交付', '坦克大战家园版.html'),
  join(root, 'dist', 'tank-homestead.html'), // in-repo copy for the public GitHub release
];
for (const t of targets) { mkdirSync(dirname(t), { recursive: true }); writeFileSync(t, out); }
console.log(`built ${(out.length / 1024).toFixed(0)}KB ->`, targets.join(', '));
