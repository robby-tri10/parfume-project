import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, angka, formatTanggal, qs, rupiah } from '../api';
import { useAuth } from '../auth';
import { Kepala, StatCard } from '../components/ui';
import {
  IconAlertCircle,
  IconArrowRight,
  IconCheckCircle,
  IconFileText,
  IconFilter,
  IconHistory,
  IconPencil,
  IconReceipt,
  IconSearch,
  IconX,
} from '../components/icons';

const LABEL_METODE = {
  tunai: 'Tunai',
  qris: 'QRIS',
  transfer: 'Transfer Bank',
  tempo: 'Tempo',
};

const STATUS_TAMPIL = {
  lunas: { teks: 'LUNAS', kelas: 'hijau' },
  belum_lunas: { teks: 'BELUM LUNAS', kelas: 'kuning' },
  menunggu_pembayaran: { teks: 'MENUNGGU PEMBAYARAN', kelas: 'kuning' },
  menunggu_konfirmasi: { teks: 'MENUNGGU KONFIRMASI', kelas: 'biru' },
  dibatalkan: { teks: 'DIBATALKAN', kelas: 'merah' },
};

const LABEL_PROGRES = {
  baru: 'Baru',
  dikemas: 'Dikemas',
  siap_diambil: 'Siap Diambil',
  siap_dikirim: 'Siap Dikirim',
  dikirim: 'Dikirim',
  diambil: 'Diambil',
  selesai: 'Selesai',
  dibatalkan: 'Dibatalkan',
};

