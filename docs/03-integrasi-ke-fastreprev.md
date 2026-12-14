# 03 · Cara Menempelkan Modul SDA ke FastRepRev

Panduan langkah demi langkah memasang halaman `#/admin/sda` ke repositori
<https://github.com/Azwarrian/FastRepRev>.

**Prinsipnya:** hanya **menambah** berkas baru dan **menambah empat baris** pada dua
berkas yang sudah ada. Tidak ada berkas lama yang dihapus, dipindah, atau diubah isinya,
dan tidak ada perubahan pada basis data Supabase.

---

## 1. Salin berkas baru

Dari repositori `FastRepSDA` ke `FastRepRev`, dengan jalur yang sama persis:

```
FastRepSDA/public/js/sda/graph.js          →  FastRepRev/public/js/sda/graph.js
FastRepSDA/public/js/sda/queue.js          →  FastRepRev/public/js/sda/queue.js
FastRepSDA/public/js/sda/search.js         →  FastRepRev/public/js/sda/search.js
FastRepSDA/public/js/sda/sort.js           →  FastRepRev/public/js/sda/sort.js
FastRepSDA/public/js/sda/campus-graph.js   →  FastRepRev/public/js/sda/campus-graph.js
FastRepSDA/public/js/sda/pipeline.js       →  FastRepRev/public/js/sda/pipeline.js
FastRepSDA/public/js/sda/data-source.js    →  FastRepRev/public/js/sda/data-source.js
FastRepSDA/public/js/views/admin-sda.js    →  FastRepRev/public/js/views/admin-sda.js
FastRepSDA/public/css/sda.css              →  FastRepRev/public/css/sda.css
FastRepSDA/public/data/fastrep-snapshot.js →  FastRepRev/public/data/fastrep-snapshot.js
```

Dengan satu perintah, dari folder induk yang memuat kedua repositori:

```bash
mkdir -p FastRepRev/public/js/sda FastRepRev/public/data
cp FastRepSDA/public/js/sda/*.js        FastRepRev/public/js/sda/
cp FastRepSDA/public/js/views/admin-sda.js FastRepRev/public/js/views/
cp FastRepSDA/public/css/sda.css        FastRepRev/public/css/
cp FastRepSDA/public/data/fastrep-snapshot.js FastRepRev/public/data/
```

> **Catatan tentang `fastrep-snapshot.js`.** Berkas ini hanya jaring pengaman: dipakai
> ketika `GET /api/reports` tidak dapat dihubungi, misalnya saat mengembangkan secara
> lokal tanpa kredensial Supabase. Di deployment yang sehat, data selalu diambil dari API
> dan snapshot tidak pernah menyentuh tampilan. Bila tidak menginginkan fallback sama
> sekali, hapus blok `catch` di `data-source.js` dan berkas ini boleh tidak disalin.

### Berkas yang **tidak** boleh disalin

`FastRepSDA` juga memuat salinan `public/js/ui.js`, `public/js/api.js`, dan
`public/css/app.css` yang diambil apa adanya dari FastRepRev. Ketiganya ada di sana
semata-mata agar harness demo dapat berjalan. **Jangan menyalinnya kembali** — sumber
kebenarannya tetap di FastRepRev. Begitu pula `public/js/demo.js` dan
`scripts/dev-server.mjs`, yang khusus milik harness.

## 2. Terapkan patch

Dari akar repositori `FastRepRev`:

```bash
patch -p0 < ../FastRepSDA/integrasi/app.js.patch
patch -p0 < ../FastRepSDA/integrasi/index.html.patch
```

Periksa dulu tanpa menulis apa pun:

```bash
patch -p0 --dry-run < ../FastRepSDA/integrasi/app.js.patch
```

### Isi patch bila ingin menyuntingnya manual

**`public/js/app.js`** — tiga baris tambahan:

1. Setelah baris impor view admin terakhir:

```js
import * as adminSdaView from './views/admin-sda.js';
```

2. Di dalam array `ROUTES`, setelah entri `#/admin/lokasi`:

```js
{ re: /^\/admin\/sda$/, view: adminSdaView, nav: 'sda', title: 'Struktur Data & Algoritma', admin: true },
```

3. Di dalam `navLinks()`, pada array `admin`, setelah entri Master Lokasi:

```js
{ key: 'sda', href: '#/admin/sda', icon: 'chart', label: 'Struktur Data & Algoritma', short: 'SDA' },
```

