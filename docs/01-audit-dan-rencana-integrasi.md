# 01 · Audit Codebase FastRepRev & Rencana Integrasi

Dokumen ini adalah tahap pertama pengerjaan: memeriksa project yang sudah berjalan
sebelum satu baris kode pun ditulis, lalu menetapkan di mana materi Struktur Data &
Algoritma akan disisipkan tanpa merusak fitur yang ada.

- **Project yang diaudit:** <https://github.com/Azwarrian/FastRepRev>
- **Deployment:** <https://fastreprev.netlify.app> (halaman admin di `/#/admin`)
- **Database:** Supabase `ltckmrfyonkgxrzferwj`
- **Tanggal audit:** 14 Desember 2026

---

## 1. Ringkasan teknologi

| Aspek | Temuan |
|---|---|
| Frontend | HTML + CSS + JavaScript murni (ES modules). **Tanpa framework** — tanpa React, Vue, atau bundler. |
| Routing | SPA berbasis *hash*. Tabel rute berupa array `ROUTES` di `public/js/app.js`. |
| Backend | Node.js serverless, **satu fungsi** di `api/index.js` yang melayani seluruh `/api/*`. |
| Basis data | Supabase PostgreSQL + Supabase Storage untuk foto/video bukti. |
| Deploy | Netlify (`publish = public`, fungsi di `netlify/functions/api.mjs`); `vercel.json` disediakan untuk Vercel. |
| Ukuran | 48 berkas, ±4.200 baris kode. |

## 2. Struktur folder

```
public/                     Frontend statis
  index.html                Kerangka SPA
  css/app.css               Sistem desain (1 warna utama, 1 aksen, IBM Plex)
  js/app.js                 Sesi, router hash, navigasi
  js/api.js                 Klien REST + unggah ke Supabase Storage
  js/ui.js                  Template auto-escape, format, badge, ikon, toast
  js/components.js          Baris laporan, grup voting, banner renovasi
  js/views/*.js             10 halaman, 4 di antaranya halaman admin
api/index.js                Router + daftar endpoint
lib/routes/*.js             auth, meta, reports, interactions, admin
supabase/schema.sql         Tabel, view v_reports, fungsi transaksi, RLS
scripts/*.mjs               dev-server, generate-seed, check-syntax
```

## 3. Halaman admin yang sudah ada

| Rute | Berkas view | Fungsi |
|---|---|---|
| `#/admin` | `views/admin-queue.js` | Tabel "Antrian Penanganan" |
| `#/admin/statistik` | `views/admin-stats.js` | Rekap tahunan, ekspor CSV |
| `#/admin/renovasi` | `views/admin-renovations.js` | Pengumuman renovasi |
| `#/admin/lokasi` | `views/admin-locations.js` | Master gedung/lantai/ruangan/aset |

Setiap view mengekspor satu fungsi dengan tanda tangan yang seragam:

```js
export async function render(page, ctx, params, alive) { … }
```

`page` adalah elemen kontainer, `ctx` memuat sesi dan helper, `alive()` dipakai untuk
membatalkan render yang sudah usang saat pengguna berpindah halaman. **Konvensi inilah
yang diikuti berkas baru `views/admin-sda.js`,** sehingga ia bisa dipasang ke router
tanpa mengubah apa pun pada mekanisme routing.

## 4. Sumber data asli

Halaman `/#/admin` **sudah terhubung ke data nyata**, bukan mock. Isi database per
14 Desember 2026:

| Tabel | Baris | Keterangan |
|---|---|---|
| `buildings` | 2 | Gedung A, Gedung B (Lab PLT) |
| `floors` | 13 | Gedung A lantai 1–7, Gedung B lantai 1–6 |
| `rooms` | 234 | termasuk "Area Lift", "Taman & Area Terbuka", "Toilet Laki-laki", "Musholla", "Gym" |
| `assets` | 1.391 | barang/fasilitas per ruangan |
| `categories` | 8 | Listrik, AC & pendingin, Furnitur, Komputer & elektronik, Air & sanitasi, Bangunan, Lift & mekanikal, Lainnya |
| `reports` | 26 | tiket `FR-0001` … `FR-0026` |
| `votes` | 67 | pilihan `segera` / `cukup` / `baru` |
| `status_history` | 80 | jejak perubahan status |
| `handlings` | 21 | penanganan `BELI_BARU` / `SERVIS` |

