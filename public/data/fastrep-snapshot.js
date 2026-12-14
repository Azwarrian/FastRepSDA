// =====================================================================
// SNAPSHOT DATA NYATA FASTREP — hanya untuk pengujian lokal / demo
// =====================================================================
// Diambil apa adanya dari database Supabase project FastRep
// (ltckmrfyonkgxrzferwj) pada 14 Desember 2026: 26 laporan FR-0001 s.d.
// FR-0026, 2 gedung, 13 lantai, 8 kategori kerusakan, 67 vote.
//
// Bentuk objeknya SENGAJA dibuat identik dengan keluaran endpoint
// GET /api/reports milik FastRepRev (lihat presentReport() pada
// lib/routes/reports.js), yaitu memakai `location{}` dan `votes{}`.
// Dengan begitu modul SDA menerima bentuk data yang sama persis baik saat
// dijalankan dari API nyata maupun dari snapshot ini.
//
// Berkas ini TIDAK dipakai ketika halaman admin berhasil menghubungi API:
// data nyata selalu didahulukan, snapshot hanya jaring pengaman agar fitur
// tetap bisa diuji tanpa kredensial Supabase. Database tidak pernah ditulis.
// =====================================================================

/** Gedung sesuai tabel `buildings`. */
export const SNAPSHOT_BUILDINGS = [
  { id: 1, code: 'A', name: 'Gedung A', floors: 7 },
  { id: 2, code: 'B', name: 'Gedung B (Lab PLT)', floors: 6 },
];

/** Kategori sesuai tabel `categories`. */
export const SNAPSHOT_CATEGORIES = [
  { id: 1, code: 'listrik', name: 'Listrik' },
  { id: 2, code: 'ac', name: 'AC & pendingin' },
  { id: 3, code: 'furnitur', name: 'Furnitur' },
  { id: 4, code: 'elektronik', name: 'Komputer & elektronik' },
  { id: 5, code: 'sanitasi', name: 'Air & sanitasi' },
  { id: 6, code: 'bangunan', name: 'Bangunan' },
  { id: 8, code: 'mekanikal', name: 'Lift & mekanikal' },
  { id: 7, code: 'lainnya', name: 'Lainnya' },
];

