const { badRequest } = require('./httpError');

const teks = (v) => (typeof v === 'string' ? v.trim() : '');
const bulat = (v) => {
  if (typeof v === 'number' && Number.isInteger(v)) return v;
  if (typeof v === 'string' && /^-?\d+$/.test(v.trim())) return Number(v.trim());
  return NaN;
};

/** Mengumpulkan galat per kolom lalu melempar satu HttpError 400. */
class Pemeriksa {
  constructor() { this.galat = {}; }
  tambah(kolom, pesan) { if (!this.galat[kolom]) this.galat[kolom] = pesan; }
  selesai() {
    const kunci = Object.keys(this.galat);
    if (kunci.length) throw badRequest(this.galat[kunci[0]], this.galat);
  }
}

const NAMA_PENGGUNA_RE = /^[A-Za-z0-9._-]{4,20}$/;
const NO_WA_RE = /^08\d{8,11}$/;
const TANGGAL_RE = /^\d{4}-\d{2}-\d{2}$/;
const UKURAN_UMUM_ML = [3, 8, 15, 20, 30, 50, 100];

/** Validasi tanggal YYYY-MM-DD yang benar-benar ada di kalender. */
function tanggalValid(str) {
  if (!TANGGAL_RE.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

module.exports = { teks, bulat, Pemeriksa, NAMA_PENGGUNA_RE, NO_WA_RE, TANGGAL_RE, tanggalValid, UKURAN_UMUM_ML };
