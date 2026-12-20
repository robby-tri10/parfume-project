const crypto = require('crypto');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, pool, request, siapkanBasisData, api, tokenDari } = require('./helpers');
const env = require('../src/config/env');

function binerParser(res, cb) {
  const potongan = [];
  res.on('data', (chunk) => potongan.push(chunk));
  res.on('end', () => cb(null, Buffer.concat(potongan)));
}

let owner, kasir, anon;
let idAmber50, idVelvet30;

function todayYmd() {
  const dt = new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function signatureMidtrans({ order_id, status_code, gross_amount }) {
  return crypto
    .createHash('sha512')
    .update(`${order_id}${status_code}${gross_amount}${env.midtransServerKey}`)
    .digest('hex');
}

before(async () => {
  await siapkanBasisData();
  anon = api('');
  owner = api(await tokenDari('pemilik', 'Pemilik123'));
  kasir = api(await tokenDari('kasir01', 'Kasir123'));

  // Seed Amber Noir 50 ml (85k jual / 42k modal) & Velvet Bloom 30 ml (55k jual / 27k modal)
  const a1 = await owner.post('/api/aroma', {
    nama_aroma: 'Amber Noir',
    deskripsi_aroma: 'Woody amber mewah',
    varian: [{ ukuran_ml: 50, harga_jual: 85000, harga_modal: 42000, batas_stok_minimal: 5 }],
  });
  idAmber50 = a1.body.varian[0].id_produk;
  await owner.post('/api/stok/ubah', { id_produk: idAmber50, arah: 'tambah', jumlah: 30, alasan: 'Stok awal uji' });

  const a2 = await owner.post('/api/aroma', {
    nama_aroma: 'Velvet Bloom',
    deskripsi_aroma: 'Floral hangat',
    varian: [{ ukuran_ml: 30, harga_jual: 55000, harga_modal: 27000, batas_stok_minimal: 5 }],
  });
  idVelvet30 = a2.body.varian[0].id_produk;
  await owner.post('/api/stok/ubah', { id_produk: idVelvet30, arah: 'tambah', jumlah: 20, alasan: 'Stok awal uji' });
});

after(() => pool.end());

test('UC-11 Rumus Pembukuan SRS/SDD (P=672.000, M=336.000, E=124.000, Total=460.000, Untung=212.000) + Ekspor PDF/Excel', async () => {
  const tgl = todayYmd();

  // Sesuai SRS/SDD: 8 botol @ Rp84.000 (modal Rp42.000): P=672.000, M=336.000 (memakai varian 100 ml agar terpisah dari KF-05 50 ml)
  const aSrs = await owner.post('/api/aroma', {
    nama_aroma: 'Saffron Oud SRS',
    varian: [{ ukuran_ml: 100, harga_jual: 84000, harga_modal: 42000, batas_stok_minimal: 2 }],
  });
  assert.equal(aSrs.status, 201);
  const idSrs = aSrs.body.varian[0].id_produk;
  await owner.post('/api/stok/ubah', { id_produk: idSrs, arah: 'tambah', jumlah: 15, alasan: 'Stok SRS' });

  const order = await kasir.post('/api/pesanan', {
    nama_pembeli: 'Pelanggan SRS',
    kontak: '081234567890',
    jenis_pembeli: 0,
    tipe: 1,
    metode_bayar: 'tunai',
    penyerahan: { cara_serah: 'kurir', alamat: 'Jl. Melati No. 1', ongkos_kirim: 15000 },
    item: [{ id_produk: idSrs, jumlah: 8 }],
  });
  assert.equal(order.status, 201);
  // Total = 672.000 + 15.000 ongkir = 687.000, namun Penjualan P = 672.000 (ongkir tidak dihitung penjualan per D-22)
  assert.equal(Number(order.body.total), 687000);

  // Catat penerimaan tunai agar masuk rincian_metode.tunai
  const bayarTunai = await kasir.post(`/api/pesanan/${order.body.no_pesanan}/pembayaran`, {
    metode: 'tunai',
    jumlah: 687000,
    uang_diterima: 700000,
  });
  assert.equal(bayarTunai.status, 201);

  const pengeluaran = await kasir.post('/api/pengeluaran', {
    tanggal: tgl,
    keperluan: 'Beli Kemasan Botol',
    jumlah: 124000,
    status_bayar: 1,
  });
  assert.equal(pengeluaran.status, 201);

  const rekap = await kasir.get(`/api/rekap?tanggal=${tgl}`);
  assert.equal(rekap.status, 200);
  assert.equal(rekap.body.penjualan, 672000);
  assert.equal(rekap.body.modal, 336000);
  assert.equal(rekap.body.laba_kotor, 336000);
  assert.equal(rekap.body.pengeluaran_lain, 124000);
  assert.equal(rekap.body.total_pengeluaran, 460000);
  assert.equal(rekap.body.untung, 212000);
  assert.equal(rekap.body.jumlah_botol, 8);
  assert.equal(rekap.body.rincian_metode.tunai, 687000);

  // Tanggal masa depan ditolak (400)
  const besok = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const fut = await kasir.get(`/api/rekap?tanggal=${besok}`);
  assert.equal(fut.status, 400);

  // Rekap periode Pemilik (harian, mingguan, bulanan, tahunan)
  for (const jenis of ['harian', 'mingguan', 'bulanan', 'tahunan']) {
    const p = await owner.get(`/api/rekap/periode?jenis=${jenis}&tanggal=${tgl}`);
    assert.equal(p.status, 200);
    assert.equal(p.body.jenis, jenis);
    assert.ok(Array.isArray(p.body.grafik) && p.body.grafik.length >= 4);
  }
  const kasirPeriode = await kasir.get(`/api/rekap/periode?jenis=bulanan&tanggal=${tgl}`);
  assert.equal(kasirPeriode.status, 403);

  // Ekspor PDF (%PDF-1.4) & Excel OOXML (PK ZIP)
  const tokPemilik = await tokenDari('pemilik', 'Pemilik123');
  const resPdf = await request(app)
    .get(`/api/rekap/ekspor?jenis=harian&tanggal=${tgl}&format=pdf`)
    .set('Authorization', `Bearer ${tokPemilik}`)
    .buffer(true)
    .parse(binerParser);
  assert.equal(resPdf.status, 200);
  assert.ok(Buffer.isBuffer(resPdf.body) && resPdf.body.subarray(0, 8).toString('latin1').startsWith('%PDF-1.4'));

  const resXlsx = await request(app)
    .get(`/api/rekap/ekspor?jenis=harian&tanggal=${tgl}&format=excel`)
    .set('Authorization', `Bearer ${tokPemilik}`)
    .buffer(true)
    .parse(binerParser);
  assert.equal(resXlsx.status, 200);
  assert.ok(Buffer.isBuffer(resXlsx.body) && resXlsx.body.subarray(0, 2).toString('latin1') === 'PK');
});

test('UC-02 Kelola Akun Kasir: Tambah, Ubah, Nonaktifkan, Reset Sandi & Tolak Kasir (403)', async () => {
  const forbid = await kasir.get('/api/pengguna');
  assert.equal(forbid.status, 403);

  const tambah = await owner.post('/api/pengguna', {
    nama: 'Sinta Dewi',
    nama_pengguna: 'kasirsinta',
    kata_sandi: 'Rahasia123',
    konfirmasi_kata_sandi: 'Rahasia123',
    no_whatsapp: '081399887766',
    email: 'sinta@ranpartner.id',
    status_aktif: 1,
  });
  assert.equal(tambah.status, 201);
  assert.equal(tambah.body.peran, 'kasir');
  assert.ok(tambah.body.kode_pengguna.startsWith('USR-'));
  const idSinta = tambah.body.id_pengguna;

  // Duplikat username -> 409
  const dup = await owner.post('/api/pengguna', {
    nama: 'Sinta Lain',
    nama_pengguna: 'kasirsinta',
    kata_sandi: 'Rahasia123',
  });
  assert.equal(dup.status, 409);

  // Daftar & cari
  const list = await owner.get('/api/pengguna?cari=kasirsinta');
  assert.equal(list.status, 200);
  assert.equal(list.body.pengguna.length, 1);

  // Ubah data & nonaktifkan
  const edit = await owner.put(`/api/pengguna/${idSinta}`, {
    nama: 'Sinta Kusuma',
    nama_pengguna: 'kasirsinta',
    status_aktif: 0,
  });
  assert.equal(edit.status, 200);
  assert.equal(edit.body.status_aktif, 0);

  // Akun nonaktif gagal masuk
  const loginNonaktif = await anon.post('/api/auth/login', {
    nama_pengguna: 'kasirsinta',
    kata_sandi: 'Rahasia123',
    portal: 'kasir',
  });
  assert.equal(loginNonaktif.status, 403);

  // Aktifkan kembali & atur ulang kata sandi
  await owner.put(`/api/pengguna/${idSinta}`, {
    nama: 'Sinta Kusuma',
    nama_pengguna: 'kasirsinta',
    status_aktif: 1,
  });
  const reset = await owner.patch(`/api/pengguna/${idSinta}/sandi`, {
    kata_sandi_baru: 'SandiBaru99',
    konfirmasi_kata_sandi: 'SandiBaru99',
  });
  assert.equal(reset.status, 200);

  const tokBaru = await tokenDari('kasirsinta', 'SandiBaru99');
  assert.ok(tokBaru);
});

test('UC-06 Ubah & Batalkan Pesanan: Selisih Stok Ready, Hak Peran Setelah Dikirim, & Pengembalian Stok', async () => {
  const stokAwalRes = await owner.get('/api/stok');
  const stokAwalAmber = stokAwalRes.body.stok.find((x) => x.id_produk === idAmber50).stok;

  const buat = await kasir.post('/api/pesanan', {
    nama_pembeli: 'Rama Putra',
    kontak: '081211223344',
    jenis_pembeli: 0,
    tipe: 1,
    metode_bayar: 'tempo',
    catatan_tempo: 'Bayar akhir minggu',
    penyerahan: { cara_serah: 'ambil_di_toko' },
    item: [{ id_produk: idAmber50, jumlah: 2 }],
  });
  assert.equal(buat.status, 201);
  const no = buat.body.no_pesanan;

  // Tanpa alasan -> 400
  const tanpaAlasan = await kasir.put(`/api/pesanan/${no}`, {
    nama_pembeli: 'Rama P.',
    kontak: '081211223344',
    jenis_pembeli: 0,
    item: [{ id_produk: idAmber50, jumlah: 4 }],
  });
  assert.equal(tanpaAlasan.status, 400);

  // Ubah qty 2 -> 4 (stok turun 2 lagi, total jadi 340.000)
  const ubah = await kasir.put(`/api/pesanan/${no}`, {
    nama_pembeli: 'Rama Pradana',
    kontak: '081211223344',
    jenis_pembeli: 0,
    penyerahan: { cara_serah: 'ambil_di_toko' },
    item: [{ id_produk: idAmber50, jumlah: 4 }],
    alasan: 'Pembeli tambah 2 botol',
  });
  assert.equal(ubah.status, 200);
  assert.equal(Number(ubah.body.total), 340000);

  const stokTengah = (await owner.get('/api/stok')).body.stok.find((x) => x.id_produk === idAmber50).stok;
  assert.equal(stokTengah, stokAwalAmber - 4);

  // Ubah progres ke selesai -> Kasir diblokir (403) ubah/batalkan, Pemilik bisa batalkan & kembalikan stok 4 botol!
  await kasir.patch(`/api/pesanan/${no}/status`, { status_pesanan: 'selesai' });

  const kasirBlocked = await kasir.post(`/api/pesanan/${no}/batal`, { alasan_batal: 'Coba batal oleh kasir' });
  assert.equal(kasirBlocked.status, 403);

  const batal = await owner.post(`/api/pesanan/${no}/batal`, { alasan_batal: 'Salah input pesanan tempo' });
  assert.equal(batal.status, 200);
  assert.equal(batal.body.status_pesanan, 'dibatalkan');

  const stokAkhir = (await owner.get('/api/stok')).body.stok.find((x) => x.id_produk === idAmber50).stok;
  assert.equal(stokAkhir, stokAwalAmber);
});

test('UC-08 Midtrans QRIS Otomatis & Webhook Idempoten + UC-09 Bukti Transaksi Publik & PDF + UC-12 Riwayat & KF-27 Audit', async () => {
  const buat = await kasir.post('/api/pesanan', {
    nama_pembeli: 'Budi QRIS',
    kontak: '081299001122',
    jenis_pembeli: 1,
    tipe: 1,
    metode_bayar: 'qris',
    penyerahan: { cara_serah: 'ambil_di_toko' },
    item: [{ id_produk: idVelvet30, jumlah: 2 }],
  });
  assert.equal(buat.status, 201);
  const no = buat.body.no_pesanan;
  const totalTagihan = Number(buat.body.total); // 110.000
  const tokenBukti = buat.body.token_bukti;
  assert.ok(tokenBukti && tokenBukti.length >= 16);

  // Buat permintaan Midtrans QRIS
  const charge = await kasir.post(`/api/pesanan/${no}/pembayaran/midtrans`, {});
  assert.equal(charge.status, 201);
  assert.ok(charge.body.qr_string);

  // Webhook signature salah -> 401 + dicatat 'tidak_valid'
  const notifBad = await anon.post('/api/midtrans/notifikasi', {
    order_id: no,
    status_code: '200',
    gross_amount: String(totalTagihan),
    transaction_status: 'settlement',
    transaction_id: 'TX-BAD-1',
    signature_key: 'salah',
  });
  assert.equal(notifBad.status, 401);

  // Webhook valid -> 200 diproses, pesanan LUNAS
  const sig = signatureMidtrans({ order_id: no, status_code: '200', gross_amount: String(totalTagihan) });
  const notifOk = await anon.post('/api/midtrans/notifikasi', {
    order_id: no,
    status_code: '200',
    gross_amount: String(totalTagihan),
    transaction_status: 'settlement',
    transaction_id: 'TX-VALID-001',
    signature_key: sig,
  });
  assert.equal(notifOk.status, 200);
  assert.equal(notifOk.body.hasil, 'diproses');

  // Webhook ganda transaction_id sama -> 200 'ganda'
  const notifDup = await anon.post('/api/midtrans/notifikasi', {
    order_id: no,
    status_code: '200',
    gross_amount: String(totalTagihan),
    transaction_status: 'settlement',
    transaction_id: 'TX-VALID-001',
    signature_key: sig,
  });
  assert.equal(notifDup.status, 200);
  assert.equal(notifDup.body.hasil, 'ganda');

  // Log notifikasi dapat dilihat Pemilik
  const logs = await owner.get('/api/midtrans/log');
  assert.equal(logs.status, 200);
  assert.ok(logs.body.log.some((l) => l.hasil === 'tidak_valid'));
  assert.ok(logs.body.log.some((l) => l.hasil === 'diproses'));
  assert.ok(logs.body.log.some((l) => l.hasil === 'ganda'));

  // UC-09 Bukti Transaksi (terautentikasi WA url & publik tanpa harga_modal/keuntungan + PDF)
  const buktiAuth = await kasir.get(`/api/pesanan/${no}/bukti`);
  assert.equal(buktiAuth.status, 200);
  assert.equal(buktiAuth.body.status_bayar, 1);
  assert.ok(buktiAuth.body.wa_url.includes('https://wa.me/6281299001122'));
  assert.equal(buktiAuth.body.keuntungan, undefined);

  const buktiPub = await anon.get(`/api/bukti/${tokenBukti}`);
  assert.equal(buktiPub.status, 200);
  assert.equal(buktiPub.body.no_pesanan, no);
  assert.equal(buktiPub.body.keuntungan, undefined);
  assert.equal(buktiPub.body.item[0].harga_modal, undefined);

  const resBuktiPdf = await request(app)
    .get(`/api/bukti/${tokenBukti}/pdf`)
    .buffer(true)
    .parse(binerParser);
  assert.equal(resBuktiPdf.status, 200);
  assert.ok(Buffer.isBuffer(resBuktiPdf.body) && resBuktiPdf.body.subarray(0, 8).toString('latin1').startsWith('%PDF-1.4'));

  // UC-12 Riwayat + KF-27 Audit Log + Beranda Pemilik tren_7_hari
  const riwayat = await kasir.get('/api/pesanan?cari=Budi');
  assert.equal(riwayat.status, 200);
  assert.ok(riwayat.body.ringkasan.total_transaksi >= 1);
  assert.equal(riwayat.body.pesanan[0].nama_pembeli, 'Budi QRIS');

  const audit = await owner.get('/api/audit');
  assert.equal(audit.status, 200);
  assert.ok(audit.body.riwayat.some((r) => r.entitas === 'pesanan'));
  assert.ok(audit.body.riwayat.some((r) => r.entitas === 'pengguna'));

  const berandaOwner = await owner.get('/api/beranda');
  assert.equal(berandaOwner.status, 200);
  assert.ok(berandaOwner.body.kinerja_usaha);
  assert.equal(berandaOwner.body.tren_7_hari.length, 7);
});
