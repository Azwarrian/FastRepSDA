// =====================================================================
// Pengukuran kompleksitas empiris — npm run bench
// =====================================================================
// Membuktikan bahwa jumlah operasi nyata mengikuti kelas kompleksitas yang
// diklaim di komentar kode, dengan cara menaikkan n dan melihat rasio
// pertumbuhannya. Angka yang dicetak skrip ini dipakai di tabel bagian
// "Analisis Kompleksitas" pada docs/02-laporan-sda.md.
// =====================================================================

import { binarySearchByCode, linearSearchByCode, sequentialSearch } from '../public/js/sda/search.js';
import { countComparisons, sortBy } from '../public/js/sda/sort.js';
import { PriorityQueue, Queue } from '../public/js/sda/queue.js';
import { buildCampusGraph, DEPOT } from '../public/js/sda/campus-graph.js';

const URG = ['rendah', 'sedang', 'tinggi'];
const pad = (s, n) => String(s).padStart(n);

/** Bangkitkan n tiket sintetis berbentuk sama dengan keluaran API FastRep. */
function makeReports(n) {
  const out = new Array(n);
  for (let i = 0; i < n; i += 1) {
    out[i] = {
      code: `FR-${String(i + 1).padStart(6, '0')}`,
      item_name: `Barang uji ${i}`,
      urgency: URG[(i * 7) % 3],
      status: 'menunggu',
      created_at: new Date(2026, 0, 1 + ((i * 13) % 330)).toISOString(),
      votes: { segera: i % 6, cukup: 0, baru: 0, total: i % 6 },
      location: { building: 'Gedung A', building_code: 'A', floor: `Lantai ${1 + (i % 7)}`, room: `Ruang ${i}` },
    };
  }
  return out;
}

const time = (fn) => { const t = process.hrtime.bigint(); fn(); return Number(process.hrtime.bigint() - t) / 1e6; };

console.log('\n=== 1. SEARCHING: binary search O(log n) vs sequential O(n) ===');
console.log('        n |  binary |  linear | rasio | log2(n)');
for (const n of [100, 1000, 10000, 100000, 1000000]) {
  const data = sortBy(makeReports(n), 'kode');
  const target = data[data.length - 1].code;          // kasus terburuk sequential
  const b = binarySearchByCode(data, target).comparisons;
  const l = linearSearchByCode(data, target).comparisons;
  console.log(`${pad(n, 9)} | ${pad(b, 7)} | ${pad(l, 7)} | ${pad(Math.round(l / b), 5)} | ${pad(Math.ceil(Math.log2(n)), 7)}`);
}

console.log('\n=== 2. SORTING: jumlah perbandingan per algoritma ===');
console.log('        n |   merge |   quick |   insertion |  n·log2n |          n²');
for (const n of [100, 500, 1000, 5000, 20000]) {
  const data = makeReports(n);
  const m = countComparisons(data, 'urgensi', 'merge');
  const q = countComparisons(data, 'urgensi', 'quick');
  const ins = n <= 20000 ? countComparisons(data, 'urgensi', 'insertion') : null;
  console.log(`${pad(n, 9)} | ${pad(m, 7)} | ${pad(q, 7)} | ${pad(ins ?? '-', 11)} | ${pad(Math.ceil(n * Math.log2(n)), 8)} | ${pad(n * n, 11)}`);
}

console.log('\n=== 3. SORTING: data sudah terurut (uji kemerosotan quick sort) ===');
console.log('        n |   merge |   quick | insertion');
for (const n of [1000, 5000, 20000]) {
  const data = sortBy(makeReports(n), 'kode');        // sudah terurut kode
  console.log(`${pad(n, 9)} | ${pad(countComparisons(data, 'kode', 'merge'), 7)} | ${pad(countComparisons(data, 'kode', 'quick'), 7)} | ${pad(countComparisons(data, 'kode', 'insertion'), 9)}`);
}

console.log('\n=== 4. QUEUE: FIFO O(1) vs prioritas O(log n) ===');
console.log('        n |  FIFO ms | Prioritas ms');
for (const n of [1000, 10000, 100000, 500000]) {
  const data = makeReports(n);
  const fifoMs = time(() => {
    const q = new Queue();
    for (const r of data) q.enqueue(r);
    while (!q.isEmpty) q.dequeue();
  });
  const prioMs = time(() => {
    const q = new PriorityQueue();
    for (const r of data) q.enqueue(r);
    while (!q.isEmpty) q.dequeue();
  });
  console.log(`${pad(n, 9)} | ${pad(fifoMs.toFixed(1), 8)} | ${pad(prioMs.toFixed(1), 12)}`);
}

console.log('\n=== 5. QUEUE: circular buffer vs Array#shift() (O(1) vs O(n)) ===');
console.log('        n | circular ms | shift() ms');
for (const n of [10000, 50000, 200000]) {
  const circ = time(() => {
    const q = new Queue();
    for (let i = 0; i < n; i += 1) q.enqueue(i);
    while (!q.isEmpty) q.dequeue();
  });
  const shift = time(() => {
    const a = [];
    for (let i = 0; i < n; i += 1) a.push(i);
    while (a.length) a.shift();
  });
  console.log(`${pad(n, 9)} | ${pad(circ.toFixed(1), 11)} | ${pad(shift.toFixed(1), 10)}`);
}

console.log('\n=== 6. GRAPH: Dijkstra + perencanaan rute pada graf kampus ===');
const graph = buildCampusGraph();
console.log(`Graf kampus: ${graph.vertexCount} simpul, ${graph.edgeCount} sisi`);
console.log(' titik k |  ms   | total menit | tanpa optimasi | hemat');
// Urutan tujuan sengaja dibuat MEMANTUL antar gedung dan antar lantai,
// karena begitulah batch keluar dari antrean prioritas: diurutkan menurut
// urgensi tiket, sama sekali tidak mempertimbangkan letak geografisnya.
// Inilah kondisi nyata yang harus diperbaiki oleh perencanaan rute.
const bouncing = ['A7', 'B2', 'A2', 'B6', 'TAMAN', 'A5', 'B3', 'A1', 'B5', 'A4', 'B1', 'A6', 'B4', 'A3'];
for (const k of [2, 4, 6, 8, 10, 14]) {
  const targets = bouncing.slice(0, Math.min(k, bouncing.length));
  let route;
  const ms = time(() => { route = graph.planRoute(DEPOT, targets, { returnToStart: true }); });
  const naive = [DEPOT, ...targets, DEPOT];
  let naiveMin = 0;
  for (let i = 0; i < naive.length - 1; i += 1) naiveMin += graph.shortestPath(naive[i], naive[i + 1]).cost;
  const hemat = naiveMin - route.totalMinutes;
  console.log(`${pad(targets.length, 8)} | ${pad(ms.toFixed(2), 5)} | ${pad(route.totalMinutes.toFixed(1), 11)} | ${pad(naiveMin.toFixed(1), 14)} | ${pad(hemat.toFixed(1), 5)}`);
}

console.log('\n=== 7. SEARCHING: sequential search kata kunci O(n·m) ===');
console.log('        n |  cocok |  ms');
for (const n of [1000, 10000, 100000]) {
  const data = makeReports(n);
  let res;
  const ms = time(() => { res = sequentialSearch(data, 'barang uji'); });
  console.log(`${pad(n, 9)} | ${pad(res.items.length, 6)} | ${pad(ms.toFixed(1), 4)}`);
}

console.log('\nSelesai. Angka waktu bergantung mesin; yang penting adalah pola pertumbuhannya.\n');
