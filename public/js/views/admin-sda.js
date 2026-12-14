// =====================================================================
// Admin · Struktur Data & Algoritma  (rute #/admin/sda)
// =====================================================================
// Halaman ini memperlihatkan satu alur kerja penanganan laporan kerusakan
// yang digerakkan oleh tiga materi SDA secara berurutan:
//
//   Tahap 1  SEARCHING  -> menyaring tiket
//   Tahap 2  SORTING    -> mengurutkan hasil saringan
//   Tahap 3  QUEUE      -> enqueue / peek / dequeue jadi batch kerja
//   Tahap 4  GRAPH      -> Dijkstra + 2-opt menyusun rute kunjungan teknisi
//
// Halaman lain (#/admin antrian, statistik, renovasi, lokasi) tidak
// disentuh sama sekali; menu ini berdiri sendiri dan hanya MEMBACA data.
// =====================================================================

import {
  $, debounce, emptyState, errorState, fmtDate, html, icon, locationText, mount, raw, statusBadge, toast, urgencyTag,
} from '../ui.js';
import { loadReports } from '../sda/data-source.js';
import { createPipeline, runPipeline } from '../sda/pipeline.js';
import { searchReports } from '../sda/search.js';
import { SORT_LABELS, countComparisons, sortBy } from '../sda/sort.js';
import { createTicketQueue, priorityScore } from '../sda/queue.js';
import { BUILDINGS, DEPOT, buildCampusGraph, groupReportsByNode, reportToNode } from '../sda/campus-graph.js';

// Keadaan halaman bertahan selama sesi, sama polanya dengan admin-queue.js.
const state = {
  keyword: '', code: '', building: '', category: '', status: '', urgency: '',
  sortKey: 'urgensi', algorithm: 'merge',
  queueMode: 'prioritas', batchSize: 8,
  liftA: true, liftB: true, returnToStart: true,
};

/** Data runtime (tidak ikut disimpan antar-navigasi). */
let data = null;       // { reports, buildings, categories, source, note }
let indexes = null;    // indeks pencarian
let graph = null;      // graf kampus
let queue = null;      // antrean hidup, dioperasikan tombol enqueue/dequeue
let batch = [];        // tiket yang sudah di-dequeue menjadi batch kerja
let lastSearch = null; // hasil tahap 1 terakhir
let sorted = [];       // hasil tahap 2 terakhir

// Format menit dengan pemisah desimal Indonesia (koma), mis. "29,8 mnt".
const minutes = (m) => (Number.isFinite(m)
  ? `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(m)} mnt`
  : '—');

// =====================================================================
// Kerangka halaman
// =====================================================================
export async function render(page, ctx, _params, alive) {
  mount(page, html`
    <div class="page-head">
      <div>
        <h1>Struktur Data &amp; Algoritma</h1>
        <p>Satu alur penanganan laporan: <b>Searching</b> → <b>Sorting</b> → <b>Queue</b> → <b>Graph</b>. Semua tahap memakai data laporan dan lokasi asli FastRep.</p>
      </div>
      <a class="btn" href="#/admin">${icon('inbox', 'i-sm')} Antrian penanganan</a>
    </div>
    <div id="sda-source"></div>
    <div id="sda-body"><div class="panel"><div class="state"><span class="btn btn-ghost"><span class="spin"></span></span>Memuat laporan…</div></div></div>`);

  const body = $('#sda-body', page);

  try {
    data = await loadReports();
    if (!alive()) return;
  } catch (err) {
    mount(body, html`<div class="panel">${errorState(err)}</div>`);
    $('[data-action=retry]', body)?.addEventListener('click', () => render(page, ctx, _params, alive));
    return;
  }

  indexes = createPipeline(data.reports);
  graph = buildCampusGraph({ liftA: state.liftA, liftB: state.liftB });
  queue = null;
  batch = [];

  mount($('#sda-source', page), html`
    <div class="panel link-panel" style="margin-bottom:16px">
      <span class="ic">${icon(data.source === 'api' ? 'chart' : 'alert')}</span>
      <p><b>Sumber data: ${data.source === 'api' ? 'API FastRep (langsung)' : 'Snapshot data nyata'}</b><br>
        <span class="muted">${data.note}. Halaman ini hanya membaca; tidak ada data yang diubah.</span></p>
    </div>`);

  mount(body, shell());
  bind(page, alive);
  recompute(page);
}

