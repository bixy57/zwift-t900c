// Recopie depuis le dépôt V-lo-home (Vélo Maison) les fichiers du décor 3D, sans les modifier.
//   git clone --depth 1 https://github.com/bixy57/V-lo-home ../../V-lo-home
//   npm run synchro -- ../../V-lo-home && npm run build
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const from = resolve(process.argv[2] ?? join(root, '../../V-lo-home'));
if (!existsSync(join(from, 'src/world3d.ts'))) throw new Error(`V-lo-home introuvable dans ${from}`);

// on part du monde 3D et des vraies rues, puis on suit les imports ; le cycliste est remplacé par src/runner3d.ts
const skip = new Set(['rider3d']), todo = ['world3d', 'real'], done = new Set();
rmSync(join(root, 'velo'), { recursive: true, force: true });
mkdirSync(join(root, 'velo'), { recursive: true });
while (todo.length) {
  const name = todo.pop();
  if (done.has(name) || skip.has(name)) continue;
  done.add(name);
  const code = readFileSync(join(from, 'src', `${name}.ts`), 'utf8');
  writeFileSync(join(root, 'velo', `${name}.ts`), code);
  for (const m of code.matchAll(/^import (type )?[^;]*?from '\.\/([\w-]+)';/gm)) if (!m[1]) todo.push(m[2]);
}
rmSync(join(root, 'dist/tex'), { recursive: true, force: true });
cpSync(join(from, 'public/tex'), join(root, 'dist/tex'), { recursive: true });
const commit = execFileSync('git', ['-C', from, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
writeFileSync(join(root, 'velo/SOURCE.txt'), `https://github.com/bixy57/V-lo-home\ncommit ${commit}\nFichiers recopiés par tools/synchro.mjs : ne pas les modifier ici.\n`);
console.log(`${done.size} fichiers recopiés du commit ${commit.slice(0, 7)} :`, [...done].sort().join(', '));