// Bentuk ringkas: [id, kode, barang, urgensi, status, tgl_rusak, dibuat,
//                  gedung_id, lantai, ruangan, kode_ruangan, kategori_id,
//                  vote_segera, vote_cukup, vote_baru, penanganan, estimasi, reopen]
const RAW = [
  [1, 'FR-0001', 'Dinding & lampu plafon', 'sedang', 'selesai', '2025-10-20', '2025-10-20T00:00:00+00:00', 1, 3, 'Ruang 3008', '3008', 6, 0, 0, 1, 'SERVIS', '2025-11-02', 0],
  [2, 'FR-0002', 'Kursi tunggu 3 dudukan', 'sedang', 'selesai', '2025-11-12', '2025-11-12T01:07:00+00:00', 1, 2, 'Tata Usaha', 'TU', 3, 1, 0, 3, 'SERVIS', '2025-11-19', 0],
  [3, 'FR-0003', 'Panel dinding bawah jendela', 'rendah', 'selesai', '2025-12-03', '2025-12-03T00:14:00+00:00', 1, 5, 'Ruang 5017', '5017', 6, 2, 1, 1, 'SERVIS', '2025-12-12', 0],
  [4, 'FR-0004', 'Kursi Kuliah', 'rendah', 'selesai', '2026-01-22', '2026-01-22T01:21:00+00:00', 1, 2, 'Ruang 2014', '2014', 3, 2, 1, 0, 'SERVIS', '2026-01-24', 0],
  [5, 'FR-0005', 'Stop Kontak', 'tinggi', 'selesai', '2026-02-05', '2026-02-05T00:28:00+00:00', 1, 5, 'Ruang 5003', '5003', 1, 2, 0, 0, 'SERVIS', '2026-02-06', 0],
  [6, 'FR-0006', 'Kloset', 'tinggi', 'dibuka_ulang', '2026-02-26', '2026-02-26T01:35:00+00:00', 1, 3, 'Toilet Laki-laki', 'WC-L3', 5, 3, 0, 0, 'SERVIS', '2026-03-01', 1],
  [7, 'FR-0007', 'Papan Tulis', 'sedang', 'selesai', '2026-03-10', '2026-03-10T00:42:00+00:00', 1, 4, 'Ruang 4005', '4005', 3, 1, 0, 0, 'BELI_BARU', '2026-03-26', 0],
  [8, 'FR-0008', 'Kotak P3K', 'rendah', 'selesai', '2026-04-14', '2026-04-14T01:49:00+00:00', 1, 3, 'Ruang 3008', '3008', 7, 3, 0, 0, 'SERVIS', '2026-04-16', 0],
  [9, 'FR-0009', 'Mesin press hidrolik', 'sedang', 'selesai', '2026-04-28', '2026-04-28T00:56:00+00:00', 2, 2, 'Ruang 205', '205', 8, 1, 1, 1, 'SERVIS', '2026-05-06', 0],
  [10, 'FR-0010', 'Kursi tunggu besi 4 dudukan', 'sedang', 'selesai', '2026-05-20', '2026-05-20T01:03:00+00:00', 1, 2, 'Ruang Administrasi', 'ADM', 3, 0, 1, 0, 'BELI_BARU', '2026-06-08', 0],
  [11, 'FR-0011', 'Kursi tunggu 3 dudukan', 'sedang', 'perlu_konfirmasi', '2026-06-08', '2026-06-08T00:10:00+00:00', 2, 1, 'Ruang 103', '103', 3, 1, 0, 2, 'SERVIS', '2026-12-12', 0],
  [12, 'FR-0012', 'Box hydrant', 'tinggi', 'selesai', '2026-06-25', '2026-06-25T01:17:00+00:00', 2, 3, 'Ruang 306', '306', 5, 2, 0, 0, 'SERVIS', '2026-07-01', 0],
  [13, 'FR-0013', 'Tempat sampah koridor', 'rendah', 'selesai', '2026-07-02', '2026-07-02T00:24:00+00:00', 1, 6, 'Ruang 6011', '6011', 7, 1, 1, 1, 'BELI_BARU', '2026-07-10', 0],
  [14, 'FR-0014', 'TV informasi lobi', 'sedang', 'selesai', '2026-07-30', '2026-07-30T01:31:00+00:00', 2, 1, 'Area Lift', 'LIFT-B', 4, 1, 1, 1, 'BELI_BARU', '2026-08-24', 0],
  [15, 'FR-0015', 'Tangga utama', 'sedang', 'diproses', '2026-08-18', '2026-08-18T00:38:00+00:00', 1, 1, 'Area Lift', 'LIFT-A', 6, 1, 0, 0, 'SERVIS', '2026-12-17', 0],
  [16, 'FR-0016', 'Pintu Bilik', 'tinggi', 'selesai', '2026-09-02', '2026-09-02T01:45:00+00:00', 2, 2, 'Toilet Laki-laki', 'WC-L2', 6, 4, 0, 0, 'BELI_BARU', '2026-09-18', 0],
  [17, 'FR-0017', 'Lift A2', 'tinggi', 'selesai', '2026-09-15', '2026-09-15T00:52:00+00:00', 1, 1, 'Area Lift', 'LIFT-A', 8, 1, 0, 0, 'SERVIS', '2026-09-28', 0],
  [18, 'FR-0018', 'Cermin wastafel', 'rendah', 'menunggu', '2026-10-06', '2026-10-06T01:59:00+00:00', 1, 2, 'Toilet Laki-laki', 'WC-L2', 6, 3, 0, 1, null, null, 0],
  [19, 'FR-0019', 'Stop Kontak', 'tinggi', 'diproses', '2026-10-21', '2026-10-21T00:06:00+00:00', 2, 3, 'Ruang 306', '306', 1, 4, 0, 0, 'SERVIS', '2026-12-13', 0],
  [20, 'FR-0020', 'Traffic cone', 'rendah', 'selesai', '2026-11-05', '2026-11-05T01:13:00+00:00', 1, 1, 'Taman & Area Terbuka', 'TAMAN', 7, 0, 1, 1, 'BELI_BARU', '2026-11-13', 0],
  [21, 'FR-0021', 'Water fountain (Air Siap Minum)', 'sedang', 'menunggu', '2026-11-18', '2026-11-18T00:20:00+00:00', 1, 2, 'Musholla', 'MSH-2', 5, 0, 0, 4, null, null, 0],
  [22, 'FR-0022', 'Lift A1', 'tinggi', 'diproses', '2026-11-24', '2026-11-24T01:27:00+00:00', 1, 1, 'Area Lift', 'LIFT-A', 8, 4, 0, 0, 'BELI_BARU', '2026-12-31', 0],
  [23, 'FR-0023', 'Area lobi lantai 1', 'sedang', 'menunggu', '2026-12-01', '2026-12-01T00:34:00+00:00', 1, 1, 'Taman & Area Terbuka', 'TAMAN', 6, 2, 2, 0, null, null, 0],
  [24, 'FR-0024', 'Paving & Jalan Setapak', 'tinggi', 'diproses', '2026-12-03', '2026-12-03T01:41:00+00:00', 1, 1, 'Taman & Area Terbuka', 'TAMAN', 6, 1, 0, 0, 'SERVIS', '2026-12-14', 0],
  [25, 'FR-0025', 'Loker', 'sedang', 'menunggu', '2026-12-09', '2026-12-09T00:48:00+00:00', 1, 7, 'Gym', 'GYM', 3, 1, 0, 0, null, null, 0],
  [26, 'FR-0026', 'Wallpaper dinding', 'rendah', 'menunggu', '2026-12-09', '2026-12-09T01:55:00+00:00', 1, 7, 'Gym', 'GYM', 6, 0, 1, 0, null, null, 0],
];

