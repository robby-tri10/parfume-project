const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });

const isTest = process.env.NODE_ENV === 'test';

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isTest,
  port: Number(process.env.PORT || 5000),
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    // Pengujian otomatis memakai basis data terpisah agar data asli aman
    database: isTest ? (process.env.DB_NAME_TEST || 'ran_partner_test') : (process.env.DB_NAME || 'ran_partnerrr'),
    ssl: process.env.DB_SSL === 'true',
  },
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30m',
  appBaseUrl:
    process.env.APP_BASE_URL ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:5173'),
  // Aturan penundaan login (SDD D-05)
  maxPercobaanGagal: 5,
  menitTunda: 5,
  // Konfigurasi Midtrans (UC-08, SDD D-10 & 10.3)
  midtransServerKey: process.env.MIDTRANS_SERVER_KEY || (isTest ? 'SB-Mid-server-uji-ran-partner' : ''),
  midtransIsProduction: process.env.MIDTRANS_IS_PRODUCTION === 'true',
  // Konfigurasi usaha dan rekening tujuan transfer (SDD D-21)
  usaha: {
    nama: process.env.NAMA_USAHA || 'RAN Partner',
    kontak: process.env.KONTAK_USAHA || '',
    bankTujuan: process.env.BANK_TUJUAN || 'BCA',
    noRekening: process.env.NO_REKENING || '-',
    atasNama: process.env.ATAS_NAMA || 'RAN Partner',
  },
};

if (!env.jwtSecret || env.jwtSecret.length < 16) {
  if (isTest) env.jwtSecret = 'rahasia-khusus-pengujian-otomatis';
  else {
    console.error('JWT_SECRET belum diisi atau terlalu pendek. Isi pada berkas .env (lihat .env.example).');
    process.exit(1);
  }
}
module.exports = env;
