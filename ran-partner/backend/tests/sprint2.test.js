const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { pool, siapkanBasisData, api, tokenDari } = require('./helpers');

let owner, kasir;
let idAmber50, idVelvet30, idOcean50, idAromaNonaktif;

before(async () => {
  await siapkanBasisData();
  owner = api(await tokenDari('pemilik', 'Pemilik123'));
  kasir = api(await tokenDari('kasir01', 'Kasir123'));

  // Seed produk sesuai contoh SDD Bagian 8: Amber Noir 50 ml (85k/42k) & Velvet Bloom 30 ml (55k/27k)
  const a1 = await owner.post('/api/aroma', {
    nama_aroma: 'Amber Noir',
    deskripsi_aroma: 'Woody, amber hangat',
    varian: [{ ukuran_ml: 50, harga_jual: 85000, harga_modal: 42000, batas_stok_minimal: 5 }],
  });
  idAmber50 = a1.body.varian[0].id_produk;
  await owner.post('/api/stok/ubah', { id_produk: idAmber50, arah: 'tambah', jumlah: 10, alasan: 'Stok awal' });

  const a2 = await owner.post('/api/aroma', {
    nama_aroma: 'Velvet Bloom',
    deskripsi_aroma: 'Floral lembut',
    varian: [{ ukuran_ml: 30, harga_jual: 55000, harga_modal: 27000, batas_stok_minimal: 5 }],
  });
  idVelvet30 = a2.body.varian[0].id_produk;
  await owner.post('/api/stok/ubah', { id_produk: idVelvet30, arah: 'tambah', jumlah: 10, alasan: 'Stok awal' });

  const a3 = await owner.post('/api/aroma', {
    nama_aroma: 'Ocean Mist',
    deskripsi_aroma: 'Fresh aquatic',
    varian: [{ ukuran_ml: 50, harga_jual: 85000, harga_modal: 42000, batas_stok_minimal: 5 }],
  });
  idOcean50 = a3.body.varian[0].id_produk; // stok 0 (habis)

  const a4 = await owner.post('/api/aroma', {
    nama_aroma: 'Nonaktif Aroma',
    status_aktif: 0,
    varian: [{ ukuran_ml: 30, harga_jual: 55000, harga_modal: 27000, batas_stok_minimal: 5 }],
  });
  idAromaNonaktif = a4.body.id_aroma;
});

after(() => pool.end());

test('UC-05 Katalog: Ready vs PO (+Rp5.000/botol) dan aroma nonaktif tidak tampil', async () => {
  const ready = await kasir.get('/api/katalog?tipe=ready');
  assert.equal(ready.status, 200);
  assert.equal(ready.body.biaya_po, 0);
  assert.ok(!ready.body.katalog.find((a) => a.id_aroma === idAromaNonaktif), 'aroma nonaktif tidak muncul di katalog');
  const amber = ready.body.katalog.find((a) => a.nama_aroma === 'Amber Noir');
  assert.equal(amber.varian[0].harga_satuan, 85000);

  const po = await kasir.get('/api/katalog?tipe=po');
  assert.equal(po.status, 200);
  assert.equal(po.body.biaya_po, 5000);
  const amberPo = po.body.katalog.find((a) => a.nama_aroma === 'Amber Noir');
  assert.equal(amberPo.varian[0].harga_satuan, 90000);
});

test('UC-05 Validasi: data pelanggan, kontak WA, alamat COD/Kurir, dan item wajib valid', async () => {
  const kosong = await kasir.post('/api/pesanan', {});
  assert.equal(kosong.status, 400);
  assert.equal(kosong.body.galat.nama_pembeli, 'Nama pembeli wajib diisi');

  const waSalah = await kasir.post('/api/pesanan', {
    nama_pembeli: 'Andi',
    kontak: '0215551234',
    jenis_pembeli: 0,
    tipe: 1,
    metode_bayar: 'tunai',
    penyerahan: { cara_serah: 'ambil_di_toko' },
    item: [{ id_produk: idAmber50, jumlah: 1 }],
  });
  assert.equal(waSalah.status, 400);
  assert.ok(waSalah.body.galat.kontak);

  const codTanpaLokasi = await kasir.post('/api/pesanan', {
    nama_pembeli: 'Andi',
    kontak: '081234567890',
    jenis_pembeli: 0,
    tipe: 1,
    metode_bayar: 'tunai',
    penyerahan: { cara_serah: 'cod', lokasi_cod: '' },
    item: [{ id_produk: idAmber50, jumlah: 1 }],
  });
  assert.equal(codTanpaLokasi.status, 400);
  assert.equal(codTanpaLokasi.body.galat.lokasi_cod, 'Alamat atau lokasi wajib diisi');
});

