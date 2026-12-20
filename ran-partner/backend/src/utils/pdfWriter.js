/**
 * Generator PDF 1.4 ringan tanpa dependensi eksternal untuk Bukti Transaksi dan Ekspor Rekap (KF-21, KF-26).
 * Menggunakan font standar PDF Helvetica dan Helvetica-Bold (ukuran A4 595x842 pt).
 */

function bersihkanTeksPdf(val) {
  return String(val ?? '')
    .replace(/×/g, 'x')
    .replace(/•/g, '-')
    .replace(/–|—/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function susunDokumenPdf(halamanList) {
  // Objek 1: Catalog, 2: Pages, 3: Font Regular, 4: Font Bold
  // Lalu per halaman: Content Stream + Page Object
  const objek = [];
  const tambahObj = (isi) => {
    objek.push(isi);
    return objek.length; // 1-based ID
  };

  tambahObj(''); // placeholder 1 Catalog
  tambahObj(''); // placeholder 2 Pages
  const idFontReg = tambahObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const idFontBold = tambahObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  const pageIds = [];
  for (const perintah of halamanList) {
    const streamStr = perintah.join('\n');
    const len = Buffer.byteLength(streamStr, 'latin1');
    const idContent = tambahObj(`<< /Length ${len} >>\nstream\n${streamStr}\nendstream`);
    const idPage = tambahObj(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${idFontReg} 0 R /F2 ${idFontBold} 0 R >> >> /Contents ${idContent} 0 R >>`
    );
    pageIds.push(idPage);
  }

  objek[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objek[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  const chunks = ['%PDF-1.4\n'];
  const offsets = [0];
  let cursor = Buffer.byteLength(chunks[0], 'latin1');

  for (let i = 0; i < objek.length; i++) {
    offsets.push(cursor);
    const blok = `${i + 1} 0 obj\n${objek[i]}\nendobj\n`;
    chunks.push(blok);
    cursor += Buffer.byteLength(blok, 'latin1');
  }

  const xrefPos = cursor;
  chunks.push(`xref\n0 ${objek.length + 1}\n`);
  chunks.push('0000000000 65535 f \n');
  for (let i = 1; i <= objek.length; i++) {
    chunks.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  chunks.push(`trailer\n<< /Size ${objek.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

  return Buffer.from(chunks.join(''), 'latin1');
}

class KanvasPdf {
  constructor() {
    this.halaman = [[]];
    this.y = 790;
  }
  baris() {
    return this.halaman[this.halaman.length - 1];
  }
  cekHalamanBaru(tinggi = 20) {
    if (this.y - tinggi < 55) {
      this.halaman.push([]);
      this.y = 790;
    }
  }
  teks(x, text, { size = 10, bold = false, color = '0.1 0.1 0.1' } = {}) {
    const f = bold ? 'F2' : 'F1';
    this.baris().push(`BT /${f} ${size} Tf ${color} rg ${x} ${this.y} Td (${bersihkanTeksPdf(text)}) Tj ET`);
  }
  teksKanan(xKanan, text, { size = 10, bold = false, color = '0.1 0.1 0.1' } = {}) {
    const s = String(text ?? '');
    const estWidth = s.length * size * 0.52;
    this.teks(Math.max(45, Math.round(xKanan - estWidth)), s, { size, bold, color });
  }
  garis(x1 = 45, x2 = 550) {
    this.baris().push(`0.75 w 0.8 0.72 0.5 RG ${x1} ${this.y} m ${x2} ${this.y} l S`);
  }
  turun(px = 16) {
    this.y -= px;
    this.cekHalamanBaru(24);
  }
  toBuffer() {
    return susunDokumenPdf(this.halaman);
  }
}

const rp = (n) => 'Rp' + Number(n || 0).toLocaleString('id-ID');

function buatPdfBukti(b) {
  const pdf = new KanvasPdf();
  pdf.teks(45, b.usaha?.nama || 'RAN PARTNER', { size: 18, bold: true, color: '0.55 0.42 0.12' });
  pdf.teksKanan(550, 'BUKTI TRANSAKSI', { size: 12, bold: true });
  pdf.turun(16);
  if (b.usaha?.kontak) {
    pdf.teks(45, `Kontak Usaha: ${b.usaha.kontak}`, { size: 9, color: '0.4 0.4 0.4' });
  }
  pdf.teksKanan(550, b.no_pesanan, { size: 11, bold: true });
  pdf.turun(12);
  pdf.garis();
  pdf.turun(18);

  pdf.teks(45, `Tanggal Pesanan : ${b.tanggal}`, { size: 10 });
  pdf.teksKanan(550, `Tipe: ${b.tipe === 0 ? 'PO (+Rp5.000/botol)' : 'Ready'}`, { size: 10, bold: true });
  pdf.turun(15);
  pdf.teks(45, `Nama Pembeli    : ${b.nama_pembeli} (${b.jenis_pembeli === 1 ? 'Reseller' : 'Langsung'})`, { size: 10 });
  pdf.turun(15);
  pdf.teks(45, `No. WhatsApp    : ${b.kontak}`, { size: 10 });
  pdf.turun(15);
  const caraSerah = b.penyerahan?.cara_serah === 'cod'
    ? `COD - ${b.penyerahan.lokasi_cod || '-'}`
    : b.penyerahan?.cara_serah === 'kurir'
      ? `Kurir${b.penyerahan.kurir ? ` (${b.penyerahan.kurir})` : ''}${b.penyerahan.no_resi ? ` Resi: ${b.penyerahan.no_resi}` : ''}`
      : 'Ambil di toko';
  pdf.teks(45, `Penyerahan      : ${caraSerah}`, { size: 10 });
  pdf.turun(18);
  pdf.garis();
  pdf.turun(16);

  // Header item
  pdf.teks(45, 'PRODUK / AROMA', { size: 9, bold: true, color: '0.4 0.35 0.2' });
  pdf.teksKanan(340, 'QTY', { size: 9, bold: true, color: '0.4 0.35 0.2' });
  pdf.teksKanan(440, 'HARGA', { size: 9, bold: true, color: '0.4 0.35 0.2' });
  pdf.teksKanan(550, 'SUBTOTAL', { size: 9, bold: true, color: '0.4 0.35 0.2' });
  pdf.turun(8);
  pdf.garis();
  pdf.turun(15);

  for (const it of b.item || []) {
    pdf.teks(45, `${it.nama_aroma} (${it.ukuran_ml} ml)`, { size: 10 });
    pdf.teksKanan(340, String(it.jumlah), { size: 10 });
    pdf.teksKanan(440, rp(it.harga_satuan), { size: 10 });
    pdf.teksKanan(550, rp(it.subtotal), { size: 10, bold: true });
    pdf.turun(16);
  }

  if (Number(b.penyerahan?.ongkos_kirim || 0) > 0) {
    pdf.teks(45, 'Ongkos Kirim', { size: 10 });
    pdf.teksKanan(550, rp(b.penyerahan.ongkos_kirim), { size: 10 });
    pdf.turun(16);
  }

  pdf.garis();
  pdf.turun(18);
  pdf.teks(45, 'TOTAL TAGIHAN', { size: 11, bold: true });
  pdf.teksKanan(550, rp(b.total), { size: 12, bold: true });
  pdf.turun(16);
  pdf.teks(45, 'Total Dibayar', { size: 10 });
  pdf.teksKanan(550, rp(b.total_dibayar), { size: 10 });
  pdf.turun(16);
  pdf.teks(45, 'Sisa Tagihan', { size: 10 });
  pdf.teksKanan(550, rp(b.sisa_tagihan), { size: 10, bold: true });
  pdf.turun(16);
  pdf.teks(45, 'Status Pembayaran', { size: 10, bold: true });
  pdf.teksKanan(550, Number(b.status_bayar) === 1 ? 'LUNAS' : 'BELUM LUNAS', { size: 11, bold: true });
  pdf.turun(22);

  if (b.catatan) {
    pdf.teks(45, `Catatan: ${b.catatan}`, { size: 9, color: '0.35 0.35 0.35' });
    pdf.turun(16);
  }
  pdf.garis();
  pdf.turun(16);
  pdf.teks(45, 'Terima kasih telah bertransaksi di RAN PARTNER.', { size: 9, color: '0.45 0.45 0.45' });

  return pdf.toBuffer();
}

function buatPdfRekap(rekap) {
  const pdf = new KanvasPdf();
  pdf.teks(45, 'RAN PARTNER - LAPORAN REKAP PEMBUKUAN', { size: 15, bold: true, color: '0.55 0.42 0.12' });
  pdf.turun(16);
  pdf.teks(45, `Periode: ${rekap.label_periode || rekap.tanggal}`, { size: 10, bold: true });
  pdf.turun(12);
  pdf.garis();
  pdf.turun(18);

  const ring = [
    ['Total Penjualan Barang (P)', rp(rekap.penjualan)],
    ['Modal Produk / HPP (M)', rp(rekap.modal)],
    ['Laba Kotor (P - M)', rp(rekap.laba_kotor)],
    ['Pengeluaran Operasional (E)', rp(rekap.pengeluaran_lain)],
    ['Total Pengeluaran (M + E)', rp(rekap.total_pengeluaran)],
    ['Keuntungan Bersih (P - (M + E))', rp(rekap.untung)],
    ['Jumlah Transaksi Aktif', String(rekap.jumlah_transaksi)],
    ['Jumlah Botol Terjual', `${rekap.jumlah_botol} botol`],
    ['Pesanan Belum Lunas', String(rekap.pesanan_belum_lunas)],
  ];
  for (const [k, v] of ring) {
    pdf.teks(45, k, { size: 10, bold: k.startsWith('Keuntungan') || k.startsWith('Total Penjualan') });
    pdf.teksKanan(550, v, { size: 10, bold: true });
    pdf.turun(15);
  }

  pdf.turun(6);
  pdf.garis();
  pdf.turun(16);
  pdf.teks(45, 'RINCIAN PEMASUKAN PER METODE BAYAR', { size: 10, bold: true, color: '0.4 0.35 0.2' });
  pdf.turun(15);
  pdf.teks(45, 'Tunai', { size: 10 }); pdf.teksKanan(550, rp(rekap.rincian_metode?.tunai), { size: 10 }); pdf.turun(14);
  pdf.teks(45, 'QRIS', { size: 10 }); pdf.teksKanan(550, rp(rekap.rincian_metode?.qris), { size: 10 }); pdf.turun(14);
  pdf.teks(45, 'Transfer Bank', { size: 10 }); pdf.teksKanan(550, rp(rekap.rincian_metode?.transfer), { size: 10 }); pdf.turun(18);

  if (rekap.transaksi?.length) {
    pdf.garis();
    pdf.turun(16);
    pdf.teks(45, 'DAFTAR TRANSAKSI', { size: 10, bold: true, color: '0.4 0.35 0.2' });
    pdf.turun(14);
    for (const t of rekap.transaksi) {
      pdf.teks(45, `${t.no_pesanan} - ${t.nama_pembeli}`, { size: 9 });
      pdf.teksKanan(430, t.status_bayar === 1 ? 'Lunas' : 'Belum Lunas', { size: 9 });
      pdf.teksKanan(550, rp(t.total), { size: 9, bold: true });
      pdf.turun(13);
    }
  }

  if (rekap.pengeluaran?.length) {
    pdf.turun(6);
    pdf.garis();
    pdf.turun(16);
    pdf.teks(45, 'DAFTAR PENGELUARAN OPERASIONAL', { size: 10, bold: true, color: '0.4 0.35 0.2' });
    pdf.turun(14);
    for (const p of rekap.pengeluaran) {
      pdf.teks(45, `${p.tanggal} - ${p.keperluan}`, { size: 9 });
      pdf.teksKanan(550, rp(p.jumlah), { size: 9, bold: true });
      pdf.turun(13);
    }
  }

  return pdf.toBuffer();
}

module.exports = { buatPdfBukti, buatPdfRekap };
