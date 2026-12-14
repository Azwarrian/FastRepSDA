// Uji materi Graph: BFS, Dijkstra, matriks jarak, dan perencanaan rute.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Graph, buildGraph } from '../public/js/sda/graph.js';
import { DEPOT, buildCampusGraph, groupReportsByNode, reportToNode } from '../public/js/sda/campus-graph.js';

/**
 * Graf contoh kecil dengan jawaban yang bisa dihitung tangan:
 *
 *   S --4-- A --1-- C
 *   |       |       |
 *   2       5       3
 *   |       |       |
 *   B ------+------ D        B--A = 5, B--D = 10
 *
 * Jalur terpendek S->C : S-A-C = 5  (bukan S-B-D-C = 2+10+3 = 15)
 */
function sampleGraph() {
  return buildGraph({
    vertices: [{ id: 'S' }, { id: 'A' }, { id: 'B' }, { id: 'C' }, { id: 'D' }],
    edges: [
      { from: 'S', to: 'A', minutes: 4 },
      { from: 'S', to: 'B', minutes: 2 },
      { from: 'A', to: 'C', minutes: 1 },
      { from: 'A', to: 'B', minutes: 5 },
      { from: 'B', to: 'D', minutes: 10 },
      { from: 'C', to: 'D', minutes: 3 },
    ],
  });
}

test('Graph mencatat jumlah simpul dan sisi dengan benar', () => {
  const g = sampleGraph();
  assert.equal(g.vertexCount, 5);
  assert.equal(g.edgeCount, 6, 'graf tak berarah: tiap sisi dihitung sekali');
  assert.equal(g.weight('S', 'A'), 4);
  assert.equal(g.weight('A', 'S'), 4, 'sisi tak berarah dapat ditempuh dua arah');
  assert.equal(g.weight('S', 'D'), undefined);
});

test('Graph menolak bobot negatif (syarat kebenaran Dijkstra)', () => {
  const g = new Graph();
  assert.throws(() => g.addEdge('X', 'Y', -1), RangeError);
});

test('BFS menghitung jumlah lompatan minimum, bukan bobot', () => {
  const { hops, order } = sampleGraph().bfs('S');
  assert.equal(hops.get('S'), 0);
  assert.equal(hops.get('A'), 1);
  assert.equal(hops.get('B'), 1);
  assert.equal(hops.get('C'), 2);
  assert.equal(hops.get('D'), 2, 'D dicapai lewat B (1 lompatan) + 1, walau bobotnya besar');
  assert.equal(order[0], 'S');
  assert.equal(order.length, 5, 'semua simpul terjangkau');
});

test('BFS tidak menjangkau komponen yang terputus', () => {
  const g = sampleGraph();
  g.addVertex('ISOLASI');
  const { hops } = g.bfs('S');
  assert.equal(hops.has('ISOLASI'), false);
});

test('Dijkstra menemukan jalur terpendek berbobot', () => {
  const g = sampleGraph();
  const { dist } = g.dijkstra('S');
  assert.equal(dist.get('S'), 0);
  assert.equal(dist.get('A'), 4);
  assert.equal(dist.get('B'), 2);
  assert.equal(dist.get('C'), 5, 'S-A-C = 4+1');
  assert.equal(dist.get('D'), 8, 'S-A-C-D = 4+1+3, lebih murah daripada S-B-D = 12');
});

test('shortestPath mengembalikan urutan simpul yang dilewati', () => {
  const { path, cost } = sampleGraph().shortestPath('S', 'D');
  assert.deepEqual(path, ['S', 'A', 'C', 'D']);
  assert.equal(cost, 8);
});

test('shortestPath menandai simpul yang tidak terhubung', () => {
  const g = sampleGraph();
  g.addVertex('ISOLASI');
  const res = g.shortestPath('S', 'ISOLASI');
  assert.equal(res.cost, Infinity);
  assert.deepEqual(res.path, []);
});

