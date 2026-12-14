// Uji materi Searching & Sorting, plus alur terpadu pipeline.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  binarySearchByCode, buildIndex, buildReportIndexes, linearSearchByCode,
  normalizeCode, searchReports, sequentialSearch,
} from '../public/js/sda/search.js';
import {
  COMPARATORS, compareCode, countComparisons, insertionSort, mergeSort, quickSort, sortBy,
} from '../public/js/sda/sort.js';
import { createPipeline, runPipeline } from '../public/js/sda/pipeline.js';
import { SNAPSHOT_REPORTS } from '../public/data/fastrep-snapshot.js';

const reports = SNAPSHOT_REPORTS;

// ---------------------------------------------------------------------
// Searching
// ---------------------------------------------------------------------

test('normalizeCode merapikan berbagai cara mengetik kode', () => {
  assert.equal(normalizeCode('19'), 'FR-0019');
  assert.equal(normalizeCode('fr19'), 'FR-0019');
  assert.equal(normalizeCode('FR-19'), 'FR-0019');
  assert.equal(normalizeCode('fr-0019'), 'FR-0019');
  assert.equal(normalizeCode('FR-0019'), 'FR-0019');
});

test('compareCode membandingkan angka, bukan teks', () => {
  assert.ok(compareCode('FR-0009', 'FR-0010') < 0);
  assert.ok(compareCode('FR-9999', 'FR-10000') < 0,
    'urutan teks akan salah di sini; perbandingan harus memakai nilai angka');
  assert.equal(compareCode('FR-0007', 'FR-0007'), 0);
});

test('binarySearchByCode menemukan tiket dan jauh lebih hemat langkah', () => {
  const sorted = sortBy(reports, 'kode');
  for (const r of reports) {
    const hit = binarySearchByCode(sorted, r.code);
    assert.equal(hit.report?.code, r.code, `gagal menemukan ${r.code}`);
    assert.ok(hit.comparisons <= Math.ceil(Math.log2(sorted.length)) + 1,
      `${r.code} butuh ${hit.comparisons} perbandingan, melebihi batas log2(n)`);
  }
  const miss = binarySearchByCode(sorted, 'FR-9998');
  assert.equal(miss.index, -1);
  assert.equal(miss.report, null);
});

test('binary search memakai langkah jauh lebih sedikit daripada sequential', () => {
  const sorted = sortBy(reports, 'kode');
  const target = sorted[sorted.length - 1].code;      // kasus terburuk sequential
  const bin = binarySearchByCode(sorted, target);
  const lin = linearSearchByCode(sorted, target);
  assert.equal(bin.report.code, lin.report.code, 'kedua metode harus memberi hasil sama');
  assert.ok(bin.comparisons < lin.comparisons,
    `binary ${bin.comparisons} langkah harus < sequential ${lin.comparisons} langkah`);
});

test('binary search konsisten dengan sequential pada data besar', () => {
  const many = Array.from({ length: 5000 }, (_, i) => ({ code: `FR-${String(i + 1).padStart(4, '0')}` }));
  const sorted = sortBy(many, 'kode');
  for (const probe of ['FR-0001', 'FR-2500', 'FR-5000', 'FR-4321']) {
    assert.equal(binarySearchByCode(sorted, probe).report.code, probe);
  }
  assert.ok(binarySearchByCode(sorted, 'FR-2500').comparisons <= 13, 'log2(5000) ≈ 12,3');
  assert.equal(binarySearchByCode(sorted, 'FR-5001').index, -1);
});

test('sequentialSearch mencocokkan semua kata kunci (logika AND)', () => {
  const lift = sequentialSearch(reports, 'lift');
  assert.ok(lift.items.length > 0);
  assert.ok(lift.items.every((r) => JSON.stringify(r).toLowerCase().includes('lift')));

  const sempit = sequentialSearch(reports, 'stop kontak');
  assert.ok(sempit.items.every((r) => /stop kontak/i.test(r.item_name)));

  const nihil = sequentialSearch(reports, 'zzz tidak ada');
  assert.equal(nihil.items.length, 0);

  assert.equal(sequentialSearch(reports, '').items.length, reports.length,
    'kata kunci kosong mengembalikan semuanya');
});

test('sequentialSearch bisa mencari lintas field (barang + lokasi)', () => {
  const hasil = sequentialSearch(reports, 'kloset toilet');
  assert.ok(hasil.items.length >= 1, 'harus menemukan FR-0006 Kloset di Toilet Laki-laki');
  assert.ok(hasil.items.some((r) => r.code === 'FR-0006'));
});

test('buildIndex mengelompokkan laporan per kunci', () => {
  const byUrgency = buildIndex(reports, (r) => r.urgency);
  const total = [...byUrgency.values()].reduce((s, b) => s + b.length, 0);
  assert.equal(total, reports.length, 'tidak ada laporan yang hilang dari indeks');
  assert.ok(byUrgency.get('tinggi').every((r) => r.urgency === 'tinggi'));
});

