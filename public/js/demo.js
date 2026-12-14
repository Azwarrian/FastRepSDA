// =====================================================================
// Bootstrap harness demo FastRepSDA
// =====================================================================
// Merender views/admin-sda.js di luar aplikasi FastRep, tanpa login dan
// tanpa router. Berkas ini TIDAK ikut disalin ke FastRepRev — di sana
// yang merender view tersebut adalah router di public/js/app.js.
//
// Konteks (`ctx`) dibuat seminimal mungkin, meniru bentuk yang diberikan
// router FastRepRev kepada setiap view: { user, isAdmin, go, meta }.
// =====================================================================

import * as adminSda from './views/admin-sda.js';

const root = document.getElementById('root');

const ctx = {
  user: { id: 0, full_name: 'Demo Admin Sarpras', username: 'demo', role: 'admin' },
  isAdmin: true,
  go(path) { location.hash = path; },
  // Halaman #/admin/sda memuat data referensinya sendiri lewat
  // sda/data-source.js, jadi ctx.meta() tidak dipakai. Disediakan agar
  // bentuk ctx tetap sama dengan yang diberikan router asli.
  async meta() { return { buildings: [], categories: [] }; },
  refreshBadges() {},
  logout() {},
};

// `alive()` dipakai view untuk membatalkan render yang sudah usang ketika
// pengguna berpindah halaman. Di harness ini tidak ada navigasi, jadi
// render selalu dianggap masih relevan.
const alive = () => true;

adminSda.render(root, ctx, {}, alive).catch((err) => {
  console.error(err);
  root.innerHTML = `<div class="panel"><div class="state error"><b>Gagal memuat demo</b><span>${
    String(err?.message || err).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  }</span></div></div>`;
});
