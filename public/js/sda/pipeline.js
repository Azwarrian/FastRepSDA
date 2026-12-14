// =====================================================================
// ALUR TERPADU — Searching -> Sorting -> Queue -> Graph
// =====================================================================
// Berkas ini adalah inti "keterkaitan" tiga materi SDA. Keluaran satu tahap
// menjadi masukan tahap berikutnya, meniru alur kerja nyata admin sarpras:
//
//   TAHAP 1  SEARCHING  Admin menyaring 26 tiket -> kandidat yang relevan
//                       (kode persis / kata kunci / gedung / kategori)
//   TAHAP 2  SORTING    Kandidat diurutkan agar tiket paling mendesak di atas
//   TAHAP 3  QUEUE      Hasil urut di-enqueue; admin dequeue sejumlah tiket
//                       menjadi satu "batch kerja" untuk shift hari ini
//   TAHAP 4  GRAPH      Lokasi tiket dalam batch dipetakan ke simpul graf,
//                       Dijkstra menghitung matriks waktu tempuh, lalu
//                       nearest-neighbour + 2-opt menyusun urutan kunjungan
//
// Catatan arah balik: urutan kunjungan hasil Graph dikembalikan ke kartu
// antrean, sehingga tiap tiket di antrean tahu ia singgah ke-berapa dan pada
// menit ke-berapa teknisi diperkirakan tiba. Jadi ketiganya saling terkait,
// bukan tiga fitur yang berdiri sendiri.
// =====================================================================

import { buildReportIndexes, searchReports } from './search.js';
import { countComparisons, sortBy } from './sort.js';
import { createTicketQueue, priorityScore } from './queue.js';
import { DEPOT, buildCampusGraph, groupReportsByNode, reportToNode } from './campus-graph.js';

/** Status yang dianggap "masih perlu ditangani" — sama dengan grup `aktif`
 *  pada lib/routes/reports.js di FastRepRev. */
export const OPEN_STATUSES = ['menunggu', 'diproses', 'dibuka_ulang'];

/**
 * Siapkan indeks pencarian sekali untuk satu kumpulan laporan.
 * Kompleksitas waktu: O(n log n) (membangun indeks O(n) + urut kode O(n log n)).
 */
export function createPipeline(reports) {
  return buildReportIndexes(reports.slice());
}

/**
 * Jalankan seluruh alur dari kriteria yang dipilih admin di halaman #/admin/sda.
 *
 * @param {object} indexes hasil createPipeline()
 * @param {object} options
 * @param {object} options.criteria  kriteria pencarian (lihat searchReports)
 * @param {string} options.sortKey   kunci pengurutan (lihat COMPARATORS)
 * @param {string} options.algorithm 'merge' | 'quick' | 'insertion'
 * @param {'fifo'|'prioritas'} options.queueMode mode antrean
 * @param {number} options.batchSize jumlah tiket yang di-dequeue jadi batch kerja
 * @param {object} options.graph     graf kampus (default: buildCampusGraph())
 * @param {boolean} options.returnToStart teknisi kembali ke pos di akhir rute
 *
 * Kompleksitas waktu keseluruhan:
 *   O(log n)            pencarian kode persis, ATAU
 *   O(n * m)            pencarian kata kunci
 * + O(n log n)          pengurutan (merge sort)
 * + O(n log n)          membangun antrean prioritas (n kali enqueue O(log n))
 * + O(k (V+E) log V)    matriks Dijkstra untuk k titik batch
 * + O(k^2 * passes)     heuristik rute 2-opt
 * Dengan n = jumlah tiket, k = jumlah LOKASI unik dalam batch (k <= 15),
 * V = 15 dan E = 26 pada graf kampus FastRep.
 */
export function runPipeline(indexes, {
  criteria = {},
  sortKey = 'urgensi',
  algorithm = 'merge',
  queueMode = 'prioritas',
  batchSize = 5,
  graph = buildCampusGraph(),
  returnToStart = true,
  today = new Date(),
} = {}) {
  // ---------- TAHAP 1: SEARCHING ----------
  const search = searchReports(indexes, criteria);

  // ---------- TAHAP 2: SORTING ----------
  const sorted = sortBy(search.items, sortKey, algorithm);
  const sortStats = {
    key: sortKey,
    algorithm,
    n: search.items.length,
    comparisons: countComparisons(search.items, sortKey, algorithm),
    // Pembanding teori untuk ditampilkan di UI.
    nLogN: search.items.length ? Math.ceil(search.items.length * Math.log2(Math.max(2, search.items.length))) : 0,
    nSquared: search.items.length * search.items.length,
  };

  // ---------- TAHAP 3: QUEUE ----------
  const queue = createTicketQueue(queueMode);
  for (const r of sorted) queue.enqueue(r);       // n x O(log n) untuk prioritas, n x O(1) untuk FIFO
  const front = queue.peek();                      // peek() sebelum dequeue
  const active = queue.toArray();                  // tampilan antrean aktif

  const batch = [];
  const take = Math.max(0, Math.min(batchSize, queue.size));
  for (let i = 0; i < take; i += 1) batch.push(queue.dequeue());

  // ---------- TAHAP 4: GRAPH ----------
  const byNode = groupReportsByNode(batch);
  const targets = [...byNode.keys()];
  const route = targets.length
    ? graph.planRoute(DEPOT, targets, { returnToStart })
    : { order: [], totalMinutes: 0, legs: [], unreachable: [] };

  // Perbandingan terhadap urutan apa adanya (tanpa optimasi rute), supaya
  // manfaat Graph terlihat sebagai angka penghematan menit.
  const naiveOrder = [DEPOT, ...targets, ...(returnToStart ? [DEPOT] : [])];
  let naiveMinutes = 0;
  for (let i = 0; i < naiveOrder.length - 1; i += 1) {
    const leg = graph.shortestPath(naiveOrder[i], naiveOrder[i + 1]);
    naiveMinutes += Number.isFinite(leg.cost) ? leg.cost : 0;
  }

  // ---------- Arah balik: beri tahu tiap tiket posisi singgahnya ----------
  const stopIndex = new Map();
  route.order.forEach((node, i) => { if (!stopIndex.has(node)) stopIndex.set(node, i); });
  let elapsed = 0;
  const arrival = new Map();
  for (const leg of route.legs) {
    elapsed += leg.minutes;
    if (!arrival.has(leg.to)) arrival.set(leg.to, elapsed);
  }

  const batchDetail = batch.map((r) => {
    const node = reportToNode(r);
    return {
      report: r,
      node,
      nodeLabel: graph.meta(node)?.label || 'Lokasi tidak dikenal',
      stop: stopIndex.get(node) ?? null,
      etaMinutes: arrival.get(node) ?? null,
      score: priorityScore(r, today),
    };
  }).sort((a, b) => (a.stop ?? 99) - (b.stop ?? 99));

  return {
    search,
    sorted,
    sortStats,
    queue,
    queueMode,
    front,
    active,
    batch,
    batchDetail,
    byNode,
    route,
    routeSaving: {
      naiveMinutes: Math.round(naiveMinutes * 10) / 10,
      optimizedMinutes: Math.round(route.totalMinutes * 10) / 10,
      savedMinutes: Math.round((naiveMinutes - route.totalMinutes) * 10) / 10,
      stops: targets.length,
    },
    graph,
  };
}

/**
 * Penyaring praktis: ambil hanya tiket yang masih perlu ditangani.
 * Kompleksitas waktu: O(n).
 */
export function openReports(reports) {
  return reports.filter((r) => OPEN_STATUSES.includes(r.status));
}
