const m = require('../models/auditModel');
const { teks, bulat } = require('../utils/validators');

const ENTITAS_VALID = ['pengguna', 'aroma', 'produk', 'stok', 'pesanan', 'pengeluaran'];

async function catat(connOrPool, data) {
  return m.catatAudit(connOrPool, data);
}

async function daftar(q = {}) {
  const entitas = teks(q.entitas).toLowerCase();
  const batasRaw = bulat(q.batas);
  const batas = !Number.isNaN(batasRaw) && batasRaw > 0 ? Math.min(200, batasRaw) : 100;
  return {
    riwayat: await m.daftarAudit({
      entitas: ENTITAS_VALID.includes(entitas) ? entitas : '',
      id_entitas: teks(q.id_entitas),
      batas,
    }),
  };
}

module.exports = { catat, daftar };
