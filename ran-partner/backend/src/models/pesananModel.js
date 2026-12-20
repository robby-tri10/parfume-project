const { pool } = require('../config/db');

const pad4 = (n) => String(n).padStart(4, '0');

/** Format YYYYMMDD dari tanggal lokal/Date JS. */
function formatYmd(dt = new Date()) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

/**
 * Buat nomor invoice unik per hari: INV-YYYYMMDD-NNNN (SDD 5.4).
 * Memakai FOR UPDATE di dalam transaksi agar tidak bentrok saat bersamaan.
 */
async function buatNomorUnik(conn, dt = new Date()) {
  const ymd = formatYmd(dt);
  const prefix = `INV-${ymd}-`;
  const [rows] = await conn.query(
    'SELECT no_pesanan FROM pesanan WHERE no_pesanan LIKE ? ORDER BY no_pesanan DESC LIMIT 1 FOR UPDATE',
    [`${prefix}%`]
  );
  let urut = 1;
  if (rows[0]) {
    const bagian = rows[0].no_pesanan.slice(prefix.length);
    const n = Number(bagian);
    if (Number.isInteger(n) && n >= 1) urut = n + 1;
  }
  return `${prefix}${pad4(urut)}`;
}

/** Mengunci varian produk yang dipesan berurutan untuk mencegah deadlock dan stok negatif (KNF-09). */
async function kunciDaftarProduk(conn, idList) {
  if (!idList.length) return [];
  const unikUrut = [...new Set(idList)].sort((a, b) => a - b);
  const placeholders = unikUrut.map(() => '?').join(',');
  const [rows] = await conn.query(
    `SELECT p.id_produk, p.kode_produk, p.id_aroma, p.ukuran_ml, p.harga_jual, p.harga_modal,
            p.stok, p.status_aktif AS produk_aktif, a.nama_aroma, a.status_aktif AS aroma_aktif
       FROM produk p
       JOIN aroma a ON a.id_aroma = p.id_aroma
      WHERE p.id_produk IN (${placeholders})
      ORDER BY p.id_produk ASC
      FOR UPDATE`,
    unikUrut
  );
  return rows;
}

async function simpanHeaderPesanan(conn, p) {
  await conn.query(
    `INSERT INTO pesanan (
       no_pesanan, tanggal, nama_pembeli, kontak, jenis_pembeli, tipe,
       status_pesanan, metode_bayar, status_bayar, total, keuntungan,
       catatan, catatan_tempo, jatuh_tempo, token_bukti, id_pengguna
     ) VALUES (?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      p.no_pesanan, p.nama_pembeli, p.kontak, p.jenis_pembeli, p.tipe,
      p.status_pesanan || 'baru', p.metode_bayar, p.status_bayar || 0,
      p.total, p.keuntungan, p.catatan || null, p.catatan_tempo || null,
      p.jatuh_tempo || null, p.token_bukti, p.id_pengguna,
    ]
  );
}

async function simpanDetailPesanan(conn, no_pesanan, items) {
  for (const it of items) {
    await conn.query(
      `INSERT INTO detail_pesanan (no_pesanan, id_produk, jumlah, harga_satuan, harga_modal)
       VALUES (?, ?, ?, ?, ?)`,
      [no_pesanan, it.id_produk, it.jumlah, it.harga_satuan, it.harga_modal]
    );
  }
}

async function simpanPenyerahan(conn, py) {
  await conn.query(
    `INSERT INTO penyerahan (no_pesanan, cara_serah, lokasi_cod, kurir, no_resi, alamat, ongkos_kirim)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      py.no_pesanan, py.cara_serah, py.lokasi_cod || null, py.kurir || null,
      py.no_resi || null, py.alamat || null, py.ongkos_kirim || 0,
    ]
  );
}

/** Mengunci satu baris pesanan untuk update status / pembayaran. */
async function kunciPesanan(conn, no_pesanan) {
  const [rows] = await conn.query('SELECT * FROM pesanan WHERE no_pesanan = ? FOR UPDATE', [no_pesanan]);
  return rows[0] || null;
}

/** Menandai QRIS yang melewati kedaluwarsa_pada sebagai gagal. */
async function kedaluwarsakanQris(connOrPool = pool, no_pesanan = null) {
  if (no_pesanan) {
    await connOrPool.query(
      `UPDATE pembayaran
          SET status = 'gagal'
        WHERE no_pesanan = ? AND metode = 'qris' AND status = 'menunggu'
          AND kedaluwarsa_pada IS NOT NULL AND kedaluwarsa_pada < NOW()`,
      [no_pesanan]
    );
  } else {
    await connOrPool.query(
      `UPDATE pembayaran
          SET status = 'gagal'
        WHERE metode = 'qris' AND status = 'menunggu'
          AND kedaluwarsa_pada IS NOT NULL AND kedaluwarsa_pada < NOW()`
    );
  }
}

