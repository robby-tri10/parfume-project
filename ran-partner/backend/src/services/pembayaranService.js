const env = require('../config/env');
const { pool, withTransaction } = require('../config/db');
const m = require('../models/pembayaranModel');
const pesananModel = require('../models/pesananModel');
const { formatMysqlDatetime } = require('./pesananService');
const { badRequest, conflict, notFound } = require('../utils/httpError');
const { teks, bulat, Pemeriksa, tanggalValid } = require('../utils/validators');

const METODE = ['tunai', 'qris', 'transfer'];
const rupiah = (n) => 'Rp' + Number(n || 0).toLocaleString('id-ID');

async function daftar(q = {}) {
  const tipe = q.tipe === '1' || q.tipe === 'ready' ? 1 : (q.tipe === '0' || q.tipe === 'po' ? 0 : undefined);
  return m.daftarPembayaran({
    cari: teks(q.cari),
    metode: teks(q.metode).toLowerCase(),
    status: teks(q.status).toLowerCase(),
    tipe,
    tanggal: teks(q.tanggal),
  });
}

/**
 * UC-07 Catat Pembayaran (KF-13, KF-16, KF-17, KF-18, KF-19).
 * Mencegah pembayaran ganda dan melebihi sisa tagihan, mendukung tunai + kembalian, QRIS, transfer, dan tempo bertahap.
 */
async function simpanPembayaran(no_pesanan, body, pengguna) {
  const no = teks(no_pesanan);
  const v = new Pemeriksa();
  const metode = teks(body.metode).toLowerCase();
  const jumlah = bulat(body.jumlah);
  const hasUangDiterima = body.uang_diterima !== undefined && body.uang_diterima !== '' && body.uang_diterima !== null;
  const uangDiterimaInput = hasUangDiterima ? bulat(body.uang_diterima) : null;
  const jatuh_tempo = teks(body.jatuh_tempo);
  const catatan_tempo = teks(body.catatan_tempo);

  if (!METODE.includes(metode)) v.tambah('metode', 'Pilih metode pembayaran (tunai, qris, atau transfer)');
  if (Number.isNaN(jumlah) || jumlah <= 0) v.tambah('jumlah', 'Jumlah pembayaran harus lebih dari 0');
  if (metode === 'tunai' && hasUangDiterima) {
    if (Number.isNaN(uangDiterimaInput) || uangDiterimaInput < jumlah) {
      v.tambah('uang_diterima', 'Uang diterima kurang dari jumlah pembayaran');
    }
  }
  if (jatuh_tempo && !tanggalValid(jatuh_tempo)) v.tambah('jatuh_tempo', 'Tanggal jatuh tempo tidak valid');
  if (catatan_tempo.length > 255) v.tambah('catatan_tempo', 'Catatan tempo maksimal 255 karakter');
  v.selesai();

  return withTransaction(async (conn) => {
    const pesanan = await pesananModel.kunciPesanan(conn, no);
    if (!pesanan) throw notFound('Pesanan tidak ditemukan');
    if (pesanan.status_pesanan === 'dibatalkan') {
      throw badRequest('Pesanan yang dibatalkan tidak dapat dibayar');
    }

    const totalDibayar = await m.totalBerhasil(conn, no);
    const sisaTagihan = Math.max(0, Number(pesanan.total) - totalDibayar);
    if (Number(pesanan.status_bayar) === 1 || sisaTagihan <= 0) {
      throw conflict('Pesanan sudah lunas, tidak dapat dibayar dua kali', { jumlah: 'Pesanan sudah lunas' });
    }
    if (jumlah > sisaTagihan) {
      throw badRequest(
        `Jumlah pembayaran melebihi sisa tagihan (${rupiah(sisaTagihan)})`,
        { jumlah: `Maksimal sebesar sisa tagihan ${rupiah(sisaTagihan)}` }
      );
    }

    const uang_diterima = metode === 'tunai' ? (hasUangDiterima ? uangDiterimaInput : jumlah) : null;
    const kembalian = metode === 'tunai' ? uang_diterima - jumlah : 0;

    const id_pembayaran = await m.buatPembayaran(conn, {
      no_pesanan: no,
      metode,
      jumlah,
      uang_diterima,
      sumber: 'manual',
      status: 'berhasil',
      id_pengguna: pengguna.id,
    });

    if (body.catatan_tempo !== undefined || body.jatuh_tempo !== undefined) {
      await m.ubahInfoTempo(conn, no, {
        catatan_tempo: body.catatan_tempo !== undefined ? catatan_tempo : pesanan.catatan_tempo,
        jatuh_tempo: body.jatuh_tempo !== undefined ? (jatuh_tempo || null) : pesanan.jatuh_tempo,
      });
    }

    const totalDibayarBaru = totalDibayar + jumlah;
    const sisaBaru = Math.max(0, Number(pesanan.total) - totalDibayarBaru);
    const statusBayarBaru = sisaBaru === 0 ? 1 : 0;

    if (statusBayarBaru === 1) {
      await m.setStatusBayarPesanan(conn, no, 1);
      await m.gagalkanMenungguLain(conn, no);
    }

    return {
      id_pembayaran,
      no_pesanan: no,
      metode,
      jumlah,
      uang_diterima,
      kembalian,
      total: Number(pesanan.total),
      total_dibayar: totalDibayarBaru,
      sisa_tagihan: sisaBaru,
      status_bayar: statusBayarBaru,
    };
  });
}

