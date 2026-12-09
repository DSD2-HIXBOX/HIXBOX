import { spawnSync } from 'node:child_process';
import { closeSync, cpSync, openSync, readSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const lobby = fileURLToPath(new URL('../', import.meta.url));
for (const file of [`${root}public/models/explore/render.glb`, `${lobby}hero-school.glb`]) {
  const header = Buffer.alloc(4);
  const fd = openSync(file);
  try { readSync(fd, header, 0, header.length, 0); }
  finally { closeSync(fd); }
  if (header.toString() !== 'glTF') throw new Error(`Run git lfs pull before building: ${file}`);
}

function run(cwd, args) {
  const result = spawnSync('npm', args, { cwd, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run(lobby, ['run', 'build', '--', '--base', './']);
run(root, ['exec', '--', 'vite', 'build', '--config', 'main-page/scripts/school-build.config.js']);
cpSync(`${root}outputs/github-school/site`, `${lobby}dist/school`, { recursive: true });