test('searchReports: jalur kode memakai binary search', () => {
  const indexes = buildReportIndexes(reports.slice());
  const res = searchReports(indexes, { code: 'FR-0019' });
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].code, 'FR-0019');
  assert.match(res.method, /Binary search/);
});

test('searchReports: filter gedung memakai indeks hash', () => {
  const indexes = buildReportIndexes(reports.slice());
  const res = searchReports(indexes, { building: 2 });
  assert.ok(res.items.length > 0);
  assert.ok(res.items.every((r) => r.building_id === 2), 'hanya Gedung B');
  assert.match(res.method, /Indeks hash/);
});

test('searchReports: gabungan filter dan kata kunci saling mempersempit', () => {
  const indexes = buildReportIndexes(reports.slice());
  const res = searchReports(indexes, { building: 1, urgency: 'tinggi', keyword: 'lift' });
  assert.ok(res.items.every((r) => r.building_id === 1 && r.urgency === 'tinggi'));
  assert.ok(res.items.every((r) => /lift/i.test(JSON.stringify(r))));
  assert.match(res.method, /sequential search/);
});

// ---------------------------------------------------------------------
// Sorting
// ---------------------------------------------------------------------

const isSorted = (arr, compare) => arr.every((_, i) => i === 0 || compare(arr[i - 1], arr[i]) <= 0);

test('ketiga algoritma menghasilkan urutan yang sama dan benar', () => {
  const compare = (a, b) => a.n - b.n;
  const data = Array.from({ length: 300 }, (_, i) => ({ n: (i * 37) % 300, tag: i }));
  const byMerge = mergeSort(data, compare);
  const byQuick = quickSort(data, compare);
  const byInsertion = insertionSort(data.slice(), compare);

  assert.ok(isSorted(byMerge, compare));
  assert.ok(isSorted(byQuick, compare));
  assert.ok(isSorted(byInsertion, compare));
  assert.deepEqual(byMerge.map((x) => x.n), byQuick.map((x) => x.n));
  assert.deepEqual(byMerge.map((x) => x.n), byInsertion.map((x) => x.n));
});

test('mergeSort stabil, quickSort tidak dijamin stabil', () => {
  const compare = (a, b) => a.key - b.key;
  const data = Array.from({ length: 60 }, (_, i) => ({ key: i % 3, urut: i }));
  const merged = mergeSort(data, compare);
  const sameKey = merged.filter((x) => x.key === 1).map((x) => x.urut);
  assert.deepEqual(sameKey, sameKey.slice().sort((a, b) => a - b),
    'merge sort harus mempertahankan urutan masuk untuk kunci yang sama');
});

test('mergeSort dan quickSort tidak mengubah array masukan', () => {
  const compare = (a, b) => a - b;
  const data = [5, 3, 9, 1, 7];
  const salinan = data.slice();
  mergeSort(data, compare);
  quickSort(data, compare);
  assert.deepEqual(data, salinan);
});

test('algoritma tahan pada kasus batas', () => {
  const compare = (a, b) => a - b;
  for (const data of [[], [1], [2, 1], [1, 1, 1, 1], Array.from({ length: 50 }, () => 7)]) {
    assert.ok(isSorted(mergeSort(data, compare), compare));
    assert.ok(isSorted(quickSort(data, compare), compare));
  }
});

test('quickSort tidak merosot pada data yang sudah terurut (median-of-three)', () => {
  const compare = (a, b) => a - b;
  const n = 2000;
  const menaik = Array.from({ length: n }, (_, i) => i);
  const menurun = menaik.slice().reverse();
  for (const data of [menaik, menurun]) {
    let steps = 0;
    const counting = (a, b) => { steps += 1; return compare(a, b); };
    assert.ok(isSorted(quickSort(data, counting), compare));
    assert.ok(steps < n * 50, `${steps} perbandingan menandakan kemerosotan ke O(n^2)`);
  }
});

test('sortBy mengurutkan laporan nyata menurut urgensi', () => {
  const urut = sortBy(reports, 'urgensi');
  const rank = { tinggi: 3, sedang: 2, rendah: 1 };
  for (let i = 1; i < urut.length; i += 1) {
    assert.ok(rank[urut[i - 1].urgency] >= rank[urut[i].urgency], 'urgensi harus menurun');
  }
  assert.equal(urut[0].urgency, 'tinggi');
});

test('sortBy "dukungan" mengurutkan menurut vote segera', () => {
  const urut = sortBy(reports, 'dukungan');
  for (let i = 1; i < urut.length; i += 1) {
    assert.ok(urut[i - 1].votes.segera >= urut[i].votes.segera);
  }
});

test('sortBy "kode" menghasilkan prasyarat binary search', () => {
  const urut = sortBy(reports, 'kode');
  assert.ok(isSorted(urut, COMPARATORS.kode));
  assert.equal(urut[0].code, 'FR-0001');
  assert.equal(urut[urut.length - 1].code, 'FR-0026');
});

test('sortBy deterministik: dua kali jalan memberi urutan identik', () => {
  for (const key of Object.keys(COMPARATORS)) {
    const a = sortBy(reports, key).map((r) => r.code);
    const b = sortBy(reports.slice().reverse(), key).map((r) => r.code);
    assert.deepEqual(a, b, `kunci "${key}" tidak deterministik terhadap urutan masukan`);
  }
});