/** Menurunkan status tampilan sesuai SDD D-18. */
function hitungStatusTampilan(row) {
  if (row.status_pesanan === 'dibatalkan') return 'dibatalkan';
  if (Number(row.status_bayar) === 1) return 'lunas';
  if (Number(row.menunggu_transfer) > 0) return 'menunggu_konfirmasi';
  if (Number(row.menunggu_qris) > 0 || row.metode_bayar === 'tunai' || row.metode_bayar === 'qris') {
    return 'menunggu_pembayaran';
  }
  return 'belum_lunas';
}

async function daftarPesanan({ cari, tanggal, mulai, sampai, status_pesanan, status_bayar, metode, tipe, status_tampilan } = {}) {
  await kedaluwarsakanQris(pool);
  const where = [];
  const par = [];
  if (cari) {
    where.push('(p.no_pesanan LIKE ? OR p.nama_pembeli LIKE ? OR p.kontak LIKE ?)');
    par.push(`%${cari}%`, `%${cari}%`, `%${cari}%`);
  }
  if (tanggal) {
    where.push('DATE(p.tanggal) = ?');
    par.push(tanggal);
  }
  if (mulai) {
    where.push('DATE(p.tanggal) >= ?');
    par.push(mulai);
  }
  if (sampai) {
    where.push('DATE(p.tanggal) <= ?');
    par.push(sampai);
  }
  if (status_pesanan) {
    where.push('p.status_pesanan = ?');
    par.push(status_pesanan);
  }
  if (status_bayar === 0 || status_bayar === 1) {
    where.push('p.status_bayar = ?');
    par.push(status_bayar);
  }
  if (metode) {
    where.push('p.metode_bayar = ?');
    par.push(metode);
  }
  if (tipe === 0 || tipe === 1) {
    where.push('p.tipe = ?');
    par.push(tipe);
  }

  const [rows] = await pool.query(
    `SELECT p.*, u.nama AS nama_kasir,
            py.cara_serah, py.lokasi_cod, py.kurir, py.no_resi, py.alamat, COALESCE(py.ongkos_kirim, 0) AS ongkos_kirim,
            COALESCE((SELECT SUM(jumlah) FROM detail_pesanan d WHERE d.no_pesanan = p.no_pesanan), 0) AS total_botol,
            COALESCE((SELECT SUM(jumlah) FROM pembayaran b WHERE b.no_pesanan = p.no_pesanan AND b.status = 'berhasil'), 0) AS total_dibayar,
            (SELECT COUNT(*) FROM pembayaran b WHERE b.no_pesanan = p.no_pesanan AND b.status = 'menunggu' AND b.metode = 'transfer') AS menunggu_transfer,
            (SELECT COUNT(*) FROM pembayaran b WHERE b.no_pesanan = p.no_pesanan AND b.status = 'menunggu' AND b.metode = 'qris') AS menunggu_qris,
            (SELECT id_pembayaran FROM pembayaran b WHERE b.no_pesanan = p.no_pesanan AND b.status = 'menunggu' ORDER BY b.id_pembayaran DESC LIMIT 1) AS id_pembayaran_menunggu
       FROM pesanan p
       JOIN pengguna u ON u.id_pengguna = p.id_pengguna
       LEFT JOIN penyerahan py ON py.no_pesanan = p.no_pesanan
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY p.tanggal DESC, p.no_pesanan DESC`,
    par
  );

  const nowMs = Date.now();
  const mapped = rows.map((r) => {
    const totalDibayar = Number(r.total_dibayar || 0);
    const sisaTagihan = Math.max(0, Number(r.total) - totalDibayar);
    const statusTampil = hitungStatusTampilan(r);
    let lama_tunggakan_hari = 0;
    if (Number(r.status_bayar) === 0 && r.status_pesanan !== 'dibatalkan') {
      const refStr = r.jatuh_tempo ? `${r.jatuh_tempo}T00:00:00` : String(r.tanggal).replace(' ', 'T');
      const refMs = new Date(refStr).getTime();
      if (!Number.isNaN(refMs) && nowMs > refMs) {
        lama_tunggakan_hari = Math.floor((nowMs - refMs) / 86400000);
      }
    }
    return {
      ...r,
      total_botol: Number(r.total_botol),
      total_dibayar: totalDibayar,
      sisa_tagihan: sisaTagihan,
      status_tampilan: statusTampil,
      lama_tunggakan_hari,
      id_pembayaran_menunggu: r.id_pembayaran_menunggu ? Number(r.id_pembayaran_menunggu) : null,
    };
  });

  return status_tampilan ? mapped.filter((r) => r.status_tampilan === status_tampilan) : mapped;
}

