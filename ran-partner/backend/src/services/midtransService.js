const crypto = require('crypto');
const env = require('../config/env');
const { pool, withTransaction } = require('../config/db');
const m = require('../models/midtransModel');
const pesananModel = require('../models/pesananModel');
const pembayaranModel = require('../models/pembayaranModel');
const { formatMysqlDatetime } = require('./pesananService');
const { badRequest, conflict, notFound, unauthorized } = require('../utils/httpError');
const { teks, bulat } = require('../utils/validators');

function buatSignatureMidtrans({ order_id, status_code, gross_amount, serverKey }) {
  return crypto
    .createHash('sha512')
    .update(`${order_id}${status_code}${gross_amount}${serverKey}`)
    .digest('hex');
}

function verifikasiSignature(n, serverKey) {
  if (!serverKey || !n || !n.order_id || !n.status_code || n.gross_amount === undefined || !n.signature_key) {
    return false;
  }
  const expected = buatSignatureMidtrans({
    order_id: String(n.order_id),
    status_code: String(n.status_code),
    gross_amount: String(n.gross_amount),
    serverKey,
  });
  const a = Buffer.from(String(n.signature_key).toLowerCase(), 'utf8');
  const b = Buffer.from(expected.toLowerCase(), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Memanggil Midtrans Core API QRIS bila server key produksi/sandbox terpasang, atau mode simulasi lokal. */
async function panggilCoreApiQris({ no_pesanan, jumlah }) {
  const key = env.midtransServerKey;
  if (!key || key.startsWith('SB-Mid-server-uji-')) {
    return {
      mode: 'simulasi',
      qr_string: `00020101021226580016ID.CO.RANPARTNER.WWW0215${no_pesanan}5303360540${jumlah}5802ID5911RAN PARTNER6304`,
      actions: [],
    };
  }
  const baseUrl = env.midtransIsProduction
    ? 'https://api.midtrans.com/v2/charge'
    : 'https://api.sandbox.midtrans.com/v2/charge';
  const auth = Buffer.from(`${key}:`).toString('base64');
  const resp = await fetch(baseUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Basic ${auth}`,
    },
    body: JSON.stringify({
      payment_type: 'qris',
      transaction_details: {
        order_id: no_pesanan,
        gross_amount: jumlah,
      },
    }),
  });
  const json = await resp.json();
  if (!resp.ok || (json.status_code && !['200', '201'].includes(String(json.status_code)))) {
    throw badRequest(json.status_message || 'Gagal membuat permintaan QRIS ke Midtrans');
  }
  return {
    mode: env.midtransIsProduction ? 'produksi' : 'sandbox',
    qr_string: json.qr_string || '',
    actions: json.actions || [],
  };
}

/**
 * UC-07 / UC-08 Buat permintaan QRIS Midtrans (KF-20).
 */
async function buatPermintaanMidtrans(no_pesanan, body, pengguna) {
  const no = teks(no_pesanan);
  const reqJumlah = body.jumlah !== undefined && body.jumlah !== '' ? bulat(body.jumlah) : null;
  if (reqJumlah !== null && (Number.isNaN(reqJumlah) || reqJumlah <= 0)) {
    throw badRequest('Jumlah pembayaran harus lebih dari 0', { jumlah: 'Jumlah tidak valid' });
  }

  return withTransaction(async (conn) => {
    const pesanan = await pesananModel.kunciPesanan(conn, no);
    if (!pesanan) throw notFound('Pesanan tidak ditemukan');
    if (pesanan.status_pesanan === 'dibatalkan') throw badRequest('Pesanan sudah dibatalkan');

    const totalDibayar = await pembayaranModel.totalBerhasil(conn, no);
    const sisa = Math.max(0, Number(pesanan.total) - totalDibayar);
    if (Number(pesanan.status_bayar) === 1 || sisa <= 0) throw conflict('Pesanan sudah lunas');

    const jumlah = reqJumlah !== null ? Math.min(reqJumlah, sisa) : sisa;
    const mid = await panggilCoreApiQris({ no_pesanan: no, jumlah });

    await pembayaranModel.gagalkanMenungguLain(conn, no);
    const kedaluwarsa = new Date(Date.now() + 15 * 60 * 1000);
    const id_pembayaran = await pembayaranModel.buatPembayaran(conn, {
      no_pesanan: no,
      metode: 'qris',
      jumlah,
      sumber: 'manual',
      status: 'menunggu',
      kedaluwarsa_pada: formatMysqlDatetime(kedaluwarsa),
      id_pengguna: pengguna.id,
    });

    return {
      id_pembayaran,
      no_pesanan: no,
      jumlah,
      kedaluwarsa_pada: formatMysqlDatetime(kedaluwarsa),
      mode: mid.mode,
      qr_string: mid.qr_string,
      actions: mid.actions,
    };
  });
}

/**
 * UC-08 Terima Notifikasi Midtrans (SDD Pseudocode 7.2, D-10, KNF-11).
 * - Verifikasi signature key SHA512
 * - Idempoten berdasarkan transaction_id / referensi_midtrans
 * - Mencatat seluruh hasil ke log_notifikasi
 */
async function terimaNotifikasi(payload) {
  const n = payload && typeof payload === 'object' ? payload : {};
  const orderId = n.order_id ? String(n.order_id) : null;

  if (!verifikasiSignature(n, env.midtransServerKey)) {
    await m.catatLog(pool, { order_id: orderId, payload: n, hasil: 'tidak_valid' });
    throw unauthorized('Signature notifikasi Midtrans tidak valid');
  }

  const refMidtrans = n.transaction_id ? String(n.transaction_id) : (orderId ? `${orderId}-${n.status_code}` : null);
  const statusTx = String(n.transaction_status || '').toLowerCase();
  const fraud = String(n.fraud_status || '').toLowerCase();

  return withTransaction(async (conn) => {
    const duplikat = await m.cariByReferensi(conn, refMidtrans);
    if (duplikat) {
      await m.catatLog(conn, { order_id: orderId, payload: n, hasil: 'ganda' });
      return { status: 'ok', hasil: 'ganda' };
    }

    const pesanan = orderId ? await pesananModel.kunciPesanan(conn, orderId) : null;
    if (!pesanan || Number(pesanan.status_bayar) === 1 || pesanan.status_pesanan === 'dibatalkan') {
      await m.catatLog(conn, { order_id: orderId, payload: n, hasil: 'diabaikan' });
      return { status: 'ok', hasil: 'diabaikan' };
    }

    const totalDibayar = await pembayaranModel.totalBerhasil(conn, pesanan.no_pesanan);
    const sisa = Math.max(0, Number(pesanan.total) - totalDibayar);

    const isSukses =
      statusTx === 'settlement' ||
      (statusTx === 'capture' && (!fraud || fraud === 'accept'));
    const isGagal = ['expire', 'cancel', 'deny', 'failure'].includes(statusTx);

    if (isSukses) {
      const nominalNotif = Math.round(Number(n.gross_amount || 0));
      if (nominalNotif <= 0 || sisa <= 0) {
        await m.catatLog(conn, { order_id: orderId, payload: n, hasil: 'diabaikan' });
        return { status: 'ok', hasil: 'diabaikan' };
      }
      const jumlahMasuk = Math.min(nominalNotif, sisa);
      const menunggu = await m.cariMenungguQris(conn, pesanan.no_pesanan);

      if (menunggu) {
        await conn.query(
          `UPDATE pembayaran
              SET jumlah = ?, sumber = 'otomatis', status = 'berhasil',
                  referensi_midtrans = ?, tanggal = NOW()
            WHERE id_pembayaran = ?`,
          [jumlahMasuk, refMidtrans, menunggu.id_pembayaran]
        );
      } else {
        await pembayaranModel.buatPembayaran(conn, {
          no_pesanan: pesanan.no_pesanan,
          metode: 'qris',
          jumlah: jumlahMasuk,
          sumber: 'otomatis',
          status: 'berhasil',
          referensi_midtrans: refMidtrans,
          id_pengguna: null,
        });
      }

      const sisaBaru = Math.max(0, Number(pesanan.total) - (totalDibayar + jumlahMasuk));
      if (sisaBaru === 0) {
        await pembayaranModel.setStatusBayarPesanan(conn, pesanan.no_pesanan, 1);
        await pembayaranModel.gagalkanMenungguLain(conn, pesanan.no_pesanan);
      }
      await m.catatLog(conn, { order_id: orderId, payload: n, hasil: 'diproses' });
      return { status: 'ok', hasil: 'diproses', status_bayar: sisaBaru === 0 ? 1 : 0 };
    }

    if (isGagal) {
      await pembayaranModel.gagalkanMenungguLain(conn, pesanan.no_pesanan);
      await m.catatLog(conn, { order_id: orderId, payload: n, hasil: 'diproses' });
      return { status: 'ok', hasil: 'diproses', status_bayar: 0 };
    }

    // Status pending / lainnya
    await m.catatLog(conn, { order_id: orderId, payload: n, hasil: 'diabaikan' });
    return { status: 'ok', hasil: 'diabaikan' };
  });
}

async function daftarLog() {
  return { log: await m.daftarLog(50) };
}

module.exports = {
  buatSignatureMidtrans,
  verifikasiSignature,
  buatPermintaanMidtrans,
  terimaNotifikasi,
  daftarLog,
};
