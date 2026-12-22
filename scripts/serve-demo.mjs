import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, sep } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', jpg: 'image/jpeg' };
createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const path = resolve(root, `.${pathname.endsWith('/') ? `${pathname}index.html` : pathname}`);
    if (!path.startsWith(root.endsWith(sep) ? root : `${root}${sep}`) || !/\.(html|css|js|json|png|jpg)$/.test(path)) {
      response.writeHead(404).end('Not found'); return;
    }
    const contentType = mime[path.split('.').pop()];
    response.writeHead(200, { 'Content-Type': contentType.startsWith('image/') ? contentType : `${contentType}; charset=utf-8`, 'Cache-Control': 'no-store' });
    response.end(await readFile(path));
  } catch { response.writeHead(404).end('Not found'); }
}).listen(4173, '127.0.0.1', () => console.log('Hoverlight lab: http://127.0.0.1:4173/demo/'));
