# FastRepSDA

**Implementasi Struktur Data & Algoritma pada alur penanganan laporan kerusakan fasilitas kampus.**

Tugas UAS Struktur Data & Algoritma. Tiga materi — **Graph**, **Queue**, serta
**Searching & Sorting** — diterapkan sebagai **satu rantai kerja** di atas aplikasi yang
sudah berjalan, memakai data asli: 26 laporan kerusakan, 2 gedung, 13 lantai,
234 ruangan, dan 67 suara dukungan pengguna.

| | |
|---|---|
| Studi kasus | **FastRep** — <https://github.com/Azwarrian/FastRepRev> |
| Deployment | <https://fastreprev.netlify.app> (admin di `/#/admin`) |
| Halaman baru | `#/admin/sda` |

> **Repositori FastRepRev dan basis data Supabase tidak diubah sama sekali.**
> Nol commit ke repo asal, nol DDL, nol operasi tulis. Seluruh akses bersifat baca lewat
> endpoint yang sudah ada. Integrasi hanya menambah berkas baru dan **empat baris** pada
> dua berkas.

---

## Mulai cepat

```bash
git clone https://github.com/Azwarrian/FastRepSDA
cd FastRepSDA

npm test        # 56 unit test
npm run check   # cek sintaks seluruh berkas JS
npm run bench   # pengukuran kompleksitas empiris
npm run dev     # demo di http://localhost:4000
```

Tidak ada dependensi yang perlu dipasang — seluruh kode memakai Node.js ≥ 20 dan API
browser standar, tanpa framework dan tanpa bundler, mengikuti gaya project asalnya.

**Presentasi:** buka `presentasi/Presentasi-SDA-FastRep.pdf` (siap ditayangkan, 17 slide
16:9) atau `presentasi/Presentasi-SDA-FastRep.pptx` bila ingin mengeditnya di PowerPoint.
Sumbernya ada di `presentasi/index.html` — ubah di sana lalu cetak ulang ke PDF dari
browser (margin None, Background graphics ON).

---

## Dokumentasi

| Berkas | Isi |
|---|---|
| [`docs/01-audit-dan-rencana-integrasi.md`](docs/01-audit-dan-rencana-integrasi.md) | Hasil audit codebase FastRepRev, data nyata yang ditemukan, celah yang menjadi dasar implementasi, dan rencana berkas |
| [`docs/02-laporan-sda.md`](docs/02-laporan-sda.md) | **Laporan/paper lengkap** — studi kasus, cara kerja tiap materi, keterkaitannya, analisis kompleksitas, pengujian, kesimpulan |
| [`docs/03-integrasi-ke-fastreprev.md`](docs/03-integrasi-ke-fastreprev.md) | Panduan langkah demi langkah menempelkan modul ke FastRepRev, verifikasi, dan cara membatalkannya |
| [`presentasi/Presentasi-SDA-FastRep.pdf`](presentasi/Presentasi-SDA-FastRep.pdf) | **Slide siap presentasi** — 17 halaman, 16:9, tinggal buka dan tayangkan fullscreen |
| [`presentasi/Presentasi-SDA-FastRep.pptx`](presentasi/Presentasi-SDA-FastRep.pptx) | Versi PowerPoint yang bisa diedit (native, bukan gambar) |
| [`presentasi/index.html`](presentasi/index.html) | Sumber slide dalam HTML — panah kiri/kanan untuk berpindah, Ctrl/Cmd+P untuk cetak ulang ke PDF |

---

## Alur terpadu

Inti pengerjaan: keluaran satu tahap menjadi masukan tahap berikutnya.

```
26 laporan nyata dari GET /api/reports
      │
      ▼
 TAHAP 1 · SEARCHING    kode persis  → binary search      O(log n)
                        kata kunci   → sequential search  O(n·m)
                        kategori     → indeks hash        O(1)
      │  kandidat tiket
      ▼
 TAHAP 2 · SORTING      merge sort, stabil                O(n log n)
      │  daftar terurut
      ▼
 TAHAP 3 · QUEUE        enqueue() · peek() · dequeue() × batch
      │  batch kerja
      ▼
 TAHAP 4 · GRAPH        Dijkstra → matriks waktu tempuh
                        nearest-neighbour + 2-opt → urutan singgah
      │
      └──────────────►  urutan singgah + perkiraan tiba dikembalikan
                        ke kartu antrean di Tahap 3
```

### Dua kaitan struktural di dalam kode

Selain rantai di atas, ketiga materi saling menopang pada tingkat implementasi:

1. **`BinaryHeap` dari materi Queue menjadi frontier Dijkstra pada materi Graph.**
   Tanpa heap, Dijkstra merosot dari O((V+E) log V) menjadi O(V²).
2. **`sortBy('kode')` dari materi Sorting menjadi prasyarat `binarySearchByCode()` pada
   materi Searching.** Tanpa Sorting, Searching turun dari O(log n) kembali ke O(n).

---

## Struktur berkas

```
public/
  js/sda/                    ← MODUL INTI (siap salin ke FastRepRev)
    graph.js                 Graph, BFS, Dijkstra, distanceMatrix, planRoute
    queue.js                 Queue (circular buffer), BinaryHeap, PriorityQueue
    search.js                binary search, sequential search, indeks hash
    sort.js                  merge / quick / insertion sort + comparator
    campus-graph.js          Graf kampus dari data gedung & lantai nyata
    pipeline.js              Penyambung keempat tahap
    data-source.js           Pembaca API FastRep + fallback snapshot
  js/views/admin-sda.js      ← HALAMAN ADMIN untuk rute #/admin/sda
  css/sda.css                ← Gaya tambahan (semua kelas berawalan .sda-)
  data/fastrep-snapshot.js   Snapshot 26 laporan nyata, untuk uji lokal

  js/ui.js, js/api.js        Salinan apa adanya dari FastRepRev (hanya untuk harness)
  css/app.css                Salinan apa adanya dari FastRepRev (hanya untuk harness)
  index.html, js/demo.js     Harness demo standalone

integrasi/
  app.js.patch               Patch 3 baris untuk public/js/app.js
  index.html.patch           Patch 1 baris untuk public/index.html

test/                        56 unit test (node --test)
scripts/                     dev-server, bench, check-syntax
docs/, presentasi/           Laporan dan slide
```

