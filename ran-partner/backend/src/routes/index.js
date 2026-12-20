const router = require('express').Router();
const { wajibMasuk, wajibPeran } = require('../middleware/auth');
const { unggahFoto } = require('../middleware/upload');
const produk = require('../controllers/produkController');
const stok = require('../controllers/stokController');
const beranda = require('../controllers/berandaController');
const pesanan = require('../controllers/pesananController');
const pembayaran = require('../controllers/pembayaranController');
const pengeluaran = require('../controllers/pengeluaranController');
const pengguna = require('../controllers/penggunaController');
const midtrans = require('../controllers/midtransController');
const bukti = require('../controllers/buktiController');
const rekap = require('../controllers/rekapController');
const audit = require('../controllers/auditController');

const pemilik = wajibPeran('pemilik');
const semua = wajibPeran('pemilik', 'kasir'); // pemilik mewarisi hak kasir (D-20)

router.get('/health', (_req, res) => res.json({ status: 'ok' }));
router.use('/auth', require('./auth'));

// Endpoint publik tanpa login (UC-08 webhook Midtrans & UC-09 tautan bukti transaksi acak)
router.post('/midtrans/notifikasi', midtrans.notifikasi);
router.get('/bukti/:token', bukti.detailByToken);
router.get('/bukti/:token/pdf', bukti.pdfByToken);

// Semua endpoint di bawah ini wajib masuk (token JWT) dan dicek perannya
router.use(wajibMasuk);
router.get('/beranda', semua, beranda.beranda);

// UC-03 Kelola Produk dan Harga (pemilik)
router.get('/produk', pemilik, produk.daftar);
router.patch('/produk/harga-ukuran', pemilik, produk.hargaUkuran);
router.put('/produk/:id', pemilik, produk.ubahVarian);
router.patch('/produk/:id/status', pemilik, produk.statusProduk);
router.get('/aroma/:id', pemilik, produk.detailAroma);
router.post('/aroma', pemilik, produk.buatAroma);
router.put('/aroma/:id', pemilik, produk.ubahAroma);
router.patch('/aroma/:id/status', pemilik, produk.statusAroma);
router.post('/aroma/:id/varian', pemilik, produk.tambahVarian);
router.post('/aroma/:id/foto', pemilik, unggahFoto, produk.fotoAroma);

// UC-04 Kelola Stok (pemilik mengubah, kasir hanya melihat)
router.get('/stok', semua, stok.daftar);
router.post('/stok/ubah', pemilik, stok.ubah);
router.get('/stok/:id/mutasi', semua, stok.riwayat);

// UC-05 Katalog Produk & Transaksi Pesanan (kasir & pemilik per D-20)
router.get('/katalog', semua, produk.katalog);
router.get('/katalog/:id', semua, produk.detailKatalog);
router.post('/pesanan', semua, pesanan.simpan);
router.get('/pesanan', semua, pesanan.daftar);
router.get('/pesanan/:no', semua, pesanan.detail);
router.put('/pesanan/:no', semua, pesanan.ubah);
router.post('/pesanan/:no/batal', semua, pesanan.batal);
router.patch('/pesanan/:no/status', semua, pesanan.ubahStatus);

// UC-07 & UC-08 Catat Pembayaran, Daftar Pembayaran & Midtrans QRIS Otomatis
router.get('/pembayaran', semua, pembayaran.daftar);
router.post('/pesanan/:no/pembayaran', semua, pembayaran.simpan);
router.post('/pesanan/:no/pembayaran/qris-ulang', semua, pembayaran.qrisUlang);
router.post('/pesanan/:no/pembayaran/midtrans', semua, midtrans.buatPermintaan);
router.get('/pesanan/:no/pembayaran/status', semua, pembayaran.status);
router.patch('/pesanan/:no/tempo', semua, pembayaran.ubahTempo);
router.patch('/pembayaran/:id/konfirmasi', semua, pembayaran.konfirmasi);
router.get('/midtrans/log', pemilik, midtrans.log);

// UC-09 Bukti Transaksi & PDF
router.get('/pesanan/:no/bukti', semua, bukti.detailByNo);
router.get('/pesanan/:no/bukti.pdf', semua, bukti.pdfByNo);

// UC-10 Catat & Kelola Pengeluaran (kasir & pemilik mencatat; pemilik ubah status, edit, hapus)
router.get('/pengeluaran', semua, pengeluaran.daftar);
router.post('/pengeluaran', semua, pengeluaran.simpan);
router.patch('/pengeluaran/:id/status', pemilik, pengeluaran.ubahStatus);
router.put('/pengeluaran/:id', pemilik, pengeluaran.ubah);
router.delete('/pengeluaran/:id', pemilik, pengeluaran.hapus);

// UC-02 Kelola Akun Kasir (Pemilik)
router.get('/pengguna', pemilik, pengguna.daftar);
router.post('/pengguna', pemilik, pengguna.tambah);
router.get('/pengguna/:id', pemilik, pengguna.detail);
router.put('/pengguna/:id', pemilik, pengguna.ubah);
router.patch('/pengguna/:id/sandi', pemilik, pengguna.sandi);

// UC-11 Rekap Harian (Kasir & Pemilik) serta Rekapan Periodik & Ekspor (Pemilik)
router.get('/rekap', semua, rekap.harian);
router.get('/rekap/periode', pemilik, rekap.periode);
router.get('/rekap/ekspor', pemilik, rekap.ekspor);

// KF-27 Riwayat Perubahan / Audit Log (Pemilik)
router.get('/audit', pemilik, audit.daftar);

router.use((_req, res) => res.status(404).json({ pesan: 'Endpoint tidak ditemukan' }));
module.exports = router;