function shell() {
  const buildings = data.buildings || [];
  const categories = data.categories || [];
  return html`
    <!-- ------------------------------------------------ TAHAP 1 -->
    <section class="panel sda-step" id="step-search">
      <div class="panel-head">
        <h3><span class="sda-badge">Tahap 1</span> Searching — menyaring tiket</h3>
        <span class="sub" id="search-method"></span>
      </div>
      <div class="toolbar">
        <label class="search">${icon('search', 'i-sm')}<span class="sr-only">Kata kunci</span>
          <input class="input" name="keyword" placeholder="Kata kunci: barang, ruangan, kategori" value="${state.keyword}"></label>
        <label class="search" style="max-width:190px">${icon('list', 'i-sm')}<span class="sr-only">Kode tiket</span>
          <input class="input mono" name="code" placeholder="Kode: FR-0019" value="${state.code}"></label>
        <select class="select" name="building" aria-label="Gedung"><option value="">Semua gedung</option>
          ${buildings.map((b) => html`<option value="${b.id}">${b.name}</option>`)}</select>
        <select class="select" name="category" aria-label="Kategori"><option value="">Semua kategori</option>
          ${categories.map((c) => html`<option value="${c.id}">${c.name}</option>`)}</select>
        <select class="select" name="status" aria-label="Status"><option value="">Semua status</option>
          ${['menunggu', 'diproses', 'dibuka_ulang', 'perlu_konfirmasi', 'selesai'].map((s) => html`<option value="${s}">${s.replace('_', ' ')}</option>`)}</select>
        <select class="select" name="urgency" aria-label="Urgensi"><option value="">Semua urgensi</option>
          ${['tinggi', 'sedang', 'rendah'].map((u) => html`<option value="${u}">${u}</option>`)}</select>
      </div>
      <div class="sda-note" id="search-note"></div>
    </section>

    <!-- ------------------------------------------------ TAHAP 2 -->
    <section class="panel sda-step" id="step-sort">
      <div class="panel-head">
        <h3><span class="sda-badge">Tahap 2</span> Sorting — mengurutkan hasil</h3>
        <span class="sub" id="sort-count"></span>
      </div>
      <div class="toolbar">
        <select class="select" name="sortKey" aria-label="Urutkan menurut">
          ${Object.entries(SORT_LABELS).map(([v, l]) => html`<option value="${v}">${l}</option>`)}</select>
        <select class="select" name="algorithm" aria-label="Algoritma pengurutan">
          <option value="merge">Merge sort — O(n log n), stabil</option>
          <option value="quick">Quick sort — O(n log n) rata-rata</option>
          <option value="insertion">Insertion sort — O(n²)</option>
        </select>
      </div>
      <div class="sda-note" id="sort-note"></div>
      <div id="sort-table"></div>
    </section>

    <!-- ------------------------------------------------ TAHAP 3 -->
    <section class="panel sda-step" id="step-queue">
      <div class="panel-head">
        <h3><span class="sda-badge">Tahap 3</span> Queue — antrean tiket</h3>
        <span class="sub" id="queue-count"></span>
      </div>
      <div class="toolbar">
        <select class="select" name="queueMode" aria-label="Mode antrean">
          <option value="prioritas">Antrean prioritas (binary heap)</option>
          <option value="fifo">Antrean FIFO (circular buffer)</option>
        </select>
        <label class="search" style="max-width:150px"><span class="sr-only">Ukuran batch</span>
          <input class="input" type="number" name="batchSize" min="1" max="15" value="${state.batchSize}" aria-label="Ukuran batch"></label>
        <button class="btn btn-sm" data-op="enqueue">${icon('plus', 'i-sm')} enqueue semua</button>
        <button class="btn btn-sm" data-op="peek">peek()</button>
        <button class="btn btn-sm" data-op="dequeue">dequeue() →</button>
        <button class="btn btn-sm" data-op="dequeue-batch">dequeue × batch</button>
        <button class="btn btn-ghost btn-sm" data-op="reset">Kosongkan</button>
      </div>
      <div class="sda-note" id="queue-note"></div>
      <div class="sda-cols">
        <div><h4 class="sda-h4">Antrean aktif</h4><div id="queue-list"></div></div>
        <div><h4 class="sda-h4">Batch kerja (hasil dequeue)</h4><div id="batch-list"></div></div>
      </div>
    </section>

    <!-- ------------------------------------------------ TAHAP 4 -->
    <section class="panel sda-step" id="step-graph">
      <div class="panel-head">
        <h3><span class="sda-badge">Tahap 4</span> Graph — rute kunjungan teknisi</h3>
        <span class="sub" id="graph-count"></span>
      </div>
      <div class="toolbar">
        <label class="sda-check"><input type="checkbox" name="liftA" ${state.liftA ? 'checked' : ''}> Lift Gedung A berfungsi</label>
        <label class="sda-check"><input type="checkbox" name="liftB" ${state.liftB ? 'checked' : ''}> Lift Gedung B berfungsi</label>
        <label class="sda-check"><input type="checkbox" name="returnToStart" ${state.returnToStart ? 'checked' : ''}> Kembali ke pos</label>
        <button class="btn btn-sm" data-op="run-all">${icon('refresh', 'i-sm')} Jalankan seluruh alur</button>
      </div>
      <div class="sda-note" id="graph-note"></div>
      <div id="graph-view"></div>
    </section>`;
}

