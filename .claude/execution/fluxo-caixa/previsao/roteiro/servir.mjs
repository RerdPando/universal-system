// Servidor estático do build dev-local + repasse de /api para a API do roteiro (remove o prefixo /api).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const RAIZ = path.resolve(process.env.RAIZ_BUILD ?? 'build/local/backoffice');
const PORTA = Number(process.env.PORTA ?? 5517);
const API = Number(process.env.PORTA_API ?? 3517);
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2' };
http
  .createServer((req, res) => {
    if (req.url.startsWith('/api/')) {
      const p = http.request({ host: '127.0.0.1', port: API, path: req.url.slice(4), method: req.method, headers: req.headers }, (r) => {
        res.writeHead(r.statusCode, r.headers);
        r.pipe(res);
      });
      p.on('error', () => {
        res.writeHead(502);
        res.end('{"erro":"api fora"}');
      });
      req.pipe(p);
      return;
    }
    let f = path.join(RAIZ, decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(RAIZ) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(RAIZ, 'index.html');
    res.writeHead(200, { 'content-type': TIPOS[path.extname(f)] ?? 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  })
  .listen(PORTA, '127.0.0.1', () => console.log('estatico', PORTA));
