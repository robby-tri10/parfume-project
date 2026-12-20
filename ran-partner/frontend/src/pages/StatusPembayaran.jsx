import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, formatTanggal, formatTanggalJam, rupiah } from '../api';
import { useToast } from '../components/Toast';
import { Field, Kepala } from '../components/ui';
import {
  IconCheckCircle,
  IconClock,
  IconCopy,
  IconCreditCard,
  IconQrCode,
  IconRefresh,
  IconArrowRight,
  IconWallet,
} from '../components/icons';

const LABEL_METODE = {
  tunai: 'Tunai',
  qris: 'QRIS',
  transfer: 'Transfer Bank',
  tempo: 'Tempo',
};

/** Komponen visual kode QR deterministik berbasis nomor invoice + QR finder pattern (placeholder sebelum integrasi Midtrans Sprint 3). */
function QrPreview({ kode }) {
  const sel = [];
  let seed = 0;
  for (let i = 0; i < kode.length; i++) seed = (seed * 31 + kode.charCodeAt(i)) >>> 0;
  const grid = 21;
  const isFinder = (r, c) =>
    (r < 7 && c < 7) || (r < 7 && c >= grid - 7) || (r >= grid - 7 && c < 7);
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      if (isFinder(r, c)) {
        const lr = r >= grid - 7 ? r - (grid - 7) : r;
        const lc = c >= grid - 7 ? c - (grid - 7) : c;
        const on =
          lr === 0 || lr === 6 || lc === 0 || lc === 6 ||
          (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4);
        if (on) sel.push(<rect key={`${r}-${c}`} x={c + 2} y={r + 2} width="1" height="1" fill="#090907" />);
      } else {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        if ((seed & 0x3) < 2) sel.push(<rect key={`${r}-${c}`} x={c + 2} y={r + 2} width="1" height="1" fill="#090907" />);
      }
    }
  }
  return (
    <svg viewBox="0 0 25 25" className="qris-svg-box" aria-label={`Kode QR untuk ${kode}`}>
      <rect width="25" height="25" fill="#ffffff" rx="1.5" />
      {sel}
    </svg>
  );
}