// =====================================================================
// Pengikatan kontrol
// =====================================================================
function bind(page, alive) {
  const setField = (name, value) => { const el = $(`[name=${name}]`, page); if (el) el.value = value; };
  ['building', 'category', 'status', 'urgency', 'sortKey', 'algorithm', 'queueMode'].forEach((k) => setField(k, state[k]));

  $('[name=keyword]', page).addEventListener('input', debounce((e) => {
    state.keyword = e.target.value.trim();
    queue = null; batch = [];
    recompute(page);
  }, 300));

  $('[name=code]', page).addEventListener('input', debounce((e) => {
    state.code = e.target.value.trim();
    queue = null; batch = [];
    recompute(page);
  }, 300));

  ['building', 'category', 'status', 'urgency'].forEach((k) => {
    $(`[name=${k}]`, page).addEventListener('change', (e) => {
      state[k] = e.target.value;
      queue = null; batch = [];
      recompute(page);
    });
  });

  ['sortKey', 'algorithm'].forEach((k) => {
    $(`[name=${k}]`, page).addEventListener('change', (e) => {
      state[k] = e.target.value;
      queue = null; batch = [];
      recompute(page);
    });
  });

  $('[name=queueMode]', page).addEventListener('change', (e) => {
    state.queueMode = e.target.value;
    queue = null; batch = [];
    recompute(page);
  });

  $('[name=batchSize]', page).addEventListener('change', (e) => {
    state.batchSize = Math.min(15, Math.max(1, Number(e.target.value) || 5));
    e.target.value = state.batchSize;
  });

  ['liftA', 'liftB'].forEach((k) => {
    $(`[name=${k}]`, page).addEventListener('change', (e) => {
      state[k] = e.target.checked;
      graph = buildCampusGraph({ liftA: state.liftA, liftB: state.liftB });
      toast(e.target.checked ? 'Lift berfungsi — rute dihitung ulang' : 'Lift dimatikan — Dijkstra beralih ke tangga');
      drawGraph(page);
    });
  });

  $('[name=returnToStart]', page).addEventListener('change', (e) => {
    state.returnToStart = e.target.checked;
    drawGraph(page);
  });

  // ---- Operasi antrean -------------------------------------------
  page.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-op]');
    if (!btn || !alive()) return;
    const op = btn.dataset.op;

    if (op === 'enqueue') {
      queue = createTicketQueue(state.queueMode);
      for (const r of sorted) queue.enqueue(r);     // enqueue()
      batch = [];
      toast(`${queue.size} tiket masuk antrean (${state.queueMode === 'fifo' ? 'FIFO' : 'prioritas'})`);
      drawQueue(page); drawGraph(page);
      return;
    }

    if (op === 'peek') {
      if (!queue || queue.isEmpty) { toast('Antrean kosong — jalankan enqueue dulu.', { error: true }); return; }
      const front = queue.peek();                    // peek()
      toast(`peek() → ${front.code} · ${front.item_name}`);
      drawQueue(page);
      return;
    }

    if (op === 'dequeue' || op === 'dequeue-batch') {
      if (!queue) { queue = createTicketQueue(state.queueMode); for (const r of sorted) queue.enqueue(r); }
      if (queue.isEmpty) { toast('Antrean sudah habis.', { error: true }); return; }
      const n = op === 'dequeue' ? 1 : Math.min(state.batchSize, queue.size);
      for (let i = 0; i < n; i += 1) batch.push(queue.dequeue());   // dequeue()
      toast(`dequeue() × ${n} → batch kerja berisi ${batch.length} tiket`);
      drawQueue(page); drawGraph(page);
      return;
    }

    if (op === 'reset') {
      queue = null; batch = [];
      drawQueue(page); drawGraph(page);
      return;
    }

    if (op === 'run-all') {
      // Jalur satu klik: memakai runPipeline() yang sama persis dengan
      // yang diuji di test/search-sort.test.mjs.
      const hasil = runPipeline(indexes, {
        criteria: criteria(),
        sortKey: state.sortKey,
        algorithm: state.algorithm,
        queueMode: state.queueMode,
        batchSize: state.batchSize,
        graph,
        returnToStart: state.returnToStart,
      });
      lastSearch = hasil.search;
      sorted = hasil.sorted;
      queue = hasil.queue;
      batch = hasil.batch;
      drawSearch(page); drawSort(page); drawQueue(page); drawGraph(page);
      toast(`Alur selesai: ${hasil.search.items.length} tiket → batch ${hasil.batch.length} → rute ${minutes(hasil.route.totalMinutes)}`);
    }
  });
}