/**
 * Mengonfirmasi pembayaran Transfer Bank / QRIS manual yang berstatus 'menunggu' menjadi 'berhasil' (SDD Table 7).
 */
async function konfirmasi(id, pengguna) {
  const idPembayaran = bulat(id);
  if (Number.isNaN(idPembayaran) || idPembayaran <= 0) throw badRequest('ID pembayaran tidak valid');

  return withTransaction(async (conn) => {
    const bayar = await m.kunciPembayaran(conn, idPembayaran);
    if (!bayar) throw notFound('Data pembayaran tidak ditemukan');
    const pesanan = await pesananModel.kunciPesanan(conn, bayar.no_pesanan);
    if (!pesanan) throw notFound('Pesanan tidak ditemukan');

    if (pesanan.status_pesanan === 'dibatalkan') {
      throw badRequest('Pesanan yang dibatalkan tidak dapat dikonfirmasi');
    }
    if (bayar.status !== 'menunggu') {
      throw conflict('Pembayaran ini sudah diproses sebelumnya');
    }
    if (bayar.metode === 'qris' && bayar.kedaluwarsa_pada && new Date(bayar.kedaluwarsa_pada.replace(' ', 'T')) < new Date()) {
      await conn.query("UPDATE pembayaran SET status = 'gagal' WHERE id_pembayaran = ?", [idPembayaran]);
      throw badRequest('Waktu pembayaran QRIS sudah habis, silakan buat kode baru');
    }

    const totalDibayar = await m.totalBerhasil(conn, pesanan.no_pesanan);
    const sisaTagihan = Math.max(0, Number(pesanan.total) - totalDibayar);
    if (Number(pesanan.status_bayar) === 1 || sisaTagihan <= 0) {
      throw conflict('Pesanan sudah lunas');
    }
    if (Number(bayar.jumlah) > sisaTagihan) {
      throw badRequest(`Jumlah pembayaran melebihi sisa tagihan (${rupiah(sisaTagihan)})`);
    }

    await m.konfirmasiPembayaran(conn, idPembayaran, pengguna.id);
    const totalDibayarBaru = totalDibayar + Number(bayar.jumlah);
    const sisaBaru = Math.max(0, Number(pesanan.total) - totalDibayarBaru);
    const statusBayarBaru = sisaBaru === 0 ? 1 : 0;

    if (statusBayarBaru === 1) {
      await m.setStatusBayarPesanan(conn, pesanan.no_pesanan, 1);
      await m.gagalkanMenungguLain(conn, pesanan.no_pesanan);
    }

    return {
      id_pembayaran: idPembayaran,
      no_pesanan: pesanan.no_pesanan,
      metode: bayar.metode,
      jumlah: Number(bayar.jumlah),
      total_dibayar: totalDibayarBaru,
      sisa_tagihan: sisaBaru,
      status_bayar: statusBayarBaru,
    };
  });
}

