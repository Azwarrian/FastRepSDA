// =====================================================================
// MATERI SDA #2 — QUEUE (Antrean)
// =====================================================================
// Mengelola antrean tiket laporan kerusakan FastRep yang masuk / siap
// diproses admin sarana-prasarana.
//
// Berisi tiga struktur:
//   1. Queue        — antrean FIFO murni (circular buffer / array melingkar)
//   2. BinaryHeap   — min-heap generik (dipakai ulang oleh Dijkstra di graph.js)
//   3. PriorityQueue— antrean prioritas urgensi, dibangun di atas BinaryHeap
//
// Keterkaitan: BinaryHeap di berkas ini juga menjadi frontier Dijkstra pada
// public/js/sda/graph.js, jadi satu struktur data dipakai oleh dua materi.
//
// Tidak ada ketergantungan DOM / framework: berkas ini murni ES module
// sehingga bisa dipakai di browser (FastRepRev) maupun Node (unit test).
// =====================================================================

/**
 * Antrean FIFO berbasis circular buffer.
 *
 * Alasan memakai array melingkar, bukan Array#shift():
 * Array#shift() harus menggeser seluruh elemen sehingga biayanya O(n) tiap
 * dequeue — untuk 26 tiket masih tak terasa, tetapi ketika antrean FastRep
 * tumbuh ke ribuan tiket biayanya menjadi O(n^2) untuk mengosongkan antrean.
 * Circular buffer menjaga dequeue tetap O(1) dengan memindahkan indeks kepala
 * saja, dan hanya melakukan resize (penggandaan kapasitas) ketika penuh.
 */
export class Queue {
  /** @param {number} capacity kapasitas awal buffer (akan tumbuh otomatis) */
  constructor(capacity = 16) {
    this._buf = new Array(Math.max(4, capacity));
    this._head = 0;   // indeks elemen terdepan
    this._size = 0;   // jumlah elemen aktif
  }

  /** Jumlah tiket dalam antrean. Kompleksitas: O(1) */
  get size() { return this._size; }

  /** Antrean kosong? Kompleksitas: O(1) */
  get isEmpty() { return this._size === 0; }

  /**
   * Masukkan satu tiket ke ekor antrean.
   * Kompleksitas waktu: O(1) amortisasi — O(n) hanya saat buffer penuh dan
   * perlu digandakan, yang terjadi paling banyak log(n) kali untuk n enqueue.
   * Kompleksitas ruang: O(1) tambahan.
   */
  enqueue(item) {
    if (this._size === this._buf.length) this._grow();
    this._buf[(this._head + this._size) % this._buf.length] = item;
    this._size += 1;
    return this;
  }

  /**
   * Keluarkan tiket terdepan (yang paling dulu masuk).
   * Kompleksitas waktu: O(1). Mengembalikan undefined bila antrean kosong.
   */
  dequeue() {
    if (this._size === 0) return undefined;
    const item = this._buf[this._head];
    this._buf[this._head] = undefined;            // lepaskan referensi agar bisa di-GC
    this._head = (this._head + 1) % this._buf.length;
    this._size -= 1;
    return item;
  }

  /**
   * Lihat tiket terdepan tanpa mengeluarkannya.
   * Kompleksitas waktu: O(1).
   */
  peek() {
    return this._size === 0 ? undefined : this._buf[this._head];
  }

  /**
   * Salin isi antrean menjadi array biasa, urut dari depan ke belakang.
   * Dipakai untuk menampilkan "antrean aktif" di halaman admin.
   * Kompleksitas waktu: O(n), ruang: O(n).
   */
  toArray() {
    const out = new Array(this._size);
    for (let i = 0; i < this._size; i += 1) out[i] = this._buf[(this._head + i) % this._buf.length];
    return out;
  }

  /** Kosongkan antrean. Kompleksitas waktu: O(1). */
  clear() {
    this._buf = new Array(this._buf.length);
    this._head = 0;
    this._size = 0;
    return this;
  }

