/* ============================================================
   Local preview server for the client prototypes. No dependencies.

     node serve.mjs          http://localhost:8090
     node serve.mjs 3000     another port

   Serves this folder as static files, on this machine only.
   The same files also answer under /prototypes/, which is where
   they live on aycit.org, so absolute links built for the hosted
   copy (the Meridian web export) work here too.

   Not part of the hosted zip: build.ps1 leaves it out.
   ============================================================ */
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PORT = Number(process.argv[2]) || 8090;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.js':   'text/javascript; charset=utf-8',
  '.mjs':  'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.svg':  'image/svg+xml',
  '.ico':  'image/x-icon',
  '.pdf':  'application/pdf',
  '.ttf':  'font/ttf',
  '.woff2': 'font/woff2',
  '.txt':  'text/plain; charset=utf-8'
};

/* dotfiles and the dev tooling are never served */
const HIDDEN = /(^|\/)\.|(^|\/)(serve\.mjs|build\.ps1)$|\.zip$/i;

function send(res, code, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

async function isFile(p) { return (await stat(p).catch(() => null))?.isFile(); }

http.createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');

    let path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path === '/prototypes') path = '/prototypes/';
    if (path.startsWith('/prototypes/')) path = path.slice('/prototypes'.length);
    if (HIDDEN.test(path)) return send(res, 404, 'Not found');

    let file = resolve(join(ROOT, path));
    if (file !== ROOT && !file.startsWith(ROOT + sep)) return send(res, 404, 'Not found');

    /* folder -> index.html, and extensionless -> .html (static exports) */
    if (path.endsWith('/')) file = join(file, 'index.html');
    else if (!(await isFile(file))) {
      if (await isFile(file + '.html')) file += '.html';
      else if (await isFile(join(file, 'index.html'))) {
        res.writeHead(301, { Location: req.url.replace(/(\?|$)/, '/$1') });
        return res.end();
      }
    }
    if (!(await isFile(file))) return send(res, 404, 'Not found');

    const type = TYPES[extname(file).toLowerCase()] || 'application/octet-stream';
    send(res, 200, req.method === 'HEAD' ? '' : await readFile(file), type);
  } catch (err) {
    console.error(err);
    send(res, 500, 'Server error');
  }
}).listen(PORT, '127.0.0.1', () => {
  console.log(`prototypes preview: http://localhost:${PORT}/   (Ctrl+C to stop)`);
});