Kolom penting pada `reports`:

- `urgency` ∈ `{rendah, sedang, tinggi}`
- `status` ∈ `{menunggu, diproses, perlu_konfirmasi, selesai, dibuka_ulang}`
- `reopen_count` — berapa kali laporan dibuka ulang karena perbaikan gagal
- `code` — nomor tiket berformat `FR-0001`, dibuat fungsi `fr_next_report_code()`

View `v_reports` menggabungkan laporan dengan nama gedung/lantai/ruangan/kategori dan
rekap vote; inilah yang dibaca endpoint `GET /api/reports`.

**Kesimpulan:** tidak ada data mock yang perlu dihubungkan ulang. Yang dibutuhkan hanya
jaring pengaman berupa *snapshot* data nyata untuk pengujian lokal tanpa kredensial.

## 5. Celah yang menjadi dasar implementasi SDA

Audit menemukan tiga kekosongan nyata pada alur penanganan laporan — bukan kebutuhan
yang dibuat-buat demi tugas:

### 5.1 Tidak ada model spasial sama sekali → slot **Graph**

Lokasi hanya tersimpan sebagai hierarki `gedung › lantai › ruangan`. Tidak ada satu pun
kolom jarak atau waktu tempuh. Akibatnya, teknisi yang memegang beberapa tiket sekaligus
tidak punya dasar apa pun untuk menentukan urutan kunjungan. Pada data nyata, 26 tiket
tersebar di 2 gedung dan 7 lantai berbeda, jadi urutan kunjungan benar-benar berpengaruh
pada waktu kerja.

### 5.2 "Antrean" baru sebatas nama → slot **Queue**

`views/admin-queue.js` menamai dirinya "Antrian Penanganan", tetapi isinya adalah hasil
`ORDER BY` dari database. Tidak ada operasi `enqueue`, `dequeue`, atau `peek`; tidak ada
konsep tiket yang sedang dipegang teknisi; tidak ada pembedaan antara urutan FIFO dan
urutan prioritas urgensi.

### 5.3 Searching & sorting ada, tetapi di database → slot **Searching & Sorting**

Pada `lib/routes/reports.js`, pencarian dan pengurutan didelegasikan ke PostgREST:

```js
q = q.or(`item_name.ilike.${like},code.ilike.${like},room_name.ilike.${like},building_name.ilike.${like}`);
…
if (sort === 'dukungan') q = q.order('vote_segera', { ascending: false });
```

Hasilnya benar, tetapi **tidak ada algoritma di sisi aplikasi yang bisa dianalisis
kompleksitasnya** — yang berjalan adalah perencana kueri Postgres.

## 6. Batasan yang dipegang

Sesuai instruksi pemilik project:

1. **Repo `FastRepRev` tidak diubah.** Nol commit, nol perubahan struktur folder.
2. **Database Supabase tidak diubah.** Nol DDL, nol INSERT/UPDATE/DELETE. Modul SDA
   hanya memanggil endpoint baca `GET /api/reports` dan `GET /api/meta`.
3. Seluruh hasil kerja dikumpulkan di repo `FastRepSDA`, dengan **struktur folder yang
   meniru FastRepRev** supaya berkas intinya bisa disalin apa adanya.

## 7. Rencana berkas

### 7.1 Berkas baru (modul inti, siap salin ke FastRepRev)

| Berkas | Isi |
|---|---|
| `public/js/sda/queue.js` | `Queue` (circular buffer), `BinaryHeap`, `PriorityQueue`, `priorityScore()` |
| `public/js/sda/graph.js` | `Graph` (adjacency list), `bfs()`, `dijkstra()`, `shortestPath()`, `distanceMatrix()`, `planRoute()` |
| `public/js/sda/search.js` | `binarySearchByCode()`, `sequentialSearch()`, `buildIndex()`, `searchReports()` |
| `public/js/sda/sort.js` | `mergeSort()`, `quickSort()`, `insertionSort()`, `COMPARATORS`, `sortBy()` |
| `public/js/sda/campus-graph.js` | Definisi graf kampus dari data gedung/lantai nyata |
| `public/js/sda/pipeline.js` | `runPipeline()` — penyambung keempat tahap |
| `public/js/sda/data-source.js` | Pembaca API FastRep + fallback snapshot |
| `public/js/views/admin-sda.js` | Halaman admin untuk rute `#/admin/sda` |
| `public/css/sda.css` | Gaya tambahan, semua kelas berawalan `.sda-` |
| `public/data/fastrep-snapshot.js` | Snapshot 26 laporan nyata (hanya untuk uji lokal) |