const BUILDING = new Map(SNAPSHOT_BUILDINGS.map((b) => [b.id, b]));
const CATEGORY = new Map(SNAPSHOT_CATEGORIES.map((c) => [c.id, c]));

/**
 * Bentangkan baris ringkas menjadi objek laporan selengkap keluaran API.
 * Kompleksitas waktu: O(n).
 */
export const SNAPSHOT_REPORTS = RAW.map((row) => {
  const [id, code, itemName, urgency, status, damagedOn, createdAt, buildingId, floorLevel,
    roomName, roomCode, categoryId, segera, cukup, baru, method, eta, reopen] = row;
  const b = BUILDING.get(buildingId);
  const c = CATEGORY.get(categoryId);
  return {
    id,
    code,
    item_name: itemName,
    urgency,
    status,
    damaged_on: damagedOn,
    created_at: createdAt,
    updated_at: createdAt,
    reopen_count: reopen,
    is_anonymous: false,
    is_mine: false,
    building_id: buildingId,
    category_id: categoryId,
    category_code: c.code,
    category_name: c.name,
    reporter_display: 'Data contoh',
    description: '',
    // Bentuk yang dipakai frontend FastRepRev
    location: {
      building: b.name,
      building_code: b.code,
      floor: `Lantai ${floorLevel}`,
      room: roomName,
      room_code: roomCode,
    },
    // Kolom mentah v_reports, agar modul SDA juga bisa menerima bentuk ini
    building_code: b.code,
    building_name: b.name,
    floor_name: `Lantai ${floorLevel}`,
    floor_level: floorLevel,
    room_name: roomName,
    room_code: roomCode,
    votes: { segera, cukup, baru, total: segera + cukup + baru, mine: null },
    comment_count: 0,
    media_count: 0,
    handling: method ? { method, service_duration: null, service_days: null, started_on: null, estimated_done_on: eta, completed_at: null } : null,
  };
});

/** Tanggal pengambilan snapshot, ditampilkan di UI agar jelas ini bukan data langsung. */
export const SNAPSHOT_TAKEN_AT = '2026-12-14';
