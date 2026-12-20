const s = require('../services/penggunaService');

exports.daftar = async (req, res) => res.json(await s.daftar(req.query));
exports.detail = async (req, res) => res.json(await s.detail(req.params.id));
exports.tambah = async (req, res) => res.status(201).json({ pesan: 'Akun kasir berhasil ditambahkan', ...(await s.tambah(req.body || {}, req.pengguna)) });
exports.ubah = async (req, res) => res.json({ pesan: 'Data pengguna berhasil diperbarui', ...(await s.ubah(req.params.id, req.body || {}, req.pengguna)) });
exports.sandi = async (req, res) => res.json({ pesan: 'Kata sandi berhasil diatur ulang', ...(await s.aturUlangSandi(req.params.id, req.body || {}, req.pengguna)) });
