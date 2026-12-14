# Implementasi Graph, Queue, serta Searching & Sorting pada Alur Penanganan Laporan Kerusakan Fasilitas Kampus

**Laporan Tugas Struktur Data & Algoritma**

Studi kasus: **FastRep** — aplikasi pelaporan fasilitas rusak
Repositori implementasi: <https://github.com/Azwarrian/FastRepSDA>
Project yang menjadi studi kasus: <https://github.com/Azwarrian/FastRepRev>
Deployment: <https://fastreprev.netlify.app>

---

## Abstrak

Laporan ini memaparkan penerapan tiga materi Struktur Data & Algoritma — **Graph**,
**Queue**, serta **Searching & Sorting** — ke dalam sebuah aplikasi web yang sudah
berjalan, yaitu FastRep, sistem pelaporan kerusakan fasilitas kampus. Berbeda dari
latihan algoritma yang berdiri sendiri, ketiga materi di sini disusun sebagai satu
rantai kerja: hasil pencarian menjadi masukan pengurutan, hasil pengurutan mengisi
antrean tiket, dan isi antrean menentukan titik-titik yang dirangkai menjadi rute
kunjungan teknisi di atas graf lokasi kampus. Data yang diolah adalah data asli project:
26 laporan kerusakan, 2 gedung, 13 lantai, 234 ruangan, dan 67 suara dukungan pengguna.
Pengujian dengan 56 unit test membuktikan kebenaran implementasi, sementara pengukuran
empiris memperlihatkan bahwa jumlah operasi nyata mengikuti kelas kompleksitas yang
diklaim: pencarian kode tiket turun dari 1.000.000 menjadi 20 perbandingan pada n = 10⁶,
dan perencanaan rute memangkas waktu tempuh teknisi dari 108,8 menit menjadi 42,9 menit
untuk 14 titik kunjungan.

---

## Daftar Isi