  /** Gandakan kapasitas buffer sambil meluruskan urutan. O(n). */
  _grow() {
    const next = new Array(this._buf.length * 2);
    for (let i = 0; i < this._size; i += 1) next[i] = this._buf[(this._head + i) % this._buf.length];
    this._buf = next;
    this._head = 0;
  }

  /** Agar bisa dipakai dengan for..of dan spread. */
  *[Symbol.iterator]() { yield* this.toArray(); }
}

/**
 * Min-heap biner generik.
 *
 * Disimpan sebagai array: anak dari indeks i ada di 2i+1 dan 2i+2, induknya di
 * floor((i-1)/2). Tidak perlu pointer, sehingga hemat memori dan ramah cache.
 *
 * Dipakai dua kali di project ini:
 *   - PriorityQueue (antrean urgensi tiket) di berkas ini
 *   - frontier algoritma Dijkstra di public/js/sda/graph.js
 */
export class BinaryHeap {
  /**
   * @param {(a:any,b:any)=>number} compare mengembalikan < 0 bila a lebih
   *        prioritas (lebih dulu keluar) dibanding b.
   */
  constructor(compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0)) {
    this._items = [];
    this._compare = compare;
  }

  get size() { return this._items.length; }
  get isEmpty() { return this._items.length === 0; }

  /**
   * Sisipkan elemen lalu naikkan ke posisi yang benar (sift-up).
   * Kompleksitas waktu: O(log n) — tinggi heap biner.
   */
  push(item) {
    this._items.push(item);
    this._siftUp(this._items.length - 1);
    return this;
  }

  /**
   * Ambil elemen paling prioritas dan perbaiki heap (sift-down).
   * Kompleksitas waktu: O(log n).
   */
  pop() {
    const items = this._items;
    if (items.length === 0) return undefined;
    const top = items[0];
    const last = items.pop();
    if (items.length > 0) {
      items[0] = last;
      this._siftDown(0);
    }
    return top;
  }

  /** Lihat elemen paling prioritas. Kompleksitas waktu: O(1). */
  peek() { return this._items[0]; }

  /** Isi heap apa adanya (urutan internal, bukan urutan keluar). O(n). */
  toArray() { return this._items.slice(); }

  _siftUp(i) {
    const items = this._items;
    const node = items[i];
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this._compare(node, items[parent]) >= 0) break;
      items[i] = items[parent];
      i = parent;
    }
    items[i] = node;
  }

  _siftDown(i) {
    const items = this._items;
    const n = items.length;
    const node = items[i];
    for (;;) {
      const left = 2 * i + 1;
      if (left >= n) break;
      const right = left + 1;
      let child = left;
      if (right < n && this._compare(items[right], items[left]) < 0) child = right;
      if (this._compare(items[child], node) >= 0) break;
      items[i] = items[child];
      i = child;
    }
    items[i] = node;
  }
}

// ---------------------------------------------------------------------
// Skor urgensi tiket FastRep
// ---------------------------------------------------------------------

/** Bobot urgensi mengikuti CHECK constraint kolom reports.urgency di Supabase. */
export const URGENCY_WEIGHT = { tinggi: 3, sedang: 2, rendah: 1 };

/** Status yang di-prioritaskan: laporan yang dibuka ulang berarti perbaikan gagal. */
export const STATUS_WEIGHT = { dibuka_ulang: 2, menunggu: 1, diproses: 0, perlu_konfirmasi: 0, selesai: 0 };

