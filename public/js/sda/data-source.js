// =====================================================================
// SUMBER DATA — API nyata FastRep dengan jaring pengaman snapshot
// =====================================================================
// Modul SDA tidak boleh peduli dari mana data laporan berasal. Berkas ini
// yang mengurusnya:
//
//   1. Coba endpoint ASLI project: GET /api/reports (lib/routes/reports.js)
//      memakai klien dan token sesi yang sama dengan halaman admin lain.
//   2. Bila gagal (dijalankan di luar deployment, belum login, atau API
//      sedang tidak bisa dihubungi), pakai snapshot data nyata di
//      public/data/fastrep-snapshot.js agar fitur tetap bisa diuji.
//
// Hanya operasi BACA. Tidak ada endpoint tulis yang dipanggil, sehingga
// database FastRep tidak pernah berubah karena halaman ini.
// =====================================================================

import { api } from '../api.js';
import {
  SNAPSHOT_BUILDINGS, SNAPSHOT_CATEGORIES, SNAPSHOT_REPORTS, SNAPSHOT_TAKEN_AT,
} from '../../data/fastrep-snapshot.js';

const PAGE_SIZE = 50;          // batas maksimum page_size di lib/routes/reports.js
const MAX_PAGES = 20;          // pagar pengaman: paling banyak 1.000 tiket

/**
 * Ambil seluruh laporan dari API FastRep.
 *
 * Memakai scope `feed` (bukan `queue`) karena `queue` otomatis menyaring ke
 * status aktif saja, sedangkan demonstrasi searching & sorting butuh seluruh
 * tiket termasuk yang sudah selesai.
 *
 * Kompleksitas waktu: O(p) permintaan jaringan untuk p halaman, lalu O(n)
 *   penggabungan hasil.
 */
async function fetchAllReports() {
  const items = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const res = await api('/reports', { query: { scope: 'feed', page, page_size: PAGE_SIZE, sort: 'terbaru' } });
    items.push(...(res.items || []));
    const total = res.total ?? items.length;
    if (items.length >= total || !res.items?.length) break;
  }
  return items;
}

/**
 * Muat data laporan + referensi lokasi.
 *
 * @returns {Promise<{reports: Array, buildings: Array, categories: Array,
 *                    source: 'api'|'snapshot', note: string, error?: Error}>}
 */
export async function loadReports() {
  try {
    const reports = await fetchAllReports();
    if (!reports.length) throw new Error('API tidak mengembalikan laporan');

    // Data referensi gedung & kategori untuk isi dropdown penyaring.
    let buildings = SNAPSHOT_BUILDINGS;
    let categories = SNAPSHOT_CATEGORIES;
    try {
      const meta = await api('/meta');
      if (meta?.buildings?.length) {
        buildings = meta.buildings.map((b) => ({ id: b.id, code: b.code, name: b.name, floors: (b.floors || []).length }));
      }
      if (meta?.categories?.length) categories = meta.categories;
    } catch { /* referensi opsional: dropdown boleh pakai daftar snapshot */ }

    return {
      reports,
      buildings,
      categories,
      source: 'api',
      note: `${reports.length} laporan dimuat langsung dari database FastRep`,
    };
  } catch (error) {
    return {
      reports: SNAPSHOT_REPORTS.map((r) => ({ ...r })),
      buildings: SNAPSHOT_BUILDINGS,
      categories: SNAPSHOT_CATEGORIES,
      source: 'snapshot',
      note: `API tidak terjangkau — memakai snapshot ${SNAPSHOT_REPORTS.length} laporan nyata (diambil ${SNAPSHOT_TAKEN_AT})`,
      error,
    };
  }
}