1. [Pendahuluan](#1-pendahuluan)
2. [Studi Kasus Nyata: FastRep](#2-studi-kasus-nyata-fastrep)
3. [Materi 1 — Graph](#3-materi-1--graph)
4. [Materi 2 — Queue](#4-materi-2--queue)
5. [Materi 3 — Searching & Sorting](#5-materi-3--searching--sorting)
6. [Keterkaitan Ketiga Materi dalam Satu Alur](#6-keterkaitan-ketiga-materi-dalam-satu-alur)
7. [Analisis Kompleksitas](#7-analisis-kompleksitas)
8. [Pengujian](#8-pengujian)
9. [Hasil dan Pembahasan](#9-hasil-dan-pembahasan)
10. [Kesimpulan](#10-kesimpulan)
11. [Daftar Pustaka](#11-daftar-pustaka)

---

## 1. Pendahuluan

### 1.1 Latar Belakang

FastRep adalah aplikasi web yang dipakai civitas kampus untuk melaporkan fasilitas yang
rusak, memantau penanganannya oleh admin sarana-prasarana (sarpras), lalu mengonfirmasi
hasil perbaikannya. Aplikasi ini sudah berjalan di produksi dengan data nyata.

Pada versi yang berjalan, admin melihat daftar laporan melalui halaman "Antrian
Penanganan" di rute `/#/admin`. Daftar itu disusun oleh klausa `ORDER BY` di basis data,
lalu ditampilkan apa adanya. Cara ini cukup untuk *melihat* laporan, tetapi belum
membantu admin pada tiga keputusan yang sebenarnya paling sering diambil:

1. **Tiket mana yang dikerjakan lebih dulu** ketika sepuluh laporan masuk pada hari yang
   sama dengan urgensi berbeda-beda?
2. **Tiket mana saja yang dibawa dalam satu shift kerja**, dan apa yang terjadi pada
   tiket yang tidak terbawa?
3. **Dalam urutan apa teknisi mengunjungi lokasinya**, sementara 26 laporan tersebar di
   2 gedung dan 7 lantai yang berbeda?

Ketiga pertanyaan itu persis memetakan ke tiga materi Struktur Data & Algoritma.

### 1.2 Rumusan Masalah

1. Bagaimana memodelkan lokasi kampus sebagai graf berbobot sehingga urutan kunjungan
   teknisi dapat dihitung, bukan ditebak?
2. Bagaimana mengelola tiket yang masuk sebagai antrean yang mendukung urutan FIFO
   maupun urutan prioritas urgensi, lengkap dengan operasi `enqueue`, `dequeue`, dan
   `peek`?
3. Bagaimana menyediakan pencarian dan pengurutan laporan di sisi aplikasi yang dapat
   dianalisis kompleksitasnya?
4. Bagaimana menyatukan ketiganya menjadi satu alur kerja, tanpa merusak fitur FastRep
   yang sudah berjalan?

### 1.3 Tujuan

- Mengimplementasikan Graph, Queue, serta Searching & Sorting di atas data asli FastRep.
- Menyusun ketiganya sebagai satu rantai yang saling memberi masukan.
- Membuktikan kebenaran implementasi lewat unit test dan membuktikan kelas
  kompleksitasnya lewat pengukuran empiris.
- Menyediakan jalur integrasi ke FastRepRev yang tidak mengubah struktur maupun
  perilaku aplikasi lama.

### 1.4 Batasan

- Repositori `FastRepRev` **tidak diubah**. Integrasi disediakan sebagai berkas baru
  ditambah patch empat baris.
- Basis data Supabase **tidak diubah**. Seluruh akses bersifat baca.
- Perencanaan rute memakai **heuristik**, bukan solusi optimum eksak (alasannya di
  bagian 3.4).
- Bobot waktu tempuh adalah estimasi kalibrasi, bukan hasil pengukuran lapangan;
  nilainya dikumpulkan di satu konstanta agar mudah disesuaikan.

---

## 2. Studi Kasus Nyata: FastRep

### 2.1 Profil Aplikasi

| Aspek | Keterangan |
|---|---|
| Fungsi | Pelaporan kerusakan fasilitas kampus, pemantauan penanganan, konfirmasi hasil |
| Frontend | HTML + CSS + JavaScript murni (ES modules), SPA router berbasis hash |
| Backend | Node.js serverless, satu fungsi melayani seluruh `/api/*` |
| Basis data | Supabase PostgreSQL + Supabase Storage |
| Peran pengguna | `user` (pelapor) dan `admin` (sarpras) |

### 2.2 Data yang Diolah

Seluruh angka berikut diambil dari basis data produksi pada 14 Desember 2026.

| Tabel | Baris | Isi |
|---|---|---|
| `buildings` | 2 | Gedung A; Gedung B (Lab PLT) |
| `floors` | 13 | Gedung A lantai 1–7; Gedung B lantai 1–6 |
| `rooms` | 234 | termasuk Area Lift, Taman & Area Terbuka, Toilet, Musholla, Gym, Tata Usaha |
| `assets` | 1.391 | barang/fasilitas per ruangan |
| `categories` | 8 | Listrik, AC & pendingin, Furnitur, Komputer & elektronik, Air & sanitasi, Bangunan, Lift & mekanikal, Lainnya |
| `reports` | 26 | tiket `FR-0001` … `FR-0026` |
| `votes` | 67 | `segera` / `cukup` / `baru` |
| `handlings` | 21 | `BELI_BARU` atau `SERVIS` |
| `status_history` | 80 | jejak perubahan status |

Sebaran 26 tiket menurut urgensi dan status:

| Urgensi | Jumlah | | Status | Jumlah |
|---|---|---|---|---|
| tinggi | 8 | | selesai | 15 |
| sedang | 11 | | menunggu | 5 |
| rendah | 7 | | diproses | 4 |
| | | | perlu_konfirmasi | 1 |
| | | | dibuka_ulang | 1 |

### 2.3 Alur Kerja Admin yang Dimodelkan

1. Laporan masuk dari pelapor, berstatus `menunggu`.
2. Pengguna lain memberi suara: `segera`, `cukup`, atau `baru`.
3. Admin memeriksa daftar, memilih tiket yang akan ditangani hari ini.
4. Teknisi berangkat dari pos sarpras mengunjungi lokasi tiket satu per satu.
5. Admin menandai selesai dengan bukti foto; pelapor mengonfirmasi atau melaporkan ulang.

Langkah 3 dan 4 inilah yang sebelumnya tidak didukung algoritma apa pun, dan menjadi
sasaran implementasi ini.

### 2.4 Tiga Kebutuhan yang Teridentifikasi

#### 2.4.1 Kebutuhan model spasial → Graph

Basis data hanya menyimpan lokasi sebagai hierarki `gedung › lantai › ruangan`. Tidak
ada kolom jarak atau waktu tempuh. Padahal tiket pada satu batch kerja bisa tersebar
dari Gedung A Lantai 7 (`FR-0025` Loker di Gym) sampai Gedung B Lantai 3 (`FR-0019`
Stop Kontak di Ruang 306). Tanpa model spasial, urutan kunjungan hanya ditebak.

Relevansi ekstra: tiket `FR-0017` ("Lift A2") dan `FR-0022` ("Lift A1") adalah laporan
**lift rusak**. Artinya jalur tercepat di dalam gedung bisa berubah tergantung tiket yang
sedang terbuka — persis kasus yang hanya bisa dijawab graf berbobot.

#### 2.4.2 Kebutuhan antrean sesungguhnya → Queue

Halaman "Antrian Penanganan" menamai dirinya antrean, tetapi tidak memiliki operasi
antrean apa pun. Tidak ada cara menyatakan "tiket ini sudah saya ambil", tidak ada
pembedaan antara melayani tiket terlama lebih dulu (FIFO) dan melayani tiket paling
mendesak lebih dulu (prioritas).

#### 2.4.3 Kebutuhan pencarian & pengurutan yang terukur → Searching & Sorting

Pencarian dan pengurutan yang ada dijalankan oleh PostgREST:

```js
// lib/routes/reports.js — kode asli FastRepRev
q = q.or(`item_name.ilike.${like},code.ilike.${like},room_name.ilike.${like},building_name.ilike.${like}`);
if (sort === 'dukungan') q = q.order('vote_segera', { ascending: false });
```

Hasilnya benar, tetapi algoritmanya ada di dalam perencana kueri Postgres sehingga tidak
dapat ditelaah di tingkat aplikasi.

---

## 3. Materi 1 — Graph

Berkas: `public/js/sda/graph.js` dan `public/js/sda/campus-graph.js`

### 3.1 Pemodelan: Apa yang Menjadi Vertex dan Edge

**Vertex = titik singgah teknisi**, yaitu satu lantai pada satu gedung.

Pilihan ini diambil secara sadar. Memakai 234 ruangan sebagai simpul akan menggelembungkan
graf tanpa mengubah hasil, karena begitu teknisi tiba di sebuah lantai, perpindahan
antar-ruangan di lantai itu hanya hitungan detik dibanding menit untuk berpindah lantai
atau gedung. Satu pengecualian dibuat: **"Taman & Area Terbuka"** dipisahkan menjadi
simpul tersendiri karena secara fisik berada di luar gedung, meski di basis data tercatat
pada Lantai 1.

Total **15 simpul**:

| Id | Keterangan |
|---|---|
| `POS` | Pos Teknisi Sarpras — titik berangkat dan pulang (depot) |
| `TAMAN` | Taman & Area Terbuka |
| `A1`–`A7` | Gedung A, Lantai 1 sampai 7 |
| `B1`–`B6` | Gedung B (Lab PLT), Lantai 1 sampai 6 |

**Edge = jalur yang bisa ditempuh**, berbobot **estimasi waktu tempuh jalan kaki dalam
menit**. Waktu dipilih sebagai bobot, bukan jarak meter, karena yang dibatasi pada shift
kerja teknisi adalah waktu, dan naik tangga lima lantai jelas lebih lama daripada
berjalan lurus sejauh jarak yang sama.

| Jenis jalur | Bobot | Jumlah |
|---|---|---|
| Tangga antar lantai bersebelahan | 2,0 mnt | 11 |
| Lift dari lobi ke lantai ke-k | 1,8 + 0,3·(k−1) mnt | 11 |
| Koridor penghubung lobi A ↔ lobi B | 3,0 mnt | 1 |
| Pos Teknisi → lobi Gedung A | 4,0 mnt | 1 |
| Pos Teknisi → Taman | 2,0 mnt | 1 |
| Taman → lobi Gedung A | 2,0 mnt | 1 |

26 definisi sisi tersebut menghasilkan **24 sisi berbeda**; selisih 2 muncul karena
pasangan `A1–A2` dan `B1–B2` terhubung oleh tangga sekaligus lift (lihat 3.2).

### 3.2 Struktur Data: Adjacency List dan Sisi Paralel

Graf disimpan sebagai **adjacency list** berupa `Map<string, Map<string, number>>`.

Alasannya: graf kampus bersifat **jarang (sparse)**. Dengan 15 simpul, sebuah adjacency
matrix memerlukan 15 × 15 = 225 sel untuk menyimpan 24 sisi saja — lebih dari 89% sel
kosong, dan setiap penelusuran tetangga harus membaca seluruh baris. Adjacency list
memakai ruang O(V + E) dan menelusuri hanya tetangga yang benar-benar ada.

Satu persoalan nyata muncul saat implementasi, dan justru ditemukan oleh unit test:
**sisi paralel**. Lantai 1 dan Lantai 2 terhubung oleh tangga (2,0 menit) sekaligus oleh
lift (1,8 + 0,3 = 2,1 menit). Karena adjacency list hanya menyimpan satu bobot per
pasangan simpul, penambahan sisi kedua semula menimpa yang pertama, sehingga Dijkstra
melaporkan 2,1 menit padahal teknisi bisa menempuhnya dalam 2,0 menit lewat tangga.
Perbaikannya: `addEdge()` menyimpan bobot **terkecil** bila sisi sudah ada.

```js
const existing = this._adj.get(from).get(to);
const best = existing === undefined ? weight : Math.min(existing, weight);
```

Ini benar secara semantik — teknisi bebas memilih jalur tercepat yang tersedia — dan
membuat Dijkstra memilih sendiri tangga untuk naik satu lantai (2,0 < 2,1) tetapi lift
untuk naik enam lantai (3,6 < 12,0), persis seperti perilaku orang sungguhan.

### 3.3 Algoritma Penelusuran

#### 3.3.1 BFS — Breadth First Search

Mengabaikan bobot, menghitung jumlah lompatan minimum dari satu titik. Dipakai untuk
pertanyaan ketercapaian: titik mana saja yang masih terjangkau dari Pos Teknisi, dan
berapa segmen jalur yang harus dilewati. Berguna untuk mendeteksi area yang terisolasi
ketika lift mati atau koridor ditutup karena renovasi.

Mekanismenya memakai antrean FIFO: simpul awal dimasukkan, lalu berulang kali simpul
terdepan dikeluarkan dan seluruh tetangganya yang belum dikunjungi dimasukkan.

**Kompleksitas: O(V + E) waktu, O(V) ruang.** Setiap simpul masuk antrean tepat sekali
dan setiap sisi diperiksa tepat sekali.

#### 3.3.2 Dijkstra — Jalur Terpendek Berbobot

Menghitung total waktu tempuh minimum dari satu titik ke seluruh titik lain. Inti
kerjanya adalah **relaksasi sisi**: bila lewat simpul `u` ternyata mencapai `v` lebih
cepat daripada catatan sebelumnya, catatan itu diperbarui.

```js
const alt = d + w;                       // relaksasi sisi
if (alt < (dist.get(next) ?? Infinity)) {
  dist.set(next, alt);
  prev.set(next, id);
  frontier.push({ id: next, d: alt });
}
```

**Frontier-nya memakai `BinaryHeap` dari `queue.js`** — inilah kaitan struktural pertama
antara materi Graph dan materi Queue. Heap menjamin simpul dengan jarak sementara
terkecil selalu diproses lebih dulu, yang merupakan syarat kebenaran Dijkstra.

Implementasi memakai varian ***lazy deletion***: alih-alih operasi *decrease-key* yang
mahal pada heap biner, simpul yang jaraknya membaik dimasukkan lagi ke heap, dan entri
basi dibuang saat di-`pop` dengan memeriksa himpunan `done`. Konsekuensinya heap dapat
memuat sampai O(E) entri, tetapi hasilnya tetap benar dengan konstanta waktu yang kecil.

**Syarat kebenaran:** semua bobot harus ≥ 0. Dijkstra mengasumsikan bahwa begitu sebuah
simpul dikeluarkan dari heap, jaraknya sudah final — asumsi yang runtuh bila ada sisi
bernilai negatif. Waktu tempuh fisik tidak pernah negatif, sehingga syarat ini selalu
terpenuhi; walau begitu `addEdge()` tetap melempar `RangeError` untuk bobot negatif
sebagai pengaman.

**Kompleksitas: O((V + E) log V) waktu, O(V + E) ruang.**

### 3.4 Perencanaan Rute Kunjungan

Setelah tahu waktu tempuh antar semua pasangan titik, masih tersisa pertanyaan utamanya:
**dalam urutan apa titik-titik itu dikunjungi?**

Ini adalah **Travelling Salesman Problem (TSP)**, yang bersifat NP-hard. Solusi eksak
memerlukan O(n!) dengan brute force, atau O(n² · 2ⁿ) dengan pemrograman dinamis
Held–Karp. Untuk 14 titik, brute force berarti sekitar 8,7 × 10¹⁰ permutasi — mustahil
dijalankan di browser admin yang harus menjawab dalam hitungan milidetik.

Karena itu dipakai heuristik dua tahap:

**Tahap 1 — Nearest Neighbour.** Dari titik sekarang, selalu lompat ke titik belum
dikunjungi yang waktu tempuhnya paling kecil. Sederhana dan cepat, **O(k²)**, tetapi
rakus: keputusan murah di awal bisa menyisakan satu titik jauh yang harus dijemput di
akhir.

**Tahap 2 — Perbaikan 2-opt.** Selama masih ada perbaikan, balik urutan sebuah sub-rute
dan terima bila total waktunya turun. Secara geometris, langkah ini menghapus jalur yang
"menyilang". **O(k²) per sapuan**, dibatasi 12 sapuan.

```js
const candidate = order.slice(0, i)
  .concat(order.slice(i, k + 1).reverse(), order.slice(k + 1));
if (tourCost(candidate) + 1e-9 < tourCost(order)) { /* terima */ }
```

**Kejujuran mengenai kualitas hasil:** Nearest Neighbour saja dapat meleset hingga
sekitar 25% dari optimum; 2-opt biasanya menekannya ke kisaran 5%. Karena itu antarmuka
menyebutnya **"rute usulan"**, bukan rute optimal. Untuk keperluan admin sarpras, selisih
beberapa persen jauh lebih murah daripada menunggu perhitungan eksak.

**Kompleksitas total perencanaan rute:**
O(k · (V + E) log V) untuk matriks Dijkstra + O(k² · sapuan) untuk heuristik.

### 3.5 Pemetaan Laporan ke Simpul

```js
export function reportToNode(report) {
  const room = String(report.location?.room ?? report.room_name ?? '');
  if (/taman|area terbuka|parkir|lapangan|halaman/i.test(room)) return 'TAMAN';
  const code = String(report.location?.building_code ?? report.building_code ?? '').toUpperCase();
  const level = report.floor_level ?? Number(String(report.location?.floor ?? '').replace(/\D/g, ''));
  return (!code || !Number.isFinite(level) || level < 1) ? null : `${code}${level}`;
}
```

Fungsi ini menerima dua bentuk data sekaligus: bentuk `location{}` yang dikirim API
FastRepRev dan bentuk kolom mentah `v_reports`. **Kompleksitas O(1).**

Selanjutnya `groupReportsByNode()` menggabungkan tiket yang berada di simpul sama, karena
satu kunjungan ke sebuah lantai dapat menyelesaikan beberapa tiket sekaligus. Pada data
nyata, `FR-0025` (Loker) dan `FR-0026` (Wallpaper dinding) sama-sama ada di Gym, Gedung A
Lantai 7 — keduanya menjadi **satu** titik singgah. **Kompleksitas O(n).**

---

## 4. Materi 2 — Queue

Berkas: `public/js/sda/queue.js`

### 4.1 Queue FIFO dengan Circular Buffer

Antrean FIFO melayani tiket sesuai urutan masuk — mode paling adil, dipakai ketika admin
ingin memastikan tiket lama tidak terus tersalip.

Implementasinya memakai **array melingkar (circular buffer)**, bukan `Array#shift()`.
Alasannya penting: `Array#shift()` harus menggeser seluruh elemen sisa satu langkah ke
kiri, sehingga biayanya O(n) per operasi dan O(n²) untuk mengosongkan antrean. Circular
buffer hanya memindahkan indeks kepala, sehingga `dequeue` tetap O(1).

```js
enqueue(item) {
  if (this._size === this._buf.length) this._grow();
  this._buf[(this._head + this._size) % this._buf.length] = item;
  this._size += 1;
}
dequeue() {
  if (this._size === 0) return undefined;
  const item = this._buf[this._head];
  this._buf[this._head] = undefined;              // lepaskan referensi agar bisa di-GC
  this._head = (this._head + 1) % this._buf.length;
  this._size -= 1;
  return item;
}
```

Buffer digandakan ketika penuh, sehingga `enqueue` adalah **O(1) amortisasi**:
penggandaan hanya terjadi paling banyak log₂n kali untuk n penyisipan, dan total biaya
seluruh penggandaan adalah n + n/2 + n/4 + … < 2n.

| Operasi | Kompleksitas |
|---|---|
| `enqueue` | O(1) amortisasi |
| `dequeue` | O(1) |
| `peek` | O(1) |
| `toArray` | O(n) |

Dampaknya terukur: mengosongkan 200.000 elemen memakan **4,0 ms** dengan circular buffer
versus **2.926,7 ms** dengan `Array#shift()` — sekitar 730 kali lebih cepat.

### 4.2 Binary Heap

Min-heap biner disimpan sebagai array: anak dari indeks `i` berada di `2i+1` dan `2i+2`,
induknya di `⌊(i−1)/2⌋`. Tidak diperlukan pointer, sehingga hemat memori dan ramah cache.

- `push()` menyisipkan di ujung lalu **sift-up** — O(log n), sebesar tinggi heap.
- `pop()` mengambil akar, memindahkan elemen terakhir ke akar, lalu **sift-down** — O(log n).
- `peek()` membaca akar — O(1).

Struktur ini dipakai **dua kali** di project: sebagai mesin `PriorityQueue` di bawah, dan
sebagai frontier Dijkstra di `graph.js`.

### 4.3 Skor Prioritas Tiket

Antrean prioritas butuh satu angka pembanding. Rumusnya:

```
skor = 100·bobot_urgensi + 10·vote_segera + 5·bobot_status + umur_hari
```

dengan `bobot_urgensi` ∈ {tinggi: 3, sedang: 2, rendah: 1} dan `bobot_status`
{dibuka_ulang: 2, menunggu: 1, lainnya: 0}.

Penalaran tiap suku:

| Suku | Alasan |
|---|---|
| `100·urgensi` | Urgensi adalah penilaian teknis, jadi mendominasi keputusan. |
| `10·vote_segera` | Suara pengguna gedung diberi tempat: 10 suara setara menaikkan satu tingkat urgensi, sehingga dukungan ramai bisa mengangkat tiket "sedang" di atas tiket "tinggi" yang sepi. |
| `5·status` | Tiket yang dibuka ulang berarti perbaikan sebelumnya gagal, dan layak didahulukan. |
| `umur_hari` | Pemecah seri yang mencegah **starvation** — tiket lama perlahan naik dan tidak selamanya tersalip tiket baru berurgensi sama. |

Contoh dari data nyata: `FR-0021` (Water fountain, urgensi sedang, 0 vote segera, umur
26 hari) mendapat skor 2·100 + 0 + 1·5 + 26 = **231**, sedangkan `FR-0019` (Stop Kontak,
urgensi tinggi, 4 vote segera, umur 54 hari) mendapat 3·100 + 40 + 0 + 54 = **394**.

### 4.4 Priority Queue dan Stabilitas

```js
this._heap = new BinaryHeap((a, b) => (b.score - a.score) || (a.seq - b.seq));
```

Heap biner **tidak stabil** secara alami: dua elemen berskor sama bisa keluar dalam
urutan sembarang. Untuk antrean tiket hal itu membingungkan admin — dua tiket identik
bisa berganti posisi setiap kali halaman dimuat ulang. Solusinya adalah **nomor urut
masuk** `seq` sebagai pemecah seri, sehingga pada skor sama tiket yang lebih dulu masuk
keluar lebih dulu. Dengan kata lain, antrean prioritas ini jatuh kembali menjadi FIFO
ketika semua skor sama.

| Operasi | FIFO (`Queue`) | Prioritas (`PriorityQueue`) |
|---|---|---|
| `enqueue` | O(1) amortisasi | O(log n) |
| `dequeue` | O(1) | O(log n) |
| `peek` | O(1) | O(1) |
| `toArray` | O(n) | O(n log n) |

### 4.5 Antarmuka Seragam

`createTicketQueue(mode)` mengembalikan `Queue` atau `PriorityQueue` dengan nama operasi
yang persis sama, sehingga halaman admin dapat berganti mode tanpa percabangan kode:

```js
const queue = createTicketQueue(state.queueMode);
for (const r of sorted) queue.enqueue(r);
```

---

## 5. Materi 3 — Searching & Sorting

Berkas: `public/js/sda/search.js` dan `public/js/sda/sort.js`

### 5.1 Searching: Tiga Strategi, Tiga Bentuk Pertanyaan

Admin mencari dengan tiga cara yang berbeda sifatnya, sehingga ditangani tiga algoritma
yang berbeda pula.

#### 5.1.1 Binary Search — Kode Tiket Persis

Ketika admin mengetik `FR-0019`, yang dicari adalah satu tiket tertentu. Karena daftar
sudah diurutkan menurut kode, separuh ruang pencarian dapat dibuang tiap langkah.

```js
while (low <= high) {
  const mid = (low + high) >> 1;        // pembagian dua tanpa floating point
  const cmp = compareCode(sortedReports[mid].code, target);
  if (cmp === 0) return { index: mid, report: sortedReports[mid], comparisons };
  if (cmp < 0) low = mid + 1; else high = mid - 1;
}
```

Dua detail penting:

1. **Perbandingan memakai nilai angka, bukan teks.** `compareCode()` mengekstrak bagian
   angka kode. Ini wajib karena secara leksikografis `"FR-10000" < "FR-9999"`, padahal
   10000 > 9999. Dengan 26 tiket masalah ini belum muncul, tetapi akan muncul begitu
   nomor tiket melewati lima digit.
2. **Normalisasi masukan.** `normalizeCode()` menerima `19`, `fr19`, `FR-19`, dan
   `FR-0019` lalu menyamakannya menjadi `FR-0019`, sehingga admin tidak perlu mengetik
   format lengkap.

**Kompleksitas: O(log n) waktu, O(1) ruang** (iteratif, tanpa tumpukan rekursi).

#### 5.1.2 Sequential Search — Kata Kunci Bebas

Untuk kata kunci seperti "lift" atau "kloset toilet", pencocokan harus dilakukan ke
seluruh teks gabungan setiap laporan. Pengurutan apa pun tidak membantu, karena substring
bisa muncul di tengah teks mana pun — jadi **O(n) di sini memang optimal**, bukan
kelalaian.

Pencocokan memakai logika **AND**: sebuah laporan lolos hanya bila semua kata kunci
muncul, sehingga "lift gedung a" mempersempit hasil alih-alih melebarkannya. Teks
pencarian di-*cache* sekali saat indeks dibangun (`report._searchText`) agar tidak
dirakit ulang setiap pencarian.

**Kompleksitas: O(n · m)** dengan m panjang rata-rata teks yang diperiksa.

#### 5.1.3 Indeks Hash — Penyaringan Kategori

Penyaring gedung, kategori, status, dan urgensi memakai **indeks terbalik (inverted
index)**: satu kali penelusuran O(n) membangun `Map` dari nilai ke daftar laporan,
sehingga penyaringan berikutnya tinggal mengambil ember (bucket) dengan biaya **O(1)**.

Ini adalah *trade-off* klasik ruang versus waktu: menambah memori O(n) per indeks demi
menurunkan biaya penyaringan berulang dari O(n) menjadi O(1).

Satu optimasi kecil namun berarti: ketika beberapa penyaring aktif, irisan dimulai dari
**bucket terkecil**, sehingga kandidat menyusut secepat mungkin.

```js
buckets.sort((a, b) => a.length - b.length);   // mulai dari yang paling sempit
candidates = buckets[0];
for (let i = 1; i < buckets.length; i += 1) {
  const keep = new Set(buckets[i]);
  candidates = candidates.filter((r) => keep.has(r));
}
```

### 5.2 Sorting: Tiga Algoritma yang Ditulis Sendiri

Ketiganya ditulis dari nol, bukan memakai `Array#sort` bawaan, supaya perilaku dan
kompleksitasnya dapat ditunjukkan serta diuji.

#### 5.2.1 Insertion Sort

Menyisipkan tiap elemen ke posisinya di bagian kiri yang sudah terurut.

- **O(n²)** pada kasus terburuk dan rata-rata.
- **O(n)** bila data sudah hampir terurut — kondisi yang justru sering terjadi pada
  antrean admin yang hanya bertambah sedikit tiket.
- **O(1) ruang** (in-place) dan **stabil**.

Syarat stabilnya halus: perbandingan memakai `>` bukan `>=`, sehingga elemen bernilai
sama tidak saling melangkahi. Dipakai sebagai *cutoff* untuk potongan berukuran ≤ 12 di
dalam merge sort dan quick sort, karena pada n kecil overhead rekursi lebih mahal
daripada perbandingan langsung.

#### 5.2.2 Merge Sort — Algoritma Default

Membagi array menjadi dua, mengurutkan masing-masing, lalu menggabungkannya.

Dipilih sebagai default untuk daftar tiket karena dua sifatnya:

1. **Stabil.** Tiket dengan urgensi sama mempertahankan urutan sebelumnya, sehingga
   pengurutan berlapis (urut tanggal lalu urut urgensi) memberi hasil yang dapat
   diprediksi admin.
2. **O(n log n) terjamin**, tanpa kasus terburuk O(n²) seperti quick sort pada data yang
   sudah terurut — padahal data antrean FastRep memang sering datang hampir terurut
   menurut tanggal.

Dua optimasi diterapkan:

```js
if (compare(arr[mid], arr[mid + 1]) <= 0) return;   // sudah terurut, lewati merge
```

Pemeriksaan satu baris ini membuat data yang sudah terurut selesai dalam **O(n)**
perbandingan. Terbukti pada pengukuran: mengurutkan 20.000 tiket yang sudah terurut
hanya butuh 19.999 perbandingan, bukan 270.794.

Stabilitas dijaga pada langkah penggabungan dengan `<= 0`, yang membuat elemen dari
separuh kiri menang bila seri.

**Kompleksitas: O(n log n) waktu pada semua kasus, O(n) ruang** untuk buffer.

#### 5.2.3 Quick Sort

Memilih pivot, mempartisi, lalu mengurutkan tiap bagian.

Dua perlindungan diterapkan terhadap kelemahannya:

1. **Pivot median-of-three** (kiri, tengah, kanan) agar data yang sudah terurut —
   penyebab klasik kemerosotan ke O(n²) — tidak lagi menghasilkan partisi timpang.
2. **Rekursi hanya pada sisi yang lebih kecil**, sisi besar diteruskan dengan iterasi
   (eliminasi tail-call manual), sehingga kedalaman tumpukan dijamin **O(log n)**.

**Kompleksitas: O(n log n) rata-rata, O(n²) terburuk, O(log n) ruang. Tidak stabil** —
karena itu merge sort tetap menjadi default untuk tampilan.

### 5.3 Pembanding (Comparator)

Tujuh kunci pengurutan tersedia, semuanya bekerja atas data laporan asli:

| Kunci | Urutan |
|---|---|
| `urgensi` | tinggi → rendah, seri dipecah oleh tiket terlama |
| `dukungan` | vote `segera` terbanyak, lalu total vote |
| `terbaru` / `terlama` | tanggal dibuat |
| `gedung` | gedung → lantai → ruangan (urut natural, `Lantai 2` sebelum `Lantai 10`) |
| `status` | yang butuh tindakan di atas |
| `kode` | kode menaik — **prasyarat binary search** |

Semua pengurutan ditutup dengan pemecah seri terakhir berupa kode tiket, sehingga
hasilnya **deterministik**: dua kali render dengan data sama menghasilkan urutan identik,
apa pun urutan data masukannya. Sifat ini diuji eksplisit di `test/search-sort.test.mjs`.

---

## 6. Keterkaitan Ketiga Materi dalam Satu Alur

Berkas: `public/js/sda/pipeline.js`

Inilah bagian yang membedakan implementasi ini dari tiga latihan terpisah. Keluaran satu
tahap menjadi masukan tahap berikutnya.

```
26 laporan nyata dari GET /api/reports
      │
      ▼
┌──────────────────────────────────────────────┐
│ TAHAP 1 · SEARCHING                          │
│  kode persis  → binary search      O(log n)  │
│  kata kunci   → sequential search  O(n·m)    │
│  kategori     → indeks hash        O(1)      │
└──────────────────────────────────────────────┘
      │  kandidat tiket
      ▼
┌──────────────────────────────────────────────┐
│ TAHAP 2 · SORTING                            │
│  merge sort, stabil                O(n log n)│
└──────────────────────────────────────────────┘
      │  daftar terurut
      ▼
┌──────────────────────────────────────────────┐
│ TAHAP 3 · QUEUE                              │
│  enqueue() seluruh hasil                     │
│  peek()    melihat tiket terdepan            │
│  dequeue() × batch → daftar kerja shift ini  │
└──────────────────────────────────────────────┘
      │  batch kerja
      ▼
┌──────────────────────────────────────────────┐
│ TAHAP 4 · GRAPH                              │
│  lokasi tiket → simpul graf                  │
│  Dijkstra → matriks waktu tempuh             │
│  nearest-neighbour + 2-opt → urutan singgah  │
└──────────────────────────────────────────────┘
      │
      ▼
urutan singgah + perkiraan tiba per tiket
      │
      └──────────►  dikembalikan ke kartu antrean Tahap 3
```

### 6.1 Dua Kaitan Struktural

Selain rantai masukan–keluaran di atas, ada dua kaitan yang terjadi **di dalam kode**,
bukan hanya di alur tampilan:

**Kaitan 1 — Queue menopang Graph.** `BinaryHeap` yang ditulis untuk materi Queue dipakai
sebagai frontier algoritma Dijkstra di materi Graph:

```js
// graph.js
import { BinaryHeap } from './queue.js';
…
const frontier = new BinaryHeap((a, b) => a.d - b.d);
```

Tanpa heap, pemilihan simpul berjarak terkecil menjadi pemindaian linear O(V), dan
Dijkstra merosot dari O((V+E) log V) menjadi O(V²).

**Kaitan 2 — Sorting menopang Searching.** `binarySearchByCode()` hanya sah di atas data
terurut. Prasyarat itu dipenuhi oleh `sortBy(reports, 'kode')` dari materi Sorting:

```js
// search.js
return {
  byCode: sortBy(reports, 'kode'),       // prasyarat binary search
  …
};
```

Tanpa materi Sorting, materi Searching turun dari O(log n) kembali ke O(n).

### 6.2 Arah Balik

Rantai ini tidak hanya satu arah. Setelah Graph menyusun rute, hasilnya dikembalikan ke
tiap tiket di batch: nomor urut singgah dan perkiraan menit kedatangan.

```js
const batchDetail = batch.map((r) => ({
  report: r,
  node: reportToNode(r),
  stop: stopIndex.get(node) ?? null,          // singgah ke-berapa
  etaMinutes: arrival.get(node) ?? null,      // menit ke-berapa teknisi tiba
  score: priorityScore(r, today),
}));
```

Dengan begitu kartu antrean di Tahap 3 dapat menampilkan "singgah ke-2, perkiraan tiba
menit ke-8" — informasi yang hanya ada setelah keempat tahap berjalan.

### 6.3 Contoh Jalan Nyata

Dengan penyaring status `menunggu`, kunci urut `urgensi`, mode antrean prioritas, dan
batch 5 tiket:

| Tahap | Hasil |
|---|---|
| 1 Searching | 5 dari 26 tiket (indeks hash status, O(1)) |
| 2 Sorting | 5 tiket terurut, 6 perbandingan merge sort |
| 3 Queue | 5 enqueue, `peek()` → tiket berskor tertinggi, 5 dequeue → batch berisi `FR-0023`, `FR-0021`, `FR-0025`, `FR-0018`, `FR-0026` |
| 4 Graph | 5 tiket → **3 lokasi unik** → rute `POS → TAMAN → A2 → A7 → POS` = **19,2 menit** |

Penggabungan di tahap 4 terlihat jelas. Lima tiket hanya memerlukan tiga titik singgah:

- `FR-0025` (Loker) dan `FR-0026` (Wallpaper dinding) sama-sama di Gym, Gedung A Lantai 7
- `FR-0021` (Water fountain di Musholla) dan `FR-0018` (Cermin wastafel di Toilet)
  sama-sama di Gedung A Lantai 2
- `FR-0023` (Area lobi) di Taman & Area Terbuka

Inilah alasan `groupReportsByNode()` bekerja pada **lokasi**, bukan pada jumlah tiket.

---

## 7. Analisis Kompleksitas

### 7.1 Ringkasan Teoretis

| Operasi | Waktu | Ruang | Berkas |
|---|---|---|---|
| `Queue.enqueue` | O(1) amortisasi | O(1) | `queue.js` |
| `Queue.dequeue` / `peek` | O(1) | O(1) | `queue.js` |
| `BinaryHeap.push` / `pop` | O(log n) | O(1) | `queue.js` |
| `PriorityQueue.enqueue` / `dequeue` | O(log n) | O(1) | `queue.js` |
| `binarySearchByCode` | O(log n) | O(1) | `search.js` |
| `sequentialSearch` | O(n·m) | O(n) | `search.js` |
| `buildIndex` / lookup | O(n) / O(1) | O(n) | `search.js` |
| `insertionSort` | O(n²), O(n) hampir terurut | O(1) | `sort.js` |
| `mergeSort` | O(n log n) | O(n) | `sort.js` |
| `quickSort` | O(n log n) rata-rata, O(n²) terburuk | O(log n) | `sort.js` |
| `Graph.bfs` | O(V + E) | O(V) | `graph.js` |
| `Graph.dijkstra` | O((V + E) log V) | O(V + E) | `graph.js` |
| `Graph.distanceMatrix` | O(k(V + E) log V) | O(k²) | `graph.js` |
| `Graph.planRoute` | O(k(V+E)log V + k²·sapuan) | O(k²) | `graph.js` |

Keterangan: n = jumlah tiket, m = panjang teks, V = 15 simpul, E = 24 sisi, k = jumlah
lokasi unik dalam batch.

### 7.2 Pengukuran Empiris

Seluruh angka berikut dihasilkan `npm run bench`. Angka waktu bergantung mesin; yang
bermakna adalah **pola pertumbuhannya**.

#### 7.2.1 Binary Search vs Sequential Search

| n | binary | sequential | rasio | ⌈log₂n⌉ |
|---:|---:|---:|---:|---:|
| 100 | 7 | 100 | 14× | 7 |
| 1.000 | 10 | 1.000 | 100× | 10 |
| 10.000 | 14 | 10.000 | 714× | 14 |
| 100.000 | 17 | 100.000 | 5.882× | 17 |
| 1.000.000 | 20 | 1.000.000 | 50.000× | 20 |

Kolom binary **persis sama** dengan ⌈log₂n⌉ — bukti langsung kelas O(log n). Saat n naik
10.000 kali lipat, sequential naik 10.000 kali tetapi binary hanya bertambah 13 langkah.

Pada data nyata 26 tiket, mencari `FR-0019` memerlukan **5 perbandingan** dengan binary
search versus **19 perbandingan** dengan sequential — angka ini ditampilkan langsung di
halaman admin.

#### 7.2.2 Perbandingan Algoritma Sorting (data acak)

| n | merge | quick | insertion | n·log₂n | n² |
|---:|---:|---:|---:|---:|---:|
| 100 | 574 | 624 | 2.401 | 665 | 10.000 |
| 500 | 4.041 | 4.661 | 62.232 | 4.483 | 250.000 |
| 1.000 | 9.085 | 10.976 | 249.293 | 9.966 | 1.000.000 |
| 5.000 | 57.685 | 64.293 | 6.227.078 | 61.439 | 25.000.000 |
| 20.000 | 270.794 | 305.354 | 99.688.280 | 285.755 | 400.000.000 |

Merge sort konsisten **sedikit di bawah** acuan n·log₂n berkat cutoff insertion sort dan
pelewatan merge. Insertion sort tumbuh sejajar n²/4, persis seperti prediksi teori untuk
data acak. Pada n = 20.000, selisihnya 368 kali lipat.

#### 7.2.3 Sorting pada Data yang Sudah Terurut

| n | merge | quick | insertion |
|---:|---:|---:|---:|
| 1.000 | 999 | 7.879 | 999 |
| 5.000 | 4.999 | 49.497 | 4.999 |
| 20.000 | 19.999 | 237.963 | 19.999 |

Tiga pelajaran:

1. Merge sort turun ke **O(n)** berkat pemeriksaan "sudah terurut, lewati merge".
2. Insertion sort juga **O(n)** — inilah kasus terbaiknya.
3. Quick sort **tidak merosot ke O(n²)**: 237.963 jauh di bawah 20.000² = 4 × 10⁸,
   membuktikan median-of-three bekerja. Tetapi quick sort tetap melakukan 12 kali lebih
   banyak perbandingan daripada merge sort di sini — alasan tambahan memilih merge sort
   sebagai default, karena data antrean memang sering hampir terurut.

#### 7.2.4 Queue: FIFO vs Prioritas

| n | FIFO (ms) | Prioritas (ms) |
|---:|---:|---:|
| 1.000 | 0,4 | 1,8 |
| 10.000 | 2,0 | 13,8 |
| 100.000 | 6,5 | 117,5 |
| 500.000 | 25,3 | 541,7 |

FIFO tumbuh linear (n naik 500×, waktu naik ±63×, dipengaruhi pemanasan JIT), sedangkan
prioritas tumbuh n log n. Selisihnya adalah harga yang dibayar untuk pengurutan menurut
prioritas — dan pada skala nyata (26 tiket) keduanya sama-sama tak terasa.

#### 7.2.5 Circular Buffer vs `Array#shift()`

| n | circular (ms) | `shift()` (ms) | rasio |
|---:|---:|---:|---:|
| 10.000 | 0,7 | 2,9 | 4× |
| 50.000 | 1,4 | 183,9 | 131× |
| 200.000 | 4,0 | 2.926,7 | **732×** |

Inilah pembenaran paling nyata untuk memilih circular buffer. `Array#shift()` tumbuh
kuadratik: n naik 20 kali, waktunya naik lebih dari 1.000 kali.

#### 7.2.6 Graph: Perencanaan Rute

Graf kampus: **15 simpul, 24 sisi**. Urutan tujuan sengaja dibuat memantul antar gedung,
karena begitulah batch keluar dari antrean prioritas — diurutkan menurut urgensi tiket,
sama sekali tidak mempertimbangkan letak geografisnya.

| titik k | waktu (ms) | rute hasil (mnt) | tanpa optimasi (mnt) | hemat (mnt) |
|---:|---:|---:|---:|---:|
| 2 | 1,15 | 25,2 | 25,2 | 0,0 |
| 4 | 0,25 | 35,8 | 41,8 | 6,0 |
| 6 | 0,29 | 39,2 | 51,8 | 12,6 |
| 8 | 0,27 | 41,6 | 62,6 | 21,0 |
| 10 | 0,34 | 42,9 | 80,0 | 37,1 |
| 14 | 0,61 | 42,9 | 108,8 | **65,9** |

Dua temuan:

1. **Penghematan tumbuh seiring jumlah titik.** Pada 14 titik — seluruh lokasi kampus —
   rute turun dari 108,8 menit menjadi 42,9 menit, hemat **61%**. Teknisi yang mengikuti
   urutan prioritas apa adanya akan bolak-balik antar gedung dan antar lantai.
2. **Biaya komputasi tetap di bawah 1,2 ms**, sehingga perhitungan dapat dijalankan ulang
   setiap kali admin mengubah penyaring tanpa jeda yang terasa.

#### 7.2.7 Sequential Search Kata Kunci

| n | cocok | waktu (ms) |
|---:|---:|---:|
| 1.000 | 1.000 | 4,8 |
| 10.000 | 10.000 | 11,1 |
| 100.000 | 100.000 | 76,2 |

Tumbuh linear terhadap n, sesuai O(n·m).

---

## 8. Pengujian

### 8.1 Unit Test

56 test dijalankan dengan test runner bawaan Node.js (`node --test`), tanpa dependensi
eksternal.

```
$ npm test
…
# tests 56
# pass 56
# fail 0
```

| Berkas | Test | Cakupan |
|---|---:|---|
| `test/queue.test.mjs` | 10 | FIFO, pertumbuhan buffer, pola melingkar, heap, skor prioritas, stabilitas |
| `test/graph.test.mjs` | 15 | BFS, Dijkstra, matriks jarak, rute, lift rusak, pemetaan laporan |
| `test/search-sort.test.mjs` | 31 | binary/sequential search, indeks, tiga algoritma sorting, pipeline |

### 8.2 Kasus Uji Penting

**Kebenaran terhadap jawaban yang dihitung tangan.** Graf contoh kecil dengan jalur
terpendek S→D = 8 (lewat S-A-C-D), bukan 12 (lewat S-B-D), memastikan Dijkstra benar-
benar merelaksasi sisi dan bukan sekadar mengambil tetangga termurah.

**Kasus batas.** Antrean kosong, pencarian tanpa hasil, array berukuran 0/1/2, array
berisi elemen identik, simpul terisolasi, dan titik tujuan di luar graf.

**Sifat yang harus dijaga.** Stabilitas merge sort, determinisme `sortBy` untuk ketujuh
kunci, kesamaan hasil antara binary dan sequential search, dan simetri matriks jarak pada
graf tak berarah.

**Skenario domain.** Lift rusak (`{liftA: false}`) membuat waktu A1→A7 naik dari 3,6
menit menjadi 12,0 menit dan jalurnya melewati setiap lantai — sementara Gedung B tidak
terdampak.

**Anti-regresi.** Quick sort pada 2.000 elemen terurut harus memakai kurang dari n × 50
perbandingan, mengunci perlindungan median-of-three.

### 8.3 Bug yang Ditemukan Pengujian

Satu bug nyata tertangkap sebelum sampai ke antarmuka: test

```
Dijkstra memilih tangga untuk naik satu lantai, lift untuk lantai tinggi
```

gagal dengan `2.1 !== 2`. Penyebabnya adalah **sisi paralel** yang dijelaskan di bagian
3.2 — sisi lift menimpa sisi tangga pada pasangan simpul yang sama, sehingga Dijkstra
melaporkan waktu tempuh lebih lama daripada kenyataan. Perbaikannya: `addEdge()`
mempertahankan bobot terkecil. Ini contoh konkret unit test menemukan kesalahan pemodelan,
bukan sekadar kesalahan ketik.

### 8.4 Pengujian Antarmuka

Halaman `#/admin/sda` diuji otomatis di browser headless: memuat data, menjalankan
seluruh alur, menekan `enqueue` / `peek` / `dequeue` / `reset`, mematikan lift, dan
mencari kode tiket. Hasil yang diperiksa antara lain:

- `enqueue semua` → "26 dalam antrean · 0 di batch kerja"
- `dequeue()` → "25 dalam antrean · 1 di batch kerja"
- Mematikan lift Gedung A mengubah rute dari 14 menit menjadi 24 menit
- Mengetik `fr19` → metode "Binary search", 1 hasil, kode `FR-0019`
- SVG graf menggambar 15 lingkaran simpul dan menebalkan ruas yang dilalui rute

### 8.5 Cek Sintaks

`npm run check` memeriksa seluruh berkas JavaScript dengan `node --check`, mengikuti
konvensi skrip yang sama di repositori FastRepRev.

---

## 9. Hasil dan Pembahasan

### 9.1 Yang Dicapai

| Ketentuan tugas | Pemenuhan |
|---|---|
| Graph: gedung sebagai vertex, jalur berbobot sebagai edge | 15 simpul (pos, taman, 13 lantai di 2 gedung), 24 sisi berbobot menit |
| Graph: membantu penentuan rute/jarak kunjungan teknisi | Dijkstra + nearest-neighbour + 2-opt; hemat hingga 61% waktu tempuh |
| Queue: FIFO dan prioritas urgensi | `Queue` (circular buffer) dan `PriorityQueue` (binary heap) dengan antarmuka sama |
| Queue: `enqueue`, `dequeue`, `peek`, tampilan antrean aktif | Keempatnya ada sebagai tombol di halaman admin |
| Searching: ID/kode, gedung, jenis kerusakan, kata kunci | Binary search, indeks hash, sequential search |
| Sorting: prioritas, voting, tanggal, gedung | Tujuh kunci pengurutan, tiga algoritma |
| Catatan kompleksitas Big-O pada fungsi utama | Komentar di setiap fungsi publik + bagian 7 laporan ini |
| Terintegrasi ke tampilan admin | Rute `#/admin/sda` dengan patch empat baris |
| Tidak merusak fitur yang berjalan | Nol perubahan pada berkas lama; semua kelas CSS berawalan `.sda-` |

### 9.2 Pembahasan Pilihan Rancangan

**Mengapa lantai, bukan ruangan, yang menjadi simpul.** Memakai 234 ruangan akan membuat
graf 15 kali lebih besar tanpa mengubah urutan kunjungan, karena waktu berpindah
antar-ruangan di satu lantai tidak sebanding dengan waktu berpindah lantai. Ini contoh
bahwa pemodelan yang baik berarti memilih tingkat perincian yang tepat, bukan yang paling
rinci.

**Mengapa heuristik, bukan solusi optimal.** TSP bersifat NP-hard; 14 titik berarti
8,7 × 10¹⁰ permutasi. Admin membutuhkan jawaban dalam milidetik, dan selisih sekitar 5%
dari optimum jauh lebih murah daripada menunggu. Antarmuka menyebutnya "rute usulan"
agar tidak menjanjikan lebih dari yang diberikan.

**Mengapa merge sort, bukan quick sort.** Stabilitas dibutuhkan agar pengurutan berlapis
dapat diprediksi, dan data antrean sering datang hampir terurut — kondisi yang membuat
quick sort melakukan 12 kali lebih banyak perbandingan (bagian 7.2.3).

**Mengapa vote diberi bobot.** Memberi `10·vote_segera` membuat suara pengguna gedung
benar-benar berpengaruh, bukan sekadar angka hiasan. Tiket `FR-0021` (Water fountain)
dengan 4 suara "beli baru" tetap tidak melampaui tiket berurgensi tinggi, tetapi dukungan
yang lebih ramai akan mengangkatnya.

### 9.3 Keterbatasan

1. **Bobot waktu tempuh adalah estimasi**, bukan hasil pengukuran lapangan. Nilainya
   dikumpulkan di konstanta `TRAVEL` agar mudah dikalibrasi.
2. **Rute tidak optimal**, melainkan hasil heuristik (bagian 3.4).
3. **Graf statis terhadap jam sibuk.** Waktu tempuh koridor saat pergantian kuliah
   tentu berbeda, tetapi model tidak membedakannya.
4. **Status lift masih diatur manual** lewat kotak centang, belum otomatis terbaca dari
   tiket kategori "Lift & mekanikal" yang masih terbuka.
5. **Pencarian kata kunci belum menangani salah ketik.** Pencocokan bersifat substring,
   sehingga "kloste" tidak menemukan "kloset".

### 9.4 Pengembangan Lanjutan

- Menurunkan status lift otomatis dari tiket terbuka berkategori `mekanikal`.
- Beberapa teknisi sekaligus (Vehicle Routing Problem), dengan pembagian beban kerja.
- Bobot graf dinamis menurut jam.
- Pencarian toleran salah ketik memakai jarak Levenshtein atau trigram.
- Menyimpan batch kerja sebagai entitas tersendiri — ini memerlukan perubahan skema,
  yang berada di luar batasan tugas ini.

---

## 10. Kesimpulan

1. Tiga materi Struktur Data & Algoritma berhasil diterapkan pada aplikasi yang sudah
   berjalan, dengan data asli: 26 laporan kerusakan, 2 gedung, 13 lantai, 234 ruangan,
   dan 67 suara dukungan.

2. Ketiganya tersusun sebagai **satu rantai kerja**, bukan tiga fitur terpisah. Selain
   rantai masukan–keluaran, terdapat dua kaitan struktural di dalam kode: `BinaryHeap`
   dari materi Queue menjadi frontier Dijkstra pada materi Graph, dan `sortBy('kode')`
   dari materi Sorting menjadi prasyarat binary search pada materi Searching.

3. **Kebenaran terbukti** lewat 56 unit test yang seluruhnya lulus, termasuk kasus batas
   dan sifat-sifat yang harus dijaga. Pengujian bahkan menemukan satu bug pemodelan nyata
   (sisi paralel tangga–lift) sebelum sampai ke antarmuka.

4. **Kelas kompleksitas terbukti secara empiris.** Binary search memakai persis ⌈log₂n⌉
   perbandingan sampai n = 10⁶; merge sort konsisten di bawah n·log₂n; circular buffer
   732 kali lebih cepat daripada `Array#shift()` pada 200.000 elemen.

5. **Manfaat praktisnya terukur.** Perencanaan rute memangkas waktu tempuh teknisi dari
   108,8 menit menjadi 42,9 menit untuk 14 titik kunjungan — hemat 61% — dengan biaya
   komputasi di bawah 1,2 milidetik.

6. **Integrasi tidak merusak apa pun.** Repositori FastRepRev dan basis data Supabase
   tidak diubah sama sekali; penyambungan hanya memerlukan penambahan empat baris pada
   dua berkas, tanpa satu pun baris yang dihapus atau diubah.

---

## 11. Daftar Pustaka

1. Cormen, T. H., Leiserson, C. E., Rivest, R. L., & Stein, C. (2022). *Introduction to
   Algorithms* (4th ed.). MIT Press. — Bab 6 (Heapsort), 7 (Quicksort), 20
   (Elementary Graph Algorithms), 22 (Single-Source Shortest Paths).
2. Sedgewick, R., & Wayne, K. (2011). *Algorithms* (4th ed.). Addison-Wesley. — partisi
   median-of-three dan optimasi merge sort.
3. Dijkstra, E. W. (1959). A note on two problems in connexion with graphs.
   *Numerische Mathematik*, 1(1), 269–271.
4. Croes, G. A. (1958). A method for solving traveling-salesman problems.
   *Operations Research*, 6(6), 791–812. — dasar heuristik 2-opt.
5. Johnson, D. S., & McGeoch, L. A. (1997). The traveling salesman problem: A case study
   in local optimization. Dalam *Local Search in Combinatorial Optimization*. — kualitas
   nearest-neighbour dan 2-opt.
6. Knuth, D. E. (1998). *The Art of Computer Programming, Volume 3: Sorting and
   Searching* (2nd ed.). Addison-Wesley.

---

## Lampiran A — Peta Berkas

| Berkas | Materi | Isi utama |
|---|---|---|
| `public/js/sda/graph.js` | Graph | `Graph`, `bfs`, `dijkstra`, `shortestPath`, `distanceMatrix`, `planRoute` |
| `public/js/sda/campus-graph.js` | Graph | `buildCampusGraph`, `reportToNode`, `groupReportsByNode` |
| `public/js/sda/queue.js` | Queue | `Queue`, `BinaryHeap`, `PriorityQueue`, `priorityScore` |
| `public/js/sda/search.js` | Searching | `binarySearchByCode`, `sequentialSearch`, `buildIndex`, `searchReports` |
| `public/js/sda/sort.js` | Sorting | `mergeSort`, `quickSort`, `insertionSort`, `COMPARATORS`, `sortBy` |
| `public/js/sda/pipeline.js` | Ketiganya | `runPipeline` — penyambung empat tahap |
| `public/js/sda/data-source.js` | — | Pembaca API + fallback snapshot |
| `public/js/views/admin-sda.js` | — | Halaman admin `#/admin/sda` |

## Lampiran B — Cara Menjalankan

```bash
git clone https://github.com/Azwarrian/FastRepSDA
cd FastRepSDA

npm test        # 56 unit test
npm run check   # cek sintaks seluruh berkas JS
npm run bench   # pengukuran kompleksitas empiris
npm run dev     # demo di http://localhost:4000
```

Tidak ada dependensi yang perlu dipasang: seluruh kode memakai Node.js ≥ 20 dan API
browser standar. Panduan menempelkan modul ke FastRepRev ada di
`docs/03-integrasi-ke-fastreprev.md`.