Berkas di `public/js/sda/`, `public/js/views/admin-sda.js`, dan `public/css/sda.css`
ditulis agar bisa **disalin apa adanya** ke FastRepRev dengan jalur yang sama persis,
sehingga struktur folder project asal tidak berubah.

---

## Ringkasan tiap materi

### Graph — `public/js/sda/graph.js`, `campus-graph.js`

Kampus dimodelkan sebagai graf berbobot: **15 simpul** (Pos Teknisi, Taman, Gedung A
lantai 1–7, Gedung B lantai 1–6) dan **24 sisi** berbobot estimasi waktu tempuh
jalan kaki dalam menit (tangga, lift, koridor penghubung, jalan luar).

| Fungsi | Kompleksitas |
|---|---|
| `bfs(start)` | O(V + E) — ketercapaian & jumlah lompatan |
| `dijkstra(start)` | O((V + E) log V) — jalur tercepat berbobot |
| `distanceMatrix(nodes)` | O(k(V + E) log V) |
| `planRoute(start, targets)` | + O(k²·sapuan) — nearest-neighbour + 2-opt |

Perencanaan rute memangkas waktu tempuh teknisi dari **108,8 menit menjadi 42,9 menit**
untuk 14 titik kunjungan (hemat 61%), dihitung dalam 0,61 ms.

Status lift dapat dimatikan lewat kotak centang — relevan langsung dengan tiket nyata
`FR-0017` "Lift A2" dan `FR-0022` "Lift A1". Dijkstra lalu beralih sendiri ke jalur
tangga tanpa logika khusus.

### Queue — `public/js/sda/queue.js`

Dua mode dengan antarmuka identik, sehingga halaman admin dapat berganti tanpa
percabangan kode:

| | `Queue` (FIFO) | `PriorityQueue` |
|---|---|---|
| Struktur | circular buffer | binary heap |
| `enqueue` | O(1) amortisasi | O(log n) |
| `dequeue` | O(1) | O(log n) |
| `peek` | O(1) | O(1) |

Skor prioritas: `100·urgensi + 10·vote_segera + 5·status + umur_hari`. Suku `umur_hari`
mencegah *starvation* tiket lama; nomor urut masuk menjaga stabilitas pada skor seri.

Circular buffer **732× lebih cepat** daripada `Array#shift()` saat mengosongkan 200.000
elemen (4,0 ms vs 2.926,7 ms).

### Searching & Sorting — `public/js/sda/search.js`, `sort.js`

| Kebutuhan | Algoritma | Kompleksitas |
|---|---|---|
| Kode tiket persis (`FR-0019`) | binary search | O(log n) |
| Kata kunci bebas | sequential search, logika AND | O(n·m) |
| Gedung / kategori / status / urgensi | indeks hash (inverted index) | O(n) bangun, O(1) lookup |
| Pengurutan tampilan | merge sort (stabil) | O(n log n) terjamin |
| Pembanding | quick sort (median-of-three) | O(n log n) rata-rata |
| Potongan kecil & data hampir terurut | insertion sort | O(n²), O(n) terbaik |

Tujuh kunci pengurutan: urgensi, dukungan, terbaru, terlama, gedung, status, kode.
Semua ditutup pemecah seri kode tiket agar hasilnya deterministik.

Binary search memakai **persis ⌈log₂n⌉** perbandingan sampai n = 10⁶ — 20 langkah untuk
sejuta tiket, versus 1.000.000 langkah dengan pemindaian berurutan.

---

## Pengujian

```
$ npm test
# tests 56
# pass 56
# fail 0
```

| Berkas | Cakupan |
|---|---|
| `test/queue.test.mjs` | FIFO, pertumbuhan buffer, pola melingkar, heap, skor prioritas, stabilitas |
| `test/graph.test.mjs` | BFS, Dijkstra, matriks jarak, perencanaan rute, lift rusak, pemetaan laporan |
| `test/search-sort.test.mjs` | binary/sequential search, indeks, tiga algoritma sorting, pipeline terpadu |

Pengujian menemukan satu **bug pemodelan nyata** sebelum sampai ke antarmuka: sisi
tangga dan sisi lift menghubungkan pasangan simpul yang sama (`A1`–`A2`), dan sisi kedua
menimpa yang pertama sehingga Dijkstra melaporkan waktu tempuh lebih lama daripada
kenyataan. Perbaikannya: `addEdge()` mempertahankan bobot terkecil. Rinciannya di
[laporan bagian 8.3](docs/02-laporan-sda.md#83-bug-yang-ditemukan-pengujian).

---

## Catatan tentang data

Halaman `#/admin/sda` membaca data lewat `GET /api/reports` dan `GET /api/meta` — klien
dan token sesi yang sama dengan halaman admin lain di FastRepRev. **Tidak ada endpoint
tulis yang dipanggil.**

Bila API tidak terjangkau (misalnya saat menjalankan demo lokal tanpa kredensial
Supabase), modul otomatis memakai `public/data/fastrep-snapshot.js` — snapshot 26 laporan
nyata yang diambil pada 14 Desember 2026, dengan bentuk objek identik dengan keluaran
API. Panel di bagian atas halaman selalu menyatakan sumber mana yang sedang dipakai.