test('distanceMatrix simetris pada graf tak berarah', () => {
  const g = sampleGraph();
  const { nodes, matrix } = g.distanceMatrix(['S', 'C', 'D']);
  assert.deepEqual(nodes, ['S', 'C', 'D']);
  for (let i = 0; i < nodes.length; i += 1) {
    assert.equal(matrix[i][i], 0, 'jarak ke diri sendiri harus 0');
    for (let j = 0; j < nodes.length; j += 1) {
      assert.equal(matrix[i][j], matrix[j][i], `matriks tidak simetris di ${i},${j}`);
    }
  }
  assert.equal(matrix[0][2], 8);
});

// ---------------------------------------------------------------------
// Graf kampus FastRep
// ---------------------------------------------------------------------

test('Graf kampus terbentuk sesuai data gedung & lantai nyata', () => {
  const g = buildCampusGraph();
  // 1 pos + 1 taman + 7 lantai Gedung A + 6 lantai Gedung B = 15 simpul
  assert.equal(g.vertexCount, 15);
  assert.ok(g.has('A1') && g.has('A7') && g.has('B1') && g.has('B6'));
  assert.equal(g.has('A8'), false, 'Gedung A hanya punya 7 lantai');
  assert.equal(g.has('B7'), false, 'Gedung B hanya punya 6 lantai');
  assert.equal(g.meta('A3').label, 'Gedung A · Lantai 3');
});

test('Semua titik kampus terjangkau dari Pos Teknisi', () => {
  const g = buildCampusGraph();
  const { hops } = g.bfs(DEPOT);
  assert.equal(hops.size, g.vertexCount, 'tidak boleh ada lokasi yang terisolasi');
});

test('Dijkstra memilih tangga untuk naik satu lantai, lift untuk lantai tinggi', () => {
  const g = buildCampusGraph();
  const satuLantai = g.shortestPath('A1', 'A2');
  assert.equal(satuLantai.cost, 2.0, 'tangga (2,0 mnt) menang atas lift (1,8 + 0,3 = 2,1 mnt)');
  assert.deepEqual(satuLantai.path, ['A1', 'A2']);

  const lantaiTinggi = g.shortestPath('A1', 'A7');
  assert.ok(lantaiTinggi.cost < 7 * 2.0, 'lift harus mengalahkan 6 kali naik tangga');
  assert.ok(Math.abs(lantaiTinggi.cost - (1.8 + 0.3 * 6)) < 1e-9);
});

test('Lift rusak membuat Dijkstra beralih ke tangga (kasus FR-0022 "Lift A1")', () => {
  const normal = buildCampusGraph().shortestPath('A1', 'A7');
  const liftMati = buildCampusGraph({ liftA: false }).shortestPath('A1', 'A7');
  assert.ok(liftMati.cost > normal.cost, 'rute harus memanjang saat lift mati');
  assert.equal(liftMati.cost, 6 * 2.0, 'tanpa lift, enam kali naik tangga');
  assert.equal(liftMati.path.length, 7, 'melewati setiap lantai satu per satu');
  // Gedung B tidak terdampak
  assert.equal(buildCampusGraph({ liftA: false }).shortestPath('B1', 'B6').cost,
    buildCampusGraph().shortestPath('B1', 'B6').cost);
});

test('Perpindahan antar-gedung lewat koridor penghubung', () => {
  const g = buildCampusGraph();
  const { path, cost } = g.shortestPath('A1', 'B3');
  assert.equal(path[0], 'A1');
  assert.equal(path[path.length - 1], 'B3');
  assert.ok(path.includes('B1'), 'harus masuk lewat lobi Gedung B');
  assert.ok(cost > 3.0, 'minimal menempuh koridor A1-B1');
});