/** L-16 Riwayat Transaksi (Kasir) & Riwayat Pesanan (Pemilik) sesuai UC-12. */
export default function Riwayat() {
  const { pengguna } = useAuth();
  const isPemilik = pengguna.peran === 'pemilik';

  const [data, setData] = useState(null);
  const [cari, setCari] = useState('');
  const [metode, setMetode] = useState('');
  const [statusTampil, setStatusTampil] = useState('');
  const [tipe, setTipe] = useState('');
  const [mulai, setMulai] = useState('');
  const [sampai, setSampai] = useState('');
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');

  const muat = useCallback(async () => {
    setMemuat(true);
    try {
      const res = await api.get(
        `/api/pesanan${qs({
          cari,
          metode,
          status_tampilan: statusTampil,
          tipe,
          mulai,
          sampai,
        })}`
      );
      setData(res);
      setGalat('');
    } catch (e) {
      setGalat(e.message);
    } finally {
      setMemuat(false);
    }
  }, [cari, metode, statusTampil, tipe, mulai, sampai]);

  useEffect(() => {
    const t = setTimeout(muat, 200);
    return () => clearTimeout(t);
  }, [muat]);

  const ring = data?.ringkasan || { total_transaksi: 0, lunas: 0, belum_lunas: 0, dibatalkan: 0 };
  const daftar = data?.pesanan || [];

  return (
    <div className="halaman-riwayat">
      <Kepala
        judul={isPemilik ? 'Riwayat Pesanan' : 'Riwayat Transaksi'}
        sub="Cari pesanan berdasarkan invoice, pembeli, metode pembayaran, atau filter tagihan belum lunas"
        icon={<IconHistory size={22} />}
      />

      <div className="kisi-kartu">
        <StatCard
          judul="Total Transaksi"
          nilai={angka(ring.total_transaksi)}
          ket="Sesuai filter aktif"
          icon={<IconReceipt size={20} />}
          status="gold"
        />
        <StatCard
          judul="Transaksi Lunas"
          nilai={angka(ring.lunas)}
          ket="Pembayaran penuh diterima"
          icon={<IconCheckCircle size={20} />}
          status="emerald"
        />
        <StatCard
          judul="Belum Lunas"
          nilai={angka(ring.belum_lunas)}
          ket="Menunggu pembayaran / tempo"
          icon={<IconAlertCircle size={20} />}
          status={ring.belum_lunas > 0 ? 'amber' : 'default'}
        />
        <StatCard
          judul="Dibatalkan"
          nilai={angka(ring.dibatalkan)}
          ket="Stok Ready dikembalikan"
          icon={<IconAlertCircle size={20} />}
          status={ring.dibatalkan > 0 ? 'crimson' : 'default'}
        />
      </div>

      {/* Filter Toolbar (L-16) */}
      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="bar-filter" style={{ marginBottom: 12 }}>
          <div className="input-icon-wrap cari-wrap">
            <IconSearch size={16} className="input-inner-icon" />
            <input
              type="search"
              placeholder="Cari No. Invoice, nama pembeli, atau no. WhatsApp..."
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              aria-label="Cari transaksi"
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

          <div className="input-icon-wrap filter-select-wrap" style={{ minWidth: 170 }}>
            <IconFilter size={15} className="input-inner-icon" />
            <select value={metode} onChange={(e) => setMetode(e.target.value)} aria-label="Filter metode pembayaran">
              <option value="">Semua Metode</option>
              <option value="tunai">Tunai</option>
              <option value="qris">QRIS</option>
              <option value="transfer">Transfer Bank</option>
              <option value="tempo">Tempo</option>
            </select>
          </div>

          <div className="input-icon-wrap filter-select-wrap" style={{ minWidth: 210 }}>
            <IconFilter size={15} className="input-inner-icon" />
            <select value={statusTampil} onChange={(e) => setStatusTampil(e.target.value)} aria-label="Filter status pembayaran">
              <option value="">Semua Status</option>
              <option value="lunas">Lunas</option>
              <option value="belum_lunas">Belum Lunas (Tempo)</option>
              <option value="menunggu_pembayaran">Menunggu Pembayaran</option>
              <option value="menunggu_konfirmasi">Menunggu Konfirmasi</option>
              <option value="dibatalkan">Dibatalkan</option>
            </select>
          </div>
        </div>

        <div className="bar-filter" style={{ marginBottom: 0, alignItems: 'center', justifyContent: 'space-between' }}>
          <div className="grup-tombol-segmen">
            {[
              ['', 'Semua Tipe'],
              ['1', 'Ready'],
              ['0', 'PO'],
            ].map(([val, lbl]) => (
              <button
                key={lbl}
                type="button"
                className={`segmen-btn ${tipe === val ? 'aktif' : ''}`}
                onClick={() => setTipe(val)}
              >
                {lbl}
              </button>
            ))}
            <button
              type="button"
              className={`segmen-btn ${statusTampil === 'belum_lunas' ? 'aktif' : ''}`}
              onClick={() => setStatusTampil(statusTampil === 'belum_lunas' ? '' : 'belum_lunas')}
            >
              Khusus Belum Lunas
            </button>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="filter-tanggal-wrap">
              <input
                type="date"
                aria-label="Tanggal mulai"
                className="filter-tanggal-input"
                value={mulai}
                onChange={(e) => setMulai(e.target.value)}
              />
            </div>
            <span className="redup">s/d</span>
            <div className="filter-tanggal-wrap">
              <input
                type="date"
                aria-label="Tanggal akhir"
                className="filter-tanggal-input"
                value={sampai}
                onChange={(e) => setSampai(e.target.value)}
              />
            </div>
            {(mulai || sampai || cari || metode || statusTampil || tipe) && (
              <button
                type="button"
                className="btn garis kecil"
                onClick={() => {
                  setCari('');
                  setMetode('');
                  setStatusTampil('');
                  setTipe('');
                  setMulai('');
                  setSampai('');
                }}
              >
                Reset Filter
              </button>
            )}
          </div>
        </div>
      </div>

      {galat && (
        <div className="kotak-galat" style={{ marginBottom: 16 }}>
          <IconAlertCircle size={18} />
          <span>{galat}</span>
        </div>
      )}

      <div className="panel">
        <div className="panel-kepala-bar">
          <div>
            <h2>Daftar Pesanan</h2>
            <p className="redup">Klik invoice atau tombol aksi untuk melihat detail, mengubah, atau mencetak bukti.</p>
          </div>
          <span className="lencana-hitung">{daftar.length} Pesanan</span>
        </div>

        {memuat && !data ? (
          <div className="kosong">Memuat riwayat pesanan...</div>
        ) : daftar.length === 0 ? (
          <div className="kosong">Tidak ada transaksi yang cocok dengan filter ini.</div>
        ) : (
          <>
            <div className="wadah-tabel sembunyi-ponsel">
              <table className="tabel">
                <thead>
                  <tr>
                    <th style={{ width: 185 }}>Invoice & Tanggal</th>
                    <th>Pelanggan</th>
                    <th style={{ width: 90 }}>Tipe</th>
                    <th style={{ width: 115 }}>Metode</th>
                    <th className="angka" style={{ width: 160 }}>Total / Sisa Tagihan</th>
                    <th style={{ width: 155 }}>Status Bayar</th>
                    <th style={{ width: 115 }}>Progres</th>
                    <th className="tengah" style={{ width: 175 }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {daftar.map((p) => {
                    const st = STATUS_TAMPIL[p.status_tampilan] || STATUS_TAMPIL.belum_lunas;
                    const bolehUbah =
                      p.status_pesanan !== 'dibatalkan' &&
                      (isPemilik || !['dikirim', 'diambil', 'selesai'].includes(p.status_pesanan));

                    return (
                      <tr key={p.no_pesanan}>
                        <td>
                          <Link to={`/pesanan/${p.no_pesanan}`} className="kode-pill">
                            {p.no_pesanan}
                          </Link>
                          <div className="redup" style={{ fontSize: 12, marginTop: 4 }}>
                            {formatTanggal(p.tanggal, true)}
                          </div>
                        </td>
                        <td>
                          <strong>{p.nama_pembeli}</strong>
                          <div className="redup" style={{ fontSize: 12 }}>
                            {p.kontak} • {p.total_botol} botol
                          </div>
                        </td>
                        <td>
                          <span className={`lencana ${p.tipe === 0 ? 'kuning' : 'hijau'}`}>
                            {p.tipe === 0 ? 'PO' : 'Ready'}
                          </span>
                        </td>
                        <td>{LABEL_METODE[p.metode_bayar] || p.metode_bayar}</td>
                        <td className="angka">
                          <strong>{rupiah(p.total)}</strong>
                          {Number(p.sisa_tagihan) > 0 && p.status_pesanan !== 'dibatalkan' && (
                            <div className="teks-kuning" style={{ fontSize: 12 }}>
                              Sisa: {rupiah(p.sisa_tagihan)}
                            </div>
                          )}
                          {p.lama_tunggakan_hari > 0 && (
                            <div className="teks-merah" style={{ fontSize: 11.5 }}>
                              Lewat {p.lama_tunggakan_hari} hari
                            </div>
                          )}
                        </td>
                        <td>
                          <span className={`lencana ${st.kelas}`}>
                            <span className="lencana-dot" />
                            <span>{st.teks}</span>
                          </span>
                        </td>
                        <td className="redup" style={{ fontSize: 12.5 }}>
                          {LABEL_PROGRES[p.status_pesanan] || p.status_pesanan}
                        </td>
                        <td className="tengah">
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <Link className="btn garis kecil btn-icon" to={`/pesanan/${p.no_pesanan}`} title="Detail">
                              <IconArrowRight size={13} />
                              <span>Detail</span>
                            </Link>
                            {bolehUbah && (
                              <Link className="btn garis kecil" to={`/pesanan/${p.no_pesanan}/ubah`} title="Ubah atau batalkan">
                                <IconPencil size={13} />
                              </Link>
                            )}
                            <Link className="btn garis kecil" to={`/pesanan/${p.no_pesanan}/bukti`} title="Bukti transaksi">
                              <IconFileText size={13} />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="tampil-ponsel daftar-kartu-mobile">
              {daftar.map((p) => {
                const st = STATUS_TAMPIL[p.status_tampilan] || STATUS_TAMPIL.belum_lunas;
                return (
                  <div className="kartu-mobile-item" key={p.no_pesanan}>
                    <div className="kartu-mobile-atas">
                      <div>
                        <Link to={`/pesanan/${p.no_pesanan}`} className="kode-pill">
                          {p.no_pesanan}
                        </Link>
                        <div style={{ marginTop: 6 }}><strong>{p.nama_pembeli}</strong></div>
                        <div className="redup" style={{ fontSize: 12 }}>
                          {formatTanggal(p.tanggal, true)} • {LABEL_METODE[p.metode_bayar]}
                        </div>
                      </div>
                      <span className={`lencana ${st.kelas}`}>{st.teks}</span>
                    </div>
                    <div className="kartu-mobile-bawah">
                      <div>
                        <strong className="teks-emas">{rupiah(p.total)}</strong>
                        {Number(p.sisa_tagihan) > 0 && p.status_pesanan !== 'dibatalkan' && (
                          <div className="teks-kuning" style={{ fontSize: 11.5 }}>
                            Sisa {rupiah(p.sisa_tagihan)}
                            {p.lama_tunggakan_hari > 0 ? ` • Tunggak ${p.lama_tunggakan_hari} hr` : ''}
                          </div>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <Link className="btn garis kecil" to={`/pesanan/${p.no_pesanan}/bukti`}>Bukti</Link>
                        <Link className="btn kecil" to={`/pesanan/${p.no_pesanan}`}>Detail</Link>
                      </div>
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
