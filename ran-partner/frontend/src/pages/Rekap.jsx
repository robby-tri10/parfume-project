import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, angka, formatTanggal, hariIniIso, rupiah } from '../api';
import { Kepala, StatCard } from '../components/ui';
import {
  IconAlertCircle,
  IconBarChart,
  IconBottle,
  IconCalendar,
  IconCreditCard,
  IconReceipt,
  IconWallet,
} from '../components/icons';

const LABEL_METODE = {
  tunai: 'Tunai',
  qris: 'QRIS',
  transfer: 'Transfer Bank',
  tempo: 'Tempo',
};

/** L-22 Rekap Harian Kasir (UC-11, KF-23). */
export default function Rekap() {
  const hariIni = hariIniIso();
  const [tanggal, setTanggal] = useState(hariIni);
  const [data, setData] = useState(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');

  const muat = useCallback(async () => {
    setMemuat(true);
    try {
      const res = await api.get(`/api/rekap?tanggal=${encodeURIComponent(tanggal)}`);
      setData(res);
      setGalat('');
    } catch (e) {
      setGalat(e.message);
    } finally {
      setMemuat(false);
    }
  }, [tanggal]);

  useEffect(() => {
    muat();
  }, [muat]);

  return (
    <div className="halaman-rekap">
      <Kepala
        judul="Rekap Harian"
        sub="Ringkasan penjualan, metode pembayaran, pengeluaran, dan keuntungan harian"
        icon={<IconBarChart size={22} />}
        kanan={
          <div className="input-icon-wrap" style={{ width: 195 }}>
            <IconCalendar size={16} className="input-icon-kiri" />
            <input
              type="date"
              max={hariIni}
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value || hariIni)}
            />
          </div>
        }
      />

      {galat && (
        <div className="kotak-galat" style={{ marginBottom: 16 }}>
          <IconAlertCircle size={18} />
          <span>{galat}</span>
        </div>
      )}

      {memuat && !data ? (
        <div className="kosong">Memuat rekap harian...</div>
      ) : data && (
        <>
          <div className="kisi-kartu">
            <StatCard
              judul="Total Penjualan"
              nilai={rupiah(data.penjualan)}
              ket={`Laba kotor: ${rupiah(data.laba_kotor)}`}
              icon={<IconBarChart size={20} />}
              status="gold"
            />
            <StatCard
              judul="Jumlah Transaksi"
              nilai={angka(data.jumlah_transaksi)}
              ket={`${data.pesanan_lunas} lunas • ${data.pesanan_belum_lunas} belum lunas`}
              icon={<IconReceipt size={20} />}
              status="emerald"
            />
            <StatCard
              judul="Produk Terjual"
              nilai={`${angka(data.jumlah_botol)} botol`}
              ket={`Modal HPP: ${rupiah(data.modal)}`}
              icon={<IconBottle size={20} />}
              status="default"
            />
            <StatCard
              judul="Total Pengeluaran"
              nilai={rupiah(data.total_pengeluaran)}
              ket={`Operasional: ${rupiah(data.pengeluaran_lain)} • Modal: ${rupiah(data.modal)}`}
              icon={<IconWallet size={20} />}
              status="amber"
            />
          </div>

          <div className="kisi-kartu kisi-kartu-3" style={{ marginBottom: 18 }}>
            <div className="panel">
              <div className="panel-judul-wrap" style={{ marginBottom: 12 }}>
                <span className="panel-icon-circle emas"><IconCreditCard size={17} /></span>
                <h3>Rincian Metode Pembayaran</h3>
              </div>
              <div className="detail-kv-list">
                <div className="detail-kv"><span>Tunai</span><strong>{rupiah(data.rincian_metode?.tunai)}</strong></div>
                <div className="detail-kv"><span>QRIS</span><strong>{rupiah(data.rincian_metode?.qris)}</strong></div>
                <div className="detail-kv"><span>Transfer Bank</span><strong>{rupiah(data.rincian_metode?.transfer)}</strong></div>
              </div>
            </div>

            <div className="panel">
              <div className="panel-judul-wrap" style={{ marginBottom: 12 }}>
                <span className="panel-icon-circle hijau"><IconBarChart size={17} /></span>
                <h3>Keuntungan Bersih</h3>
              </div>
              <div className="detail-kv-list">
                <div className="detail-kv"><span>Penjualan Bersih (P)</span><strong>{rupiah(data.penjualan)}</strong></div>
                <div className="detail-kv"><span>Total Pengeluaran (M+E)</span><span className="teks-merah">- {rupiah(data.total_pengeluaran)}</span></div>
                <div className="detail-kv">
                  <span>Keuntungan Bersih</span>
                  <strong className={data.untung >= 0 ? 'teks-hijau' : 'teks-merah'}>{rupiah(data.untung)}</strong>
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="panel-judul-wrap" style={{ marginBottom: 12 }}>
                <span className="panel-icon-circle biru"><IconReceipt size={17} /></span>
                <h3>Status Pesanan</h3>
              </div>
              <div className="detail-kv-list">
                <div className="detail-kv"><span>Tanggal Rekap</span><strong>{formatTanggal(data.tanggal)}</strong></div>
                <div className="detail-kv"><span>Lunas</span><strong className="teks-hijau">{data.pesanan_lunas} pesanan</strong></div>
                <div className="detail-kv"><span>Belum Lunas</span><strong className="teks-kuning">{data.pesanan_belum_lunas} pesanan</strong></div>
                <div className="detail-kv"><span>Dibatalkan</span><strong className="teks-merah">{data.pesanan_batal} pesanan</strong></div>
              </div>
            </div>
          </div>

          <div className="baris2">
            <div className="panel">
              <h3 className="teks-emas" style={{ marginBottom: 12 }}>Transaksi Hari Ini ({data.transaksi?.length || 0})</h3>
              {!data.transaksi?.length ? (
                <div className="kosong">Tidak ada transaksi pada tanggal ini.</div>
              ) : (
                <div className="wadah-tabel">
                  <table className="tabel">
                    <thead>
                      <tr>
                        <th>Invoice</th>
                        <th>Pelanggan</th>
                        <th>Metode</th>
                        <th className="angka">Total</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.transaksi.map((t) => (
                        <tr key={t.no_pesanan}>
                          <td>
                            <Link to={`/pesanan/${t.no_pesanan}`} className="kode-pill">{t.no_pesanan}</Link>
                          </td>
                          <td><strong>{t.nama_pembeli}</strong></td>
                          <td>{LABEL_METODE[t.metode_bayar] || t.metode_bayar}</td>
                          <td className="angka"><strong>{rupiah(t.total)}</strong></td>
                          <td>
                            <span className={`lencana ${t.status_bayar === 1 ? 'hijau' : 'kuning'}`}>
                              {t.status_bayar === 1 ? 'Lunas' : 'Belum Lunas'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="panel">
              <h3 className="teks-emas" style={{ marginBottom: 12 }}>Pengeluaran Hari Ini ({data.pengeluaran?.length || 0})</h3>
              {!data.pengeluaran?.length ? (
                <div className="kosong">Tidak ada pengeluaran operasional pada tanggal ini.</div>
              ) : (
                <div className="wadah-tabel">
                  <table className="tabel">
                    <thead>
                      <tr>
                        <th>Keperluan</th>
                        <th className="angka">Nominal</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.pengeluaran.map((p) => (
                        <tr key={p.id_pengeluaran}>
                          <td>
                            <strong>{p.keperluan}</strong>
                            {p.keterangan && <div className="redup" style={{ fontSize: 12 }}>{p.keterangan}</div>}
                          </td>
                          <td className="angka"><strong>{rupiah(p.jumlah)}</strong></td>
                          <td>
                            <span className={`lencana ${p.status_bayar === 1 ? 'hijau' : 'kuning'}`}>
                              {p.status_bayar === 1 ? 'Lunas' : 'Belum Lunas'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
