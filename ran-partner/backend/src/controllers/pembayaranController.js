const s = require('../services/pembayaranService');

exports.daftar = async (req, res) => res.json(await s.daftar(req.query));
exports.simpan = async (req, res) => res.status(201).json({ pesan: 'Pembayaran berhasil dicatat', ...(await s.simpanPembayaran(req.params.no, req.body || {}, req.pengguna)) });
exports.konfirmasi = async (req, res) => res.json({ pesan: 'Pembayaran berhasil dikonfirmasi', ...(await s.konfirmasi(req.params.id, req.pengguna)) });
exports.qrisUlang = async (req, res) => res.status(201).json({ pesan: 'Kode QRIS baru dibuat', ...(await s.buatQrisUlang(req.params.no, req.pengguna)) });
exports.status = async (req, res) => res.json(await s.statusPembayaran(req.params.no));
exports.ubahTempo = async (req, res) => res.json({ pesan: 'Informasi tempo diperbarui', ...(await s.ubahTempo(req.params.no, req.body || {})) });
