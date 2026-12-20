const { pool } = require('../config/db');
const m = require('../models/pengeluaranModel');
const audit = require('./auditService');
const { badRequest, notFound } = require('../utils/httpError');
const { teks, bulat, Pemeriksa, tanggalValid } = require('../utils/validators');

function status01(val, bawaan = 1) {
  if (val === undefined || val === null || val === '') return bawaan;
  if (val === 1 || val === '1' || val === true || val === 'lunas') return 1;
  if (val === 0 || val === '0' || val === false || val === 'belum_lunas') return 0;
  return NaN;
}

function validasiPengeluaran(body) {
  const v = new Pemeriksa();
  const tanggal = teks(body.tanggal);
  const keperluan = teks(body.keperluan);
  const keterangan = teks(body.keterangan);
  const jumlah = bulat(body.jumlah);
  const status_bayar = status01(body.status_bayar, 1);

  if (!tanggal || !tanggalValid(tanggal)) v.tambah('tanggal', 'Tanggal wajib diisi dengan format yang valid');
  if (!keperluan) v.tambah('keperluan', 'Keperluan pengeluaran wajib diisi');
  else if (keperluan.length > 100) v.tambah('keperluan', 'Keperluan maksimal 100 karakter');
  if (keterangan.length > 255) v.tambah('keterangan', 'Keterangan maksimal 255 karakter');
  if (Number.isNaN(jumlah) || jumlah <= 0) v.tambah('jumlah', 'Nominal pengeluaran harus lebih dari 0');
  if (Number.isNaN(status_bayar)) v.tambah('status_bayar', 'Status pembayaran tidak valid');
  v.selesai();

  return { tanggal, keperluan, keterangan: keterangan || null, jumlah, status_bayar };
}

async function daftar(q = {}) {
  return m.daftarPengeluaran({
    tanggal: teks(q.tanggal),
    mulai: teks(q.mulai),
    sampai: teks(q.sampai),
    status: teks(q.status).toLowerCase(),
    cari: teks(q.cari),
  });
}

/** UC-10 Catat Pengeluaran (KF-22). Dapat diakses Kasir & Pemilik (D-20). */
async function simpan(body, pengguna) {
  const data = validasiPengeluaran(body);
  const id = await m.buatPengeluaran(pool, { ...data, id_pengguna: pengguna.id });
  const item = await m.cariPengeluaran(pool, id);
  return { id_pengeluaran: id, ...item };
}

async function ubahStatus(idRaw, body, pengguna) {
  const id = bulat(idRaw);
  if (Number.isNaN(id) || id <= 0) throw badRequest('ID pengeluaran tidak valid');
  const status_bayar = status01(body.status_bayar, NaN);
  if (Number.isNaN(status_bayar)) throw badRequest('Pilih status Belum Lunas atau Lunas', { status_bayar: 'Status tidak valid' });

  const ada = await m.cariPengeluaran(pool, id);
  if (!ada) throw notFound('Data pengeluaran tidak ditemukan');

  await m.ubahStatusPengeluaran(pool, id, status_bayar);
  const baru = await m.cariPengeluaran(pool, id);
  if (pengguna?.id) {
    await audit.catat(pool, {
      entitas: 'pengeluaran',
      id_entitas: id,
      data_lama: { status_bayar: ada.status_bayar },
      data_baru: { status_bayar: baru.status_bayar },
      id_pengguna: pengguna.id,
    });
  }
  return baru;
}

async function ubah(idRaw, body, pengguna) {
  const id = bulat(idRaw);
  if (Number.isNaN(id) || id <= 0) throw badRequest('ID pengeluaran tidak valid');
  const ada = await m.cariPengeluaran(pool, id);
  if (!ada) throw notFound('Data pengeluaran tidak ditemukan');

  const data = validasiPengeluaran({ status_bayar: ada.status_bayar, ...body });
  await m.ubahPengeluaran(pool, id, data);
  const baru = await m.cariPengeluaran(pool, id);
  if (pengguna?.id) {
    await audit.catat(pool, {
      entitas: 'pengeluaran',
      id_entitas: id,
      data_lama: { tanggal: ada.tanggal, keperluan: ada.keperluan, jumlah: ada.jumlah, status_bayar: ada.status_bayar },
      data_baru: { tanggal: baru.tanggal, keperluan: baru.keperluan, jumlah: baru.jumlah, status_bayar: baru.status_bayar },
      id_pengguna: pengguna.id,
    });
  }
  return baru;
}

async function hapus(idRaw, pengguna) {
  const id = bulat(idRaw);
  if (Number.isNaN(id) || id <= 0) throw badRequest('ID pengeluaran tidak valid');
  const ada = await m.cariPengeluaran(pool, id);
  if (!ada) throw notFound('Data pengeluaran tidak ditemukan');
  await m.hapusPengeluaran(pool, id);
  if (pengguna?.id) {
    await audit.catat(pool, {
      entitas: 'pengeluaran',
      id_entitas: id,
      data_lama: { tanggal: ada.tanggal, keperluan: ada.keperluan, jumlah: ada.jumlah },
      data_baru: null,
      alasan: 'Hapus catatan pengeluaran',
      id_pengguna: pengguna.id,
    });
  }
  return { id_pengeluaran: id };
}

module.exports = { daftar, simpan, ubahStatus, ubah, hapus };