async function buatQrisUlang(no_pesanan, pengguna) {
  const no = teks(no_pesanan);
  return withTransaction(async (conn) => {
    const pesanan = await pesananModel.kunciPesanan(conn, no);
    if (!pesanan) throw notFound('Pesanan tidak ditemukan');
    if (pesanan.status_pesanan === 'dibatalkan') throw badRequest('Pesanan sudah dibatalkan');

    const totalDibayar = await m.totalBerhasil(conn, no);
    const sisa = Math.max(0, Number(pesanan.total) - totalDibayar);
    if (Number(pesanan.status_bayar) === 1 || sisa <= 0) throw conflict('Pesanan sudah lunas');

    await m.gagalkanMenungguLain(conn, no);
    const kedaluwarsa = new Date(Date.now() + 15 * 60 * 1000);
    const id_pembayaran = await m.buatPembayaran(conn, {
      no_pesanan: no,
      metode: 'qris',
      jumlah: sisa,
      sumber: 'manual',
      status: 'menunggu',
      kedaluwarsa_pada: formatMysqlDatetime(kedaluwarsa),
      id_pengguna: pengguna.id,
    });

    return {
      id_pembayaran,
      no_pesanan: no,
      jumlah: sisa,
      kedaluwarsa_pada: formatMysqlDatetime(kedaluwarsa),
    };
  });
}

async function statusPembayaran(no_pesanan) {
  const no = teks(no_pesanan);
  const d = await pesananModel.detailPesanan(pool, no);
  if (!d) throw notFound('Pesanan tidak ditemukan');
  return {
    no_pesanan: d.no_pesanan,
    nama_pembeli: d.nama_pembeli,
    tipe: d.tipe,
    metode_bayar: d.metode_bayar,
    status_pesanan: d.status_pesanan,
    status_bayar: d.status_bayar,
    status_tampilan: d.status_tampilan,
    total: Number(d.total),
    total_dibayar: d.total_dibayar,
    sisa_tagihan: d.sisa_tagihan,
    jatuh_tempo: d.jatuh_tempo,
    catatan_tempo: d.catatan_tempo,
    pembayaran: d.pembayaran,
    rekening: env.usaha,
  };
}

async function ubahTempo(no_pesanan, body) {
  const no = teks(no_pesanan);
  const v = new Pemeriksa();
  const catatan_tempo = teks(body.catatan_tempo);
  const jatuh_tempo = teks(body.jatuh_tempo);
  if (catatan_tempo.length > 255) v.tambah('catatan_tempo', 'Catatan tempo maksimal 255 karakter');
  if (jatuh_tempo && !tanggalValid(jatuh_tempo)) v.tambah('jatuh_tempo', 'Tanggal jatuh tempo tidak valid');
  v.selesai();

  return withTransaction(async (conn) => {
    const pesanan = await pesananModel.kunciPesanan(conn, no);
    if (!pesanan) throw notFound('Pesanan tidak ditemukan');
    const totalDibayar = await m.totalBerhasil(conn, no);
    const sisa = Math.max(0, Number(pesanan.total) - totalDibayar);
    if (Number(body.status_bayar) === 1 && sisa > 0) {
      throw badRequest('Status Lunas hanya dapat dipilih bila sisa tagihan Rp0', { status_bayar: 'Sisa tagihan masih ada' });
    }
    await m.ubahInfoTempo(conn, no, { catatan_tempo: catatan_tempo || null, jatuh_tempo: jatuh_tempo || null });
    return { no_pesanan: no, catatan_tempo: catatan_tempo || null, jatuh_tempo: jatuh_tempo || null, sisa_tagihan: sisa };
  });
}

module.exports = {
  daftar,
  simpanPembayaran,
  konfirmasi,
  buatQrisUlang,
  statusPembayaran,
  ubahTempo,
};
