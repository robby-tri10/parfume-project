import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, rupiah } from '../api';
import { useTransaksi, BIAYA_PO_PER_BOTOL } from '../transaksiState';
import { useToast } from '../components/Toast';
import { Field, Foto, Kepala } from '../components/ui';
import {
  IconCreditCard,
  IconArrowLeft,
  IconArrowRight,
  IconAlertCircle,
  IconWallet,
  IconQrCode,
  IconBank,
  IconClock,
} from '../components/icons';

const METODE_OPSI = [
  { id: 'tunai', judul: 'Tunai', ket: 'Pembayaran langsung di tempat / kasir', Icon: IconWallet },
  { id: 'qris', judul: 'QRIS', ket: 'GoPay, DANA, OVO, dan mobile banking', Icon: IconQrCode },
  { id: 'transfer', judul: 'Transfer Bank', ket: 'Transfer ke rekening usaha RAN Partner', Icon: IconBank },
  { id: 'tempo', judul: 'Tempo', ket: 'Pembayaran tertunda sesuai kesepakatan', Icon: IconClock },
];

/** L-13 Pilih Metode Pembayaran & Simpan Pesanan via POST /api/pesanan (UC-05, Tabel 6.7). */
export default function MetodePembayaran() {
  const nav = useNavigate();
  const toast = useToast();
  const {
    tipe,
    items,
    pelanggan,
    biayaPO,
    totalBotol,
    totalBiayaPO,
    ongkosKirim,
    totalKeseluruhan,
    resetTransaksi,
  } = useTransaksi();

  const [metode, setMetode] = useState('tunai');
  const [jatuhTempo, setJatuhTempo] = useState('');
  const [catatanTempo, setCatatanTempo] = useState('');
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');

  useEffect(() => {
    if (items.length === 0) nav('/transaksi', { replace: true });
    else if (!pelanggan.nama_pembeli || !pelanggan.cara_serah) nav('/transaksi/pelanggan', { replace: true });
  }, [items.length, pelanggan.nama_pembeli, pelanggan.cara_serah, nav]);

  async function simpanPesanan() {
    setProses(true);
    setGalat('');
    try {
      const payload = {
        nama_pembeli: pelanggan.nama_pembeli,
        kontak: pelanggan.kontak,
        jenis_pembeli: pelanggan.jenis_pembeli,
        tipe,
        metode_bayar: metode,
        catatan: pelanggan.catatan,
        jatuh_tempo: metode === 'tempo' && jatuhTempo ? jatuhTempo : undefined,
        catatan_tempo: metode === 'tempo' && catatanTempo.trim() ? catatanTempo.trim() : undefined,
        penyerahan: {
          cara_serah: pelanggan.cara_serah,
          lokasi_cod: pelanggan.lokasi_cod,
          alamat: pelanggan.alamat,
          kurir: pelanggan.kurir,
          no_resi: pelanggan.no_resi,
          ongkos_kirim: ongkosKirim,
        },
        item: items.map((it) => ({ id_produk: it.id_produk, jumlah: it.jumlah })),
      };

      const res = await api.post('/api/pesanan', payload);
      resetTransaksi();
      toast('Pesanan berhasil disimpan');
      nav(`/transaksi/status/${res.no_pesanan}`, { replace: true });
    } catch (e) {
      setGalat(e.message);
    } finally {
      setProses(false);
    }
  }

  if (items.length === 0 || !pelanggan.nama_pembeli) return null;

  return (
    <div className="halaman-metode">
      <Kepala
        judul="Metode Pembayaran"
        sub="Pilih metode pembayaran untuk transaksi ini"
        icon={<IconCreditCard size={22} />}
      />

      <div className="keranjang-breadcrumb-bar">
        <span className="breadcrumb-teks">TRANSAKSI / METODE PEMBAYARAN</span>
        <span className={`lencana ${tipe === 0 ? 'kuning' : 'hijau'}`}>
          Tipe pesanan: {tipe === 0 ? 'PO' : 'Ready'}
        </span>
      </div>

      {galat && (
        <div className="kotak-galat" role="alert">
          <IconAlertCircle size={16} />
          <span>{galat}</span>
        </div>
      )}

      <div className="metode-grid">
        {/* Kiri: Ringkasan Transaksi (SDD Gambar 6.22) */}
        <div className="panel">
          <div className="panel-judul-bar">
            <h2>Ringkasan Transaksi</h2>
            <span className={`lencana ${tipe === 0 ? 'kuning' : 'hijau'}`}>
              {tipe === 0 ? 'PO' : 'Ready'}
            </span>
          </div>

          <div className="metode-item-list">
            {items.map((it) => {
              const hargaSatuan = Number(it.harga_jual) + biayaPO;
              return (
                <div key={it.id_produk} className="metode-item-row">
                  <div className="metode-item-kiri">
                    <Foto src={it.foto} nama={it.nama_aroma} size={48} />
                    <div>
                      <div className="metode-item-nama">{it.nama_aroma}</div>
                      <div className="metode-item-meta">
                        {it.ukuran_ml} ml × {it.jumlah} • {rupiah(hargaSatuan)}
                        {tipe === 0 ? ' (termasuk PO)' : ''}
                      </div>
                    </div>
                  </div>
                  <strong className="teks-emas">{rupiah(hargaSatuan * it.jumlah)}</strong>
                </div>
              );
            })}
          </div>

          <div className="metode-rincian-bawah">
            <div className="ringkasan-baris">
              <span>Pelanggan</span>
              <span>{pelanggan.nama_pembeli} ({pelanggan.jenis_pembeli === 1 ? 'Reseller' : 'Langsung'})</span>
            </div>
            <div className="ringkasan-baris">
              <span>Pengambilan</span>
              <span>
                {pelanggan.cara_serah === 'cod'
                  ? `COD (${pelanggan.lokasi_cod})`
                  : pelanggan.cara_serah === 'kurir'
                    ? `Kurir${pelanggan.kurir ? ` • ${pelanggan.kurir}` : ''}`
                    : 'Ambil di toko'}
              </span>
            </div>
            {tipe === 0 && (
              <div className="ringkasan-baris">
                <span>Biaya PO ({totalBotol} × {rupiah(BIAYA_PO_PER_BOTOL)})</span>
                <span>{rupiah(totalBiayaPO)}</span>
              </div>
            )}
            {ongkosKirim > 0 && (
              <div className="ringkasan-baris">
                <span>Ongkos Kirim</span>
                <span>{rupiah(ongkosKirim)}</span>
              </div>
            )}
            <div className="ringkasan-baris total">
              <span>Total Pembayaran</span>
              <strong>{rupiah(totalKeseluruhan)}</strong>
            </div>
          </div>
        </div>

        {/* Kanan: Pilihan Metode Pembayaran */}
        <div className="panel">
          <h2 style={{ marginBottom: 14 }}>Pilih Metode Pembayaran</h2>

          <div className="metode-opsi-list">
            {METODE_OPSI.map((op) => {
              const IconComp = op.Icon;
              const aktif = metode === op.id;
              return (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => setMetode(op.id)}
                  className={`metode-opsi-kartu ${aktif ? 'aktif' : ''}`}
                >
                  <span className="radio-dot" />
                  <span className="metode-opsi-ikon"><IconComp size={18} /></span>
                  <div className="metode-opsi-teks">
                    <strong>{op.judul}</strong>
                    <small>{op.ket}</small>
                  </div>
                </button>
              );
            })}
          </div>

          {metode === 'tempo' && (
            <div className="subpanel-kurir" style={{ marginTop: 14 }}>
              <Field label="Tanggal Jatuh Tempo (Opsional)">
                <input
                  type="date"
                  value={jatuhTempo}
                  onChange={(e) => setJatuhTempo(e.target.value)}
                />
              </Field>
              <Field label="Catatan Tempo (Opsional)">
                <input
                  type="text"
                  placeholder="Contoh: Janji bayar minggu depan"
                  value={catatanTempo}
                  onChange={(e) => setCatatanTempo(e.target.value)}
                />
              </Field>
            </div>
          )}

          <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button
              type="button"
              className="btn blok"
              disabled={proses}
              onClick={simpanPesanan}
            >
              <span>{proses ? 'MENYIMPAN PESANAN...' : 'LANJUT PEMBAYARAN'}</span>
              <IconArrowRight size={16} />
            </button>
            <button
              type="button"
              className="btn garis blok"
              disabled={proses}
              onClick={() => nav('/transaksi/pelanggan')}
            >
              <IconArrowLeft size={16} />
              <span>Kembali ke Data Pelanggan</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
