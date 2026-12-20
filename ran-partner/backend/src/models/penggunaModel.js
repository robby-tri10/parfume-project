const { pool } = require('../config/db');

/** Mengambil akun beserta status penundaan login yang dihitung oleh basis data (menghindari beda zona waktu). */
async function cariByNamaPengguna(nama) {
  const [rows] = await pool.query(
    `SELECT id_pengguna, nama, nama_pengguna, kata_sandi_hash, peran, status_aktif, percobaan_gagal,
            (terkunci_sampai IS NOT NULL AND terkunci_sampai > NOW()) AS terkunci,
            GREATEST(1, CEIL(TIMESTAMPDIFF(SECOND, NOW(), terkunci_sampai) / 60)) AS sisa_menit
       FROM pengguna WHERE nama_pengguna = ?`,
    [nama]
  );
  return rows[0] || null;
}

/** percobaan_gagal naik 1 (maksimal 5). Setelah naik, bila sudah mencapai batas maka terkunci_sampai
 *  diisi sekarang + menit tunda. Dua langkah terpisah agar hasilnya tidak bergantung urutan evaluasi SET. */
async function catatGagal(id, batas, menitTunda) {
  await pool.query('UPDATE pengguna SET percobaan_gagal = LEAST(percobaan_gagal + 1, ?) WHERE id_pengguna = ?', [batas, id]);
  await pool.query(
    'UPDATE pengguna SET terkunci_sampai = DATE_ADD(NOW(), INTERVAL ? MINUTE) WHERE id_pengguna = ? AND percobaan_gagal >= ?',
    [menitTunda, id, batas]
  );
}

async function catatBerhasil(id) {
  await pool.query(
    'UPDATE pengguna SET percobaan_gagal = 0, terkunci_sampai = NULL, terakhir_aktif = NOW() WHERE id_pengguna = ?',
    [id]
  );
}

async function daftarPengguna({ cari, status } = {}) {
  const where = [];
  const par = [];
  if (cari) {
    where.push('(nama LIKE ? OR nama_pengguna LIKE ?)');
    par.push(`%${cari}%`, `%${cari}%`);
  }
  if (status === 'aktif' || status === '1' || status === 1) where.push('status_aktif = 1');
  if (status === 'nonaktif' || status === '0' || status === 0) where.push('status_aktif = 0');

  const sqlWhere = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const [rows] = await pool.query(
    `SELECT id_pengguna, nama, nama_pengguna, peran, no_whatsapp, email, status_aktif, terakhir_aktif, dibuat_pada
       FROM pengguna
      ${sqlWhere}
      ORDER BY FIELD(peran, 'pemilik', 'kasir'), id_pengguna ASC`,
    par
  );

  const [[sum]] = await pool.query(
    `SELECT COUNT(*) AS total_pengguna,
            COALESCE(SUM(status_aktif = 1), 0) AS akun_aktif,
            COALESCE(SUM(status_aktif = 0), 0) AS akun_nonaktif
       FROM pengguna`
  );

  return {
    ringkasan: {
      total_pengguna: Number(sum.total_pengguna),
      akun_aktif: Number(sum.akun_aktif),
      akun_nonaktif: Number(sum.akun_nonaktif),
    },
    pengguna: rows,
  };
}

async function cariById(connOrPool = pool, id) {
  const [rows] = await connOrPool.query(
    `SELECT id_pengguna, nama, nama_pengguna, peran, no_whatsapp, email, status_aktif, terakhir_aktif, dibuat_pada
       FROM pengguna WHERE id_pengguna = ?`,
    [id]
  );
  return rows[0] || null;
}

async function cariDuplikatUsername(connOrPool, nama_pengguna, kecualiId = 0) {
  const [rows] = await connOrPool.query(
    'SELECT id_pengguna FROM pengguna WHERE nama_pengguna = ? AND id_pengguna <> ?',
    [nama_pengguna, kecualiId]
  );
  return rows[0] || null;
}

async function buatPengguna(connOrPool, data) {
  const [r] = await connOrPool.query(
    `INSERT INTO pengguna (nama, nama_pengguna, kata_sandi_hash, peran, no_whatsapp, email, status_aktif)
     VALUES (?, ?, ?, 'kasir', ?, ?, ?)`,
    [data.nama, data.nama_pengguna, data.kata_sandi_hash, data.no_whatsapp || null, data.email || null, data.status_aktif ?? 1]
  );
  return r.insertId;
}

async function ubahPengguna(connOrPool, id, data) {
  await connOrPool.query(
    `UPDATE pengguna
        SET nama = ?, nama_pengguna = ?, no_whatsapp = ?, email = ?, status_aktif = ?
      WHERE id_pengguna = ?`,
    [data.nama, data.nama_pengguna, data.no_whatsapp || null, data.email || null, data.status_aktif, id]
  );
}

async function ubahSandi(connOrPool, id, hash) {
  await connOrPool.query(
    `UPDATE pengguna
        SET kata_sandi_hash = ?, percobaan_gagal = 0, terkunci_sampai = NULL
      WHERE id_pengguna = ?`,
    [hash, id]
  );
}

module.exports = {
  cariByNamaPengguna,
  catatGagal,
  catatBerhasil,
  daftarPengguna,
  cariById,
  cariDuplikatUsername,
  buatPengguna,
  ubahPengguna,
  ubahSandi,
};
