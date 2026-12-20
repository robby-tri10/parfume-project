const bcrypt = require('bcryptjs');
const { pool, withTransaction } = require('../config/db');
const m = require('../models/penggunaModel');
const audit = require('./auditService');
const { badRequest, conflict, notFound } = require('../utils/httpError');
const { teks, bulat, Pemeriksa, NAMA_PENGGUNA_RE, NO_WA_RE } = require('../utils/validators');

const NAMA_RE = /^[A-Za-zÀ-ÖØ-öø-ÿ .']+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const formatKode = (id) => `USR-${String(id).padStart(3, '0')}`;

function status01(val, bawaan = 1) {
  if (val === undefined || val === null || val === '') return bawaan;
  if (val === 1 || val === '1' || val === true || val === 'aktif') return 1;
  if (val === 0 || val === '0' || val === false || val === 'nonaktif') return 0;
  return NaN;
}

async function daftar(q = {}) {
  const res = await m.daftarPengguna({ cari: teks(q.cari), status: teks(q.status).toLowerCase() });
  return {
    ringkasan: res.ringkasan,
    pengguna: res.pengguna.map((u) => ({ ...u, kode_pengguna: formatKode(u.id_pengguna) })),
  };
}

async function detail(idRaw) {
  const id = bulat(idRaw);
  if (Number.isNaN(id) || id <= 0) throw badRequest('ID pengguna tidak valid');
  const u = await m.cariById(pool, id);
  if (!u) throw notFound('Pengguna tidak ditemukan');
  return { ...u, kode_pengguna: formatKode(u.id_pengguna) };
}

/** UC-02 Tambah Akun Kasir (hanya pemilik, peran dikunci 'kasir'). */
async function tambah(body, pelaku) {
  const v = new Pemeriksa();
  const nama = teks(body.nama);
  const nama_pengguna = teks(body.nama_pengguna);
  const kata_sandi = typeof body.kata_sandi === 'string' ? body.kata_sandi : '';
  const konfirmasi = body.konfirmasi_kata_sandi !== undefined
    ? (typeof body.konfirmasi_kata_sandi === 'string' ? body.konfirmasi_kata_sandi : '')
    : kata_sandi;
  const no_whatsapp = teks(body.no_whatsapp).replace(/[\s-]/g, '');
  const email = teks(body.email);
  const status_aktif = status01(body.status_aktif, 1);

  if (!nama) v.tambah('nama', 'Nama lengkap wajib diisi');
  else if (nama.length > 100 || !NAMA_RE.test(nama)) v.tambah('nama', 'Nama hanya boleh berisi huruf, spasi, titik, dan tanda petik');
  if (!nama_pengguna) v.tambah('nama_pengguna', 'Username wajib diisi');
  else if (!NAMA_PENGGUNA_RE.test(nama_pengguna)) v.tambah('nama_pengguna', 'Username 4-20 karakter (huruf, angka, titik, garis bawah, atau strip tanpa spasi)');
  if (!kata_sandi || kata_sandi.length < 6) v.tambah('kata_sandi', 'Kata sandi minimal 6 karakter');
  if (konfirmasi !== kata_sandi) v.tambah('konfirmasi_kata_sandi', 'Konfirmasi kata sandi tidak cocok');
  if (no_whatsapp && !NO_WA_RE.test(no_whatsapp)) v.tambah('no_whatsapp', 'Nomor WhatsApp tidak valid (contoh: 081234567890)');
  if (email && (email.length > 100 || !EMAIL_RE.test(email))) v.tambah('email', 'Format email tidak valid');
  if (Number.isNaN(status_aktif)) v.tambah('status_aktif', 'Status akun tidak valid');
  v.selesai();

  const hash = await bcrypt.hash(kata_sandi, 10);

  return withTransaction(async (conn) => {
    if (await m.cariDuplikatUsername(conn, nama_pengguna)) {
      throw conflict('Nama pengguna sudah dipakai', { nama_pengguna: 'Nama pengguna sudah dipakai' });
    }
    const id = await m.buatPengguna(conn, {
      nama, nama_pengguna, kata_sandi_hash: hash,
      no_whatsapp: no_whatsapp || null, email: email || null, status_aktif,
    });
    const baru = await m.cariById(conn, id);
    await audit.catat(conn, {
      entitas: 'pengguna',
      id_entitas: id,
      data_baru: { nama, nama_pengguna, peran: 'kasir', status_aktif },
      id_pengguna: pelaku.id,
    });
    return { ...baru, kode_pengguna: formatKode(id) };
  });
}

async function ubah(idRaw, body, pelaku) {
  const id = bulat(idRaw);
  if (Number.isNaN(id) || id <= 0) throw badRequest('ID pengguna tidak valid');

  const v = new Pemeriksa();
  const nama = teks(body.nama);
  const nama_pengguna = teks(body.nama_pengguna);
  const no_whatsapp = teks(body.no_whatsapp).replace(/[\s-]/g, '');
  const email = teks(body.email);
  const status_aktif = status01(body.status_aktif, 1);

  if (!nama) v.tambah('nama', 'Nama lengkap wajib diisi');
  else if (nama.length > 100 || !NAMA_RE.test(nama)) v.tambah('nama', 'Nama hanya boleh berisi huruf, spasi, titik, dan tanda petik');
  if (!nama_pengguna || !NAMA_PENGGUNA_RE.test(nama_pengguna)) v.tambah('nama_pengguna', 'Username 4-20 karakter tanpa spasi');
  if (no_whatsapp && !NO_WA_RE.test(no_whatsapp)) v.tambah('no_whatsapp', 'Nomor WhatsApp tidak valid');
  if (email && (email.length > 100 || !EMAIL_RE.test(email))) v.tambah('email', 'Format email tidak valid');
  if (Number.isNaN(status_aktif)) v.tambah('status_aktif', 'Status akun tidak valid');
  v.selesai();

  return withTransaction(async (conn) => {
    const lama = await m.cariById(conn, id);
    if (!lama) throw notFound('Pengguna tidak ditemukan');
    if (lama.peran === 'pemilik' && status_aktif === 0) {
      throw badRequest('Akun pemilik utama tidak dapat dinonaktifkan', { status_aktif: 'Akun pemilik tidak dapat dinonaktifkan' });
    }
    if (await m.cariDuplikatUsername(conn, nama_pengguna, id)) {
      throw conflict('Nama pengguna sudah dipakai', { nama_pengguna: 'Nama pengguna sudah dipakai' });
    }
    await m.ubahPengguna(conn, id, {
      nama, nama_pengguna, no_whatsapp: no_whatsapp || null, email: email || null, status_aktif,
    });
    const baru = await m.cariById(conn, id);
    await audit.catat(conn, {
      entitas: 'pengguna',
      id_entitas: id,
      data_lama: { nama: lama.nama, nama_pengguna: lama.nama_pengguna, no_whatsapp: lama.no_whatsapp, email: lama.email, status_aktif: lama.status_aktif },
      data_baru: { nama, nama_pengguna, no_whatsapp: no_whatsapp || null, email: email || null, status_aktif },
      id_pengguna: pelaku.id,
    });
    return { ...baru, kode_pengguna: formatKode(id) };
  });
}

async function aturUlangSandi(idRaw, body, pelaku) {
  const id = bulat(idRaw);
  if (Number.isNaN(id) || id <= 0) throw badRequest('ID pengguna tidak valid');
  const sandi = typeof body.kata_sandi_baru === 'string' ? body.kata_sandi_baru : '';
  const konfirmasi = body.konfirmasi_kata_sandi !== undefined
    ? (typeof body.konfirmasi_kata_sandi === 'string' ? body.konfirmasi_kata_sandi : '')
    : sandi;

  const v = new Pemeriksa();
  if (!sandi || sandi.length < 6) v.tambah('kata_sandi_baru', 'Kata sandi baru minimal 6 karakter');
  if (konfirmasi !== sandi) v.tambah('konfirmasi_kata_sandi', 'Konfirmasi kata sandi tidak cocok');
  v.selesai();

  const hash = await bcrypt.hash(sandi, 10);
  return withTransaction(async (conn) => {
    const lama = await m.cariById(conn, id);
    if (!lama) throw notFound('Pengguna tidak ditemukan');
    await m.ubahSandi(conn, id, hash);
    await audit.catat(conn, {
      entitas: 'pengguna',
      id_entitas: id,
      alasan: 'Atur ulang kata sandi',
      id_pengguna: pelaku.id,
    });
    return { id_pengguna: id, kode_pengguna: formatKode(id) };
  });
}

module.exports = { daftar, detail, tambah, ubah, aturUlangSandi };