**`public/index.html`** — satu baris tambahan, tepat setelah `<link>` ke `app.css`:

```html
<link rel="stylesheet" href="/css/sda.css">
```

Urutannya penting: `sda.css` harus dimuat **setelah** `app.css` agar dapat memakai
variabel CSS (`--pri`, `--mono`, `--r`, dan seterusnya) yang didefinisikan di sana.

## 3. Verifikasi

```bash
npm run check                 # cek sintaks seluruh berkas JS, termasuk yang baru
npm run dev                   # http://localhost:3000
```

Masuk sebagai admin, lalu buka `http://localhost:3000/#/admin/sda`.

Daftar periksa:

| Yang diperiksa | Harapan |
|---|---|
| Menu sidebar | Muncul item baru "Struktur Data & Algoritma" di grup Admin Sarpras |
| Panel sumber data | Tertulis "API FastRep (langsung)", bukan "Snapshot" |
| Tahap 1 | Mengetik `fr19` menampilkan metode "Binary search" dan satu hasil |
| Tahap 2 | Angka perbandingan merge/quick/insertion muncul dan berubah mengikuti jumlah tiket |
| Tahap 3 | Tombol `enqueue semua`, `peek()`, `dequeue() →`, `dequeue × batch`, `Kosongkan` berfungsi |
| Tahap 4 | Peta graf tergambar, ruas rute menebal, tabel ruas dan ETA terisi |
| Mematikan lift | Total menit rute bertambah |
| **Halaman lama** | `#/admin`, `#/admin/statistik`, `#/admin/renovasi`, `#/admin/lokasi` tetap seperti semula |

## 4. Mengapa fitur lama tidak terganggu

| Risiko | Mengapa tidak terjadi |
|---|---|
| Tabrakan rute | Regex rute lama tidak ada yang cocok dengan `/admin/sda`. Pola `/^\/admin$/` berjangkar penuh sehingga tidak ikut menangkapnya. |
| Tabrakan CSS | Seluruh selektor baru berawalan `.sda-`; tidak ada satu pun selektor `app.css` yang ditimpa. |
| Tabrakan nama berkas | Modul baru berada di folder `public/js/sda/` yang sebelumnya tidak ada. |
| Perubahan perilaku API | Halaman hanya memanggil `GET /api/reports` dan `GET /api/meta` — keduanya endpoint baca yang sudah ada. Tidak ada endpoint baru, tidak ada perubahan pada `lib/`. |
| Perubahan basis data | Tidak ada. Tidak ada DDL, tidak ada tulis. |
| Kebocoran ke pengguna non-admin | Entri rute memakai `admin: true`; router FastRepRev sudah menolak pengguna biasa dengan layar "Khusus admin". |

## 5. Menyesuaikan graf bila lokasi bertambah

Bila admin menambah lantai atau gedung lewat menu **Master Lokasi**, perbarui konstanta
di `public/js/sda/campus-graph.js`:

```js
export const BUILDINGS = [
  { code: 'A', name: 'Gedung A', floors: 7, lift: 'Lift A' },
  { code: 'B', name: 'Gedung B (Lab PLT)', floors: 6, lift: 'Lift B' },
];
```

Tambahkan satu entri untuk gedung baru, lalu tambahkan sisi penghubungnya di
`buildCampusGraph()`, mengikuti pola koridor `A1 ↔ B1` yang sudah ada.

Estimasi waktu tempuh dapat dikalibrasi di satu tempat:

```js
export const TRAVEL = {
  stairPerFloor: 2.0,
  liftWait: 1.8,
  liftPerFloor: 0.3,
  corridorAB: 3.0,
  posToA: 4.0,
  posToTaman: 2.0,
  tamanToA: 2.0,
};
```

Setelah mengubah angka-angka ini, jalankan `npm test` di repositori `FastRepSDA`:
beberapa test memang mengunci nilai yang ada sekarang (misalnya tangga mengalahkan lift
untuk naik satu lantai), sehingga kegagalan test akan memberi tahu bila kalibrasi baru
mengubah perilaku pemilihan jalur.

## 6. Membatalkan integrasi

```bash
patch -R -p0 < ../FastRepSDA/integrasi/app.js.patch
patch -R -p0 < ../FastRepSDA/integrasi/index.html.patch
rm -rf public/js/sda public/js/views/admin-sda.js public/css/sda.css public/data/fastrep-snapshot.js
```

Repositori kembali persis ke keadaan semula.
