const crypto = require('crypto');
const { pool } = require('../config/db');
const env = require('../config/env');
const pesananModel = require('../models/pesananModel');
const { buatPdfBukti } = require('../utils/pdfWriter');
const { notFound } = require('../utils/httpError');

function formatWaNomor(kontak) {
  let digits = String(kontak || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith('8')) digits = `62${digits}`;
  return digits;
}

function formatRp(n) {
  return 'Rp' + Number(n || 0).toLocaleString('id-ID');
}

function susunTeksWa(b, tautanPublik) {
  const garisItem = (b.item || [])
    .map((it) => `- ${it.nama_aroma} (${it.ukuran_ml} ml) x ${it.jumlah} = ${formatRp(it.subtotal)}`)
    .join('\n');
  const ongkir = Number(b.penyerahan?.ongkos_kirim || 0);
  const statusText = Number(b.status_bayar) === 1 ? 'LUNAS' : 'BELUM LUNAS';

  return [
    `*${env.usaha.nama} — Bukti Transaksi*`,
    `No. Pesanan: ${b.no_pesanan}`,
    `Tanggal: ${b.tanggal}`,
    `Pembeli: ${b.nama_pembeli}`,
    '',
    '*Rincian Produk:*',
    garisItem,
    ...(ongkir > 0 ? [`- Ongkos Kirim = ${formatRp(ongkir)}`] : []),
    '',
    `Total Tagihan: *${formatRp(b.total)}*`,
    `Total Dibayar: ${formatRp(b.total_dibayar)}`,
    `Sisa Tagihan: ${formatRp(b.sisa_tagihan)}`,
    `Status Pembayaran: *${statusText}*`,
    ...(b.status_pesanan === 'dibatalkan' ? ['Status Pesanan: DIBATALKAN'] : []),
    '',
    `Lihat bukti digital: ${tautanPublik}`,
  ].join('\n');
}

function sanitasiBukti(detail, { sertakanInternal = false } = {}) {
  const baseUrl = String(env.appBaseUrl || 'http://localhost:5173').replace(/\/$/, '');
  const tautanPublik = `${baseUrl}/bukti/${detail.token_bukti}`;

  const itemBersih = (detail.item || []).map((it) => {
    const obj = {
      id_detail: it.id_detail,
      id_produk: it.id_produk,
      kode_produk: it.kode_produk,
      kode_aroma: it.kode_aroma,
      nama_aroma: it.nama_aroma,
      ukuran_ml: it.ukuran_ml,
      jumlah: Number(it.jumlah),
      harga_satuan: Number(it.harga_satuan),
      subtotal: Number(it.subtotal),
    };
    if (sertakanInternal) {
      obj.harga_modal = Number(it.harga_modal);
    }
    return obj;
  });

  const payload = {
    no_pesanan: detail.no_pesanan,
    tanggal: detail.tanggal,
    nama_pembeli: detail.nama_pembeli,
    kontak: detail.kontak,
    jenis_pembeli: Number(detail.jenis_pembeli),
    tipe: Number(detail.tipe),
    status_pesanan: detail.status_pesanan,
    metode_bayar: detail.metode_bayar,
    status_bayar: Number(detail.status_bayar),
    status_tampilan: detail.status_tampilan,
    total: Number(detail.total),
    total_dibayar: Number(detail.total_dibayar),
    sisa_tagihan: Number(detail.sisa_tagihan),
    catatan: detail.catatan || null,
    catatan_tempo: detail.catatan_tempo || null,
    jatuh_tempo: detail.jatuh_tempo || null,
    token_bukti: detail.token_bukti,
    nama_kasir: detail.nama_kasir,
    item: itemBersih,
    penyerahan: detail.penyerahan
      ? {
          cara_serah: detail.penyerahan.cara_serah,
          alamat: detail.penyerahan.alamat,
          lokasi_cod: detail.penyerahan.lokasi_cod,
          kurir: detail.penyerahan.kurir,
          no_resi: detail.penyerahan.no_resi,
          ongkos_kirim: Number(detail.penyerahan.ongkos_kirim || 0),
        }
      : null,
    pembayaran: (detail.pembayaran || []).map((b) => ({
      id_pembayaran: b.id_pembayaran,
      tanggal: b.tanggal,
      metode: b.metode,
      jumlah: Number(b.jumlah),
      status: b.status,
    })),
    usaha: {
      nama: env.usaha.nama,
      kontak: env.usaha.kontak,
      bankTujuan: env.usaha.bankTujuan,
      noRekening: env.usaha.noRekening,
      atasNama: env.usaha.atasNama,
    },
    tautan_publik: tautanPublik,
  };

  if (sertakanInternal) {
    payload.keuntungan = Number(detail.keuntungan);
  }

  const teksWa = susunTeksWa(payload, tautanPublik);
  const waNomor = formatWaNomor(detail.kontak);
  payload.teks_wa = teksWa;
  payload.wa_url = waNomor
    ? `https://wa.me/${waNomor}?text=${encodeURIComponent(teksWa)}`
    : `https://wa.me/?text=${encodeURIComponent(teksWa)}`;

  return payload;
}

async function pastikanToken(detail) {
  if (detail.token_bukti) return detail;
  const token = crypto.randomBytes(18).toString('hex');
  await pool.query('UPDATE pesanan SET token_bukti = ? WHERE no_pesanan = ?', [token, detail.no_pesanan]);
  return { ...detail, token_bukti: token };
}

async function ambilBuktiByNo(no_pesanan) {
  const detail = await pesananModel.detailPesanan(pool, no_pesanan);
  if (!detail) throw notFound('Pesanan tidak ditemukan.');
  const lengkap = await pastikanToken(detail);
  return sanitasiBukti(lengkap, { sertakanInternal: false });
}

async function ambilBuktiByToken(token) {
  if (!token || String(token).length < 16) throw notFound('Bukti transaksi tidak ditemukan.');
  const [[row]] = await pool.query('SELECT no_pesanan FROM pesanan WHERE token_bukti = ? LIMIT 1', [token]);
  if (!row) throw notFound('Bukti transaksi tidak ditemukan.');
  const detail = await pesananModel.detailPesanan(pool, row.no_pesanan);
  if (!detail) throw notFound('Bukti transaksi tidak ditemukan.');
  return sanitasiBukti(detail, { sertakanInternal: false });
}

async function unduhPdfByNo(no_pesanan) {
  const bukti = await ambilBuktiByNo(no_pesanan);
  return {
    buffer: buatPdfBukti(bukti),
    filename: `Bukti-${bukti.no_pesanan}.pdf`,
  };
}

async function unduhPdfByToken(token) {
  const bukti = await ambilBuktiByToken(token);
  return {
    buffer: buatPdfBukti(bukti),
    filename: `Bukti-${bukti.no_pesanan}.pdf`,
  };
}

module.exports = {
  ambilBuktiByNo,
  ambilBuktiByToken,
  unduhPdfByNo,
  unduhPdfByToken,
  formatWaNomor,
};
