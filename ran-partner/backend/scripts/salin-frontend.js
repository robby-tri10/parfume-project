// Menyalin hasil build frontend (frontend/dist) ke backend/public untuk hosting satu server
const fs = require('fs');
const path = require('path');

const asal = path.join(__dirname, '..', '..', 'frontend', 'dist');
const tujuan = path.join(__dirname, '..', 'public');

if (!fs.existsSync(asal)) {
  console.error('Folder frontend/dist tidak ditemukan. Jalankan `npm run build` di folder frontend terlebih dahulu.');
  process.exit(1);
}

fs.rmSync(tujuan, { recursive: true, force: true });
fs.cpSync(asal, tujuan, { recursive: true });
console.log(`Berhasil menyalin build frontend ke ${tujuan}`);
