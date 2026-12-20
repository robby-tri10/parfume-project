const { pool } = require('../config/db');

async function catatAudit(connOrPool = pool, { entitas, id_entitas, data_lama = null, data_baru = null, alasan = null, id_pengguna }) {
  const [r] = await connOrPool.query(
    `INSERT INTO riwayat_perubahan (entitas, id_entitas, data_lama, data_baru, alasan, id_pengguna)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      entitas,
      String(id_entitas),
      data_lama !== null && data_lama !== undefined ? JSON.stringify(data_lama) : null,
      data_baru !== null && data_baru !== undefined ? JSON.stringify(data_baru) : null,
      alasan || null,
      id_pengguna,
    ]
  );
  return r.insertId;
}

async function daftarAudit({ entitas, id_entitas, batas = 100 } = {}) {
  const where = [];
  const par = [];
  if (entitas) {
    where.push('r.entitas = ?');
    par.push(entitas);
  }
  if (id_entitas) {
    where.push('r.id_entitas = ?');
    par.push(String(id_entitas));
  }
  const sqlWhere = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const [rows] = await pool.query(
    `SELECT r.id_riwayat, r.entitas, r.id_entitas, r.data_lama, r.data_baru, r.alasan, r.waktu,
            u.id_pengguna, u.nama AS pelaku, u.peran
       FROM riwayat_perubahan r
       JOIN pengguna u ON u.id_pengguna = r.id_pengguna
      ${sqlWhere}
      ORDER BY r.id_riwayat DESC
      LIMIT ?`,
    [...par, Number(batas) || 100]
  );
  return rows.map((row) => ({
    ...row,
    data_lama: typeof row.data_lama === 'string' ? JSON.parse(row.data_lama) : row.data_lama,
    data_baru: typeof row.data_baru === 'string' ? JSON.parse(row.data_baru) : row.data_baru,
  }));
}

module.exports = { catatAudit, daftarAudit };
