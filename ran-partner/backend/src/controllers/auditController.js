const s = require('../services/auditService');

exports.daftar = async (req, res) => res.json(await s.daftar(req.query));