/** L-14 Status Pembayaran (Menunggu Tunai/QRIS/Transfer, Pembayaran Berhasil, Tempo Belum Lunas/Lunas). */
export default function StatusPembayaran() {
  const { no } = useParams();
  const nav = useNavigate();
  const toast = useToast();

  const [data, setData] = useState(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');
  const [sisaDetik, setSisaDetik] = useState(null);
  const [proses, setProses] = useState(false);
  const [midtransQr, setMidtransQr] = useState('');

  // Input cepat terima tunai langsung dari layar Menunggu Tunai (L-14)
  const [jumlahTunai, setJumlahTunai] = useState('');
  const [uangDiterima, setUangDiterima] = useState('');

  const muat = useCallback(async () => {
    try {
      const d = await api.get(`/api/pesanan/${no}/pembayaran/status`);
      setData(d);
      setGalat('');
      if (d.sisa_tagihan > 0) {
        setJumlahTunai((prev) => (prev === '' ? String(d.sisa_tagihan) : prev));
        setUangDiterima((prev) => (prev === '' ? String(d.sisa_tagihan) : prev));
      }
    } catch (e) {
      setGalat(e.message);
    } finally {
      setMemuat(false);
    }
  }, [no]);

  useEffect(() => {
    muat();
  }, [muat]);

  // Hitung mundur QRIS 15:00 berdasarkan pembayaran.kedaluwarsa_pada (SDD Tabel 6.8)
  const bayarQrisMenunggu = data?.pembayaran?.find((b) => b.metode === 'qris' && b.status === 'menunggu');
  const bayarTransferMenunggu = data?.pembayaran?.find((b) => b.metode === 'transfer' && b.status === 'menunggu');

  useEffect(() => {
    if (!bayarQrisMenunggu?.kedaluwarsa_pada) {
      setSisaDetik(null);
      return;
    }
    const targetMs = new Date(bayarQrisMenunggu.kedaluwarsa_pada.replace(' ', 'T')).getTime();
    const tick = () => {
      const diff = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
      setSisaDetik(diff);
    };
    tick();
    const iv = setInterval(tick, 1000);
    // Polling otomatis setiap 4 detik untuk menangkap webhook Midtrans secara real-time (KF-20)
    const poll = setInterval(() => { muat(); }, 4000);
    return () => {
      clearInterval(iv);
      clearInterval(poll);
    };
  }, [bayarQrisMenunggu?.kedaluwarsa_pada, muat]);

  async function salinInvoice() {
    try {
      await navigator.clipboard.writeText(data.no_pesanan);
      toast(`Nomor invoice ${data.no_pesanan} disalin`);
    } catch {
      toast('Gagal menyalin ke clipboard', 'galat');
    }
  }

  async function terimaTunai(e) {
    e.preventDefault();
    setProses(true);
    try {
      const res = await api.post(`/api/pesanan/${no}/pembayaran`, {
        metode: 'tunai',
        jumlah: Number(jumlahTunai),
        uang_diterima: Number(uangDiterima),
      });
      toast(
        res.kembalian > 0
          ? `Pembayaran tunai dicatat (Kembalian: ${rupiah(res.kembalian)})`
          : 'Pembayaran tunai dicatat'
      );
      await muat();
    } catch (err) {
      toast(err.message, 'galat');
    } finally {
      setProses(false);
    }
  }

  async function konfirmasiMenunggu(idPembayaran) {
    setProses(true);
    try {
      await api.patch(`/api/pembayaran/${idPembayaran}/konfirmasi`, {});
      toast('Pembayaran berhasil dikonfirmasi');
      await muat();
    } catch (err) {
      toast(err.message, 'galat');
    } finally {
      setProses(false);
    }
  }

  async function buatQrisBaru() {
    setProses(true);
    try {
      const res = await api.post(`/api/pesanan/${no}/pembayaran/midtrans`, {});
      setMidtransQr(res.qr_string || '');
      toast(`Permintaan QRIS Midtrans (${res.mode}) dibuat — berlaku 15 menit`);
      await muat();
    } catch (err) {
      toast(err.message, 'galat');
    } finally {
      setProses(false);
    }
  }

  if (memuat) return <div className="kosong">Memuat status pembayaran...</div>;
  if (galat) {
    return (
      <div className="panel">
        <div className="kotak-galat">{galat}</div>
        <button className="btn garis" onClick={() => nav('/katalog')}>Kembali ke Katalog</button>
      </div>
    );
  }
  if (!data) return null;

  const lunas = Number(data.status_bayar) === 1;
  const adalahTempo = data.metode_bayar === 'tempo';
  const adalahQris = data.metode_bayar === 'qris';
  const adalahTransfer = data.metode_bayar === 'transfer';
  const persen = data.total > 0 ? Math.min(100, (data.total_dibayar / data.total) * 100) : 0;
  const bayarTerakhir = [...(data.pembayaran || [])].reverse().find((b) => b.status === 'berhasil');

  const judulKepala = lunas
    ? (adalahTempo ? 'Tempo Lunas' : 'Pembayaran Berhasil')
    : (adalahTempo ? 'Tempo Belum Dibayar' : 'Menunggu Pembayaran');

  const subKepala = lunas
    ? 'Pembayaran telah diterima dan pesanan tercatat sebagai lunas'
    : adalahTempo
      ? 'Transaksi tercatat sebagai tagihan dan menunggu pelunasan pelanggan'
      : adalahQris
        ? 'Selesaikan pembayaran melalui QRIS sebelum batas waktu berakhir'
        : adalahTransfer
          ? 'Selesaikan pembayaran melalui transfer bank sesuai instruksi berikut'
          : 'Transaksi berhasil disimpan dan menunggu proses pembayaran';

  const formatDetik = (d) => {
    const mm = String(Math.floor(d / 60)).padStart(2, '0');
    const ss = String(d % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  };

  const kembalianPreview = Math.max(0, (Number(uangDiterima) || 0) - (Number(jumlahTunai) || 0));

  return (
    <div className="halaman-status-bayar">
      <Kepala judul={judulKepala} sub={subKepala} icon={<IconCreditCard size={22} />} />

      <div className="keranjang-breadcrumb-bar">
        <span className="breadcrumb-teks">TRANSAKSI / {judulKepala.toUpperCase()}</span>
        <span className={`lencana ${data.tipe === 0 ? 'kuning' : 'hijau'}`}>
          Tipe pesanan: {data.tipe === 0 ? 'PO' : 'Ready'}
        </span>
      </div>

      <div className="panel status-bayar-kartu">
        {/* 1. KONDISI LUNAS (Gambar 6.26, 6.27, 6.30) */}
        {lunas && (
          <div className="status-center-wrap">
            {adalahTempo ? (
              <span className="lencana hijau" style={{ marginBottom: 12 }}>
                <span className="lencana-dot" />
                LUNAS
              </span>
            ) : (
              <div className="status-lingkaran-ikon sukses">
                <IconCheckCircle size={38} />
              </div>
            )}
            <h2>{adalahTempo ? 'PEMBAYARAN TEMPO LUNAS' : 'PEMBAYARAN BERHASIL'}</h2>
            <p className="status-desc">
              {adalahTempo
                ? 'Seluruh tagihan telah dibayar. Transaksi tempo selesai.'
                : 'Pembayaran diterima. Pesanan telah tercatat sebagai lunas.'}
            </p>

            <div className="status-info-box-grid">
              <div>
                <span className="info-label">NOMOR INVOICE</span>
                <strong className="teks-emas">{data.no_pesanan}</strong>
              </div>
              <div>
                <span className="info-label">
                  {adalahTempo ? 'NAMA PELANGGAN' : 'METODE PEMBAYARAN'}
                </span>
                <strong>
                  {adalahTempo
                    ? data.nama_pembeli
                    : LABEL_METODE[bayarTerakhir?.metode || data.metode_bayar]}
                </strong>
              </div>
            </div>

            {adalahTempo ? (
              <div className="tempo-rincian-kotak">
                <div className="tempo-judul">Rincian Tagihan</div>
                <div className="ringkasan-baris"><span>Total transaksi</span><span>{rupiah(data.total)}</span></div>
                <div className="ringkasan-baris"><span>Total pembayaran</span><span>{rupiah(data.total_dibayar)}</span></div>
                <div className="ringkasan-baris total"><span>Sisa tagihan</span><strong>Rp0</strong></div>
                <div className="progress-bar-wrap">
                  <div className="progress-bar-header">
                    <span>PROGRES PEMBAYARAN</span>
                    <strong>100%</strong>
                  </div>
                  <div className="progress-track"><div className="progress-fill" style={{ width: '100%' }} /></div>
                </div>
                {bayarTerakhir && (
                  <div className="tempo-jatuh-row">
                    <span>Tanggal pelunasan</span>
                    <strong className="teks-emas">{formatTanggal(bayarTerakhir.tanggal)}</strong>
                  </div>
                )}
              </div>
            ) : (
              <div className="status-total-box">
                <div className="ringkasan-baris">
                  <span>Total dibayar</span>
                  <strong className="nilai-besar">{rupiah(data.total_dibayar)}</strong>
                </div>
                {bayarTerakhir?.uang_diterima > bayarTerakhir?.jumlah && (
                  <div className="ringkasan-baris">
                    <span>Uang diterima • Kembalian</span>
                    <span>
                      {rupiah(bayarTerakhir.uang_diterima)} •{' '}
                      <strong className="teks-emas">
                        {rupiah(bayarTerakhir.uang_diterima - bayarTerakhir.jumlah)}
                      </strong>
                    </span>
                  </div>
                )}
                <div className="ringkasan-baris">
                  <span>Tanggal dan waktu pembayaran</span>
                  <span>{formatTanggalJam(bayarTerakhir?.tanggal)}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 2. KONDISI MENUNGGU QRIS (Gambar 6.24) */}
        {!lunas && adalahQris && (
          <div className="status-center-wrap">
            <div className="status-lingkaran-ikon menunggu">
              <IconClock size={34} />
            </div>
            <h2>MENUNGGU PEMBAYARAN (QRIS)</h2>
            <p className="status-desc">Scan QRIS menggunakan aplikasi pembayaran pilihan Anda.</p>

            {bayarQrisMenunggu && sisaDetik !== null && sisaDetik > 0 ? (
              <>
                <div className="qris-timer-box">
                  <span>Sisa waktu pembayaran</span>
                  <strong className="qris-countdown">{formatDetik(sisaDetik)}</strong>
                </div>
                <div className="qris-qr-frame">
                  <QrPreview kode={midtransQr || `${data.no_pesanan}-${bayarQrisMenunggu.id_pembayaran}`} />
                </div>
                <p className="petunjuk-teks" style={{ marginTop: 8 }}>
                  QRIS terhubung Midtrans (KF-20). Status akan diperbarui otomatis setelah notifikasi diterima, atau konfirmasi manual bila diperlukan.
                </p>
                <div className="status-invoice-inline">
                  <div>
                    <div className="info-label">No. Invoice • Total Pembayaran</div>
                    <strong>{data.no_pesanan} • <span className="teks-emas">{rupiah(data.sisa_tagihan)}</span></strong>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn garis"
                      disabled={proses}
                      onClick={buatQrisBaru}
                    >
                      <IconQrCode size={15} />
                      <span>Muat Ulang QRIS Midtrans</span>
                    </button>
                    <button
                      type="button"
                      className="btn"
                      disabled={proses}
                      onClick={() => konfirmasiMenunggu(bayarQrisMenunggu.id_pembayaran)}
                    >
                      {proses ? 'Memproses...' : 'Konfirmasi QRIS Sudah Masuk'}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="qris-expired-box">
                <div className="kotak-galat" style={{ marginBottom: 14 }}>
                  Waktu pembayaran habis, buat kode baru
                </div>
                <button type="button" className="btn" disabled={proses} onClick={buatQrisBaru}>
                  <IconRefresh size={16} />
                  <span>{proses ? 'Membuat...' : 'Buat Kode QRIS Baru'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* 3. KONDISI MENUNGGU TRANSFER BANK (Gambar 6.25) */}
        {!lunas && adalahTransfer && (
          <div className="status-center-wrap">
            <span className="lencana kuning" style={{ marginBottom: 12 }}>
              <span className="lencana-dot" />
              MENUNGGU KONFIRMASI
            </span>
            <h2>TRANSFER BANK</h2>
            <p className="status-desc">Silakan transfer sesuai nominal ke rekening tujuan di bawah ini.</p>

            <div className="status-info-box-grid">
              <div>
                <span className="info-label">NOMOR INVOICE</span>
                <strong className="teks-emas">{data.no_pesanan}</strong>
              </div>
              <div>
                <span className="info-label">NAMA PELANGGAN</span>
                <strong>{data.nama_pembeli}</strong>
              </div>
            </div>

            <div className="transfer-rekening-box">
              <div className="tempo-judul">Detail Transfer</div>
              <div className="rekening-kartu">
                <div>
                  <span className="info-label">BANK TUJUAN</span>
                  <div className="rekening-bank">{data.rekening?.bankTujuan || 'BCA'}</div>
                </div>
                <div className="rekening-nomor-row">
                  <div>
                    <span className="info-label">NOMOR REKENING</span>
                    <div className="rekening-nomor teks-emas">{data.rekening?.noRekening || '-'}</div>
                  </div>
                  <div className="petunjuk-teks">Atas Nama: {data.rekening?.atasNama || 'RAN Partner'}</div>
                </div>
              </div>
              <div className="transfer-total-bar">
                <span className="teks-emas">TOTAL YANG HARUS DIBAYAR</span>
                <strong>{rupiah(data.sisa_tagihan)}</strong>
              </div>
              <p className="petunjuk-teks">Pastikan nominal transfer sesuai agar pembayaran dapat diverifikasi.</p>
            </div>

            {bayarTransferMenunggu && (
              <button
                type="button"
                className="btn"
                style={{ marginTop: 14 }}
                disabled={proses}
                onClick={() => konfirmasiMenunggu(bayarTransferMenunggu.id_pembayaran)}
              >
                <IconCheckCircle size={16} />
                <span>{proses ? 'Mengonfirmasi...' : 'Konfirmasi Transfer Masuk'}</span>
              </button>
            )}
          </div>
        )}

        {/* 4. KONDISI MENUNGGU TUNAI (Gambar 6.23) */}
        {!lunas && data.metode_bayar === 'tunai' && (
          <div className="status-center-wrap">
            <div className="status-lingkaran-ikon menunggu">
              <IconClock size={34} />
            </div>
            <h2>MENUNGGU PEMBAYARAN</h2>
            <p className="status-desc">Rincian transaksi berhasil disimpan.</p>

            <div className="invoice-copy-bar">
              <span>No. Invoice</span>
              <strong className="teks-emas">{data.no_pesanan}</strong>
              <button type="button" className="btn-ikon" onClick={salinInvoice} title="Salin nomor invoice">
                <IconCopy size={16} />
              </button>
            </div>

            <div className="tunai-total-display">
              <div className="info-label">Total Pembayaran</div>
              <strong>{rupiah(data.sisa_tagihan)}</strong>
            </div>

            <form className="tunai-terima-form" onSubmit={terimaTunai}>
              <div className="baris2">
                <Field label="Jumlah Dibayar (Rp)">
                  <input
                    type="number"
                    min={1}
                    max={data.sisa_tagihan}
                    value={jumlahTunai}
                    onChange={(e) => setJumlahTunai(e.target.value)}
                  />
                </Field>
                <Field label="Uang Diterima (Rp)">
                  <input
                    type="number"
                    min={1}
                    value={uangDiterima}
                    onChange={(e) => setUangDiterima(e.target.value)}
                  />
                </Field>
              </div>
              <div className="kembalian-bar">
                <span>Kembalian Tunai</span>
                <strong className="teks-emas">{rupiah(kembalianPreview)}</strong>
              </div>
              <button type="submit" className="btn blok" disabled={proses}>
                <IconWallet size={16} />
                <span>{proses ? 'MENYIMPAN...' : 'SIMPAN PEMBAYARAN TUNAI'}</span>
              </button>
            </form>
          </div>
        )}

        {/* 5. KONDISI TEMPO BELUM LUNAS / SEBAGIAN (Gambar 6.28 & 6.29) */}
        {!lunas && adalahTempo && (
          <div className="status-center-wrap">
            <span className="lencana kuning" style={{ marginBottom: 12 }}>
              <span className="lencana-dot" />
              BELUM LUNAS
            </span>
            <h2>PEMBAYARAN TEMPO TERCATAT</h2>
            <p className="status-desc">
              {data.total_dibayar > 0
                ? 'Pembayaran diterima sebagian. Tagihan menunggu pelunasan.'
                : 'Pesanan berhasil disimpan. Tagihan menunggu pelunasan.'}
            </p>

            <div className="status-info-box-grid">
              <div>
                <span className="info-label">NOMOR INVOICE</span>
                <strong className="teks-emas">{data.no_pesanan}</strong>
              </div>
              <div>
                <span className="info-label">NAMA PELANGGAN</span>
                <strong>{data.nama_pembeli}</strong>
              </div>
            </div>

            <div className="tempo-rincian-kotak">
              <div className="tempo-judul">Rincian Tagihan</div>
              <div className="ringkasan-baris"><span>Total transaksi</span><span>{rupiah(data.total)}</span></div>
              <div className="ringkasan-baris"><span>Total pembayaran</span><span>{rupiah(data.total_dibayar)}</span></div>
              <div className="ringkasan-baris total"><span>Sisa tagihan</span><strong className="teks-emas">{rupiah(data.sisa_tagihan)}</strong></div>

              {data.total_dibayar > 0 && (
                <div className="progress-bar-wrap">
                  <div className="progress-bar-header">
                    <span>PROGRES PEMBAYARAN</span>
                    <strong>{persen.toFixed(1).replace('.', ',')}%</strong>
                  </div>
                  <div className="progress-track"><div className="progress-fill" style={{ width: `${persen}%` }} /></div>
                </div>
              )}

              <div className="tempo-jatuh-row">
                <span>Tanggal jatuh tempo</span>
                <strong className="teks-emas">
                  {data.jatuh_tempo ? formatTanggal(data.jatuh_tempo) : 'Belum ditentukan'}
                </strong>
              </div>
            </div>
          </div>
        )}

        {/* Tombol navigasi bawah konsisten */}
        <div className="status-footer-aksi">
          <button type="button" className="btn garis" onClick={() => nav(`/pesanan/${data.no_pesanan}/bukti`)}>
            <span>Lihat & Bagikan Bukti</span>
          </button>
          <button type="button" className="btn garis" onClick={() => nav(`/pesanan/${data.no_pesanan}`)}>
            <span>Lihat Detail & Catat Pembayaran</span>
            <IconArrowRight size={15} />
          </button>
          <button type="button" className="btn" onClick={() => nav('/katalog')}>
            <span>KEMBALI KE KATALOG</span>
          </button>
        </div>
      </div>
    </div>
  );
}