async function detailPesanan(connOrPool, no_pesanan) {
  await kedaluwarsakanQris(connOrPool, no_pesanan);
  const [[header]] = await connOrPool.query(
    `SELECT p.*, u.nama AS nama_kasir, u.nama_pengguna AS username_kasir
       FROM pesanan p
       JOIN pengguna u ON u.id_pengguna = p.id_pengguna
      WHERE p.no_pesanan = ?`,
    [no_pesanan]
  );
  if (!header) return null;

  const [item] = await connOrPool.query(
    `SELECT d.id_detail, d.id_produk, p.kode_produk, a.id_aroma, a.kode_aroma, a.nama_aroma, a.foto,
            p.ukuran_ml, d.jumlah, d.harga_satuan, d.harga_modal,
            (d.jumlah * d.harga_satuan) AS subtotal
       FROM detail_pesanan d
       JOIN produk p ON p.id_produk = d.id_produk
       JOIN aroma a ON a.id_aroma = p.id_aroma
      WHERE d.no_pesanan = ?
      ORDER BY d.id_detail ASC`,
    [no_pesanan]
  );

  const [[penyerahan]] = await connOrPool.query(
    'SELECT * FROM penyerahan WHERE no_pesanan = ?',
    [no_pesanan]
  );

  const [pembayaran] = await connOrPool.query(
    `SELECT b.*, u.nama AS nama_pencatat
       FROM pembayaran b
       LEFT JOIN pengguna u ON u.id_pengguna = b.id_pengguna
      WHERE b.no_pesanan = ?
      ORDER BY b.id_pembayaran ASC`,
    [no_pesanan]
  );

  const totalDibayar = pembayaran
    .filter((b) => b.status === 'berhasil')
    .reduce((acc, b) => acc + Number(b.jumlah), 0);
  const sisaTagihan = Math.max(0, Number(header.total) - totalDibayar);
  const menungguTransfer = pembayaran.filter((b) => b.status === 'menunggu' && b.metode === 'transfer').length;
  const menungguQris = pembayaran.filter((b) => b.status === 'menunggu' && b.metode === 'qris').length;
  const statusTampilan = hitungStatusTampilan({
    ...header,
    menunggu_transfer: menungguTransfer,
    menunggu_qris: menungguQris,
  });

  return {
    ...header,
    item: item.map((i) => ({ ...i, subtotal: Number(i.subtotal) })),
    penyerahan: penyerahan || null,
    pembayaran,
    total_dibayar: totalDibayar,
    sisa_tagihan: sisaTagihan,
    status_tampilan: statusTampilan,
  };
}

async function ubahStatusPesanan(conn, no_pesanan, status_pesanan) {
  await conn.query('UPDATE pesanan SET status_pesanan = ? WHERE no_pesanan = ?', [status_pesanan, no_pesanan]);
}

async function ubahInfoPengiriman(conn, no_pesanan, { kurir, no_resi }) {
  await conn.query(
    'UPDATE penyerahan SET kurir = COALESCE(?, kurir), no_resi = COALESCE(?, no_resi) WHERE no_pesanan = ?',
    [kurir || null, no_resi || null, no_pesanan]
  );
}

async function ambilDetailMentah(conn, no_pesanan) {
  const [rows] = await conn.query('SELECT * FROM detail_pesanan WHERE no_pesanan = ? FOR UPDATE', [no_pesanan]);
  return rows;
}

async function hapusDetailPesanan(conn, no_pesanan) {
  await conn.query('DELETE FROM detail_pesanan WHERE no_pesanan = ?', [no_pesanan]);
}

async function perbaruiPesanan(conn, no_pesanan, p) {
  await conn.query(
    `UPDATE pesanan
        SET nama_pembeli = ?, kontak = ?, jenis_pembeli = ?,
            total = ?, keuntungan = ?, status_bayar = ?, catatan = ?
      WHERE no_pesanan = ?`,
    [p.nama_pembeli, p.kontak, p.jenis_pembeli, p.total, p.keuntungan, p.status_bayar, p.catatan || null, no_pesanan]
  );
}

async function perbaruiPenyerahan(conn, no_pesanan, py) {
  await conn.query(
    `UPDATE penyerahan
        SET cara_serah = ?, lokasi_cod = ?, kurir = ?, no_resi = ?, alamat = ?, ongkos_kirim = ?
      WHERE no_pesanan = ?`,
    [py.cara_serah, py.lokasi_cod || null, py.kurir || null, py.no_resi || null, py.alamat || null, py.ongkos_kirim || 0, no_pesanan]
  );
}

async function batalkanPesananDb(conn, no_pesanan, alasan) {
  await conn.query(
    `UPDATE pesanan SET status_pesanan = 'dibatalkan', alasan_batal = ? WHERE no_pesanan = ?`,
    [alasan, no_pesanan]
  );
}

module.exports = {
  buatNomorUnik,
  kunciDaftarProduk,
  simpanHeaderPesanan,
  simpanDetailPesanan,
  simpanPenyerahan,
  kunciPesanan,
  kedaluwarsakanQris,
  hitungStatusTampilan,
  daftarPesanan,
  detailPesanan,
  ubahStatusPesanan,
  ubahInfoPengiriman,
  ambilDetailMentah,
  hapusDetailPesanan,
  perbaruiPesanan,
  perbaruiPenyerahan,
  batalkanPesananDb,
};
