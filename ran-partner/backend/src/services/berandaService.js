const { pool } = require('../config/db');
const stok = require('../models/stokModel');
const produk = require('../models/produkModel');
const pesananModel = require('../models/pesananModel');
const rekapModel = require('../models/rekapModel');

const SINGKAT_HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function ymdDariDate(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Beranda sesuai peran (UC-01, L-02).
 * Menyediakan ringkasan stok, produk, transaksi, pembayaran tertunda, aktivitas terbaru,
 * serta ringkasan kinerja usaha & tren 7 hari untuk Pemilik (Sprint 3).
 */
async function ringkasan(pengguna) {
  await pesananModel.kedaluwarsakanQris(pool);

  const now = new Date();
  const hariIniPrefix = ymdDariDate(now);
  const awalBulan = `${hariIniPrefix.slice(0, 7)}-01`;

  const [s, p, daftarSemua, [[pengHariIni]], [[bayarGagal]]] = await Promise.all([
    stok.ringkasanStok(),
    produk.ringkasanProduk(),
    pesananModel.daftarPesanan({}),
    pool.query(
      `SELECT COALESCE(SUM(jumlah), 0) AS total_pengeluaran
         FROM pengeluaran WHERE tanggal = CURDATE()`
    ),
    pool.query(
      `SELECT COUNT(DISTINCT no_pesanan) AS jumlah_gagal
         FROM pembayaran WHERE status = 'gagal'`
    ),
  ]);

  const aktif = daftarSemua.filter((o) => o.status_pesanan !== 'dibatalkan');
  const pesananHariIni = aktif.filter((o) => String(o.tanggal).startsWith(hariIniPrefix));

  // Penjualan harian dihitung dari subtotal barang (total - ongkos_kirim) per SDD D-22
  const penjualanHariIni = pesananHariIni.reduce(
    (sum, o) => sum + Math.max(0, Number(o.total) - Number(o.ongkos_kirim || 0)),
    0
  );
  const keuntunganHariIni = pesananHariIni.reduce((sum, o) => sum + Number(o.keuntungan || 0), 0);

  const menungguPembayaran = aktif.filter(
    (o) => Number(o.status_bayar) === 0 && (o.status_tampilan === 'menunggu_pembayaran' || o.status_tampilan === 'menunggu_konfirmasi')
  ).length;
  const belumLunas = aktif.filter(
    (o) => Number(o.status_bayar) === 0 && o.status_tampilan === 'belum_lunas'
  ).length;

  let kinerja_usaha = null;
  let tren_7_hari = [];

  if (pengguna.peran === 'pemilik') {
    const hari7 = Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(now);
      d.setDate(now.getDate() - (6 - idx));
      const ymd = ymdDariDate(d);
      return {
        tanggal: ymd,
        label: `${SINGKAT_HARI[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`,
      };
    });

    const [rekapHariIni, rekapBulanIni, ...titikTren] = await Promise.all([
      rekapModel.ambilRingkasanRentang(hariIniPrefix, hariIniPrefix, { sertakanDetail: false }),
      rekapModel.ambilRingkasanRentang(awalBulan, hariIniPrefix, { sertakanDetail: false }),
      ...hari7.map((h) => rekapModel.ambilRingkasanRentang(h.tanggal, h.tanggal, { sertakanDetail: false })),
    ]);

    const pesananSelesai = aktif.filter((o) => o.status_pesanan === 'selesai').length;
    kinerja_usaha = {
      hari_ini: rekapHariIni,
      bulan_ini: rekapBulanIni,
      pesanan_selesai: pesananSelesai,
    };
    tren_7_hari = hari7.map((h, idx) => ({
      tanggal: h.tanggal,
      label: h.label,
      penjualan: titikTren[idx].penjualan,
      keuntungan: titikTren[idx].untung,
    }));
  }

  return {
    peran: pengguna.peran,
    stok: s,
    produk: p,
    hari_ini: {
      transaksi: pesananHariIni.length,
      penjualan: penjualanHariIni,
      keuntungan: keuntunganHariIni,
      pengeluaran: Number(pengHariIni.total_pengeluaran || 0),
    },
    ringkasan_pembayaran: {
      menunggu_pembayaran: menungguPembayaran,
      belum_lunas: belumLunas,
      pembayaran_gagal: Number(bayarGagal.jumlah_gagal || 0),
      total_tertunda: menungguPembayaran + belumLunas,
    },
    aktivitas_terbaru: daftarSemua.slice(0, 5).map((o) => ({
      no_pesanan: o.no_pesanan,
      tanggal: o.tanggal,
      nama_pembeli: o.nama_pembeli,
      total: Number(o.total),
      tipe: o.tipe,
      metode_bayar: o.metode_bayar,
      status_bayar: o.status_bayar,
      status_tampilan: o.status_tampilan,
      status_pesanan: o.status_pesanan,
    })),
    ...(kinerja_usaha ? { kinerja_usaha, tren_7_hari } : {}),
  };
}

module.exports = { ringkasan };
