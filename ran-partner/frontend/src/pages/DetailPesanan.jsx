import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, formatTanggal, formatTanggalJam, rupiah } from '../api';
import { useToast } from '../components/Toast';
import { Field, Foto, Kepala } from '../components/ui';
import { useAuth } from '../auth';
import {
  IconBag,
  IconArrowLeft,
  IconCreditCard,
  IconTruck,
  IconCheckCircle,
  IconPencil,
  IconClock,
  IconFileText,
} from '../components/icons';

const LABEL_STATUS_PESANAN = {
  baru: { teks: 'BARU', kelas: 'kuning' },
  dipacking: { teks: 'DIPACKING', kelas: 'kuning' },
  dikirim: { teks: 'DIKIRIM', kelas: 'kuning' },
  diambil: { teks: 'DIAMBIL', kelas: 'hijau' },
  selesai: { teks: 'SELESAI', kelas: 'hijau' },
  dibatalkan: { teks: 'DIBATALKAN', kelas: 'merah' },
};

const LABEL_METODE = {
  tunai: 'Tunai',
  qris: 'QRIS',
  transfer: 'Transfer Bank',
  tempo: 'Tempo',
};

/** L-17 Detail Pesanan + Aksi Catat Pembayaran & Ubah Status (SDD Gambar 6.34, 6.36, Note 4 & 6). */
export default function DetailPesanan() {
  const { no } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { pengguna } = useAuth();
  const isPemilik = pengguna?.peran === 'pemilik';

  const [data, setData] = useState(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');

  // Modal Catat Pembayaran (UC-07 / L-19)
  const [bukaBayar, setBukaBayar] = useState(false);
  const [formBayar, setFormBayar] = useState({ metode: 'tunai', jumlah: '', uang_diterima: '', catatan_tempo: '', jatuh_tempo: '' });
  const [prosesBayar, setProsesBayar] = useState(false);

  // Modal Ubah Status Pesanan (Note 4 Tabel 6.5)
  const [bukaStatus, setBukaStatus] = useState(false);
  const [statusBaru, setStatusBaru] = useState('baru');
  const [kurirBaru, setKurirBaru] = useState('');
  const [resiBaru, setResiBaru] = useState('');
  const [prosesStatus, setProsesStatus] = useState(false);

  // Modal Ubah Tempo (L-19)
  const [bukaTempo, setBukaTempo] = useState(false);
  const [catatanTempo, setCatatanTempo] = useState('');
  const [jatuhTempo, setJatuhTempo] = useState('');

  const muat = useCallback(async () => {
    setMemuat(true);
    try {
      const d = await api.get(`/api/pesanan/${no}`);
      setData(d);
      setGalat('');
      setStatusBaru(d.status_pesanan);
      setKurirBaru(d.penyerahan?.kurir || '');
      setResiBaru(d.penyerahan?.no_resi || '');
      setCatatanTempo(d.catatan_tempo || '');
      setJatuhTempo(d.jatuh_tempo || '');
    } catch (e) {
      setGalat(e.message);
    } finally {
      setMemuat(false);
    }
  }, [no]);

  useEffect(() => {
    muat();
  }, [muat]);

  function bukaFormBayar() {
    setFormBayar({
      metode: data.metode_bayar === 'tempo' ? 'tunai' : data.metode_bayar,
      jumlah: String(data.sisa_tagihan),
      uang_diterima: String(data.sisa_tagihan),
      catatan_tempo: data.catatan_tempo || '',
      jatuh_tempo: data.jatuh_tempo || '',
    });
    setBukaBayar(true);
  }

  async function kirimPembayaran(e) {
    e.preventDefault();
    setProsesBayar(true);
    try {
      const res = await api.post(`/api/pesanan/${no}/pembayaran`, {
        metode: formBayar.metode,
        jumlah: Number(formBayar.jumlah),
        uang_diterima: formBayar.metode === 'tunai' ? Number(formBayar.uang_diterima || formBayar.jumlah) : undefined,
        catatan_tempo: data.metode_bayar === 'tempo' ? formBayar.catatan_tempo : undefined,
        jatuh_tempo: data.metode_bayar === 'tempo' ? formBayar.jatuh_tempo : undefined,
      });
      toast(
        res.kembalian > 0
          ? `Pembayaran dicatat • Kembalian: ${rupiah(res.kembalian)}`
          : 'Pembayaran berhasil dicatat'
      );
      setBukaBayar(false);
      await muat();
    } catch (err) {
      toast(err.message, 'galat');
    } finally {
      setProsesBayar(false);
    }
  }

  async function konfirmasiTransfer(idPembayaran) {
    try {
      await api.patch(`/api/pembayaran/${idPembayaran}/konfirmasi`, {});
      toast('Pembayaran berhasil dikonfirmasi');
      await muat();
    } catch (err) {
      toast(err.message, 'galat');
    }
  }

  async function simpanStatusPesanan(e) {
    e.preventDefault();
    setProsesStatus(true);
    try {
      await api.patch(`/api/pesanan/${no}/status`, {
        status_pesanan: statusBaru,
        kurir: kurirBaru,
        no_resi: resiBaru,
      });
      toast('Status pesanan diperbarui');
      setBukaStatus(false);
      await muat();
    } catch (err) {
      toast(err.message, 'galat');
    } finally {
      setProsesStatus(false);
    }
  }

  async function simpanTempo(e) {
    e.preventDefault();
    try {
      await api.patch(`/api/pesanan/${no}/tempo`, {
        catatan_tempo: catatanTempo,
        jatuh_tempo: jatuhTempo || null,
      });
      toast('Catatan tempo diperbarui');
      setBukaTempo(false);
      await muat();
    } catch (err) {
      toast(err.message, 'galat');
    }
  }

  if (memuat) return <div className="kosong">Memuat detail pesanan...</div>;
  if (galat) {
    return (
      <div className="panel">
        <div className="kotak-galat">{galat}</div>
        <button className="btn garis" onClick={() => nav(-1)}>Kembali</button>
      </div>
    );
  }
  if (!data) return null;

  const stPesanan = LABEL_STATUS_PESANAN[data.status_pesanan] || LABEL_STATUS_PESANAN.baru;
  const kembalianPrev = formBayar.metode === 'tunai'
    ? Math.max(0, (Number(formBayar.uang_diterima) || 0) - (Number(formBayar.jumlah) || 0))
    : 0;
  const py = data.penyerahan;

  return (
    <div className="halaman-detail-pesanan">
      <Kepala
        judul="Detail Pesanan"
        sub="Informasi lengkap pesanan, barang, pengiriman, dan status pembayaran"
        icon={<IconBag size={22} />}
      />

      {/* Header Invoice Bar (SDD Gambar 6.34) */}
      <div className="panel detail-header-bar">
        <div className="detail-invoice-kiri">
          <strong className="detail-invoice-no">{data.no_pesanan}</strong>
          <span className="detail-invoice-meta">
            {formatTanggalJam(data.tanggal)} • Kasir: {data.nama_kasir}
          </span>
        </div>
        <div className="detail-invoice-kanan">
          <span className={`lencana ${data.tipe === 0 ? 'kuning' : 'hijau'}`}>
            {data.tipe === 0 ? 'PO' : 'Ready'}
          </span>
          <span className={`lencana ${stPesanan.kelas}`}>{stPesanan.teks}</span>
        </div>
      </div>

      {/* Dua Kolom: Data Pembeli & Ringkasan Pembayaran */}
      <div className="baris2 detail-info-grid">
        <div className="panel">
          <h3 className="teks-emas" style={{ marginBottom: 14 }}>Data Pembeli</h3>
          <div className="detail-kv-list">
            <div className="detail-kv"><span>Nama</span><strong>{data.nama_pembeli}</strong></div>
            <div className="detail-kv"><span>WhatsApp</span><strong>{data.kontak}</strong></div>
            <div className="detail-kv"><span>Jenis pembeli</span><strong>{data.jenis_pembeli === 1 ? 'Reseller' : 'Langsung'}</strong></div>
            <div className="detail-kv">
              <span>Pengambilan</span>
              <strong>
                {py?.cara_serah === 'cod'
                  ? `COD • ${py.lokasi_cod || '-'}`
                  : py?.cara_serah === 'kurir'
                    ? `Kurir${py.kurir ? ` • ${py.kurir}` : ''}${py.no_resi ? ` (${py.no_resi})` : ''}`
                    : 'Ambil di toko'}
              </strong>
            </div>
            {py?.cara_serah === 'kurir' && py?.alamat && (
              <div className="detail-kv"><span>Alamat</span><span>{py.alamat}</span></div>
            )}
            {data.catatan && (
              <div className="detail-kv"><span>Catatan</span><span>{data.catatan}</span></div>
            )}
          </div>
        </div>

        <div className="panel">
          <h3 className="teks-emas" style={{ marginBottom: 14 }}>Ringkasan Pembayaran</h3>
          <div className="detail-kv-list">
            <div className="detail-kv"><span>Metode pembayaran</span><strong>{LABEL_METODE[data.metode_bayar]}</strong></div>
            {Number(py?.ongkos_kirim || 0) > 0 && (
              <div className="detail-kv"><span>Ongkos kirim</span><span>{rupiah(py.ongkos_kirim)}</span></div>
            )}
            <div className="detail-kv"><span>Total pesanan</span><strong>{rupiah(data.total)}</strong></div>
            <div className="detail-kv"><span>Sudah dibayar</span><strong className="teks-hijau">{rupiah(data.total_dibayar)}</strong></div>
            <div className="detail-kv">
              <span>Sisa tagihan</span>
              <strong className={data.sisa_tagihan > 0 ? 'teks-merah' : 'teks-hijau'}>
                {rupiah(data.sisa_tagihan)}
              </strong>
            </div>
            <div className="detail-kv">
              <span>Status pembayaran</span>
              <strong className={Number(data.status_bayar) === 1 ? 'teks-hijau' : 'teks-merah'}>
                {Number(data.status_bayar) === 1 ? 'Lunas' : 'Belum Lunas'}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Produk yang Dibeli */}
      <div className="panel" style={{ marginTop: 18 }}>
        <h3 className="teks-emas" style={{ marginBottom: 12 }}>Produk yang Dibeli</h3>
        <div className="wadah-tabel">
          <table className="tabel">
            <thead>
              <tr>
                <th>Produk</th>
                <th style={{ width: 95 }}>Ukuran</th>
                <th className="angka" style={{ width: 135 }}>Harga Satuan</th>
                <th className="angka" style={{ width: 70 }}>Qty</th>
                <th className="angka" style={{ width: 145 }}>Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {data.item.map((it) => (
                <tr key={it.id_detail}>
                  <td>
                    <div className="aroma-sel">
                      <Foto src={it.foto} nama={it.nama_aroma} size={38} />
                      <div>
                        <div className="aroma-nama">{it.nama_aroma}</div>
                        <div className="petunjuk-teks">{it.kode_produk}</div>
                      </div>
                    </div>
                  </td>
                  <td><span className="badge-ml">{it.ukuran_ml} ml</span></td>
                  <td className="angka">{rupiah(it.harga_satuan)}</td>
                  <td className="angka">{it.jumlah}</td>
                  <td className="angka"><strong className="teks-emas">{rupiah(it.subtotal)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Catatan Tempo / Deskripsi Tagihan (L-17 & L-19) */}
      {(data.metode_bayar === 'tempo' || data.catatan_tempo || data.jatuh_tempo) && (
        <div className="panel" style={{ marginTop: 18 }}>
          <div className="panel-judul-bar">
            <h3 className="teks-emas">Catatan Tempo / Deskripsi Tagihan</h3>
            <button type="button" className="btn garis kecil btn-icon" onClick={() => setBukaTempo(true)}>
              <IconPencil size={13} />
              <span>Ubah Info Tempo</span>
            </button>
          </div>
          <p style={{ margin: '6px 0 4px' }}>
            {data.catatan_tempo || <span className="petunjuk-teks">Belum ada catatan tempo.</span>}
          </p>
          <div className="petunjuk-teks">
            Jatuh tempo: {data.jatuh_tempo ? formatTanggal(data.jatuh_tempo) : 'Belum ditentukan'}
          </div>
        </div>
      )}

      {/* Riwayat Pembayaran */}
      {data.pembayaran?.length > 0 && (
        <div className="panel" style={{ marginTop: 18 }}>
          <h3 className="teks-emas" style={{ marginBottom: 12 }}>Riwayat Pembayaran</h3>
          <div className="wadah-tabel">
            <table className="tabel">
              <thead>
                <tr>
                  <th style={{ width: 170 }}>Tanggal</th>
                  <th style={{ width: 165 }}>Metode</th>
                  <th className="angka" style={{ width: 130 }}>Jumlah</th>
                  <th>Keterangan</th>
                  <th style={{ width: 115 }}>Status</th>
                  <th style={{ width: 130, textAlign: 'right' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {data.pembayaran.map((b) => (
                  <tr key={b.id_pembayaran}>
                    <td>{formatTanggalJam(b.tanggal)}</td>
                    <td>{LABEL_METODE[b.metode] || b.metode} ({b.sumber})</td>
                    <td className="angka"><strong className="teks-emas">{rupiah(b.jumlah)}</strong></td>
                    <td>
                      {b.uang_diterima > b.jumlah
                        ? `Tunai ${rupiah(b.uang_diterima)} • Kembali ${rupiah(b.uang_diterima - b.jumlah)}`
                        : (b.nama_pencatat || 'Sistem')}
                    </td>
                    <td>
                      <span className={`lencana ${b.status === 'berhasil' ? 'hijau' : b.status === 'menunggu' ? 'kuning' : 'merah'}`}>
                        <span className="lencana-dot" />
                        <span>{b.status === 'berhasil' ? 'Berhasil' : b.status === 'menunggu' ? 'Menunggu' : 'Gagal'}</span>
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {b.status === 'menunggu' && (
                        <button
                          type="button"
                          className="btn garis kecil btn-icon"
                          onClick={() => konfirmasiTransfer(b.id_pembayaran)}
                        >
                          <IconCheckCircle size={13} />
                          <span>Konfirmasi</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Aksi Bawah (SDD Gambar 6.34 + L-18 & L-20) */}
      <div className="aksi-bawah-kanan">
        <button type="button" className="btn garis" onClick={() => nav(`/pesanan/${data.no_pesanan}/bukti`)}>
          <IconFileText size={16} />
          <span>Bukti Transaksi</span>
        </button>
        {data.status_pesanan !== 'dibatalkan' &&
          (isPemilik || !['dikirim', 'diambil', 'selesai'].includes(data.status_pesanan)) && (
            <button type="button" className="btn garis" onClick={() => nav(`/pesanan/${data.no_pesanan}/ubah`)}>
              <IconPencil size={16} />
              <span>Ubah / Batalkan</span>
            </button>
          )}
        {data.status_pesanan !== 'dibatalkan' && (
          <button type="button" className="btn garis" onClick={() => setBukaStatus(true)}>
            <IconTruck size={16} />
            <span>Ubah Status Pesanan</span>
          </button>
        )}
        <button type="button" className="btn garis" onClick={() => nav(`/transaksi/status/${data.no_pesanan}`)}>
          <IconClock size={16} />
          <span>Status Pembayaran</span>
        </button>
        {data.sisa_tagihan > 0 && data.status_pesanan !== 'dibatalkan' && (
          <button type="button" className="btn" onClick={bukaFormBayar}>
            <IconCreditCard size={16} />
            <span>Catat Pembayaran</span>
          </button>
        )}
        <button type="button" className="btn garis" onClick={() => nav('/riwayat')}>
          <IconArrowLeft size={16} />
          <span>Riwayat</span>
        </button>
      </div>

      {/* Modal Catat Pembayaran (UC-07 / KF-17 / KF-19) */}
      {bukaBayar && (
        <div className="latar" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={kirimPembayaran}>
            <h3>Catat Pembayaran ({data.no_pesanan})</h3>
            <p>Sisa tagihan saat ini: <strong className="teks-emas">{rupiah(data.sisa_tagihan)}</strong></p>

            <Field label="Metode Pembayaran">
              <select
                value={formBayar.metode}
                onChange={(e) => setFormBayar((s) => ({ ...s, metode: e.target.value }))}
              >
                <option value="tunai">Tunai</option>
                <option value="qris">QRIS</option>
                <option value="transfer">Transfer Bank</option>
              </select>
            </Field>

            <Field label="Jumlah Dibayar (Rp)">
              <input
                type="number"
                min={1}
                max={data.sisa_tagihan}
                value={formBayar.jumlah}
                onChange={(e) => setFormBayar((s) => ({ ...s, jumlah: e.target.value }))}
                required
              />
            </Field>

            {formBayar.metode === 'tunai' && (
              <>
                <Field label="Uang Diterima (Rp)">
                  <input
                    type="number"
                    min={1}
                    value={formBayar.uang_diterima}
                    onChange={(e) => setFormBayar((s) => ({ ...s, uang_diterima: e.target.value }))}
                  />
                </Field>
                <div className="kembalian-bar" style={{ marginBottom: 12 }}>
                  <span>Kembalian</span>
                  <strong className="teks-emas">{rupiah(kembalianPrev)}</strong>
                </div>
              </>
            )}

            <div className="modal-aksi">
              <button type="button" className="btn garis" onClick={() => setBukaBayar(false)}>Batal</button>
              <button type="submit" className="btn" disabled={prosesBayar}>
                {prosesBayar ? 'Menyimpan...' : 'Simpan Pembayaran'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Ubah Status Pesanan */}
      {bukaStatus && (
        <div className="latar" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={simpanStatusPesanan}>
            <h3>Ubah Status Pesanan</h3>
            <Field label="Status Pesanan">
              <select value={statusBaru} onChange={(e) => setStatusBaru(e.target.value)}>
                <option value="baru">Baru</option>
                <option value="dipacking">Dipacking</option>
                <option value="dikirim">Dikirim</option>
                <option value="diambil">Diambil</option>
                <option value="selesai">Selesai</option>
              </select>
            </Field>
            {py?.cara_serah === 'kurir' && (
              <>
                <Field label="Kurir">
                  <input type="text" value={kurirBaru} onChange={(e) => setKurirBaru(e.target.value)} placeholder="Contoh: J&T, JNE" />
                </Field>
                <Field label="Nomor Resi">
                  <input type="text" value={resiBaru} onChange={(e) => setResiBaru(e.target.value)} placeholder="Nomor resi pengiriman" />
                </Field>
              </>
            )}
            <div className="modal-aksi">
              <button type="button" className="btn garis" onClick={() => setBukaStatus(false)}>Batal</button>
              <button type="submit" className="btn" disabled={prosesStatus}>
                {prosesStatus ? 'Menyimpan...' : 'Simpan Status'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Ubah Info Tempo (L-19) */}
      {bukaTempo && (
        <div className="latar" role="dialog" aria-modal="true">
          <form className="modal" onSubmit={simpanTempo}>
            <h3>Ubah Informasi Tempo</h3>
            <p className="petunjuk-teks" style={{ marginBottom: 12 }}>
              Status Lunas hanya aktif otomatis bila sisa tagihan telah mencapai Rp0.
            </p>
            <Field label="Tanggal Jatuh Tempo">
              <input type="date" value={jatuhTempo || ''} onChange={(e) => setJatuhTempo(e.target.value)} />
            </Field>
            <Field label="Catatan / Deskripsi Tempo">
              <textarea rows={3} value={catatanTempo} onChange={(e) => setCatatanTempo(e.target.value)} />
            </Field>
            <div className="modal-aksi">
              <button type="button" className="btn garis" onClick={() => setBukaTempo(false)}>Batal</button>
              <button type="submit" className="btn">Simpan Perubahan</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
