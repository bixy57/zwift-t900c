// Fabrique dist/decor.js et inscrit son empreinte dans index.html, pour que les téléphones prennent toujours la bonne version.
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { adapt } from './adapt.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const velo = {
  name: 'velo',
  setup(b) {
    b.onResolve({ filter: /^\.\/rider3d$/ }, () => ({ path: join(root, 'src/runner3d.ts') }));
    b.onLoad({ filter: /[\\/]velo[\\/][\w-]+\.ts$/ }, (a) => ({ contents: adapt(basename(a.path, '.ts'), readFileSync(a.path, 'utf8')), loader: 'ts' }));
  },
};
await build({ entryPoints: [join(root, 'src/decor.ts')], outfile: join(root, 'dist/decor.js'), bundle: true, format: 'esm', minify: true, target: ['chrome100', 'safari16'], plugins: [velo], logLevel: 'info' });

const page = join(root, '../index.html'), hash = createHash('sha256').update(readFileSync(join(root, 'dist/decor.js'))).update(readFileSync(join(root, 'dist/parcours.json'))).digest('hex').slice(0, 10);
const html = readFileSync(page, 'utf8'), re = /(const DECOR_VERSION = ')[^']*'/;
if (!re.test(html)) throw new Error('DECOR_VERSION introuvable dans index.html');
writeFileSync(page, html.replace(re, `$1${hash}'`));
console.log('version', hash);
