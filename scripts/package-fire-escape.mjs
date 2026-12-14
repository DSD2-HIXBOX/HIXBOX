import {cp, copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {brotliCompressSync, constants} from 'node:zlib';
import {build} from 'vite';

const output = 'dist/fire-escape-desktop';
const modelFolder = 'models/explore';
const sourceModels = join('public', modelFolder);
const packagedModels = join(output, modelFolder);

await build({
  configFile: false,
  build: {outDir: output, rollupOptions: {input: 'fire-escape.html'}, copyPublicDir: false},
});
await mkdir(packagedModels, {recursive: true});
await Promise.all([
  copyFile(join(output, 'fire-escape.html'), join(output, 'index.html')),
  cp('public/audio', join(output, 'audio'), {recursive: true}),
  ...['collision.bin.gz', 'doors.json', 'navigation.json', 'elevator.json']
    .map(name => copyFile(join(sourceModels, name), join(packagedModels, name))),
  ...['serve-fire-escape.cjs', 'start-fire-escape.cmd']
    .map(name => copyFile(join('launcher/fire-escape', name), join(output, name))),
]);
const model = await readFile(join(sourceModels, 'render.glb'));
const compressed = brotliCompressSync(model, {
  params: {[constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_SIZE_HINT]: model.length},
});
await writeFile(join(packagedModels, 'render.glb.br'), compressed);
console.log('Windows fire escape package:', output);
