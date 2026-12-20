const s = require('../services/pengeluaranService');

exports.daftar = async (req, res) => res.json(await s.daftar(req.query));
exports.simpan = async (req, res) => res.status(201).json({ pesan: 'Pengeluaran berhasil dicatat', ...(await s.simpan(req.body || {}, req.pengguna)) });
exports.ubahStatus = async (req, res) => res.json({ pesan: 'Status pengeluaran diperbarui', ...(await s.ubahStatus(req.params.id, req.body || {}, req.pengguna)) });
exports.ubah = async (req, res) => res.json({ pesan: 'Pengeluaran berhasil diperbarui', ...(await s.ubah(req.params.id, req.body || {}, req.pengguna)) });
exports.hapus = async (req, res) => res.json({ pesan: 'Pengeluaran berhasil dihapus', ...(await s.hapus(req.params.id, req.pengguna)) });