const criteria = () => ({
  code: state.code,
  keyword: state.keyword,
  building: state.building,
  category: state.category,
  status: state.status,
  urgency: state.urgency,
});

// =====================================================================
// Perhitungan & penggambaran
// =====================================================================
function recompute(page) {
  lastSearch = searchReports(indexes, criteria());          // Tahap 1
  sorted = sortBy(lastSearch.items, state.sortKey, state.algorithm);   // Tahap 2
  drawSearch(page); drawSort(page); drawQueue(page); drawGraph(page);
}

function drawSearch(page) {
  const total = data.reports.length;
  const found = lastSearch.items.length;
  $('#search-method', page).textContent = lastSearch.method;
  mount($('#search-note', page), html`
    <p><b>${found}</b> dari ${total} tiket lolos saringan. <span class="muted">${lastSearch.note}</span></p>
    <p class="muted">Kode tiket dicari dengan <b>binary search O(log n)</b> atas daftar yang sudah diurutkan kode;
      kata kunci dengan <b>sequential search O(n·m)</b>; penyaring gedung/kategori/status/urgensi memakai
      <b>indeks hash</b> sehingga pengambilannya O(1) per bucket.</p>`);
}

function drawSort(page) {
  const n = lastSearch.items.length;
  $('#sort-count', page).textContent = `${n} tiket diurutkan`;

  const cmpMerge = countComparisons(lastSearch.items, state.sortKey, 'merge');
  const cmpQuick = countComparisons(lastSearch.items, state.sortKey, 'quick');
  const cmpInsertion = countComparisons(lastSearch.items, state.sortKey, 'insertion');
  mount($('#sort-note', page), html`
    <p>Jumlah perbandingan nyata pada ${n} tiket —
      <b>merge sort ${cmpMerge}</b> · quick sort ${cmpQuick} · insertion sort ${cmpInsertion}.
      <span class="muted">Acuan teori: n log₂n ≈ ${n ? Math.ceil(n * Math.log2(Math.max(2, n))) : 0}, n² = ${n * n}.</span></p>
    <p class="muted">Merge sort dipakai sebagai default karena <b>stabil</b> (tiket berurgensi sama tetap pada urutan sebelumnya)
      dan O(n log n)-nya terjamin, termasuk saat data sudah hampir terurut.</p>`);

  const box = $('#sort-table', page);
  if (!n) { mount(box, emptyState('Tidak ada tiket', 'Longgarkan kata kunci atau penyaring di Tahap 1.')); return; }

  const top = sorted.slice(0, 15);
  mount(box, html`
    <div class="table-wrap"><table class="table">
      <thead><tr><th class="num">#</th><th>Kode</th><th>Barang &amp; lokasi</th><th>Urgensi</th><th>Status</th>
        <th class="num">Segera</th><th class="num">Skor</th><th>Simpul</th></tr></thead>
      <tbody>${top.map((r, i) => html`<tr>
        <td class="num muted">${i + 1}</td>
        <td class="mono nowrap"><a href="#/laporan/${r.code}">${r.code}</a></td>
        <td class="item"><b>${r.item_name}</b><small>${locationText(r.location || r)}</small></td>
        <td>${urgencyTag(r.urgency)}</td>
        <td>${statusBadge(r.status)}</td>
        <td class="num">${r.votes?.segera ?? 0}</td>
        <td class="num mono">${priorityScore(r)}</td>
        <td class="mono nowrap">${reportToNode(r) || '—'}</td>
      </tr>`)}</tbody></table></div>
    ${n > top.length ? html`<p class="muted" style="padding:8px 4px">Menampilkan ${top.length} teratas dari ${n} tiket.</p>` : ''}`);
}

