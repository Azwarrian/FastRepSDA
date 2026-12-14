// =====================================================================
// MATERI SDA #3b — SORTING (Pengurutan)
// =====================================================================
// Tiga algoritma pengurutan ditulis sendiri (bukan Array#sort bawaan)
// supaya perilaku dan kompleksitasnya bisa ditunjukkan dan diuji:
//
//   - insertionSort  O(n^2) terburuk, O(n) bila hampir terurut, STABIL
//   - mergeSort      O(n log n) dijamin, STABIL, butuh ruang O(n)
//   - quickSort      O(n log n) rata-rata, O(n^2) terburuk, in-place, TIDAK stabil
//
// Keterkaitan: hasil pengurutan di sini dipakai dua arah —
//   (1) sortBy('kode') menyiapkan prasyarat binary search di search.js, dan
//   (2) urutan tampilan tiket menentukan urutan enqueue ke antrean FIFO
//       pada queue.js, yang kemudian menjadi daftar titik untuk graph.js.
// =====================================================================

// ---------------------------------------------------------------------
// Pembanding (comparator) untuk data laporan FastRep
// ---------------------------------------------------------------------

/** Bobot urgensi, selaras dengan CHECK constraint reports.urgency. */
const URGENCY_RANK = { tinggi: 3, sedang: 2, rendah: 1 };

/** Bobot status: yang perlu tindakan admin berada di atas. */
const STATUS_RANK = { dibuka_ulang: 5, menunggu: 4, diproses: 3, perlu_konfirmasi: 2, selesai: 1 };

/**
 * Bandingkan dua kode tiket berdasarkan bagian ANGKA-nya.
 *
 * Perlu karena urutan teks biasa salah begitu lebar angka berubah:
 * "FR-10000" < "FR-9999" secara leksikografis, padahal 10000 > 9999.
 * Kompleksitas waktu: O(1).
 */
export function compareCode(a, b) {
  const na = Number(String(a ?? '').replace(/\D/g, '')) || 0;
  const nb = Number(String(b ?? '').replace(/\D/g, '')) || 0;
  if (na !== nb) return na < nb ? -1 : 1;
  return String(a ?? '') < String(b ?? '') ? -1 : String(a ?? '') > String(b ?? '') ? 1 : 0;
}

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const time = (v) => { const t = Date.parse(v); return Number.isNaN(t) ? 0 : t; };
const votesSegera = (r) => num(r.votes?.segera ?? r.vote_segera);
const votesTotal = (r) => num(r.votes?.total ?? r.vote_total);

/**
 * Kumpulan kunci pengurutan yang tersedia di halaman admin.
 * Semua comparator mengembalikan < 0 bila `a` harus tampil lebih dulu.
 */
export const COMPARATORS = {
  // Urgensi tinggi dulu; seri dipecah oleh tiket yang paling lama menunggu.
  urgensi: (a, b) => (URGENCY_RANK[b.urgency] ?? 0) - (URGENCY_RANK[a.urgency] ?? 0)
    || time(a.created_at) - time(b.created_at),

  // Dukungan pengguna: vote "segera" terbanyak dulu, lalu total vote.
  dukungan: (a, b) => votesSegera(b) - votesSegera(a) || votesTotal(b) - votesTotal(a),

  // Tiket terbaru dulu.
  terbaru: (a, b) => time(b.created_at) - time(a.created_at),

  // Tiket terlama dulu (antrean paling adil untuk FIFO).
  terlama: (a, b) => time(a.created_at) - time(b.created_at),

  // Kelompokkan per gedung, lalu per lantai, lalu per ruangan — enak dibaca
  // teknisi yang bekerja gedung per gedung.
  gedung: (a, b) => String(a.location?.building_code ?? a.building_code ?? '')
    .localeCompare(String(b.location?.building_code ?? b.building_code ?? ''))
    || String(a.location?.floor ?? a.floor_name ?? '').localeCompare(String(b.location?.floor ?? b.floor_name ?? ''), 'id', { numeric: true })
    || String(a.location?.room ?? a.room_name ?? '').localeCompare(String(b.location?.room ?? b.room_name ?? ''), 'id', { numeric: true }),

  // Status yang butuh tindakan dulu.
  status: (a, b) => (STATUS_RANK[b.status] ?? 0) - (STATUS_RANK[a.status] ?? 0)
    || time(a.created_at) - time(b.created_at),

  // Urut kode menaik — prasyarat binary search di search.js.
  kode: (a, b) => compareCode(a.code, b.code),
};

