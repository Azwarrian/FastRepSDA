// Server statis untuk harness demo FastRepSDA.
// Menyajikan folder public/ apa adanya. Tidak ada backend: modul
// sda/data-source.js akan gagal menghubungi /api lalu otomatis memakai
// snapshot data nyata di public/data/fastrep-snapshot.js.
//
// Jalankan:  npm run dev   ->  http://localhost:4000
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const publicDir = path.join(root, 'public');
const PORT = Number(process.env.PORT || 4000);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  // Tidak ada API di harness demo: balas 404 secara eksplisit supaya
  // data-source.js langsung jatuh ke snapshot tanpa menunggu timeout.
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: 'Harness demo tidak menyediakan API. Memakai snapshot data nyata.' }));
  }

  let file = path.normalize(path.join(publicDir, decodeURIComponent(url.pathname)));
  if (!file.startsWith(publicDir)) { res.statusCode = 403; return res.end('Forbidden'); }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) file = path.join(publicDir, 'index.html');

  res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'no-store');
  return fs.createReadStream(file).pipe(res);
}).listen(PORT, () => {
  console.log(`FastRepSDA (demo) berjalan di http://localhost:${PORT}`);
  console.log('Data: snapshot 26 laporan nyata FastRep (API tidak tersedia di harness ini).');
});