function drawQueue(page) {
  const active = queue ? queue.toArray() : [];
  const front = queue && !queue.isEmpty ? queue.peek() : null;
  $('#queue-count', page).textContent = queue
    ? `${active.length} dalam antrean · ${batch.length} di batch kerja`
    : 'antrean belum diisi';

  mount($('#queue-note', page), html`
    <p>Mode: <b>${state.queueMode === 'fifo' ? 'FIFO (circular buffer)' : 'Prioritas (binary heap)'}</b> —
      ${state.queueMode === 'fifo'
    ? html`enqueue dan dequeue <b>O(1)</b>; tiket keluar sesuai urutan masuk, paling adil untuk tiket lama.`
    : html`enqueue dan dequeue <b>O(log n)</b>; tiket keluar menurut skor
        <span class="mono">100·urgensi + 10·vote_segera + 5·status + umur_hari</span>.`}</p>
    ${front ? html`<p>peek() menunjuk <b class="mono">${front.code}</b> — ${front.item_name}, ${locationText(front.location || front)}.</p>` : ''}`);

  const listBox = $('#queue-list', page);
  if (!active.length) {
    mount(listBox, emptyState('Antrean kosong', 'Tekan “enqueue semua” untuk memasukkan hasil Tahap 2 ke antrean.'));
  } else {
    mount(listBox, html`<ol class="sda-queue">${active.slice(0, 12).map((r, i) => html`
      <li class="${i === 0 ? 'is-front' : ''}">
        <span class="mono">${r.code}</span>
        <span class="sda-q-item">${r.item_name}<small>${locationText(r.location || r)}</small></span>
        <span class="sda-q-tail">${urgencyTag(r.urgency)}<b class="mono">${priorityScore(r)}</b></span>
      </li>`)}</ol>
      ${active.length > 12 ? html`<p class="muted" style="padding:6px 4px">…dan ${active.length - 12} tiket lagi.</p>` : ''}`);
  }

  const batchBox = $('#batch-list', page);
  if (!batch.length) {
    mount(batchBox, emptyState('Batch kerja kosong', 'Tekan “dequeue()” untuk mengambil tiket dari depan antrean.'));
  } else {
    mount(batchBox, html`<ol class="sda-queue is-batch">${batch.map((r) => html`
      <li>
        <span class="mono">${r.code}</span>
        <span class="sda-q-item">${r.item_name}<small>${locationText(r.location || r)}</small></span>
        <span class="sda-q-tail"><span class="badge">${reportToNode(r) || '—'}</span></span>
      </li>`)}</ol>`);
  }
}

