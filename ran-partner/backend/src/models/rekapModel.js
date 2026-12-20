const { pool } = require('../config/db');

/**
 * Query agregasi pembukuan pada rentang tanggal [mulai, sampai] sesuai rumus SDD Bab 8 & D-22:
 * - P (penjualan) = SUM(pesanan.total - COALESCE(penyerahan.ongkos_kirim, 0)) untuk pesanan aktif (incl. Belum Lunas)
 * - M (modal) = SUM(detail_pesanan.jumlah * detail_pesanan.harga_modal) untuk pesanan aktif
 * - E (pengeluaran_lain) = SUM(pengeluaran.jumlah) pada rentang tanggal
 * - total_pengeluaran = M + E
 * - untung = P - (M + E)
 */
async function ambilRingkasanRentang(mulai, sampai, { sertakanDetail = true } = {}) {
  const [[pesananAgg]] = await pool.query(
    `SELECT COUNT(*) AS jumlah_transaksi,
            COALESCE(SUM(GREATEST(0, p.total - COALESCE(py.ongkos_kirim, 0))), 0) AS penjualan,
            COALESCE(SUM(CASE WHEN p.status_bayar = 1 THEN 1 ELSE 0 END), 0) AS pesanan_lunas,
            COALESCE(SUM(CASE WHEN p.status_bayar = 0 THEN 1 ELSE 0 END), 0) AS pesanan_belum_lunas
       FROM pesanan p
       LEFT JOIN penyerahan py ON py.no_pesanan = p.no_pesanan
      WHERE p.status_pesanan <> 'dibatalkan'
        AND DATE(p.tanggal) BETWEEN ? AND ?`,
    [mulai, sampai]
  );

  const [[batalAgg]] = await pool.query(
    `SELECT COUNT(*) AS pesanan_batal
       FROM pesanan
      WHERE status_pesanan = 'dibatalkan'
        AND DATE(tanggal) BETWEEN ? AND ?`,
    [mulai, sampai]
  );

  const [[detailAgg]] = await pool.query(
    `SELECT COALESCE(SUM(d.jumlah), 0) AS jumlah_botol,
            COALESCE(SUM(d.jumlah * d.harga_modal), 0) AS modal
       FROM detail_pesanan d
       JOIN pesanan p ON p.no_pesanan = d.no_pesanan
      WHERE p.status_pesanan <> 'dibatalkan'
        AND DATE(p.tanggal) BETWEEN ? AND ?`,
    [mulai, sampai]
  );

  const [[pengeluaranAgg]] = await pool.query(
    `SELECT COALESCE(SUM(jumlah), 0) AS pengeluaran_lain
       FROM pengeluaran
      WHERE tanggal BETWEEN ? AND ?`,
    [mulai, sampai]
  );

  const [metodeRows] = await pool.query(
    `SELECT b.metode, COALESCE(SUM(b.jumlah), 0) AS total
       FROM pembayaran b
       JOIN pesanan p ON p.no_pesanan = b.no_pesanan
      WHERE b.status = 'berhasil'
        AND p.status_pesanan <> 'dibatalkan'
        AND DATE(b.tanggal) BETWEEN ? AND ?
      GROUP BY b.metode`,
    [mulai, sampai]
  );

  const rincian_metode = { tunai: 0, qris: 0, transfer: 0 };
  for (const r of metodeRows) {
    if (r.metode in rincian_metode) rincian_metode[r.metode] = Number(r.total || 0);
  }

  const penjualan = Number(pesananAgg.penjualan || 0);
  const modal = Number(detailAgg.modal || 0);
  const pengeluaran_lain = Number(pengeluaranAgg.pengeluaran_lain || 0);
  const laba_kotor = penjualan - modal;
  const total_pengeluaran = modal + pengeluaran_lain;
  const untung = penjualan - total_pengeluaran;

  const hasil = {
    mulai,
    sampai,
    penjualan,
    modal,
    laba_kotor,
    pengeluaran_lain,
    total_pengeluaran,
    untung,
    jumlah_transaksi: Number(pesananAgg.jumlah_transaksi || 0),
    jumlah_botol: Number(detailAgg.jumlah_botol || 0),
    pesanan_lunas: Number(pesananAgg.pesanan_lunas || 0),
    pesanan_belum_lunas: Number(pesananAgg.pesanan_belum_lunas || 0),
    pesanan_batal: Number(batalAgg.pesanan_batal || 0),
    rincian_metode,
  };

  if (!sertakanDetail) return hasil;

  const [transaksi] = await pool.query(
    `SELECT p.no_pesanan, DATE_FORMAT(p.tanggal, '%Y-%m-%d %H:%i') AS tanggal,
            p.nama_pembeli, p.tipe, p.metode_bayar, p.status_bayar, p.status_pesanan,
            p.total, p.keuntungan, COALESCE(py.ongkos_kirim, 0) AS ongkos_kirim,
            COALESCE((SELECT SUM(d.jumlah) FROM detail_pesanan d WHERE d.no_pesanan = p.no_pesanan), 0) AS total_botol
       FROM pesanan p
       LEFT JOIN penyerahan py ON py.no_pesanan = p.no_pesanan
      WHERE p.status_pesanan <> 'dibatalkan'
        AND DATE(p.tanggal) BETWEEN ? AND ?
      ORDER BY p.tanggal DESC, p.no_pesanan DESC`,
    [mulai, sampai]
  );

  const [pengeluaran] = await pool.query(
    `SELECT id_pengeluaran, DATE_FORMAT(tanggal, '%Y-%m-%d') AS tanggal,
            keperluan, keterangan, jumlah, status_bayar
       FROM pengeluaran
      WHERE tanggal BETWEEN ? AND ?
      ORDER BY tanggal DESC, id_pengeluaran DESC`,
    [mulai, sampai]
  );

  hasil.transaksi = transaksi.map((t) => ({
    ...t,
    total: Number(t.total),
    keuntungan: Number(t.keuntungan),
    ongkos_kirim: Number(t.ongkos_kirim || 0),
    total_botol: Number(t.total_botol || 0),
    status_bayar: Number(t.status_bayar),
  }));
  hasil.pengeluaran = pengeluaran.map((p) => ({
    ...p,
    jumlah: Number(p.jumlah),
    status_bayar: Number(p.status_bayar),
  }));

  return hasil;
}

module.exports = { ambilRingkasanRentang };