export const SORT_LABELS = {
  urgensi: 'Urgensi tertinggi',
  dukungan: 'Vote "segera" terbanyak',
  terbaru: 'Terbaru',
  terlama: 'Terlama (paling lama menunggu)',
  gedung: 'Gedung, lantai, ruangan',
  status: 'Status perlu tindakan',
  kode: 'Kode tiket (menaik)',
};

// ---------------------------------------------------------------------
// Algoritma pengurutan
// ---------------------------------------------------------------------

/**
 * Insertion sort — sisipkan tiap elemen ke posisinya di bagian kiri yang
 * sudah terurut.
 *
 * Dipakai sebagai cutoff di dalam mergeSort untuk potongan kecil: pada n
 * kecil, overhead rekursi merge lebih mahal daripada perbandingan langsung.
 *
 * Kompleksitas waktu: O(n^2) terburuk & rata-rata, O(n) bila data sudah
 *   hampir terurut (kasus nyata: antrean admin yang hanya bertambah sedikit).
 * Kompleksitas ruang: O(1) — in-place.
 * Stabil: ya (hanya menggeser saat benar-benar lebih besar, bukan >=).
 */
export function insertionSort(arr, compare, lo = 0, hi = arr.length - 1) {
  for (let i = lo + 1; i <= hi; i += 1) {
    const key = arr[i];
    let j = i - 1;
    while (j >= lo && compare(arr[j], key) > 0) {   // ">" bukan ">=", demi stabilitas
      arr[j + 1] = arr[j];
      j -= 1;
    }
    arr[j + 1] = key;
  }
  return arr;
}

const INSERTION_CUTOFF = 12;

/**
 * Merge sort — bagi array jadi dua, urutkan masing-masing, lalu gabungkan.
 *
 * Inilah algoritma utama untuk daftar tiket, karena:
 *   - STABIL: tiket dengan urgensi sama mempertahankan urutan sebelumnya,
 *     sehingga pengurutan berlapis (urut tanggal lalu urut urgensi) memberi
 *     hasil yang dapat diprediksi admin.
 *   - O(n log n) DIJAMIN, tidak punya kasus terburuk O(n^2) seperti quicksort
 *     pada data yang sudah terurut — dan data antrean FastRep memang sering
 *     datang dalam keadaan hampir terurut menurut tanggal.
 *
 * Kompleksitas waktu: O(n log n) pada semua kasus — log n tingkat pembagian,
 *   tiap tingkat melakukan O(n) penggabungan.
 * Kompleksitas ruang: O(n) untuk buffer penggabungan.
 *
 * @returns {Array} array BARU; masukan tidak diubah.
 */
export function mergeSort(input, compare) {
  const arr = input.slice();
  if (arr.length <= 1) return arr;
  const buffer = new Array(arr.length);

  const sortRange = (lo, hi) => {
    if (hi - lo + 1 <= INSERTION_CUTOFF) { insertionSort(arr, compare, lo, hi); return; }
    const mid = (lo + hi) >> 1;
    sortRange(lo, mid);
    sortRange(mid + 1, hi);
    if (compare(arr[mid], arr[mid + 1]) <= 0) return;   // sudah terurut, lewati merge
    merge(lo, mid, hi);
  };

  const merge = (lo, mid, hi) => {
    for (let i = lo; i <= hi; i += 1) buffer[i] = arr[i];
    let i = lo; let j = mid + 1;
    for (let k = lo; k <= hi; k += 1) {
      if (i > mid) arr[k] = buffer[j++];
      else if (j > hi) arr[k] = buffer[i++];
      // "<= 0" menjaga stabilitas: bila seri, elemen dari separuh kiri dulu.
      else if (compare(buffer[i], buffer[j]) <= 0) arr[k] = buffer[i++];
      else arr[k] = buffer[j++];
    }
  };

  sortRange(0, arr.length - 1);
  return arr;
}

