// =====================================================================
// GRAF KAMPUS FASTREP — definisi simpul & sisi berbobot
// =====================================================================
// Simpul dan sisi di sini diturunkan dari data lokasi ASLI project FastRep
// (tabel buildings / floors / rooms di Supabase):
//
//   buildings : Gedung A (kode A) dan Gedung B / Lab PLT (kode B)
//   floors    : Gedung A punya Lantai 1-7, Gedung B punya Lantai 1-6
//   rooms     : 234 ruangan, termasuk "Area Lift" dan "Taman & Area Terbuka"
//
// Satu simpul = satu TITIK SINGGAH teknisi, yaitu satu lantai pada satu
// gedung (mis. A3 = Gedung A Lantai 3). Ruangan tidak dijadikan simpul
// tersendiri karena begitu teknisi sampai di sebuah lantai, perpindahan
// antar-ruangan di lantai itu hanya hitungan detik — memecahnya menjadi 234
// simpul akan menggelembungkan graf tanpa mengubah urutan rute.
// Pengecualian: "Taman & Area Terbuka" dipisah menjadi simpulnya sendiri
// karena secara fisik berada di luar gedung, bukan di dalam Lantai 1.
//
// Bobot sisi = estimasi waktu tempuh JALAN KAKI dalam menit.
// =====================================================================

import { buildGraph } from './graph.js';

/** Titik berangkat & pulang teknisi. */
export const DEPOT = 'POS';

/** Waktu tempuh (menit) — satu tempat terpusat agar mudah dikalibrasi. */
export const TRAVEL = {
  stairPerFloor: 2.0,   // naik/turun satu lantai lewat tangga
  liftWait: 1.8,        // rata-rata menunggu lift datang
  liftPerFloor: 0.3,    // perjalanan lift per lantai
  corridorAB: 3.0,      // koridor penghubung lobi Gedung A <-> lobi Gedung B
  posToA: 4.0,          // Pos Teknisi -> lobi Gedung A
  posToTaman: 2.0,      // Pos Teknisi -> taman / area terbuka
  tamanToA: 2.0,        // taman -> lobi Gedung A
};

/**
 * Struktur gedung sesuai isi tabel `floors`.
 * Ubah di sini bila admin menambah lantai lewat menu Master Lokasi.
 */
export const BUILDINGS = [
  { code: 'A', name: 'Gedung A', floors: 7, lift: 'Lift A' },
  { code: 'B', name: 'Gedung B (Lab PLT)', floors: 6, lift: 'Lift B' },
];

/** Simpul khusus untuk ruangan yang berada di luar gedung. */
export const OUTDOOR = { id: 'TAMAN', label: 'Taman & Area Terbuka', kind: 'outdoor' };

/**
 * Susun daftar simpul dan sisi, lalu bangun objek Graph.
 *
 * @param {{liftA?: boolean, liftB?: boolean}} options
 *        Matikan lift untuk mensimulasikan lift rusak — langsung relevan
 *        dengan tiket nyata FR-0017 "Lift A2" dan FR-0022 "Lift A1".
 *        Saat lift mati, Dijkstra otomatis beralih ke jalur tangga dan
 *        rute kunjungan tersusun ulang.
 *
 * Kompleksitas waktu: O(V + E) — di sini 15 simpul dan 26 sisi.
 */