/**
 * Hitung skor prioritas sebuah tiket laporan kerusakan.
 *
 * Rumus (semakin besar semakin didahulukan):
 *   skor = 100*bobot_urgensi + 10*vote_segera + 5*bobot_status + umur_hari
 *
 * Penalaran bobotnya:
 *   - Urgensi adalah penilaian teknis, jadi mendominasi (pengali 100).
 *   - Vote "segera" adalah suara pengguna gedung; 10 suara setara naik satu
 *     tingkat urgensi, sehingga dukungan ramai bisa mengangkat tiket "sedang".
 *   - Tiket yang dibuka ulang (perbaikan sebelumnya gagal) dapat tambahan.
 *   - Umur hari menjadi pemecah seri agar tiket lama tidak kelaparan
 *     (starvation) di bawah tiket baru dengan urgensi sama.
 *
 * Kompleksitas waktu: O(1).
 */
export function priorityScore(report, today = new Date()) {
  const urgency = URGENCY_WEIGHT[report.urgency] ?? 1;
  const status = STATUS_WEIGHT[report.status] ?? 0;
  const segera = report.votes?.segera ?? report.vote_segera ?? 0;
  const created = new Date(report.created_at || report.damaged_on || today);
  const ageDays = Math.max(0, Math.round((today - created) / 86400000));
  return urgency * 100 + segera * 10 + status * 5 + ageDays;
}

/**
 * Antrean prioritas tiket kerusakan.
 *
 * Tiket dengan skor prioritas tertinggi keluar lebih dulu. Bila skor sama,
 * tiket yang lebih dulu di-enqueue keluar duluan (stabil) — dijaga lewat
 * nomor urut masuk `_seq`, karena heap biner sendiri tidak stabil.
 */
export class PriorityQueue {
  /**
   * @param {(report:any)=>number} scoreFn penghitung skor; default priorityScore
   */
  constructor(scoreFn = priorityScore) {
    this._scoreFn = scoreFn;
    this._seq = 0;
    // skor besar = prioritas; bandingkan terbalik agar min-heap jadi max-heap.
    this._heap = new BinaryHeap((a, b) => (b.score - a.score) || (a.seq - b.seq));
  }

  get size() { return this._heap.size; }
  get isEmpty() { return this._heap.isEmpty; }

  /** Masukkan tiket. Kompleksitas waktu: O(log n). */
  enqueue(report) {
    this._heap.push({ report, score: this._scoreFn(report), seq: this._seq += 1 });
    return this;
  }

  /** Keluarkan tiket berprioritas tertinggi. Kompleksitas waktu: O(log n). */
  dequeue() {
    const node = this._heap.pop();
    return node ? node.report : undefined;
  }

  /** Lihat tiket berprioritas tertinggi tanpa mengeluarkan. O(1). */
  peek() {
    const node = this._heap.peek();
    return node ? node.report : undefined;
  }

  /** Skor tiket terdepan, untuk ditampilkan di UI. O(1). */
  peekScore() {
    const node = this._heap.peek();
    return node ? node.score : undefined;
  }

  /**
   * Daftar tiket urut prioritas keluar, tanpa merusak isi antrean.
   * Dipakai untuk menampilkan "antrean aktif" di halaman admin.
   * Kompleksitas waktu: O(n log n) karena menyalin lalu mengurutkan.
   */
  toArray() {
    return this._heap.toArray()
      .sort((a, b) => (b.score - a.score) || (a.seq - b.seq))
      .map((n) => n.report);
  }

  /** Kosongkan antrean. O(1). */
  clear() {
    this._heap = new BinaryHeap((a, b) => (b.score - a.score) || (a.seq - b.seq));
    this._seq = 0;
    return this;
  }

  *[Symbol.iterator]() { yield* this.toArray(); }
}

/**
 * Pembungkus agar halaman admin bisa berganti mode antrean tanpa mengubah
 * kode pemanggil: operasi enqueue / dequeue / peek / toArray sama persis,
 * hanya urutan keluarnya yang berbeda.
 *
 * @param {'fifo'|'prioritas'} mode
 */
export function createTicketQueue(mode = 'prioritas', scoreFn = priorityScore) {
  return mode === 'fifo' ? new Queue() : new PriorityQueue(scoreFn);
}