test('UC-05 & Rumus SDD Bagian 8: Simpan pesanan Ready (hitung total, keuntungan, kurangi stok & mutasi)', async () => {
  const res = await kasir.post('/api/pesanan', {
    nama_pembeli: 'Andi Pratama',
    kontak: '081234567890',
    jenis_pembeli: 0,
    tipe: 1, // Ready
    metode_bayar: 'tunai',
    penyerahan: {
      cara_serah: 'kurir',
      alamat: 'Jl. Merdeka No. 10 Bekasi',
      kurir: 'J&T',
      ongkos_kirim: 15000,
    },
    item: [
      { id_produk: idAmber50, jumlah: 1 },
      { id_produk: idVelvet30, jumlah: 1 },
      { id_produk: idVelvet30, jumlah: 1 }, // duplikat item harus digabung menjadi 2 botol
    ],
    catatan: 'Packing rapi',
  });

  assert.equal(res.status, 201);
  assert.match(res.body.no_pesanan, /^INV-\d{8}-\d{4}$/);
  assert.equal(res.body.token_bukti.length, 64);
  // 1x85.000 + 2x55.000 + ongkir 15.000 = 210.000; keuntungan = 43.000 + 56.000 = 99.000 (D-22)
  assert.equal(res.body.total, 210000);
  assert.equal(res.body.keuntungan, 99000);
  assert.equal(res.body.item.length, 2, 'item kembar digabung');
  assert.equal(res.body.status_bayar, 0);

  // Periksa stok berkurang dan mutasi tertulis
  const [[pAmber]] = await pool.query('SELECT stok FROM produk WHERE id_produk = ?', [idAmber50]);
  const [[pVelvet]] = await pool.query('SELECT stok FROM produk WHERE id_produk = ?', [idVelvet30]);
  assert.equal(pAmber.stok, 9);
  assert.equal(pVelvet.stok, 8);

  const [[mut]] = await pool.query('SELECT jenis, jumlah, stok_sesudah, alasan FROM mutasi_stok WHERE no_pesanan = ? AND id_produk = ?', [res.body.no_pesanan, idVelvet30]);
  assert.equal(mut.jenis, 'keluar');
  assert.equal(mut.jumlah, -2);
  assert.equal(mut.stok_sesudah, 8);
  assert.equal(mut.alasan, res.body.no_pesanan);
});

test('UC-05 & D-13: Pesanan PO menambah Rp5.000/botol dan TIDAK mengurangi stok', async () => {
  const res = await kasir.post('/api/pesanan', {
    nama_pembeli: 'Budi Reseller',
    kontak: '081299988877',
    jenis_pembeli: 1,
    tipe: 0, // PO
    metode_bayar: 'transfer',
    penyerahan: { cara_serah: 'ambil_di_toko', ongkos_kirim: 15000 }, // 6a: ambil di toko mengosongkan ongkir
    item: [
      { id_produk: idOcean50, jumlah: 1 }, // stok Ocean Mist = 0, PO tetap boleh!
      { id_produk: idVelvet30, jumlah: 2 },
    ],
  });

  assert.equal(res.status, 201);
  // Ocean 50ml: (85k+5k)=90k, Velvet 30ml: 2*(55k+5k)=120k => total=210k, untung=48k + 2*33k = 114k
  assert.equal(res.body.total, 210000);
  assert.equal(res.body.keuntungan, 114000);
  assert.equal(res.body.penyerahan.ongkos_kirim, 0, 'ambil_di_toko mengosongkan ongkos kirim');
  assert.equal(res.body.status_tampilan, 'menunggu_konfirmasi');

  const [[pOcean]] = await pool.query('SELECT stok FROM produk WHERE id_produk = ?', [idOcean50]);
  assert.equal(pOcean.stok, 0, 'stok PO tidak berubah');
});

