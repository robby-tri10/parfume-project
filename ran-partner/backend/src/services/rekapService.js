const rekapModel = require('../models/rekapModel');
const { buatPdfRekap } = require('../utils/pdfWriter');
const { buatXlsxRekap } = require('../utils/xlsxWriter');
const { badRequest } = require('../utils/httpError');

function formatYmd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseYmd(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(str || ''))) {
    throw badRequest('Format tanggal harus YYYY-MM-DD.');
  }
  const [y, m, d] = str.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
    throw badRequest('Tanggal tidak valid.');
  }
  return dt;
}

function pastikanTidakMasaDepan(tanggalStr) {
  const tgl = tanggalStr || formatYmd(new Date());
  parseYmd(tgl);
  const hariIni = formatYmd(new Date());
  if (tgl > hariIni) {
    throw badRequest('Tanggal rekap tidak boleh melebihi hari ini.');
  }
  return tgl;
}

const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const SINGKAT_BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const SINGKAT_HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

async function lihatRekap(tanggalInput) {
  const tanggal = pastikanTidakMasaDepan(tanggalInput);
  const data = await rekapModel.ambilRingkasanRentang(tanggal, tanggal, { sertakanDetail: true });
  return {
    tanggal,
    label_periode: `Harian (${tanggal})`,
    ...data,
  };
}

async function rekapPeriode({ jenis = 'harian', tanggal: tanggalInput } = {}) {
  const jenisValid = ['harian', 'mingguan', 'bulanan', 'tahunan'];
  if (!jenisValid.includes(jenis)) {
    throw badRequest('Jenis periode harus harian, mingguan, bulanan, atau tahunan.');
  }

  const tanggal = pastikanTidakMasaDepan(tanggalInput);
  const dt = parseYmd(tanggal);

  let mulai = tanggal;
  let sampai = tanggal;
  let label_periode = `Harian (${tanggal})`;
  const titik = [];

  if (jenis === 'harian') {
    mulai = tanggal;
    sampai = tanggal;
    label_periode = `Harian (${tanggal})`;
    for (let i = 6; i >= 0; i--) {
      const d = new Date(dt);
      d.setDate(dt.getDate() - i);
      const ymd = formatYmd(d);
      titik.push({
        label: `${SINGKAT_HARI[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`,
        mulai: ymd,
        sampai: ymd,
      });
    }
  } else if (jenis === 'mingguan') {
    const hariKe = (dt.getDay() + 6) % 7; // Senin = 0 .. Minggu = 6
    const senin = new Date(dt);
    senin.setDate(dt.getDate() - hariKe);
    const minggu = new Date(senin);
    minggu.setDate(senin.getDate() + 6);
    mulai = formatYmd(senin);
    sampai = formatYmd(minggu);
    label_periode = `Mingguan (${mulai} s/d ${sampai})`;
    for (let i = 0; i < 7; i++) {
      const d = new Date(senin);
      d.setDate(senin.getDate() + i);
      const ymd = formatYmd(d);
      titik.push({
        label: `${SINGKAT_HARI[d.getDay()]} ${d.getDate()}`,
        mulai: ymd,
        sampai: ymd,
      });
    }
  } else if (jenis === 'bulanan') {
    const y = dt.getFullYear();
    const m = dt.getMonth();
    const akhirBulan = new Date(y, m + 1, 0).getDate();
    mulai = formatYmd(new Date(y, m, 1));
    sampai = formatYmd(new Date(y, m, akhirBulan));
    label_periode = `Bulanan (${NAMA_BULAN[m]} ${y})`;
    const rentangMinggu = [
      [1, 7],
      [8, 14],
      [15, 21],
      [22, akhirBulan],
    ];
    rentangMinggu.forEach(([a, b], idx) => {
      titik.push({
        label: `Minggu ${idx + 1} (${a}-${b})`,
        mulai: formatYmd(new Date(y, m, a)),
        sampai: formatYmd(new Date(y, m, b)),
      });
    });
  } else if (jenis === 'tahunan') {
    const y = dt.getFullYear();
    mulai = `${y}-01-01`;
    sampai = `${y}-12-31`;
    label_periode = `Tahunan (${y})`;
    for (let m = 0; m < 12; m++) {
      const last = new Date(y, m + 1, 0).getDate();
      titik.push({
        label: SINGKAT_BULAN[m],
        mulai: formatYmd(new Date(y, m, 1)),
        sampai: formatYmd(new Date(y, m, last)),
      });
    }
  }

  const [utama, grafik] = await Promise.all([
    rekapModel.ambilRingkasanRentang(mulai, sampai, { sertakanDetail: true }),
    Promise.all(
      titik.map(async (t) => {
        const g = await rekapModel.ambilRingkasanRentang(t.mulai, t.sampai, { sertakanDetail: false });
        return {
          label: t.label,
          mulai: t.mulai,
          sampai: t.sampai,
          penjualan: g.penjualan,
          modal: g.modal,
          pengeluaran_lain: g.pengeluaran_lain,
          total_pengeluaran: g.total_pengeluaran,
          untung: g.untung,
          jumlah_transaksi: g.jumlah_transaksi,
        };
      })
    ),
  ]);

  return {
    jenis,
    tanggal,
    label_periode,
    ...utama,
    grafik,
  };
}

async function ekspor({ jenis = 'harian', tanggal, format = 'pdf' } = {}) {
  const fmt = String(format || 'pdf').toLowerCase();
  if (!['pdf', 'excel', 'xlsx'].includes(fmt)) {
    throw badRequest('Format ekspor harus pdf atau excel.');
  }

  const rekap = jenis === 'harian'
    ? await lihatRekap(tanggal)
    : await rekapPeriode({ jenis, tanggal });

  if (fmt === 'pdf') {
    return {
      buffer: buatPdfRekap(rekap),
      mime: 'application/pdf',
      filename: `Rekap-RAN-Partner-${jenis}-${rekap.tanggal}.pdf`,
    };
  }

  return {
    buffer: buatXlsxRekap(rekap),
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    filename: `Rekap-RAN-Partner-${jenis}-${rekap.tanggal}.xlsx`,
  };
}

module.exports = { lihatRekap, rekapPeriode, ekspor };
