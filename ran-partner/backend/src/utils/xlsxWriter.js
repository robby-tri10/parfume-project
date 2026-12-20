const zlib = require('zlib');

/**
 * Generator berkas Excel (.xlsx OOXML) ringan tanpa dependensi eksternal (KF-26).
 * Menghasilkan arsip ZIP valid berisi workbook + styles + sheet1 yang dapat dibuka langsung di Excel/LibreOffice/Sheets.
 */

const CRC_TABEL = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABEL[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function buatZip(berkasList) {
  const lokalChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const { nama, isi } of berkasList) {
    const namaBuf = Buffer.from(nama, 'utf8');
    const dataBuf = Buffer.isBuffer(isi) ? isi : Buffer.from(isi, 'utf8');
    const compBuf = zlib.deflateRawSync(dataBuf);
    const crc = crc32(dataBuf);

    // Local file header (30 bytes + nama)
    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4); // version needed
    lfh.writeUInt16LE(0, 6);  // flags
    lfh.writeUInt16LE(8, 8);  // method: deflate
    lfh.writeUInt16LE(0, 10);
    lfh.writeUInt16LE(0, 12);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(compBuf.length, 18);
    lfh.writeUInt32LE(dataBuf.length, 22);
    lfh.writeUInt16LE(namaBuf.length, 26);
    lfh.writeUInt16LE(0, 28);

    lokalChunks.push(lfh, namaBuf, compBuf);

    // Central directory header (46 bytes + nama)
    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(0, 8);
    cdh.writeUInt16LE(8, 10);
    cdh.writeUInt16LE(0, 12);
    cdh.writeUInt16LE(0, 14);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(compBuf.length, 20);
    cdh.writeUInt32LE(dataBuf.length, 24);
    cdh.writeUInt16LE(namaBuf.length, 28);
    cdh.writeUInt16LE(0, 30);
    cdh.writeUInt16LE(0, 32);
    cdh.writeUInt16LE(0, 34);
    cdh.writeUInt16LE(0, 36);
    cdh.writeUInt32LE(0, 38);
    cdh.writeUInt32LE(offset, 42);

    centralChunks.push(cdh, namaBuf);
    offset += lfh.length + namaBuf.length + compBuf.length;
  }

  const centralBuf = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(berkasList.length, 8);
  eocd.writeUInt16LE(berkasList.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...lokalChunks, centralBuf, eocd]);
}

const xmlEsc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const colHuruf = (idx) => {
  let n = idx + 1;
  let out = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
};

function buatSheetXml(barisList) {
  const rowsXml = barisList
    .map((baris, rIdx) => {
      const cellsXml = baris
        .map((sel, cIdx) => {
          const ref = `${colHuruf(cIdx)}${rIdx + 1}`;
          if (typeof sel === 'number' && Number.isFinite(sel)) {
            return `<c r="${ref}"><v>${sel}</v></c>`;
          }
          const str = typeof sel === 'object' && sel !== null ? sel.teks : sel;
          const bold = typeof sel === 'object' && sel !== null && sel.bold ? ' s="1"' : '';
          return `<c r="${ref}" t="inlineStr"${bold}><is><t>${xmlEsc(str)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rIdx + 1}">${cellsXml}</row>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;
}

function buatXlsxRekap(rekap) {
  const baris = [
    [{ teks: 'RAN PARTNER - REKAP PEMBUKUAN', bold: true }],
    [{ teks: 'Periode', bold: true }, rekap.label_periode || rekap.tanggal],
    [],
    [{ teks: 'RINGKASAN KEUANGAN', bold: true }, { teks: 'NILAI (Rp / Jumlah)', bold: true }],
    ['Total Penjualan Barang (P)', Number(rekap.penjualan || 0)],
    ['Modal Produk / HPP (M)', Number(rekap.modal || 0)],
    ['Laba Kotor (P - M)', Number(rekap.laba_kotor || 0)],
    ['Pengeluaran Operasional (E)', Number(rekap.pengeluaran_lain || 0)],
    ['Total Pengeluaran (M + E)', Number(rekap.total_pengeluaran || 0)],
    [{ teks: 'Keuntungan Bersih (P - (M + E))', bold: true }, Number(rekap.untung || 0)],
    ['Jumlah Transaksi Aktif', Number(rekap.jumlah_transaksi || 0)],
    ['Jumlah Botol Terjual', Number(rekap.jumlah_botol || 0)],
    ['Pesanan Belum Lunas', Number(rekap.pesanan_belum_lunas || 0)],
    [],
    [{ teks: 'PEMASUKAN PER METODE BAYAR', bold: true }, { teks: 'NOMINAL (Rp)', bold: true }],
    ['Tunai', Number(rekap.rincian_metode?.tunai || 0)],
    ['QRIS', Number(rekap.rincian_metode?.qris || 0)],
    ['Transfer Bank', Number(rekap.rincian_metode?.transfer || 0)],
    [],
    [{ teks: 'DAFTAR TRANSAKSI', bold: true }, { teks: 'Tanggal', bold: true }, { teks: 'Pelanggan', bold: true }, { teks: 'Metode', bold: true }, { teks: 'Total (Rp)', bold: true }, { teks: 'Keuntungan (Rp)', bold: true }, { teks: 'Status Bayar', bold: true }],
  ];

  for (const t of rekap.transaksi || []) {
    baris.push([
      t.no_pesanan,
      t.tanggal,
      t.nama_pembeli,
      t.metode_bayar,
      Number(t.total || 0),
      Number(t.keuntungan || 0),
      Number(t.status_bayar) === 1 ? 'Lunas' : 'Belum Lunas',
    ]);
  }

  baris.push([]);
  baris.push([{ teks: 'DAFTAR PENGELUARAN', bold: true }, { teks: 'Keperluan', bold: true }, { teks: 'Keterangan', bold: true }, { teks: 'Nominal (Rp)', bold: true }, { teks: 'Status', bold: true }]);
  for (const p of rekap.pengeluaran || []) {
    baris.push([
      p.tanggal,
      p.keperluan,
      p.keterangan || '-',
      Number(p.jumlah || 0),
      Number(p.status_bayar) === 1 ? 'Lunas' : 'Belum Lunas',
    ]);
  }

  const files = [
    {
      nama: '[Content_Types].xml',
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`,
    },
    {
      nama: '_rels/.rels',
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
    },
    {
      nama: 'xl/workbook.xml',
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Rekap RAN Partner" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`,
    },
    {
      nama: 'xl/_rels/workbook.xml.rels',
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
    },
    {
      nama: 'xl/styles.xml',
      isi: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/></font>
  </fonts>
  <fills count="2">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="2">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
  </cellXfs>
</styleSheet>`,
    },
    {
      nama: 'xl/worksheets/sheet1.xml',
      isi: buatSheetXml(baris),
    },
  ];

  return buatZip(files);
}

module.exports = { buatXlsxRekap };