test('UC-05 8a & KNF-09: Tolak pesanan Ready bila stok tidak cukup, dan tangani paralel tanpa stok negatif', async () => {
  const kurang = await kasir.post('/api/pesanan', {
    nama_pembeli: 'Candra',
    kontak: '081311112222',
    jenis_pembeli: 0,
    tipe: 1,
    metode_bayar: 'tunai',
    penyerahan: { cara_serah: 'ambil_di_toko' },
    item: [{ id_produk: idOcean50, jumlah: 1 }],
  });
  assert.equal(kurang.status, 400);
  assert.match(kurang.body.pesan, /sisa stok: 0/);

  // Uji paralel: Amber Noir tersisa 9 botol. Kirim 4 request paralel masing-masing 3 botol -> tepat 3 berhasil (9 botol), 1 ditolak
  const par = await Promise.all(Array.from({ length: 4 }, (_, i) => kasir.post('/api/pesanan', {
    nama_pembeli: `Uji Paralel ${i}`,
    kontak: '081200001111',
    jenis_pembeli: 0,
    tipe: 1,
    metode_bayar: 'tunai',
    penyerahan: { cara_serah: 'ambil_di_toko' },
    item: [{ id_produk: idAmber50, jumlah: 3 }],
  })));
  const sukses = par.filter((r) => r.status === 201);
  const gagal = par.filter((r) => r.status === 400);
  assert.equal(sukses.length, 3);
  assert.equal(gagal.length, 1);

  const [[pAmber]] = await pool.query('SELECT stok FROM produk WHERE id_produk = ?', [idAmber50]);
  assert.equal(pAmber.stok, 0, 'stok tepat 0 dan tidak negatif');
});

test('UC-07: Pembayaran tunai + kembalian, tolak bayar berlebih & ganda (KF-17)', async () => {
  const p = await kasir.post('/api/pesanan', {
    nama_pembeli: 'Deni Tunai',
    kontak: '081344445555',
    jenis_pembeli: 0,
    tipe: 0,
    metode_bayar: 'tunai',
    penyerahan: { cara_serah: 'ambil_di_toko' },
    item: [{ id_produk: idVelvet30, jumlah: 1 }], // total = 60.000
  });
  const no = p.body.no_pesanan;

  // Melebihi sisa tagihan ditolak
  const lebih = await kasir.post(`/api/pesanan/${no}/pembayaran`, { metode: 'tunai', jumlah: 70000, uang_diterima: 70000 });
  assert.equal(lebih.status, 400);

  // Bayar pas 60.000 dengan uang diterima 100.000 -> kembalian 40.000
  const ok = await kasir.post(`/api/pesanan/${no}/pembayaran`, { metode: 'tunai', jumlah: 60000, uang_diterima: 100000 });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.kembalian, 40000);
  assert.equal(ok.body.status_bayar, 1);
  assert.equal(ok.body.sisa_tagihan, 0);

  // Bayar lagi setelah lunas ditolak (409)
  const ganda = await kasir.post(`/api/pesanan/${no}/pembayaran`, { metode: 'tunai', jumlah: 1000 });
  assert.equal(ganda.status, 409);
});

test('UC-07: Pembayaran Tempo bertahap, Konfirmasi Transfer, dan QRIS + hitung mundur', async () => {
  // 1. Tempo bertahap
  const t = await kasir.post('/api/pesanan', {
    nama_pembeli: 'Eka Tempo',
    kontak: '081366667777',
    jenis_pembeli: 1,
    tipe: 0,
    metode_bayar: 'tempo',
    jatuh_tempo: '2026-12-10',
    catatan_tempo: 'DP dulu',
    penyerahan: { cara_serah: 'cod', lokasi_cod: 'Ruko RAN' },
    item: [{ id_produk: idAmber50, jumlah: 2 }], // total = 180.000
  });
  const noTempo = t.body.no_pesanan;
  assert.equal(t.body.status_tampilan, 'belum_lunas');

  const dp = await kasir.post(`/api/pesanan/${noTempo}/pembayaran`, { metode: 'transfer', jumlah: 80000 });
  assert.equal(dp.status, 201);
  assert.equal(dp.body.status_bayar, 0);
  assert.equal(dp.body.sisa_tagihan, 100000);

  // Paksa status lunas padahal sisa 100.000 ditolak
  const paksa = await owner.patch(`/api/pesanan/${noTempo}/tempo`, { status_bayar: 1, catatan_tempo: 'Belum lunas' });
  assert.equal(paksa.status, 400);

  const lunas = await kasir.post(`/api/pesanan/${noTempo}/pembayaran`, { metode: 'qris', jumlah: 100000 });
  assert.equal(lunas.status, 201);
  assert.equal(lunas.body.status_bayar, 1);

  // 2. Konfirmasi Transfer Bank dari /api/pembayaran
  const list = await kasir.get('/api/pembayaran?status=menunggu_konfirmasi');
  assert.equal(list.status, 200);
  assert.ok(list.body.pembayaran.length >= 1);
  const trRow = list.body.pembayaran[0];
  const konf = await kasir.patch(`/api/pembayaran/${trRow.id_pembayaran_menunggu}/konfirmasi`, {});
  assert.equal(konf.status, 200);
  assert.equal(konf.body.status_bayar, 1);

  // 3. QRIS membuat kedaluwarsa_pada dan bisa dibuat ulang bila habis
  const q = await kasir.post('/api/pesanan', {
    nama_pembeli: 'Fajar QRIS',
    kontak: '081388889999',
    jenis_pembeli: 0,
    tipe: 0,
    metode_bayar: 'qris',
    penyerahan: { cara_serah: 'ambil_di_toko' },
    item: [{ id_produk: idVelvet30, jumlah: 1 }],
  });
  assert.ok(q.body.pembayaran[0].kedaluwarsa_pada);
  await pool.query('UPDATE pembayaran SET kedaluwarsa_pada = DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE id_pembayaran = ?', [q.body.pembayaran[0].id_pembayaran]);
  const ulang = await kasir.post(`/api/pesanan/${q.body.no_pesanan}/pembayaran/qris-ulang`, {});
  assert.equal(ulang.status, 201);
  assert.ok(ulang.body.kedaluwarsa_pada);

  // Update status pesanan progres (L-17)
  const st = await kasir.patch(`/api/pesanan/${q.body.no_pesanan}/status`, { status_pesanan: 'dipacking' });
  assert.equal(st.status, 200);
  assert.equal(st.body.status_pesanan, 'dipacking');

  // Filter daftar pembayaran: Semua Status memuat Lunas & Tertunda; ?status=tertunda hanya Belum Lunas
  const semuaBayar = await kasir.get('/api/pembayaran');
  assert.ok(semuaBayar.body.pembayaran.some((x) => x.status_tampilan === 'lunas'));
  assert.ok(semuaBayar.body.pembayaran.some((x) => x.status_bayar === 0));
  const tertunda = await kasir.get('/api/pembayaran?status=tertunda');
  assert.ok(tertunda.body.pembayaran.every((x) => x.status_bayar === 0));
  const hanyaLunas = await kasir.get('/api/pembayaran?status=lunas');
  assert.ok(hanyaLunas.body.pembayaran.length >= 1 && hanyaLunas.body.pembayaran.every((x) => x.status_tampilan === 'lunas'));
});

