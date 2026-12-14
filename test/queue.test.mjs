// Uji materi Queue: FIFO circular buffer, min-heap, dan antrean prioritas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { BinaryHeap, PriorityQueue, Queue, createTicketQueue, priorityScore } from '../public/js/sda/queue.js';

const ticket = (code, urgency, segera, created, status = 'menunggu') => ({
  code, urgency, status, created_at: created, votes: { segera, cukup: 0, baru: 0, total: segera },
});

test('Queue menjaga urutan FIFO', () => {
  const q = new Queue(4);
  assert.equal(q.isEmpty, true);
  assert.equal(q.peek(), undefined);
  assert.equal(q.dequeue(), undefined);

  ['FR-0001', 'FR-0002', 'FR-0003'].forEach((c) => q.enqueue(c));
  assert.equal(q.size, 3);
  assert.equal(q.peek(), 'FR-0001', 'peek() tidak boleh mengeluarkan elemen');
  assert.equal(q.size, 3);
  assert.equal(q.dequeue(), 'FR-0001');
  assert.equal(q.dequeue(), 'FR-0002');
  assert.deepEqual(q.toArray(), ['FR-0003']);
});

test('Queue tumbuh melewati kapasitas awal tanpa kehilangan urutan', () => {
  const q = new Queue(4);
  const n = 1000;
  for (let i = 0; i < n; i += 1) q.enqueue(i);
  assert.equal(q.size, n);
  for (let i = 0; i < n; i += 1) assert.equal(q.dequeue(), i, `elemen ke-${i} keluar tidak berurutan`);
  assert.equal(q.isEmpty, true);
});

test('Queue tetap benar saat enqueue dan dequeue berselang-seling (uji melingkar)', () => {
  const q = new Queue(4);
  const ref = [];
  let next = 0;
  for (let step = 0; step < 500; step += 1) {
    if (step % 3 === 2 && ref.length) {
      assert.equal(q.dequeue(), ref.shift());
    } else {
      q.enqueue(next); ref.push(next); next += 1;
    }
    assert.equal(q.size, ref.length);
  }
  assert.deepEqual(q.toArray(), ref);
});

test('BinaryHeap selalu mengeluarkan elemen terkecil', () => {
  const heap = new BinaryHeap((a, b) => a - b);
  const data = [42, 7, 19, 3, 88, 3, 56, 1, 23, 7];
  data.forEach((d) => heap.push(d));
  assert.equal(heap.size, data.length);
  assert.equal(heap.peek(), 1);

  const out = [];
  while (!heap.isEmpty) out.push(heap.pop());
  assert.deepEqual(out, data.slice().sort((a, b) => a - b));
});

test('BinaryHeap bertahan pada data acak', () => {
  const heap = new BinaryHeap((a, b) => a - b);
  const data = Array.from({ length: 2000 }, () => Math.floor(Math.random() * 1e6));
  data.forEach((d) => heap.push(d));
  const out = [];
  while (!heap.isEmpty) out.push(heap.pop());
  assert.deepEqual(out, data.slice().sort((a, b) => a - b));
});

test('priorityScore mendahulukan urgensi, lalu vote segera', () => {
  const today = new Date('2026-12-14T00:00:00Z');
  const tinggi = ticket('FR-0019', 'tinggi', 0, '2026-12-13T00:00:00Z');
  const sedang = ticket('FR-0021', 'sedang', 4, '2026-12-13T00:00:00Z');
  assert.ok(priorityScore(tinggi, today) > priorityScore(sedang, today),
    'urgensi tinggi harus mengalahkan urgensi sedang dengan 4 vote');

  const sedangBanyakVote = ticket('FR-0021', 'sedang', 12, '2026-12-13T00:00:00Z');
  assert.ok(priorityScore(sedangBanyakVote, today) > priorityScore(tinggi, today),
    '12 vote segera harus bisa mengangkat tiket sedang di atas tiket tinggi');
});

test('priorityScore memakai umur tiket sebagai pemecah seri', () => {
  const today = new Date('2026-12-14T00:00:00Z');
  const lama = ticket('FR-0018', 'sedang', 1, '2026-10-06T00:00:00Z');
  const baru = ticket('FR-0025', 'sedang', 1, '2026-12-09T00:00:00Z');
  assert.ok(priorityScore(lama, today) > priorityScore(baru, today),
    'tiket yang lebih lama menunggu harus naik agar tidak kelaparan');
});

test('PriorityQueue mengeluarkan tiket paling mendesak lebih dulu', () => {
  const pq = new PriorityQueue();
  const rendah = ticket('FR-0026', 'rendah', 0, '2026-12-09T00:00:00Z');
  const tinggi = ticket('FR-0019', 'tinggi', 4, '2026-10-21T00:00:00Z');
  const sedang = ticket('FR-0023', 'sedang', 2, '2026-12-01T00:00:00Z');

  pq.enqueue(rendah).enqueue(tinggi).enqueue(sedang);
  assert.equal(pq.size, 3);
  assert.equal(pq.peek().code, 'FR-0019', 'peek() harus menunjuk tiket paling mendesak');
  assert.equal(pq.size, 3, 'peek() tidak boleh mengurangi antrean');

  assert.equal(pq.dequeue().code, 'FR-0019');
  assert.equal(pq.dequeue().code, 'FR-0023');
  assert.equal(pq.dequeue().code, 'FR-0026');
  assert.equal(pq.dequeue(), undefined);
});

test('PriorityQueue stabil untuk skor yang sama', () => {
  const pq = new PriorityQueue(() => 100);          // semua skor identik
  ['A', 'B', 'C', 'D', 'E'].forEach((code) => pq.enqueue({ code }));
  assert.deepEqual(pq.toArray().map((r) => r.code), ['A', 'B', 'C', 'D', 'E'],
    'skor seri harus mempertahankan urutan masuk (FIFO)');
});

test('toArray() PriorityQueue tidak merusak isi antrean', () => {
  const pq = new PriorityQueue();
  pq.enqueue(ticket('FR-0001', 'rendah', 0, '2026-01-01T00:00:00Z'));
  pq.enqueue(ticket('FR-0002', 'tinggi', 0, '2026-01-01T00:00:00Z'));
  const snapshot = pq.toArray();
  assert.equal(snapshot.length, 2);
  assert.equal(pq.size, 2, 'toArray() hanya menyalin');
  assert.equal(snapshot[0].code, 'FR-0002');
});

test('createTicketQueue memberi antarmuka yang sama untuk kedua mode', () => {
  const data = [
    ticket('FR-0026', 'rendah', 0, '2026-12-09T00:00:00Z'),
    ticket('FR-0019', 'tinggi', 4, '2026-10-21T00:00:00Z'),
  ];
  for (const mode of ['fifo', 'prioritas']) {
    const q = createTicketQueue(mode);
    data.forEach((d) => q.enqueue(d));
    assert.equal(typeof q.enqueue, 'function');
    assert.equal(typeof q.dequeue, 'function');
    assert.equal(typeof q.peek, 'function');
    assert.equal(q.size, 2);
    assert.equal(q.toArray().length, 2);
  }

  const fifo = createTicketQueue('fifo');
  data.forEach((d) => fifo.enqueue(d));
  assert.equal(fifo.peek().code, 'FR-0026', 'FIFO mengeluarkan yang paling dulu masuk');

  const prio = createTicketQueue('prioritas');
  data.forEach((d) => prio.enqueue(d));
  assert.equal(prio.peek().code, 'FR-0019', 'prioritas mengeluarkan yang paling mendesak');
});