test('planRoute mengunjungi semua titik dan kembali ke pos', () => {
  const g = buildCampusGraph();
  const targets = ['A7', 'B3', 'TAMAN', 'A2'];
  const route = g.planRoute(DEPOT, targets, { returnToStart: true });

  assert.equal(route.order[0], DEPOT, 'berangkat dari pos');
  assert.equal(route.order[route.order.length - 1], DEPOT, 'kembali ke pos');
  for (const t of targets) assert.ok(route.order.includes(t), `titik ${t} terlewat`);
  assert.equal(route.unreachable.length, 0);
  assert.ok(route.totalMinutes > 0);
  assert.equal(route.legs.length, route.order.length - 1);

  // Total menit harus sama dengan jumlah tiap ruas.
  const sum = route.legs.reduce((s, l) => s + l.minutes, 0);
  assert.ok(Math.abs(sum - route.totalMinutes) < 1e-9);
});

test('planRoute tidak lebih buruk daripada urutan apa adanya', () => {
  const g = buildCampusGraph();
  // Urutan sengaja dibuat bolak-balik antar gedung agar 2-opt punya kerja.
  const targets = ['B6', 'A2', 'B2', 'A6', 'TAMAN'];
  const route = g.planRoute(DEPOT, targets, { returnToStart: true });

  const naive = [DEPOT, ...targets, DEPOT];
  let naiveCost = 0;
  for (let i = 0; i < naive.length - 1; i += 1) naiveCost += g.shortestPath(naive[i], naive[i + 1]).cost;

  assert.ok(route.totalMinutes <= naiveCost + 1e-9,
    `rute hasil optimasi (${route.totalMinutes}) tidak boleh lebih lama daripada urutan asal (${naiveCost})`);
});

test('planRoute menangani kasus batas: tanpa tujuan dan tujuan tak dikenal', () => {
  const g = buildCampusGraph();
  const kosong = g.planRoute(DEPOT, [], { returnToStart: true });
  assert.equal(kosong.totalMinutes, 0);
  assert.deepEqual(kosong.legs, []);

  const asing = g.planRoute(DEPOT, ['A3', 'GEDUNG-Z9'], { returnToStart: false });
  assert.deepEqual(asing.unreachable, ['GEDUNG-Z9']);
  assert.ok(asing.order.includes('A3'));

  assert.throws(() => g.planRoute('TIDAK-ADA', ['A1']), /tidak ada di graf/);
});

test('reportToNode memetakan laporan nyata ke simpul graf', () => {
  // Bentuk data persis seperti keluaran API FastRepRev (presentReport()).
  const fr0025 = { code: 'FR-0025', location: { building_code: 'A', floor: 'Lantai 7', room: 'Gym' } };
  const fr0019 = { code: 'FR-0019', location: { building_code: 'B', floor: 'Lantai 3', room: 'Ruang 306' } };
  const fr0024 = { code: 'FR-0024', location: { building_code: 'A', floor: 'Lantai 1', room: 'Taman & Area Terbuka' } };

  assert.equal(reportToNode(fr0025), 'A7');
  assert.equal(reportToNode(fr0019), 'B3');
  assert.equal(reportToNode(fr0024), 'TAMAN', 'area terbuka dipisah dari lobi lantai 1');

  // Bentuk kolom mentah (v_reports) juga harus dikenali.
  assert.equal(reportToNode({ building_code: 'A', floor_name: 'Lantai 2', room_name: 'Musholla' }), 'A2');
  assert.equal(reportToNode({ building_code: '', floor_name: '' }), null);
});

test('groupReportsByNode menggabungkan tiket satu lantai jadi satu kunjungan', () => {
  const reports = [
    { code: 'FR-0025', location: { building_code: 'A', floor: 'Lantai 7', room: 'Gym' } },
    { code: 'FR-0026', location: { building_code: 'A', floor: 'Lantai 7', room: 'Gym' } },
    { code: 'FR-0019', location: { building_code: 'B', floor: 'Lantai 3', room: 'Ruang 306' } },
  ];
  const map = groupReportsByNode(reports);
  assert.equal(map.size, 2, 'dua tiket di Lantai 7 hanya menghasilkan satu titik singgah');
  assert.equal(map.get('A7').length, 2);
  assert.equal(map.get('B3').length, 1);
});
