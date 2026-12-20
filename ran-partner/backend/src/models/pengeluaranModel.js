const { pool } = require('../config/db');

async function buatPengeluaran(connOrPool, p) {
  const [r] = await connOrPool.query(
    `INSERT INTO pengeluaran (tanggal, keperluan, keterangan, jumlah, status_bayar, id_pengguna)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [p.tanggal, p.keperluan, p.keterangan || null, p.jumlah, p.status_bayar ?? 1, p.id_pengguna]
  );
  return r.insertId;
}

async function cariPengeluaran(connOrPool, id) {
  const [rows] = await connOrPool.query(
    `SELECT e.*, u.nama AS nama_pencatat, u.peran AS peran_pencatat
       FROM pengeluaran e
       JOIN pengguna u ON u.id_pengguna = e.id_pengguna
      WHERE e.id_pengeluaran = ?`,
    [id]
  );
  return rows[0] || null;
}

async function daftarPengeluaran({ mulai, sampai, tanggal, status, cari } = {}) {
  const where = [];
  const par = [];
  if (tanggal) { where.push('e.tanggal = ?'); par.push(tanggal); }
  if (mulai) { where.push('e.tanggal >= ?'); par.push(mulai); }
  if (sampai) { where.push('e.tanggal <= ?'); par.push(sampai); }
  if (status === 'lunas' || status === 1 || status === '1') { where.push('e.status_bayar = 1'); }
  if (status === 'belum_lunas' || status === 0 || status === '0') { where.push('e.status_bayar = 0'); }
  if (cari) {
    where.push('(e.keperluan LIKE ? OR e.keterangan LIKE ? OR u.nama LIKE ?)');
    par.push(`%${cari}%`, `%${cari}%`, `%${cari}%`);
  }

  const sqlWhere = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const [rows] = await pool.query(
    `SELECT e.*, u.nama AS nama_pencatat, u.peran AS peran_pencatat
       FROM pengeluaran e
       JOIN pengguna u ON u.id_pengguna = e.id_pengguna
      ${sqlWhere}
      ORDER BY e.tanggal DESC, e.id_pengeluaran DESC`,
    par
  );

  const [[sum]] = await pool.query(
    `SELECT COALESCE(SUM(e.jumlah), 0) AS total_pengeluaran,
            COALESCE(SUM(CASE WHEN e.status_bayar = 0 THEN 1 ELSE 0 END), 0) AS belum_lunas,
            COALESCE(SUM(CASE WHEN e.status_bayar = 1 THEN 1 ELSE 0 END), 0) AS sudah_lunas,
            COALESCE(SUM(CASE WHEN e.status_bayar = 0 THEN e.jumlah ELSE 0 END), 0) AS nominal_belum_lunas,
            COALESCE(SUM(CASE WHEN e.status_bayar = 1 THEN e.jumlah ELSE 0 END), 0) AS nominal_sudah_lunas
       FROM pengeluaran e
       JOIN pengguna u ON u.id_pengguna = e.id_pengguna
      ${sqlWhere}`,
    par
  );

  return {
    ringkasan: {
      total_pengeluaran: Number(sum.total_pengeluaran),
      belum_lunas: Number(sum.belum_lunas),
      sudah_lunas: Number(sum.sudah_lunas),
      nominal_belum_lunas: Number(sum.nominal_belum_lunas),
      nominal_sudah_lunas: Number(sum.nominal_sudah_lunas),
    },
    pengeluaran: rows,
  };
}

async function ubahPengeluaran(connOrPool, id, p) {
  await connOrPool.query(
    `UPDATE pengeluaran
        SET tanggal = ?, keperluan = ?, keterangan = ?, jumlah = ?, status_bayar = ?
      WHERE id_pengeluaran = ?`,
    [p.tanggal, p.keperluan, p.keterangan || null, p.jumlah, p.status_bayar, id]
  );
}

async function ubahStatusPengeluaran(connOrPool, id, status_bayar) {
  await connOrPool.query('UPDATE pengeluaran SET status_bayar = ? WHERE id_pengeluaran = ?', [status_bayar, id]);
}

async function hapusPengeluaran(connOrPool, id) {
  await connOrPool.query('DELETE FROM pengeluaran WHERE id_pengeluaran = ?', [id]);
}

module.exports = {
  buatPengeluaran,
  cariPengeluaran,
  daftarPengeluaran,
  ubahPengeluaran,
  ubahStatusPengeluaran,
  hapusPengeluaran,
};
