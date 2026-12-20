const { pool } = require('../config/db');
const pesananModel = require('./pesananModel');

async function buatPembayaran(conn, b) {
  const [r] = await conn.query(
    `INSERT INTO pembayaran (
       no_pesanan, tanggal, metode, jumlah, uang_diterima, sumber, status,
       referensi_midtrans, kedaluwarsa_pada, id_pengguna
     ) VALUES (?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      b.no_pesanan,
      b.metode,
      b.jumlah,
      b.uang_diterima ?? null,
      b.sumber || 'manual',
      b.status || 'berhasil',
      b.referensi_midtrans || null,
      b.kedaluwarsa_pada || null,
      b.id_pengguna ?? null,
    ]
  );
  return r.insertId;
}

async function kunciPembayaran(conn, id) {
  const [rows] = await conn.query('SELECT * FROM pembayaran WHERE id_pembayaran = ? FOR UPDATE', [id]);
  return rows[0] || null;
}

async function totalBerhasil(conn, no_pesanan) {
  const [[r]] = await conn.query(
    `SELECT COALESCE(SUM(jumlah), 0) AS total_dibayar
       FROM pembayaran WHERE no_pesanan = ? AND status = 'berhasil'`,
    [no_pesanan]
  );
  return Number(r.total_dibayar || 0);
}

async function konfirmasiPembayaran(conn, id, id_pengguna) {
  await conn.query(
    `UPDATE pembayaran SET status = 'berhasil', tanggal = NOW(), id_pengguna = ? WHERE id_pembayaran = ?`,
    [id_pengguna, id]
  );
}

async function gagalkanMenungguLain(conn, no_pesanan) {
  await conn.query(
    `UPDATE pembayaran SET status = 'gagal' WHERE no_pesanan = ? AND status = 'menunggu'`,
    [no_pesanan]
  );
}

async function setStatusBayarPesanan(conn, no_pesanan, status_bayar) {
  await conn.query('UPDATE pesanan SET status_bayar = ? WHERE no_pesanan = ?', [status_bayar, no_pesanan]);
}

async function ubahInfoTempo(conn, no_pesanan, { catatan_tempo, jatuh_tempo }) {
  await conn.query(
    'UPDATE pesanan SET catatan_tempo = ?, jatuh_tempo = ? WHERE no_pesanan = ?',
    [catatan_tempo || null, jatuh_tempo || null, no_pesanan]
  );
}

/**
 * Daftar Pembayaran (L-15, Gambar 6.31).
 * Menampilkan pesanan beserta ringkasan menunggu pembayaran, belum lunas, dan menunggu konfirmasi.
 */
async function daftarPembayaran(q = {}) {
  const semua = await pesananModel.daftarPesanan({
    cari: q.cari,
    tanggal: q.tanggal,
    metode: q.metode,
    tipe: q.tipe,
  });

  // Hitung ringkasan dari transaksi aktif yang belum dibatalkan
  const aktif = await pesananModel.daftarPesanan({});
  let menunggu_pembayaran = 0;
  let belum_lunas = 0;
  let menunggu_konfirmasi = 0;

  for (const r of aktif) {
    if (r.status_pesanan === 'dibatalkan' || Number(r.status_bayar) === 1) continue;
    if (r.status_tampilan === 'menunggu_konfirmasi') menunggu_konfirmasi++;
    else if (r.status_tampilan === 'menunggu_pembayaran') menunggu_pembayaran++;
    else if (r.status_tampilan === 'belum_lunas') belum_lunas++;
  }

  // Filter daftar sesuai parameter layar L-15
  let hasil = semua.filter((r) => r.status_pesanan !== 'dibatalkan');
  if (q.status === 'tertunda') {
    hasil = hasil.filter((r) => Number(r.status_bayar) === 0);
  } else if (q.status && q.status !== 'semua') {
    hasil = hasil.filter((r) => r.status_tampilan === q.status);
  }

  return {
    ringkasan: {
      menunggu_pembayaran,
      belum_lunas,
      menunggu_konfirmasi,
    },
    pembayaran: hasil,
  };
}

module.exports = {
  buatPembayaran,
  kunciPembayaran,
  totalBerhasil,
  konfirmasiPembayaran,
  gagalkanMenungguLain,
  setStatusBayarPesanan,
  ubahInfoTempo,
  daftarPembayaran,
};