test('merge sort memakai perbandingan jauh lebih sedikit daripada insertion sort', () => {
  const banyak = Array.from({ length: 1200 }, (_, i) => ({
    code: `FR-${String(i).padStart(4, '0')}`,
    urgency: ['rendah', 'sedang', 'tinggi'][i % 3],
    created_at: new Date(2026, 0, 1 + (i * 7) % 300).toISOString(),
    votes: { segera: i % 5, total: i % 5 },
  }));
  const merge = countComparisons(banyak, 'urgensi', 'merge');
  const insertion = countComparisons(banyak, 'urgensi', 'insertion');
  assert.ok(merge < insertion / 10,
    `merge ${merge} vs insertion ${insertion}: selisih O(n log n) vs O(n^2) harus terlihat`);
});

// ---------------------------------------------------------------------
// Alur terpadu
// ---------------------------------------------------------------------

test('runPipeline menjalankan keempat tahap dan menyusun rute', () => {
  const indexes = createPipeline(reports);
  const hasil = runPipeline(indexes, {
    criteria: { status: 'menunggu' },
    sortKey: 'urgensi',
    queueMode: 'prioritas',
    batchSize: 5,
  });

  assert.ok(hasil.search.items.length > 0, 'tahap 1 menghasilkan kandidat');
  assert.ok(hasil.search.items.every((r) => r.status === 'menunggu'));
  assert.equal(hasil.sorted.length, hasil.search.items.length, 'tahap 2 tidak kehilangan data');
  assert.ok(hasil.sortStats.comparisons > 0);
  assert.ok(hasil.batch.length > 0 && hasil.batch.length <= 5, 'tahap 3 mengeluarkan batch kerja');
  assert.equal(hasil.route.order[0], 'POS', 'tahap 4 berangkat dari pos teknisi');
  assert.ok(hasil.route.totalMinutes > 0);

  // Setiap tiket dalam batch harus punya urutan singgah dan ETA.
  for (const d of hasil.batchDetail) {
    assert.ok(d.node, `${d.report.code} tidak terpetakan ke simpul graf`);
    assert.ok(Number.isFinite(d.etaMinutes), `${d.report.code} tanpa ETA`);
    assert.ok(d.score > 0);
  }
});

test('runPipeline: batch mode prioritas didahului tiket paling mendesak', () => {
  const indexes = createPipeline(reports);
  const prioritas = runPipeline(indexes, { criteria: {}, queueMode: 'prioritas', batchSize: 3 });
  const fifo = runPipeline(indexes, { criteria: {}, queueMode: 'fifo', sortKey: 'terlama', batchSize: 3 });

  assert.equal(prioritas.batch[0].urgency, 'tinggi', 'mode prioritas mengambil urgensi tinggi dulu');
  assert.equal(fifo.batch[0].code, sortBy(reports, 'terlama')[0].code,
    'mode FIFO mengambil yang paling dulu masuk antrean');
});

test('runPipeline: rute hasil optimasi tidak lebih lama daripada urutan asal', () => {
  const indexes = createPipeline(reports);
  const hasil = runPipeline(indexes, { criteria: {}, batchSize: 8 });
  assert.ok(hasil.routeSaving.optimizedMinutes <= hasil.routeSaving.naiveMinutes + 1e-9);
  assert.ok(hasil.routeSaving.savedMinutes >= 0);
});

test('runPipeline: pencarian kode menghasilkan satu tiket dan rute satu titik', () => {
  const indexes = createPipeline(reports);
  const hasil = runPipeline(indexes, { criteria: { code: 'FR-0025' }, batchSize: 5 });
  assert.equal(hasil.batch.length, 1);
  assert.equal(hasil.batch[0].code, 'FR-0025');
  assert.equal(hasil.route.order.filter((n) => n === 'A7').length, 1, 'Gym ada di Gedung A Lantai 7');
});

test('runPipeline tahan pada hasil pencarian kosong', () => {
  const indexes = createPipeline(reports);
  const hasil = runPipeline(indexes, { criteria: { keyword: 'tidak ada barang begini' } });
  assert.equal(hasil.search.items.length, 0);
  assert.equal(hasil.batch.length, 0);
  assert.equal(hasil.route.totalMinutes, 0);
  assert.deepEqual(hasil.route.legs, []);
});

test('snapshot data nyata utuh: 26 tiket, 2 gedung, kode unik', () => {
  assert.equal(reports.length, 26);
  assert.equal(new Set(reports.map((r) => r.code)).size, 26, 'kode tiket harus unik');
  assert.deepEqual([...new Set(reports.map((r) => r.location.building_code))].sort(), ['A', 'B']);
  assert.ok(reports.every((r) => ['rendah', 'sedang', 'tinggi'].includes(r.urgency)));
  assert.ok(reports.every((r) => ['menunggu', 'diproses', 'perlu_konfirmasi', 'selesai', 'dibuka_ulang'].includes(r.status)));
});
