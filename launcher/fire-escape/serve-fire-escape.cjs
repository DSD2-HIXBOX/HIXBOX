const { createServer } = require('node:http');
const { createReadStream, statSync, existsSync } = require('node:fs');
const { extname, resolve, sep } = require('node:path');
const { execFile } = require('node:child_process');

const { createBrotliDecompress } = require('node:zlib');
const { pipeline } = require('node:stream');

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.png': 'image/png',
  '.jpeg': 'image/jpeg',
};

const server = createServer((request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const path = resolve(__dirname, '.' + (pathname.endsWith('/') ? pathname + 'index.html' : pathname));
    if (!path.startsWith(__dirname + sep) || ['.cmd', '.cjs'].includes(extname(path))) {
      response.writeHead(404).end();
      return;
    }
    if (pathname === '/models/explore/render.glb' && existsSync(path + '.br')) {
      const compressedPath = path + '.br';
      const acceptsBrotli = /(?:^|,)\s*br\s*(?:,|$)/i.test(request.headers['accept-encoding'] || '');
      const headers = {'Content-Type': types['.glb'], 'Vary': 'Accept-Encoding'};
      if (acceptsBrotli) {
        headers['Content-Encoding'] = 'br';
        headers['Content-Length'] = statSync(compressedPath).size;
      }
      response.writeHead(200, headers);
      if (request.method === 'HEAD') response.end();
      else if (acceptsBrotli) pipeline(createReadStream(compressedPath), response, () => {});
      else pipeline(createReadStream(compressedPath), createBrotliDecompress(), response, () => {});
      return;
    }
    const stat = statSync(path);
    if (!stat.isFile()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      'Content-Type': types[extname(path)] ?? 'application/octet-stream',
      'Content-Length': stat.size,
    });
    if (request.method === 'HEAD') response.end();
    else {
      const contents = createReadStream(path);
      response.on('close', () => contents.destroy());
      contents.on('error', () => response.destroy()).pipe(response);
    }
  } catch {
    response.writeHead(404).end();
  }
});

server.listen(0, '127.0.0.1', () => {
  const url = 'http://127.0.0.1:' + server.address().port + '/fire-escape.html';
  console.log(url);
  console.log('Keep this window open while playing.');
  if (!process.argv.includes('--no-browser')) execFile('explorer.exe', [url]);
});
