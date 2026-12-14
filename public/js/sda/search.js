// =====================================================================
// MATERI SDA #3a — SEARCHING (Pencarian)
// =====================================================================
// Tiga strategi pencarian laporan kerusakan, masing-masing dipilih sesuai
// bentuk pertanyaannya:
//
//   1. Binary search   — cari kode tiket persis (FR-0019)            O(log n)
//   2. Sequential search — cari kata kunci bebas (nama barang/ruangan) O(n*m)
//   3. Indeks hash     — saring per gedung / kategori / status        O(1) lookup
//
// Keterkaitan: binary search hanya sah di atas data yang sudah terurut,
// jadi berkas ini bergantung pada materi Sorting (sort.js) — pencarian
// kode memanggil sortReports('kode') lebih dulu. Hasil penyaringan di sini
// menjadi isi antrean pada materi Queue.
// =====================================================================

import { compareCode, sortBy } from './sort.js';

/**
 * Normalisasi teks untuk pencocokan: huruf kecil, tanpa spasi berlebih.
 * Kompleksitas waktu: O(panjang teks).
 */
export const normalize = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Rapikan ketikan kode tiket: "fr19", "19", "FR-19" -> "FR-0019".
 * Mengizinkan admin mengetik seadanya tanpa gagal mencari.
 * Kompleksitas waktu: O(1).
 */
export function normalizeCode(input) {
  const raw = String(input ?? '').toUpperCase().replace(/\s/g, '');
  const m = raw.match(/^(?:FR-?)?(\d{1,6})$/);
  return m ? `FR-${m[1].padStart(4, '0')}` : raw;
}

// ---------------------------------------------------------------------
// 1. Binary search — pencarian kode tiket
// ---------------------------------------------------------------------

/**
 * Binary search atas array laporan yang SUDAH terurut menaik berdasarkan kode.
 *
 * Cara kerja: bandingkan kode target dengan elemen tengah; karena array
 * terurut, separuh ruang pencarian langsung dibuang tiap langkah. Untuk 26
 * tiket cukup <= 5 perbandingan; untuk 1.000.000 tiket cukup <= 20.
 *
 * Perbandingan memakai compareCode() yang membandingkan bagian ANGKA, bukan
 * teks mentah. Penting karena urutan leksikografis "FR-10000" < "FR-9999"
 * akan salah, sedangkan 10000 > 9999 benar.
 *
 * Kompleksitas waktu: O(log n) — ruang pencarian dibagi dua tiap iterasi.
 * Kompleksitas ruang: O(1) — hanya tiga variabel indeks (iteratif, bukan rekursif).
 *
 * @param {Array} sortedReports laporan terurut menaik menurut `code`
 * @param {string} code kode tiket yang dicari
 * @returns {{index: number, report: object|null, comparisons: number}}
 *          index -1 bila tidak ditemukan. `comparisons` dipakai halaman admin
 *          untuk memperlihatkan jumlah langkah nyata vs n.
 */
export function binarySearchByCode(sortedReports, code) {
  const target = normalizeCode(code);
  let low = 0;
  let high = sortedReports.length - 1;
  let comparisons = 0;

  while (low <= high) {
    const mid = (low + high) >> 1;              // pembagian dua tanpa floating point
    comparisons += 1;
    const cmp = compareCode(sortedReports[mid].code, target);
    if (cmp === 0) return { index: mid, report: sortedReports[mid], comparisons };
    if (cmp < 0) low = mid + 1;                 // target ada di separuh kanan
    else high = mid - 1;                        // target ada di separuh kiri
  }
  return { index: -1, report: null, comparisons };
}

/**
 * Pembanding: cari kode tiket dengan pemindaian berurutan.
 * Disediakan agar halaman admin bisa menampilkan selisih jumlah langkah
 * antara O(n) dan O(log n) memakai data yang sama.
 *
 * Kompleksitas waktu: O(n).
 */
export function linearSearchByCode(reports, code) {
  const target = normalizeCode(code);
  let comparisons = 0;
  for (let i = 0; i < reports.length; i += 1) {
    comparisons += 1;
    if (compareCode(reports[i].code, target) === 0) return { index: i, report: reports[i], comparisons };
  }
  return { index: -1, report: null, comparisons };
}

// ---------------------------------------------------------------------
// 2. Sequential search — pencarian kata kunci
// ---------------------------------------------------------------------

/**
 * Gabungkan field yang bisa dicari menjadi satu teks.
 * Mengikuti kolom yang memang dicari backend FastRepRev
 * (item_name, code, room_name, building_name) ditambah kategori.
 * Kompleksitas waktu: O(panjang total field).
 */
export function searchableText(report) {
  const loc = report.location || {};
  return normalize([
    report.code,
    report.item_name,
    loc.building || report.building_name,
    loc.floor || report.floor_name,
    loc.room || report.room_name,
    loc.room_code || report.room_code,
    report.category_name,
    report.description,
  ].filter(Boolean).join(' '));
}

/**
 * Sequential (linear) search dengan pencocokan banyak kata kunci.
 *
 * Sebuah laporan lolos bila SEMUA kata kunci muncul di teks gabungannya
 * (logika AND), sehingga "lift gedung a" menyempit, bukan melebar.
 *
 * Mengapa bukan binary search: kata kunci bisa muncul di tengah teks mana
 * pun, dan tidak ada pengurutan yang bisa membuat substring terurut. Jadi
 * setiap kandidat memang harus diperiksa — O(n) di sini optimal.
 *
 * Kompleksitas waktu: O(n * m) dengan n = jumlah laporan dan m = panjang
 *   rata-rata teks yang dicari (biaya indexOf per kata kunci).
 * Kompleksitas ruang: O(n) untuk hasil, O(1) tambahan untuk proses.
 *
 * @returns {{items: Array, comparisons: number}}
 */