### 7.2 Berkas yang perlu disentuh saat integrasi (3 + 1 baris)

| Berkas | Perubahan |
|---|---|
| `public/js/app.js` | +1 baris `import`, +1 entri `ROUTES`, +1 item nav admin |
| `public/index.html` | +1 baris `<link>` ke `sda.css` |

Patch lengkapnya ada di `integrasi/app.js.patch` dan `integrasi/index.html.patch`, dan
sudah diuji dapat diterapkan bersih dengan `patch -p0`.

**Tidak ada berkas lama yang dihapus, diubah isinya, atau dipindahkan.** Halaman
`#/admin`, `#/admin/statistik`, `#/admin/renovasi`, dan `#/admin/lokasi` tetap persis
seperti sebelumnya.

### 7.3 Berkas pendukung (tinggal di FastRepSDA saja)

| Berkas | Guna |
|---|---|
| `public/index.html`, `public/js/demo.js` | Harness demo agar modul bisa diuji tanpa login |
| `public/js/ui.js`, `public/js/api.js`, `public/css/app.css` | Salinan apa adanya dari FastRepRev supaya view yang sama bisa berjalan di harness |
| `scripts/dev-server.mjs` | Server statis `npm run dev` |
| `scripts/bench.mjs` | Pengukuran kompleksitas empiris `npm run bench` |
| `test/*.test.mjs` | 56 unit test `npm test` |
| `docs/`, `presentasi/` | Laporan dan slide |

## 8. Rancangan keterkaitan tiga materi

Ketiganya disusun sebagai satu alur berantai, bukan tiga fitur terpisah:

```
26 laporan nyata
      │
      ▼
┌─────────────────┐  binary search O(log n) untuk kode tiket
│ 1. SEARCHING    │  sequential search O(n·m) untuk kata kunci
└─────────────────┘  indeks hash O(1) untuk gedung/kategori/status
      │  kandidat tiket
      ▼
┌─────────────────┐  merge sort O(n log n), stabil
│ 2. SORTING      │  kunci: urgensi, vote, tanggal, gedung, kode
└─────────────────┘
      │  daftar terurut   ── sortBy('kode') juga menyiapkan prasyarat binary search
      ▼
┌─────────────────┐  enqueue() seluruh hasil
│ 3. QUEUE        │  peek() melihat tiket terdepan
└─────────────────┘  dequeue() × batch → daftar kerja shift ini
      │  batch kerja
      ▼
┌─────────────────┐  lokasi tiket → simpul graf
│ 4. GRAPH        │  Dijkstra (frontier = BinaryHeap dari materi Queue)
└─────────────────┘  nearest-neighbour + 2-opt → urutan kunjungan
      │
      ▼
urutan singgah + ETA per tiket  ──►  dikembalikan ke kartu antrean
```

Dua kaitan struktural yang membuatnya bukan sekadar urutan tampilan:

1. **`BinaryHeap` dari `queue.js` dipakai sebagai frontier Dijkstra di `graph.js`.**
   Satu struktur data melayani dua materi.
2. **`sortBy('kode')` dari `sort.js` adalah prasyarat `binarySearchByCode()` di
   `search.js`.** Tanpa materi Sorting, materi Searching turun dari O(log n) ke O(n).

## 9. Verifikasi bahwa fitur lama tidak rusak

| Pemeriksaan | Cara |
|---|---|
| Berkas lama tidak tersentuh | Patch hanya menambah baris (`+`), tidak ada baris `-` |
| Tidak ada tabrakan nama CSS | Semua selektor baru berawalan `.sda-` |
| Tidak ada tabrakan rute | `#/admin/sda` belum dipakai; regex rute lain tidak cocok dengannya |
| Database tidak berubah | Hanya `GET /api/reports` dan `GET /api/meta` yang dipanggil |
| Sintaks seluruh berkas | `npm run check` |
| Kebenaran algoritma | `npm test` — 56 test |
