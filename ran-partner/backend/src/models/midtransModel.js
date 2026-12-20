const { pool } = require('../config/db');

async function catatLog(connOrPool = pool, { order_id = null, payload, hasil }) {
  const [r] = await connOrPool.query(
    `INSERT INTO log_notifikasi (order_id, payload, hasil) VALUES (?, ?, ?)`,
    [order_id ? String(order_id).slice(0, 50) : null, JSON.stringify(payload || {}), hasil]
  );
  return r.insertId;
}

async function cariByReferensi(connOrPool, ref) {
  if (!ref) return null;
  const [rows] = await connOrPool.query(
    `SELECT * FROM pembayaran WHERE referensi_midtrans = ?`,
    [ref]
  );
  return rows[0] || null;
}

async function cariMenungguQris(conn, no_pesanan) {
  const [rows] = await conn.query(
    `SELECT * FROM pembayaran
      WHERE no_pesanan = ? AND metode = 'qris' AND status = 'menunggu'
      ORDER BY id_pembayaran DESC LIMIT 1 FOR UPDATE`,
    [no_pesanan]
  );
  return rows[0] || null;
}

async function daftarLog(batas = 50) {
  const [rows] = await pool.query(
    `SELECT * FROM log_notifikasi ORDER BY id_log DESC LIMIT ?`,
    [Number(batas) || 50]
  );
  return rows.map((r) => ({
    ...r,
    payload: typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload,
  }));
}

module.exports = { catatLog, cariByReferensi, cariMenungguQris, daftarLog };