test('UC-10 Pengeluaran (KF-22): Kasir mencatat, hanya Pemilik yang dapat ubah status, edit, dan hapus', async () => {
  // Validasi jumlah <= 0 ditolak
  const nol = await kasir.post('/api/pengeluaran', { tanggal: '2026-11-28', keperluan: 'Plastik', jumlah: 0 });
  assert.equal(nol.status, 400);
  assert.equal(nol.body.galat.jumlah, 'Nominal pengeluaran harus lebih dari 0');

  const k = await kasir.post('/api/pengeluaran', {
    tanggal: '2026-11-28',
    keperluan: 'Bahan kemasan',
    keterangan: 'Bubble wrap dan dus',
    jumlah: 125000,
  });
  assert.equal(k.status, 201);
  const idExp = k.body.id_pengeluaran;
  assert.equal(k.body.status_bayar, 1);

  // Kasir ditolak ubah status, edit, hapus
  assert.equal((await kasir.patch(`/api/pengeluaran/${idExp}/status`, { status_bayar: 0 })).status, 403);
  assert.equal((await kasir.put(`/api/pengeluaran/${idExp}`, { tanggal: '2026-11-28', keperluan: 'X', jumlah: 1000 })).status, 403);
  assert.equal((await kasir.delete(`/api/pengeluaran/${idExp}`)).status, 403);

  // Pemilik ubah status ke Belum Lunas (0) dan periksa ringkasan
  const ubahStatus = await owner.patch(`/api/pengeluaran/${idExp}/status`, { status_bayar: 0 });
  assert.equal(ubahStatus.status, 200);
  assert.equal(ubahStatus.body.status_bayar, 0);

  const daftar = await owner.get('/api/pengeluaran');
  assert.equal(daftar.status, 200);
  assert.equal(daftar.body.ringkasan.belum_lunas, 1);
  assert.equal(daftar.body.ringkasan.total_pengeluaran, 125000);

  // Beranda memuat data Sprint 2
  const beranda = await kasir.get('/api/beranda');
  assert.equal(beranda.status, 200);
  assert.ok(beranda.body.hari_ini.transaksi >= 1);
  assert.ok(beranda.body.aktivitas_terbaru.length >= 1);

  // Pemilik edit dan hapus pengeluaran
  const edit = await owner.put(`/api/pengeluaran/${idExp}`, { tanggal: '2026-11-28', keperluan: 'Dus kemasan', jumlah: 130000, status_bayar: 1 });
  assert.equal(edit.status, 200);
  assert.equal(edit.body.jumlah, 130000);

  const del = await owner.delete(`/api/pengeluaran/${idExp}`);
  assert.equal(del.status, 200);
});