function drawGraph(page) {
  const box = $('#graph-view', page);
  const byNode = groupReportsByNode(batch);
  const targets = [...byNode.keys()];
  $('#graph-count', page).textContent = `${graph.vertexCount} simpul · ${graph.edgeCount} sisi · ${targets.length} titik tujuan`;

  if (!targets.length) {
    mount($('#graph-note', page), html`<p class="muted">Rute disusun dari isi <b>batch kerja</b> di Tahap 3. Lakukan dequeue dulu.</p>`);
    mount(box, html`${graphSvg(graph, [], new Map())}
      ${emptyState('Belum ada rute', 'Batch kerja masih kosong, jadi tidak ada titik yang perlu dikunjungi.')}`);
    return;
  }

  const route = graph.planRoute(DEPOT, targets, { returnToStart: state.returnToStart });

  // Pembanding: urutan apa adanya tanpa optimasi.
  const naive = [DEPOT, ...targets, ...(state.returnToStart ? [DEPOT] : [])];
  let naiveMinutes = 0;
  for (let i = 0; i < naive.length - 1; i += 1) {
    const leg = graph.shortestPath(naive[i], naive[i + 1]);
    naiveMinutes += Number.isFinite(leg.cost) ? leg.cost : 0;
  }
  const saved = naiveMinutes - route.totalMinutes;

  const stopNo = new Map();
  route.order.forEach((n, i) => { if (!stopNo.has(n)) stopNo.set(n, i); });

  mount($('#graph-note', page), html`
    <p>Rute usulan: <b>${minutes(route.totalMinutes)}</b> untuk ${targets.length} titik singgah
      (${batch.length} tiket). Urutan apa adanya butuh ${minutes(naiveMinutes)}
      ${saved > 0.05 ? html`→ <b>hemat ${minutes(saved)}</b>` : '→ sudah sama baiknya'}.</p>
    <p class="muted">Matriks waktu tempuh dihitung dengan <b>Dijkstra</b> (frontier-nya memakai binary heap dari materi Queue),
      lalu urutan kunjungan disusun <b>nearest-neighbour + perbaikan 2-opt</b>.
      Status lift: Gedung A ${graph.liftStatus.A ? 'berfungsi' : 'RUSAK'} · Gedung B ${graph.liftStatus.B ? 'berfungsi' : 'RUSAK'}.</p>
    ${route.unreachable.length ? html`<p class="flag">Tidak terjangkau: ${route.unreachable.join(', ')}</p>` : ''}`);

  mount(box, html`
    ${graphSvg(graph, route.order, stopNo)}
    <div class="table-wrap"><table class="table">
      <thead><tr><th class="num">Ruas</th><th>Dari</th><th>Ke</th><th>Lewat</th><th class="num">Waktu</th><th class="num">Tiket di titik tujuan</th></tr></thead>
      <tbody>${route.legs.map((leg, i) => html`<tr>
        <td class="num muted">${i + 1}</td>
        <td>${leg.fromLabel}</td>
        <td><b>${leg.toLabel}</b></td>
        <td class="muted">${leg.via.length > 2 ? leg.via.join(' → ') : 'langsung'}</td>
        <td class="num mono">${minutes(leg.minutes)}</td>
        <td class="num">${(byNode.get(leg.to) || []).map((r) => r.code).join(', ') || '—'}</td>
      </tr>`)}</tbody></table></div>
    <h4 class="sda-h4" style="margin-top:18px">Tiket per titik singgah</h4>
    <div class="table-wrap"><table class="table">
      <thead><tr><th class="num">Singgah</th><th>Lokasi</th><th>Tiket</th><th class="num">Perkiraan tiba</th></tr></thead>
      <tbody>${[...byNode.entries()]
    .sort((a, b) => (stopNo.get(a[0]) ?? 99) - (stopNo.get(b[0]) ?? 99))
    .map(([node, list]) => {
      let eta = 0;
      for (const leg of route.legs) { eta += leg.minutes; if (leg.to === node) break; }
      return html`<tr>
            <td class="num mono">${stopNo.get(node) ?? '—'}</td>
            <td><b>${graph.meta(node)?.label || node}</b> <span class="mono muted">${node}</span></td>
            <td class="item">${list.map((r) => html`<div><a class="mono" href="#/laporan/${r.code}">${r.code}</a> ${r.item_name}
              <small>${urgencyTag(r.urgency)} · ${fmtDate(r.damaged_on, { year: false })}</small></div>`)}</td>
            <td class="num mono">menit ke-${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 }).format(eta)}</td>
          </tr>`;
    })}</tbody></table></div>`);
}