/**
 * Quick sort — pilih pivot, partisi jadi "lebih kecil" dan "lebih besar",
 * lalu urutkan tiap bagian.
 *
 * Disediakan sebagai pembanding pada halaman admin (berapa langkah vs merge
 * sort pada data yang sama). Pivot memakai median-of-three (kiri, tengah,
 * kanan) agar data yang sudah terurut — penyebab klasik kasus terburuk
 * O(n^2) — tidak lagi membuat partisi timpang.
 *
 * Kompleksitas waktu: O(n log n) rata-rata; O(n^2) terburuk (mis. semua
 *   elemen sama nilainya menurut comparator).
 * Kompleksitas ruang: O(log n) untuk tumpukan rekursi — in-place.
 * Stabil: TIDAK — karena itu merge sort tetap jadi default untuk tampilan.
 */
export function quickSort(input, compare) {
  const arr = input.slice();

  const swap = (i, j) => { const t = arr[i]; arr[i] = arr[j]; arr[j] = t; };

  const medianOfThree = (lo, hi) => {
    const mid = (lo + hi) >> 1;
    if (compare(arr[mid], arr[lo]) < 0) swap(mid, lo);
    if (compare(arr[hi], arr[lo]) < 0) swap(hi, lo);
    if (compare(arr[hi], arr[mid]) < 0) swap(hi, mid);
    return mid;
  };

  const sortRange = (lo, hi) => {
    while (lo < hi) {
      if (hi - lo + 1 <= INSERTION_CUTOFF) { insertionSort(arr, compare, lo, hi); return; }
      const mid = medianOfThree(lo, hi);
      swap(mid, hi - 1);                       // sembunyikan pivot di dekat ujung
      const pivot = arr[hi - 1];
      let i = lo; let j = hi - 1;
      for (;;) {
        while (compare(arr[++i], pivot) < 0);
        while (compare(pivot, arr[--j]) < 0) { if (j === lo) break; }
        if (i >= j) break;
        swap(i, j);
      }
      swap(i, hi - 1);                          // kembalikan pivot ke posisinya
      // Rekursi pada sisi yang lebih kecil, iterasi pada sisi besar
      // (tail-call elimination manual) -> tumpukan rekursi dijamin O(log n).
      if (i - lo < hi - i) { sortRange(lo, i - 1); lo = i + 1; }
      else { sortRange(i + 1, hi); hi = i - 1; }
    }
  };

  if (arr.length > 1) sortRange(0, arr.length - 1);
  return arr;
}

// ---------------------------------------------------------------------
// Pintu masuk yang dipakai halaman admin
// ---------------------------------------------------------------------

/**
 * Urutkan daftar laporan menurut salah satu kunci di COMPARATORS.
 *
 * Default memakai merge sort karena stabil dan O(n log n) terjamin.
 * Parameter `algorithm` memungkinkan halaman admin membandingkan hasil dan
 * jumlah langkah antara merge sort, quick sort, dan insertion sort.
 *
 * Kompleksitas waktu: sesuai algoritma terpilih (lihat masing-masing).
 *
 * @param {Array} reports
 * @param {keyof COMPARATORS} key
 * @param {'merge'|'quick'|'insertion'} algorithm
 * @returns {Array} array baru
 */
export function sortBy(reports, key = 'urgensi', algorithm = 'merge') {
  const base = COMPARATORS[key] || COMPARATORS.urgensi;
  // Pemecah seri terakhir: kode tiket, supaya urutan selalu deterministik
  // (dua kali render dengan data sama menghasilkan urutan identik).
  const compare = (a, b) => base(a, b) || compareCode(a.code, b.code);

  if (algorithm === 'quick') return quickSort(reports, compare);
  if (algorithm === 'insertion') return insertionSort(reports.slice(), compare);
  return mergeSort(reports, compare);
}

/**
 * Hitung jumlah perbandingan nyata sebuah algoritma atas data tertentu.
 * Dipakai halaman admin untuk memperlihatkan O(n log n) vs O(n^2) dengan
 * angka dari data asli, bukan sekadar teori.
 *
 * Kompleksitas waktu: sama dengan algoritma yang diukur.
 */
export function countComparisons(reports, key = 'urgensi', algorithm = 'merge') {
  const base = COMPARATORS[key] || COMPARATORS.urgensi;
  let n = 0;
  const compare = (a, b) => { n += 1; return base(a, b) || compareCode(a.code, b.code); };
  if (algorithm === 'quick') quickSort(reports, compare);
  else if (algorithm === 'insertion') insertionSort(reports.slice(), compare);
  else mergeSort(reports, compare);
  return n;
}
