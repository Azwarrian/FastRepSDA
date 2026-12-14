// =====================================================================
// MATERI SDA #1 — GRAPH (Graf berbobot)
// =====================================================================
// Memodelkan titik lokasi kampus sebagai vertex dan jalur antar-titik
// sebagai edge berbobot (waktu tempuh jalan kaki dalam menit), lalu
// memakainya untuk menyusun rute kunjungan teknisi sarana-prasarana.
//
// Implementasi: adjacency list (Map of Map). Dipilih karena graf kampus
// bersifat jarang/sparse — 14 simpul hanya punya ~20 sisi, jauh di bawah
// 14*13/2 = 91 sisi maksimum. Adjacency matrix akan memakai O(V^2) memori
// dan membuat penelusuran tetangga membaca banyak sel kosong, sedangkan
// adjacency list memakai O(V+E) dan menelusuri hanya tetangga yang ada.
//
// Keterkaitan: Dijkstra di bawah memakai BinaryHeap dari materi Queue
// (public/js/sda/queue.js) sebagai frontier-nya.
// =====================================================================

import { BinaryHeap } from './queue.js';

export class Graph {
  /** @param {{directed?: boolean}} options graf kampus bersifat dua arah */
  constructor({ directed = false } = {}) {
    this.directed = directed;
    /** @type {Map<string, Map<string, number>>} simpul -> (tetangga -> bobot) */
    this._adj = new Map();
    /** @type {Map<string, object>} simpul -> metadata (nama, gedung, lantai) */
    this._meta = new Map();
  }

  /** Jumlah simpul (V). O(1) */
  get vertexCount() { return this._adj.size; }

  /** Jumlah sisi (E). O(V) */
  get edgeCount() {
    let total = 0;
    for (const nb of this._adj.values()) total += nb.size;
    return this.directed ? total : total / 2;
  }

  /** Tambah simpul beserta metadatanya. O(1) */
  addVertex(id, meta = {}) {
    if (!this._adj.has(id)) this._adj.set(id, new Map());
    this._meta.set(id, { id, ...(this._meta.get(id) || {}), ...meta });
    return this;
  }

  /** Metadata simpul (nama tampilan, gedung, lantai). O(1) */
  meta(id) { return this._meta.get(id); }

  /** Daftar id semua simpul. O(V) */
  vertices() { return [...this._adj.keys()]; }

  /**
   * Tambah sisi berbobot. Bobot = estimasi waktu tempuh (menit).
   *
   * Penanganan SISI PARALEL: dua titik bisa terhubung lebih dari satu jalur —
   * di graf kampus, Lantai 1 dan Lantai 2 tersambung lewat tangga (2,0 menit)
   * sekaligus lewat lift (2,1 menit). Adjacency list hanya menyimpan satu
   * bobot per pasangan, jadi bila sisi sudah ada yang disimpan adalah yang
   * TERCEPAT (minimum), bukan yang terakhir ditambahkan. Ini benar secara
   * semantik: teknisi bebas memilih jalur tercepat yang tersedia, dan
   * membiarkan bobot besar menimpa bobot kecil akan membuat Dijkstra
   * melaporkan waktu tempuh yang lebih lama daripada kenyataan.
   *
   * Kompleksitas waktu: O(1).
   */
  addEdge(from, to, weight = 1) {
    if (!(weight >= 0)) throw new RangeError(`Bobot sisi ${from}->${to} tidak boleh negatif`);
    this.addVertex(from);
    this.addVertex(to);
    const existing = this._adj.get(from).get(to);
    const best = existing === undefined ? weight : Math.min(existing, weight);
    this._adj.get(from).set(to, best);
    if (!this.directed) this._adj.get(to).set(from, best);
    return this;
  }

  /** Tetangga langsung sebuah simpul: [[id, bobot], ...]. O(deg(v)) */
  neighbors(id) {
    const nb = this._adj.get(id);
    return nb ? [...nb.entries()] : [];
  }

  /** Bobot sisi langsung, atau undefined bila tidak bertetangga. O(1) */
  weight(from, to) { return this._adj.get(from)?.get(to); }

  /** Simpul terdaftar? O(1) */
  has(id) { return this._adj.has(id); }

  // -------------------------------------------------------------------
  // Penelusuran
  // -------------------------------------------------------------------

  /**
   * BFS — Breadth First Search.
   *
   * Mengabaikan bobot dan menghitung jumlah lompatan (hop) minimum dari
   * `start` ke setiap simpul. Dipakai untuk pertanyaan ketercapaian:
   * "titik mana saja yang bisa dicapai dari Pos Teknisi, dan berapa segmen
   * jalur yang harus dilewati" — berguna mendeteksi area yang terisolasi
   * saat lift mati atau koridor ditutup karena renovasi.
   *
   * Memakai antrean FIFO (di sini cukup indeks berjalan atas array, yang
   * secara perilaku identik dengan class Queue pada materi Queue).
   *
   * Kompleksitas waktu: O(V + E) — setiap simpul masuk antrean tepat sekali
   *   dan setiap sisi diperiksa tepat sekali.
   * Kompleksitas ruang: O(V) untuk tabel kunjungan dan antrean.
   *
   * @returns {{hops: Map<string, number>, parent: Map<string, string|null>, order: string[]}}
   */
  bfs(start) {
    const hops = new Map([[start, 0]]);
    const parent = new Map([[start, null]]);
    const order = [];
    const queue = [start];
    for (let head = 0; head < queue.length; head += 1) {   // head = kepala antrean FIFO
      const v = queue[head];
      order.push(v);
      for (const [next] of this.neighbors(v)) {
        if (hops.has(next)) continue;                      // sudah dikunjungi
        hops.set(next, hops.get(v) + 1);
        parent.set(next, v);
        queue.push(next);                                  // enqueue
      }
    }
    return { hops, parent, order };
  }