export function sequentialSearch(reports, keyword) {
  const words = normalize(keyword).split(' ').filter(Boolean);
  if (!words.length) return { items: reports.slice(), comparisons: 0 };

  const items = [];
  let comparisons = 0;
  for (const report of reports) {
    const haystack = report._searchText || searchableText(report);
    comparisons += 1;
    let ok = true;
    for (const w of words) {
      if (!haystack.includes(w)) { ok = false; break; }   // gagal cepat
    }
    if (ok) items.push(report);
  }
  return { items, comparisons };
}

// ---------------------------------------------------------------------
// 3. Indeks hash — penyaringan per kategori
// ---------------------------------------------------------------------

/**
 * Bangun indeks terbalik (inverted index) dari laporan.
 *
 * Satu kali penelusuran O(n) menghasilkan Map yang memetakan nilai -> daftar
 * laporan, sehingga penyaringan berikutnya tinggal mengambil ember (bucket)
 * dengan biaya O(1) alih-alih memindai ulang seluruh laporan.
 *
 * Trade-off klasik ruang vs waktu: menambah memori O(n) per indeks demi
 * menurunkan biaya penyaringan berulang dari O(n) menjadi O(1).
 *
 * Kompleksitas waktu: O(n) membangun, O(1) rata-rata per lookup.
 * Kompleksitas ruang: O(n).
 */
export function buildIndex(reports, keyFn) {
  const index = new Map();
  for (const r of reports) {
    const key = keyFn(r);
    if (key === undefined || key === null) continue;
    const bucket = index.get(key);
    if (bucket) bucket.push(r);
    else index.set(key, [r]);
  }
  return index;
}

/**
 * Siapkan paket indeks untuk satu kumpulan laporan.
 * Dipanggil sekali setiap data dimuat ulang dari API FastRep.
 * Kompleksitas waktu: O(n) (tiga penelusuran linear + satu pengurutan O(n log n)).
 */
export function buildReportIndexes(reports) {
  // Cache teks pencarian sekali saja agar sequentialSearch tidak menyusunnya berulang.
  for (const r of reports) r._searchText = searchableText(r);
  return {
    all: reports,
    byCode: sortBy(reports, 'kode'),                                    // prasyarat binary search
    byBuilding: buildIndex(reports, (r) => r.building_id ?? r.location?.building_code),
    byCategory: buildIndex(reports, (r) => r.category_id ?? r.category_name),
    byStatus: buildIndex(reports, (r) => r.status),
    byUrgency: buildIndex(reports, (r) => r.urgency),
  };
}

/**
 * Jalankan seluruh tahap pencarian sesuai kriteria dari halaman admin.
 *
 * Urutan tahap dipilih supaya kandidat menyusut secepat mungkin:
 *   a. kode persis   -> binary search, langsung selesai (O(log n))
 *   b. penyaring kategori -> ambil bucket indeks terkecil (O(1)), lalu
 *      saring sisanya atas kandidat yang sudah mengecil
 *   c. kata kunci    -> sequential search atas kandidat tersisa (O(k * m))
 *
 * Kompleksitas waktu keseluruhan: O(log n) untuk jalur kode;
 *   O(k * m) untuk jalur kata kunci, dengan k <= n ukuran bucket terkecil.
 *
 * @returns {{items: Array, method: string, comparisons: number, note: string}}
 */
export function searchReports(indexes, { code = '', keyword = '', building = '', category = '', status = '', urgency = '' } = {}) {
  // --- a. Kode tiket persis: jalur tercepat -------------------------
  if (code) {
    const hit = binarySearchByCode(indexes.byCode, code);
    const linear = linearSearchByCode(indexes.all, code);
    return {
      items: hit.report ? [hit.report] : [],
      method: 'Binary search',
      comparisons: hit.comparisons,
      note: `${hit.comparisons} perbandingan (binary, O(log n)) vs ${linear.comparisons} (sequential, O(n)) atas ${indexes.all.length} tiket`,
    };
  }

  // --- b. Penyaring berbasis indeks: mulai dari bucket terkecil -----
  const buckets = [];
  if (building) buckets.push(indexes.byBuilding.get(Number(building)) ?? indexes.byBuilding.get(building) ?? []);
  if (category) buckets.push(indexes.byCategory.get(Number(category)) ?? indexes.byCategory.get(category) ?? []);
  if (status) buckets.push(indexes.byStatus.get(status) ?? []);
  if (urgency) buckets.push(indexes.byUrgency.get(urgency) ?? []);

  let candidates = indexes.all;
  let method = 'Tanpa filter';
  if (buckets.length) {
    buckets.sort((a, b) => a.length - b.length);            // mulai dari yang paling sempit
    candidates = buckets[0];
    for (let i = 1; i < buckets.length; i += 1) {
      const keep = new Set(buckets[i]);
      candidates = candidates.filter((r) => keep.has(r));    // irisan O(k)
    }
    method = `Indeks hash (${buckets.length} filter)`;
  }

  // --- c. Kata kunci bebas ------------------------------------------
  if (keyword) {
    const found = sequentialSearch(candidates, keyword);
    return {
      items: found.items,
      method: buckets.length ? `${method} + sequential search` : 'Sequential search',
      comparisons: found.comparisons,
      note: `${found.comparisons} pemeriksaan teks atas ${candidates.length} kandidat (O(n*m))`,
    };
  }

  return {
    items: candidates.slice(),
    method,
    comparisons: 0,
    note: buckets.length
      ? `${candidates.length} tiket diambil langsung dari indeks (O(1) per bucket)`
      : `${candidates.length} tiket tanpa penyaringan`,
  };
}