export function buildCampusGraph({ liftA = true, liftB = true } = {}) {
  const vertices = [{
    id: DEPOT, label: 'Pos Teknisi Sarpras', kind: 'depot', building: null, floor: null,
  }, {
    ...OUTDOOR, building: 'A', floor: 1,
  }];
  const edges = [];
  const liftOn = { A: liftA, B: liftB };

  for (const b of BUILDINGS) {
    for (let level = 1; level <= b.floors; level += 1) {
      vertices.push({
        id: `${b.code}${level}`,
        label: `${b.name} · Lantai ${level}`,
        shortLabel: `${b.code}-L${level}`,
        kind: level === 1 ? 'lobby' : 'floor',
        building: b.code,
        buildingName: b.name,
        floor: level,
      });
      // Tangga: menghubungkan lantai yang bersebelahan.
      if (level > 1) {
        edges.push({
          from: `${b.code}${level - 1}`, to: `${b.code}${level}`,
          minutes: TRAVEL.stairPerFloor, via: `Tangga ${b.code}`,
        });
      }
      // Lift: jalur pintas dari lobi langsung ke lantai tujuan.
      // Naik 1 lantai -> lift 1,8 + 0,3 = 2,1 menit, tangga 2,0 menit, jadi
      // tangga menang. Naik 6 lantai -> lift 1,8 + 1,8 = 3,6 menit, tangga
      // 12,0 menit, jadi lift menang. Dijkstra memilih sendiri yang tercepat,
      // sesuai perilaku nyata orang di gedung bertingkat.
      // Catatan: sisi lift dan sisi tangga bisa menghubungkan pasangan simpul
      // yang sama (mis. A1-A2); Graph.addEdge() menyimpan yang tercepat.
      if (level > 1 && liftOn[b.code]) {
        edges.push({
          from: `${b.code}1`, to: `${b.code}${level}`,
          minutes: TRAVEL.liftWait + TRAVEL.liftPerFloor * (level - 1), via: b.lift,
        });
      }
    }
  }

  // Jalur luar gedung
  edges.push({ from: DEPOT, to: 'A1', minutes: TRAVEL.posToA, via: 'Jalan utama' });
  edges.push({ from: DEPOT, to: OUTDOOR.id, minutes: TRAVEL.posToTaman, via: 'Jalan setapak' });
  edges.push({ from: OUTDOOR.id, to: 'A1', minutes: TRAVEL.tamanToA, via: 'Pintu samping' });
  edges.push({ from: 'A1', to: 'B1', minutes: TRAVEL.corridorAB, via: 'Koridor penghubung' });

  const graph = buildGraph({ vertices, edges });
  graph.edgeList = edges;          // disimpan untuk keperluan tampilan/legenda
  graph.liftStatus = { A: liftA, B: liftB };
  return graph;
}

/** Cocokkan nama ruangan yang berada di luar gedung. */
const OUTDOOR_RE = /taman|area terbuka|parkir|lapangan|halaman/i;

/**
 * Petakan satu laporan kerusakan ke id simpul graf tempat teknisi harus datang.
 *
 * Menerima bentuk data apa adanya dari API FastRepRev, yang menyajikan lokasi
 * sebagai objek `location: {building_code, floor, room}` sekaligus kolom
 * mentah `building_code` / `floor_name`.
 *
 * Kompleksitas waktu: O(1).
 *
 * @returns {string|null} id simpul, atau null bila lokasi tak bisa dipetakan.
 */
export function reportToNode(report) {
  const loc = report.location || {};
  const room = String(loc.room ?? report.room_name ?? '');
  if (OUTDOOR_RE.test(room)) return OUTDOOR.id;

  const code = String(loc.building_code ?? report.building_code ?? '').toUpperCase();
  const floorText = String(loc.floor ?? report.floor_name ?? '');
  const level = report.floor_level ?? Number(floorText.replace(/\D/g, ''));
  if (!code || !Number.isFinite(level) || level < 1) return null;
  return `${code}${level}`;
}

/**
 * Kelompokkan laporan per simpul lokasi.
 *
 * Satu kunjungan teknisi ke sebuah lantai bisa menyelesaikan beberapa tiket
 * sekaligus, jadi penggabungan ini yang membuat rute realistis: titik yang
 * dikunjungi adalah LOKASI unik, bukan jumlah tiket.
 *
 * Kompleksitas waktu: O(n). Kompleksitas ruang: O(n).
 *
 * @returns {Map<string, object[]>} id simpul -> daftar laporan di situ
 */
export function groupReportsByNode(reports) {
  const map = new Map();
  for (const r of reports) {
    const node = reportToNode(r);
    if (!node) continue;
    const bucket = map.get(node);
    if (bucket) bucket.push(r);
    else map.set(node, [r]);
  }
  return map;
}
