// Cek sintaks semua berkas JS tanpa menjalankannya — npm run check
// Mengikuti konvensi skrip yang sama di repo FastRepRev.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const files = [];
const walk = (dir) => {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules' && !e.name.startsWith('.')) walk(p); }
    else if (/\.m?js$/.test(e.name)) files.push(p);
  }
};

['public/js', 'public/data', 'scripts', 'test'].forEach((d) => walk(path.join(root, d)));
for (const f of files) execFileSync(process.execPath, ['--check', f], { stdio: 'inherit' });
console.log(`OK — ${files.length} berkas JS lolos cek sintaks`);
