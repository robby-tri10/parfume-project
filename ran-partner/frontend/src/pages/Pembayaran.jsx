import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, qs, rupiah, formatTanggal } from '../api';
import { useToast } from '../components/Toast';
import { Kepala, StatCard } from '../components/ui';
import {
  IconCreditCard,
  IconSearch,
  IconClock,
  IconAlertCircle,
  IconCheckCircle,
  IconArrowRight,
  IconCheck,
  IconFilter,
  IconX,
} from '../components/icons';

const LABEL_METODE = {
  tunai: 'Tunai',
  qris: 'QRIS',
  transfer: 'Transfer Bank',
  tempo: 'Tempo',
};

const LENCANA_STATUS = {
  menunggu_konfirmasi: { kelas: 'kuning', teks: 'MENUNGGU KONFIRMASI' },
  menunggu_pembayaran: { kelas: 'kuning', teks: 'MENUNGGU PEMBAYARAN' },
  belum_lunas: { kelas: 'merah', teks: 'BELUM LUNAS' },
  lunas: { kelas: 'hijau', teks: 'LUNAS' },
};

/** L-15 Daftar Pembayaran Tertunda dan Tagihan Pelanggan (UC-07, KF-16, KF-17, Gambar 6.31). */
export default function Pembayaran() {
  const toast = useToast();
  const [cari, setCari] = useState('');
  const [metode, setMetode] = useState('');
  const [status, setStatus] = useState('');
  const [tanggal, setTanggal] = useState('');
  const [tipe, setTipe] = useState('');
  const [data, setData] = useState({
    ringkasan: { menunggu_pembayaran: 0, belum_lunas: 0, menunggu_konfirmasi: 0 },
    pembayaran: [],
  });
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');
  const [konfirmasiId, setKonfirmasiId] = useState(null);

  const muat = useCallback(() => {
    setMemuat(true);
    api
      .get(`/api/pembayaran${qs({ cari, metode, status, tanggal, tipe })}`)
      .then((d) => {
        setData(d);
        setGalat('');
        setMemuat(false);
      })
      .catch((e) => {
        setGalat(e.message);
        setMemuat(false);
      });
  }, [cari, metode, status, tanggal, tipe]);

  useEffect(() => {
    const t = setTimeout(muat, 200);
    return () => clearTimeout(t);
  }, [muat]);

  async function cepatKonfirmasi(idPembayaran, noPesanan) {
    setKonfirmasiId(idPembayaran);
    try {
      await api.patch(`/api/pembayaran/${idPembayaran}/konfirmasi`, {});
      toast(`Pembayaran ${noPesanan} berhasil dikonfirmasi`);
      muat();
    } catch (e) {
      toast(e.message, 'galat');
    } finally {
      setKonfirmasiId(null);
    }
  }

  const r = data.ringkasan;

  return (
    <div className="halaman-pembayaran">
      <Kepala
        judul="Pembayaran"
        sub="Kelola pembayaran tertunda, konfirmasi transfer, dan tagihan pelanggan"
        icon={<IconCreditCard size={22} />}
      />

      <div className="kisi-kartu kisi-kartu-3">
        <StatCard
          judul="Menunggu Pembayaran"
          nilai={String(r.menunggu_pembayaran).padStart(2, '0')}
          ket="QRIS / Tunai tertunda"
          icon={<IconClock size={18} />}
          status={r.menunggu_pembayaran > 0 ? 'warning' : 'default'}
        />
        <StatCard
          judul="Belum Lunas"
          nilai={String(r.belum_lunas).padStart(2, '0')}
          ket="Transaksi tempo / cicilan"
          icon={<IconAlertCircle size={18} />}
          status={r.belum_lunas > 0 ? 'danger' : 'default'}
        />
        <StatCard
          judul="Menunggu Konfirmasi"
          nilai={String(r.menunggu_konfirmasi).padStart(2, '0')}
          ket="Transfer Bank perlu dicek"
          icon={<IconCheckCircle size={18} />}
          status={r.menunggu_konfirmasi > 0 ? 'warning' : 'success'}
        />
      </div>

      {/* Filter Bar sesuai SDD Gambar 6.31 */}
      <div className="bar-filter">
        <div className="input-icon-wrap cari-wrap">
          <IconSearch size={16} className="input-inner-icon" />
          <input
            type="search"
            placeholder="Cari invoice atau nama pelanggan..."
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            aria-label="Cari invoice atau nama pelanggan"
          />
          {cari && (
            <button
              type="button"
              className="input-clear-btn"
              onClick={() => setCari('')}
              aria-label="Hapus pencarian"
            >
              <IconX size={14} />
            </button>
          )}
        </div>

        <div className="input-icon-wrap filter-select-wrap" style={{ minWidth: 165 }}>
          <IconFilter size={15} className="input-inner-icon" />
          <select value={metode} onChange={(e) => setMetode(e.target.value)} aria-label="Filter metode pembayaran">
            <option value="">Semua Metode</option>
            <option value="tunai">Tunai</option>
            <option value="qris">QRIS</option>
            <option value="transfer">Transfer Bank</option>
            <option value="tempo">Tempo</option>
          </select>
        </div>

        <div className="input-icon-wrap filter-select-wrap" style={{ minWidth: 205 }}>
          <IconFilter size={15} className="input-inner-icon" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter status pembayaran">
            <option value="">Semua Status</option>
            <option value="tertunda">Semua Belum Lunas</option>
            <option value="menunggu_pembayaran">Menunggu Pembayaran</option>
            <option value="menunggu_konfirmasi">Menunggu Konfirmasi</option>
            <option value="belum_lunas">Tempo (Belum Lunas)</option>
            <option value="lunas">Lunas</option>
          </select>
        </div>

        <div className="filter-tanggal-wrap">
          <input
            type="date"
            value={tanggal}
            onChange={(e) => setTanggal(e.target.value)}
            aria-label="Filter tanggal"
            className="filter-tanggal-input"
          />
        </div>
        {tanggal && (
          <button type="button" className="btn garis kecil" onClick={() => setTanggal('')}>
            Reset Tanggal
          </button>
        )}
      </div>

      <div className="panel">
        <div className="daftar-pembayaran-head">
          <h2>Daftar Pembayaran</h2>
          <div className="tipe-toggle-grup">
            <span className="petunjuk-teks">Tipe:</span>
            <div className="segmented-control">
              <button type="button" className={`seg-btn ${tipe === '' ? 'aktif' : ''}`} onClick={() => setTipe('')}>Semua</button>
              <button type="button" className={`seg-btn ${tipe === 'ready' ? 'aktif' : ''}`} onClick={() => setTipe('ready')}>Ready</button>
              <button type="button" className={`seg-btn ${tipe === 'po' ? 'aktif' : ''}`} onClick={() => setTipe('po')}>PO</button>
            </div>
            <span className="lencana netral">{data.pembayaran.length} transaksi</span>
          </div>
        </div>

        {galat && <div className="kotak-galat">{galat}</div>}

        {memuat ? (
          <div className="kosong">Memuat daftar pembayaran...</div>
        ) : data.pembayaran.length === 0 ? (
          <div className="kosong-elegan">
            <h3>Tidak ada data pembayaran</h3>
            <p>Tidak ada transaksi pembayaran yang sesuai filter saat ini.</p>
          </div>
        ) : (
          <>
            {/* Tampilan Desktop */}
            <div className="wadah-tabel tampil-desktop">
              <table className="tabel">
                <thead>
                  <tr>
                    <th style={{ width: 175 }}>Invoice</th>
                    <th>Pelanggan</th>
                    <th style={{ width: 135 }}>Metode</th>
                    <th style={{ width: 95 }}>Tipe</th>
                    <th className="angka" style={{ width: 165 }}>Total / Sisa Tagihan</th>
                    <th style={{ width: 185 }}>Status</th>
                    <th style={{ width: 170, textAlign: 'right' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {data.pembayaran.map((row) => {
                    const cfg = LENCANA_STATUS[row.status_tampilan] || LENCANA_STATUS.belum_lunas;
                    return (
                      <tr key={row.no_pesanan}>
                        <td>
                          <span className="kode-pill">{row.no_pesanan}</span>
                          <div className="petunjuk-teks" style={{ marginTop: 4 }}>
                            {formatTanggal(row.tanggal, true)}
                          </div>
                        </td>
                        <td>
                          <div className="aroma-nama">{row.nama_pembeli}</div>
                          <div className="petunjuk-teks">{row.kontak}</div>
                        </td>
                        <td>{LABEL_METODE[row.metode_bayar] || row.metode_bayar}</td>
                        <td>
                          <span className={`lencana ${row.tipe === 0 ? 'kuning' : 'hijau'}`}>
                            {row.tipe === 0 ? 'PO' : 'Ready'}
                          </span>
                        </td>
                        <td className="angka">
                          <strong className="teks-emas">{rupiah(row.total)}</strong>
                          {row.sisa_tagihan > 0 && row.sisa_tagihan < row.total && (
                            <div className="petunjuk-teks">
                              Sisa: <span className="teks-merah">{rupiah(row.sisa_tagihan)}</span>
                            </div>
                          )}
                        </td>
                        <td>
                          <span className={`lencana ${cfg.kelas}`}>
                            <span className="lencana-dot" />
                            <span>{cfg.teks}</span>
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="aksi-grup-tabel">
                            {row.status_tampilan === 'menunggu_konfirmasi' && row.id_pembayaran_menunggu && (
                              <button
                                type="button"
                                className="btn garis kecil btn-icon"
                                disabled={konfirmasiId === row.id_pembayaran_menunggu}
                                onClick={() => cepatKonfirmasi(row.id_pembayaran_menunggu, row.no_pesanan)}
                                title="Konfirmasi transfer masuk"
                              >
                                <IconCheck size={13} />
                                <span>Konfirmasi</span>
                              </button>
                            )}
                            <Link className="btn garis kecil btn-icon" to={`/pesanan/${row.no_pesanan}`}>
                              <span>Detail</span>
                              <IconArrowRight size={13} />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Tampilan Mobile (HP <= 768px) */}
            <div className="tampil-ponsel">
              {data.pembayaran.map((row) => {
                const cfg = LENCANA_STATUS[row.status_tampilan] || LENCANA_STATUS.belum_lunas;
                return (
                  <div className="kartu-item-mobile" key={row.no_pesanan}>
                    <div className="kartu-item-mobile-header">
                      <div>
                        <span className="kode-pill">{row.no_pesanan}</span>
                        <div className="aroma-nama" style={{ marginTop: 6 }}>{row.nama_pembeli}</div>
                        <div className="petunjuk-teks">{row.kontak} • {formatTanggal(row.tanggal, true)}</div>
                      </div>
                      <span className={`lencana ${cfg.kelas}`}>
                        <span className="lencana-dot" />
                        <span>{cfg.teks}</span>
                      </span>
                    </div>
                    <div className="grid-detail-mobile">
                      <div>
                        <span className="petunjuk-teks">Metode / Tipe</span>
                        <div><strong>{LABEL_METODE[row.metode_bayar]}</strong> • {row.tipe === 0 ? 'PO' : 'Ready'}</div>
                      </div>
                      <div>
                        <span className="petunjuk-teks">Total Tagihan</span>
                        <div><strong className="teks-emas">{rupiah(row.total)}</strong></div>
                      </div>
                    </div>
                    <div className="aksi-bawah-antara" style={{ marginTop: 10 }}>
                      {row.status_tampilan === 'menunggu_konfirmasi' && row.id_pembayaran_menunggu && (
                        <button
                          type="button"
                          className="btn garis kecil btn-icon"
                          disabled={konfirmasiId === row.id_pembayaran_menunggu}
                          onClick={() => cepatKonfirmasi(row.id_pembayaran_menunggu, row.no_pesanan)}
                        >
                          <IconCheck size={13} />
                          <span>Konfirmasi</span>
                        </button>
                      )}
                      <Link className="btn garis kecil btn-icon" to={`/pesanan/${row.no_pesanan}`}>
                        <span>Detail Pesanan</span>
                        <IconArrowRight size={13} />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
