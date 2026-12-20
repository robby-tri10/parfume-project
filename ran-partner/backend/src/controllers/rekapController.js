const svc = require('../services/rekapService');

async function harian(req, res, next) {
  try {
    res.json(await svc.lihatRekap(req.query.tanggal));
  } catch (e) {
    next(e);
  }
}

async function periode(req, res, next) {
  try {
    res.json(
      await svc.rekapPeriode({
        jenis: req.query.jenis || 'harian',
        tanggal: req.query.tanggal,
      })
    );
  } catch (e) {
    next(e);
  }
}

async function ekspor(req, res, next) {
  try {
    const { buffer, mime, filename } = await svc.ekspor({
      jenis: req.query.jenis || 'harian',
      tanggal: req.query.tanggal,
      format: req.query.format || 'pdf',
    });
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (e) {
    next(e);
  }
}

module.exports = { harian, periode, ekspor };
