const s = require('../services/midtransService');

exports.buatPermintaan = async (req, res) =>
  res.status(201).json({ pesan: 'Permintaan pembayaran Midtrans dibuat', ...(await s.buatPermintaanMidtrans(req.params.no, req.body || {}, req.pengguna)) });

exports.notifikasi = async (req, res) => res.json(await s.terimaNotifikasi(req.body || {}));
exports.log = async (_req, res) => res.json(await s.daftarLog());