  /**
   * Dijkstra — jalur terpendek berbobot dari satu sumber.
   *
   * Menghitung total waktu tempuh minimum dari `start` ke seluruh simpul.
   * Frontier-nya memakai BinaryHeap dari materi Queue, sehingga simpul
   * dengan jarak sementara terkecil selalu diproses lebih dulu.
   *
   * Varian "lazy deletion": alih-alih menurunkan kunci (decrease-key) yang
   * mahal pada heap biner, simpul yang jaraknya membaik dimasukkan lagi dan
   * entri basi dibuang saat di-pop. Karena itu heap bisa memuat sampai O(E)
   * entri, tetapi hasilnya tetap benar dan konstanta waktunya kecil.
   *
   * Kompleksitas waktu: O((V + E) log V) — setiap sisi paling banyak memicu
   *   satu push O(log V), dan setiap pop juga O(log V).
   * Kompleksitas ruang: O(V + E).
   *
   * Syarat kebenaran: semua bobot >= 0 (dipaksa oleh addEdge). Waktu tempuh
   * fisik selalu non-negatif sehingga syarat ini terpenuhi.
   *
   * @returns {{dist: Map<string, number>, prev: Map<string, string|null>}}
   */
  dijkstra(start) {
    if (!this.has(start)) throw new Error(`Simpul awal "${start}" tidak ada di graf`);
    const dist = new Map([[start, 0]]);
    const prev = new Map([[start, null]]);
    const done = new Set();
    const frontier = new BinaryHeap((a, b) => a.d - b.d);   // min-heap berdasar jarak
    frontier.push({ id: start, d: 0 });

    while (!frontier.isEmpty) {
      const { id, d } = frontier.pop();
      if (done.has(id)) continue;                           // entri basi, lewati
      done.add(id);
      for (const [next, w] of this.neighbors(id)) {
        const alt = d + w;                                  // relaksasi sisi
        if (alt < (dist.get(next) ?? Infinity)) {
          dist.set(next, alt);
          prev.set(next, id);
          frontier.push({ id: next, d: alt });
        }
      }
    }
    return { dist, prev };
  }

  /**
   * Jalur terpendek antara dua titik, lengkap dengan urutan simpul.
   *
   * Kompleksitas waktu: O((V + E) log V) — satu kali Dijkstra, lalu O(V)
   *   untuk menelusuri balik rantai `prev`.
   *
   * @returns {{path: string[], cost: number}} cost dalam menit;
   *          path kosong dan cost Infinity bila tidak terhubung.
   */
  shortestPath(from, to) {
    const { dist, prev } = this.dijkstra(from);
    const cost = dist.get(to);
    if (cost === undefined) return { path: [], cost: Infinity };
    const path = [];
    for (let at = to; at !== null && at !== undefined; at = prev.get(at)) path.push(at);
    return { path: path.reverse(), cost };
  }

  /**
   * Matriks waktu tempuh antar sekumpulan titik yang harus dikunjungi.
   *
   * Dijkstra dijalankan sekali per titik asal, lalu hasilnya dipakai ulang
   * untuk semua pasangan. Ini jauh lebih murah daripada memanggil
   * shortestPath() untuk tiap pasangan (yang akan mengulang Dijkstra k^2 kali).
   *
   * Kompleksitas waktu: O(k * (V + E) log V) untuk k titik.
   * Kompleksitas ruang: O(k^2) untuk matriks + O(V) per penelusuran.
   *
   * @returns {{nodes: string[], matrix: number[][], paths: Map<string, string[]>}}
   */
  distanceMatrix(nodes) {
    const list = [...new Set(nodes)].filter((n) => this.has(n));
    const index = new Map(list.map((n, i) => [n, i]));
    const matrix = list.map(() => new Array(list.length).fill(Infinity));
    const paths = new Map();

    for (const from of list) {
      const { dist, prev } = this.dijkstra(from);
      const i = index.get(from);
      for (const to of list) {
        const j = index.get(to);
        matrix[i][j] = from === to ? 0 : (dist.get(to) ?? Infinity);
        if (from !== to && dist.has(to)) {
          const path = [];
          for (let at = to; at !== null && at !== undefined; at = prev.get(at)) path.push(at);
          paths.set(`${from}|${to}`, path.reverse());
        }
      }
    }
    return { nodes: list, matrix, paths };
  }

