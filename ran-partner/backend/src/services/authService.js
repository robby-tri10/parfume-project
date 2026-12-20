const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { withTransaction } = require('../config/db');
const model = require('../models/penggunaModel');
const audit = require('./auditService');
const { badRequest, unauthorized, forbidden, notFound, HttpError } = require('../utils/httpError');
const { teks, Pemeriksa } = require('../utils/validators');

// Hash pembanding agar waktu respons sama walau nama pengguna tidak ada
const HASH_PALSU = bcrypt.hashSync('tidak-dipakai', 10);

/** Sidik jari singkat dari hash kata sandi untuk membatalkan token lama saat kata sandi diganti. */
const sigSandi = (hash) => crypto.createHash('sha256').update(String(hash || '')).digest('hex').slice(0, 12);

/**
 * UC-01 Masuk ke Sistem. Urutan mengikuti sequence diagram SDD Gambar 3.2.
 * portal: 'kasir' atau 'pemilik' (halaman login yang dipakai, D-19). Peran tetap ditentukan akun.
 */
async function login({ nama_pengguna, kata_sandi, portal }) {
  const v = new Pemeriksa();
  const nama = teks(nama_pengguna);
  if (!nama) v.tambah('nama_pengguna', 'Nama pengguna wajib diisi');
  if (!kata_sandi) v.tambah('kata_sandi', 'Kata sandi wajib diisi');
  v.selesai();

  const akun = await model.cariByNamaPengguna(nama);
  if (!akun) {
    await bcrypt.compare(String(kata_sandi), HASH_PALSU);
    throw unauthorized();
  }
  if (akun.status_aktif !== 1) throw forbidden('Akun dinonaktifkan, hubungi pemilik'); // 5b
  if (akun.terkunci) {
    throw new HttpError(429, `Terlalu banyak percobaan, coba lagi dalam ${akun.sisa_menit} menit`); // 5c
  }

  const cocok = await bcrypt.compare(String(kata_sandi), akun.kata_sandi_hash);
  if (!cocok) {
    await model.catatGagal(akun.id_pengguna, env.maxPercobaanGagal, env.menitTunda);
    throw unauthorized(); // 5a: pesan umum
  }
  // Halaman login Pemilik menolak akun Kasir dan sebaliknya, dengan pesan umum (D-19)
  if ((portal === 'pemilik' || portal === 'kasir') && portal !== akun.peran) throw unauthorized();

  await model.catatBerhasil(akun.id_pengguna);
  const token = jwt.sign(
    { sub: akun.id_pengguna, peran: akun.peran, sv: sigSandi(akun.kata_sandi_hash) },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
  return {
    token,
    pengguna: { id: akun.id_pengguna, nama: akun.nama, nama_pengguna: akun.nama_pengguna, peran: akun.peran },
  };
}

/**
 * Ubah kata sandi akun sendiri (khusus Pemilik) dengan verifikasi kata sandi lama.
 * Token lama otomatis tidak berlaku karena sigSandi pada JWT tidak lagi cocok.
 */
async function ubahSandiSendiri(idPengguna, body = {}) {
  const lama = typeof body.kata_sandi_lama === 'string' ? body.kata_sandi_lama : '';
  const baru = typeof body.kata_sandi_baru === 'string' ? body.kata_sandi_baru : '';
  const konfirmasi = body.konfirmasi_kata_sandi !== undefined
    ? (typeof body.konfirmasi_kata_sandi === 'string' ? body.konfirmasi_kata_sandi : '')
    : '';

  const v = new Pemeriksa();
  if (!lama) v.tambah('kata_sandi_lama', 'Kata sandi lama wajib diisi');
  if (!baru || baru.length < 6) v.tambah('kata_sandi_baru', 'Kata sandi baru minimal 6 karakter');
  if (!konfirmasi) v.tambah('konfirmasi_kata_sandi', 'Konfirmasi kata sandi wajib diisi');
  else if (konfirmasi !== baru) v.tambah('konfirmasi_kata_sandi', 'Konfirmasi kata sandi tidak cocok');
  if (lama && baru && lama === baru) v.tambah('kata_sandi_baru', 'Kata sandi baru harus berbeda dari kata sandi lama');
  v.selesai();

  return withTransaction(async (conn) => {
    const [rows] = await conn.query(
      'SELECT id_pengguna, kata_sandi_hash, status_aktif FROM pengguna WHERE id_pengguna = ? FOR UPDATE',
      [idPengguna]
    );
    const akun = rows[0];
    if (!akun) throw notFound('Pengguna tidak ditemukan');
    if (akun.status_aktif !== 1) throw forbidden('Akun dinonaktifkan, hubungi pemilik');

    const cocok = await bcrypt.compare(lama, akun.kata_sandi_hash);
    if (!cocok) {
      throw badRequest('Kata sandi lama tidak sesuai', { kata_sandi_lama: 'Kata sandi lama tidak sesuai' });
    }

    const hashBaru = await bcrypt.hash(baru, 10);
    await model.ubahSandi(conn, idPengguna, hashBaru);
    await audit.catat(conn, {
      entitas: 'pengguna',
      id_entitas: idPengguna,
      alasan: 'Pemilik mengubah kata sandi akun sendiri',
      id_pengguna: idPengguna,
    });
    return { pesan: 'Kata sandi berhasil diubah, silakan masuk kembali' };
  });
}

module.exports = { login, ubahSandiSendiri, sigSandi };
