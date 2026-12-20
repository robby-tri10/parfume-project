const svc = require('../services/buktiService');

async function detailByNo(req, res, next) {
  try {
    res.json(await svc.ambilBuktiByNo(req.params.no));
  } catch (e) {
    next(e);
  }
}

async function detailByToken(req, res, next) {
  try {
    res.json(await svc.ambilBuktiByToken(req.params.token));
  } catch (e) {
    next(e);
  }
}

async function pdfByNo(req, res, next) {
  try {
    const { buffer, filename } = await svc.unduhPdfByNo(req.params.no);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (e) {
    next(e);
  }
}

async function pdfByToken(req, res, next) {
  try {
    const { buffer, filename } = await svc.unduhPdfByToken(req.params.token);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (e) {
    next(e);
  }
}

module.exports = { detailByNo, detailByToken, pdfByNo, pdfByToken };