  // -------------------------------------------------------------------
  // Perencanaan rute kunjungan teknisi
  // -------------------------------------------------------------------

  /**
   * Susun urutan kunjungan teknisi yang melewati semua titik tujuan.
   *
   * Ini adalah Travelling Salesman Problem, yang NP-hard: solusi eksak
   * butuh O(n!) (brute force) atau O(n^2 * 2^n) (Held-Karp). Untuk kebutuhan
   * admin sarpras yang harus menjawab dalam hitungan milidetik, dipakai
   * heuristik dua tahap:
   *
   *   Tahap 1 — Nearest Neighbour: selalu lompat ke titik belum dikunjungi
   *             yang waktu tempuhnya paling kecil.  O(k^2)
   *   Tahap 2 — Perbaikan 2-opt: balik urutan sub-rute selama total waktu
   *             masih turun; menghapus jalur yang "menyilang".
   *             O(k^2) per sapuan, dibatasi `maxPasses` sapuan.
   *
   * Total kompleksitas: O(k * (V + E) log V)  [matriks Dijkstra]
   *                   + O(k^2 * maxPasses)    [heuristik rute]
   * Untuk graf kampus FastRep (V = 14) dan k <= 14, keduanya praktis instan.
   *
   * Catatan kualitas: Nearest Neighbour saja bisa meleset sampai ~25% dari
   * optimum; 2-opt biasanya menekannya ke ~5%. Rute yang dihasilkan karena
   * itu disebut "usulan", bukan jaminan optimum.
   *
   * @param {string} start titik berangkat (mis. Pos Teknisi)
   * @param {string[]} targets titik-titik laporan yang harus dikunjungi
   * @param {{returnToStart?: boolean, maxPasses?: number}} options
   * @returns {{order: string[], totalMinutes: number, legs: Array, unreachable: string[]}}
   */
  planRoute(start, targets, { returnToStart = true, maxPasses = 12 } = {}) {
    const unique = [...new Set(targets)].filter((t) => t !== start && this.has(t));
    const unreachable = [...new Set(targets)].filter((t) => !this.has(t));
    if (!this.has(start)) throw new Error(`Titik berangkat "${start}" tidak ada di graf`);

    const { nodes, matrix, paths } = this.distanceMatrix([start, ...unique]);
    const idx = new Map(nodes.map((n, i) => [n, i]));
    const cost = (a, b) => matrix[idx.get(a)][idx.get(b)];

    // Titik yang ada di graf tetapi tidak terhubung ke titik berangkat
    const stops = [];
    for (const t of unique) {
      if (cost(start, t) === Infinity) unreachable.push(t);
      else stops.push(t);
    }

    // --- Tahap 1: Nearest Neighbour -----------------------------------
    const visited = new Set([start]);
    let current = start;
    const order = [start];
    while (visited.size <= stops.length) {
      let best = null; let bestCost = Infinity;
      for (const t of stops) {
        if (visited.has(t)) continue;
        const c = cost(current, t);
        if (c < bestCost) { bestCost = c; best = t; }
      }
      if (best === null) break;
      visited.add(best);
      order.push(best);
      current = best;
    }

    // --- Tahap 2: perbaikan 2-opt --------------------------------------
    const tourCost = (seq) => {
      let sum = 0;
      for (let i = 0; i < seq.length - 1; i += 1) sum += cost(seq[i], seq[i + 1]);
      if (returnToStart && seq.length > 1) sum += cost(seq[seq.length - 1], seq[0]);
      return sum;
    };
    let improved = true;
    let passes = 0;
    while (improved && passes < maxPasses) {
      improved = false;
      passes += 1;
      for (let i = 1; i < order.length - 1; i += 1) {
        for (let k = i + 1; k < order.length; k += 1) {
          const candidate = order.slice(0, i).concat(order.slice(i, k + 1).reverse(), order.slice(k + 1));
          if (tourCost(candidate) + 1e-9 < tourCost(order)) {
            order.splice(0, order.length, ...candidate);
            improved = true;
          }
        }
      }
    }

    // --- Rakit hasil akhir ---------------------------------------------
    const full = returnToStart && order.length > 1 ? [...order, start] : [...order];
    const legs = [];
    for (let i = 0; i < full.length - 1; i += 1) {
      const from = full[i]; const to = full[i + 1];
      legs.push({
        from,
        to,
        fromLabel: this.meta(from)?.label || from,
        toLabel: this.meta(to)?.label || to,
        minutes: cost(from, to),
        via: paths.get(`${from}|${to}`) || [from, to],
      });
    }
    return {
      order: full,
      totalMinutes: legs.reduce((s, l) => s + l.minutes, 0),
      legs,
      unreachable: [...new Set(unreachable)],
    };
  }
}

/**
 * Bangun graf dari deskripsi data biasa (lihat campus-graph.js).
 * Kompleksitas waktu: O(V + E).
 */
export function buildGraph({ vertices = [], edges = [], directed = false } = {}) {
  const g = new Graph({ directed });
  for (const v of vertices) g.addVertex(v.id, v);
  for (const e of edges) g.addEdge(e.from, e.to, e.minutes ?? e.weight ?? 1);
  return g;
}