// ---------------------------------------------------------------------
// Visualisasi graf (SVG sederhana, tanpa pustaka luar)
// ---------------------------------------------------------------------
function graphSvg(g, order, stopNo) {
  const W = 760; const H = 360;
  const pos = new Map();
  const colX = { A: 300, B: 560 };
  const baseY = 310; const stepY = 36;

  pos.set(DEPOT, { x: 70, y: 230 });
  pos.set('TAMAN', { x: 160, y: 310 });
  for (const b of BUILDINGS) {
    for (let level = 1; level <= b.floors; level += 1) {
      pos.set(`${b.code}${level}`, { x: colX[b.code], y: baseY - (level - 1) * stepY });
    }
  }

  // Sisi: gambar dari daftar sisi unik graf.
  const drawn = new Set();
  const edges = [];
  for (const from of g.vertices()) {
    for (const [to, w] of g.neighbors(from)) {
      const key = [from, to].sort().join('|');
      if (drawn.has(key)) continue;
      drawn.add(key);
      const a = pos.get(from); const b = pos.get(to);
      if (a && b) edges.push({ a, b, w, key });
    }
  }

  // Ruas yang dilalui rute, supaya bisa ditebalkan.
  const onRoute = new Set();
  for (let i = 0; i < order.length - 1; i += 1) {
    const path = g.shortestPath(order[i], order[i + 1]).path;
    for (let k = 0; k < path.length - 1; k += 1) onRoute.add([path[k], path[k + 1]].sort().join('|'));
  }

  const parts = [];
  parts.push(`<svg class="sda-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Peta graf lokasi kampus dan rute kunjungan teknisi">`);
  parts.push('<rect width="100%" height="100%" fill="none"/>');
  for (const b of BUILDINGS) {
    const x = colX[b.code];
    parts.push(`<text x="${x}" y="${baseY - (b.floors - 1) * stepY - 24}" text-anchor="middle" class="sda-svg-title">${b.name}</text>`);
  }
  for (const e of edges) {
    const hot = onRoute.has(e.key);
    parts.push(`<line x1="${e.a.x}" y1="${e.a.y}" x2="${e.b.x}" y2="${e.b.y}" class="sda-edge${hot ? ' is-route' : ''}"/>`);
    const mx = (e.a.x + e.b.x) / 2; const my = (e.a.y + e.b.y) / 2;
    parts.push(`<text x="${mx + 6}" y="${my - 4}" class="sda-edge-w${hot ? ' is-route' : ''}">${Math.round(e.w * 10) / 10}</text>`);
  }
  for (const [id, p] of pos) {
    const stop = stopNo.get(id);
    const isStop = stop !== undefined;
    const isDepot = id === DEPOT;
    parts.push(`<circle cx="${p.x}" cy="${p.y}" r="${isDepot ? 15 : 12}" class="sda-node${isStop ? ' is-stop' : ''}${isDepot ? ' is-depot' : ''}"/>`);
    parts.push(`<text x="${p.x}" y="${p.y + 4}" text-anchor="middle" class="sda-node-t">${isStop && !isDepot ? stop : (isDepot ? 'POS' : id)}</text>`);
    if (isStop && !isDepot) parts.push(`<text x="${p.x + 18}" y="${p.y + 4}" class="sda-node-s">${id}</text>`);
  }
  parts.push('</svg>');

  // raw() dipakai karena isinya SVG yang kita rakit sendiri, bukan masukan pengguna.
  return html`<div class="sda-graph-wrap">${raw(parts.join(''))}</div>`;
}
