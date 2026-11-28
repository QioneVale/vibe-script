import { readFileSync, writeFileSync, existsSync, copyFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const base = dirname(fileURLToPath(import.meta.url));
const read = f => readFileSync(join(base, f), 'utf8');

const html = [
  read('part1.html'),
  read('part2.html'),
  '<script>',
  read('core.js'),
  read('views.js'),
  read('boot.js'),
  '</script>',
  '</body>',
  '</html>'
].join('\n');

mkdirSync(join(base, '..', 'public'), { recursive: true });

const capSrc = join(base, '..', 'node_modules', '@capacitor', 'core', 'dist', 'capacitor.js');
if (existsSync(capSrc)) copyFileSync(capSrc, join(base, '..', 'public', 'capacitor.js'));

const out = join(base, '..', 'public', 'index.html');
writeFileSync(out, html, 'utf8');
console.log('built →', out, html.length, 'chars');
