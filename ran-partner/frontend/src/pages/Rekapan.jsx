import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ambilToken, api, formatTanggal, formatTanggalJam, hariIniIso, rupiah } from '../api';
import { useToast } from '../components/Toast';
import { Kepala, StatCard } from '../components/ui';
import {
  IconAlertCircle,
  IconBarChart,
  IconBottle,
  IconCalendar,
  IconDownload,
  IconHistory,
  IconReceipt,
  IconWallet,
} from '../components/icons';

function GrafikTrenPeriode({ grafik = [] }) {
  const maxVal = Math.max(1000, ...grafik.map((g) => Math.max(g.penjualan || 0, Math.abs(g.untung || 0))));
  return (
    <div className="grafik-bar-wrap">
      <div className="grafik-legenda">
        <span><i className="dot emas" /> Penjualan (P)</span>
        <span><i className="dot hijau" /> Keuntungan Bersih</span>
      </div>
      <div className="grafik-kolom-area">
        {grafik.map((g) => {
          const tinggiP = Math.round(((g.penjualan || 0) / maxVal) * 100);
          const tinggiU = Math.round((Math.max(0, g.untung || 0) / maxVal) * 100);
          return (
            <div className="grafik-grup" key={g.label} title={`${g.label}\nPenjualan: ${rupiah(g.penjualan)}\nUntung: ${rupiah(g.untung)}`}>
              <div className="grafik-batang-pasang">
                <div className="batang emas" style={{ height: `${Math.max(4, tinggiP)}%` }} />
                <div className="batang hijau" style={{ height: `${Math.max(4, tinggiU)}%` }} />
              </div>
              <div className="grafik-label">{g.label}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** L-23 Rekapan Periodik Pemilik, Ekspor Excel/PDF, & Log Audit/Midtrans (UC-11, KF-26, KF-27). */
export default function Rekapan() {
  const toast = useToast();
  const hariIni = hariIniIso();

  const [jenis, setJenis] = useState('harian');
  const [tanggal, setTanggal] = useState(hariIni);
  const [tab, setTab] = useState('laporan'); // laporan | audit | midtrans
  const [data, setData] = useState(null);
  const [auditList, setAuditList] = useState([]);
  const [logMidtrans, setLogMidtrans] = useState([]);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');
  const [eksporProses, setEksporProses] = useState('');

  const muat = useCallback(async () => {
    setMemuat(true);
    try {
      const [rek, aud, mid] = await Promise.all([
        api.get(`/api/rekap/periode?jenis=${jenis}&tanggal=${encodeURIComponent(tanggal)}`),
        api.get('/api/audit'),
        api.get('/api/midtrans/log'),
      ]);
      setData(rek);
      setAuditList(aud.riwayat || []);
      setLogMidtrans(mid.log || []);
      setGalat('');
    } catch (e) {
      setGalat(e.message);
    } finally {
      setMemuat(false);
    }
  }, [jenis, tanggal]);

  useEffect(() => {
    muat();
  }, [muat]);

  async function unduhEkspor(format) {
    setEksporProses(format);
    try {
      const res = await fetch(
        `/api/rekap/ekspor?jenis=${jenis}&tanggal=${encodeURIComponent(tanggal)}&format=${format}`,
        { headers: { Authorization: `Bearer ${ambilToken()}` } }
      );
      if (!res.ok) throw new Error('Gagal mengunduh file rekapan');
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `Rekap-RAN-Partner-${jenis}-${tanggal}.${format === 'excel' ? 'xlsx' : 'pdf'}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      toast(`Rekapan ${format.toUpperCase()} diunduh`);
    } catch (e) {
      toast(e.message, 'galat');
    } finally {
      setEksporProses('');
    }
  }

  return (
    <div className="halaman-rekapan">
      <Kepala
        judul="Rekapan & Pembukuan"
        sub="Analisis penjualan, modal produk (HPP), biaya operasional, keuntungan bersih, serta ekspor laporan"
        icon={<IconBarChart size={22} />}
        kanan={
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn garis btn-icon"
              disabled={Boolean(eksporProses)}
              onClick={() => unduhEkspor('excel')}
            >
              <IconDownload size={15} />
              <span>{eksporProses === 'excel' ? 'Menyiapkan...' : 'Unduh Excel (.xlsx)'}</span>
            </button>
            <button
              type="button"
              className="btn btn-icon"
              disabled={Boolean(eksporProses)}
              onClick={() => unduhEkspor('pdf')}
            >
              <IconDownload size={15} />
              <span>{eksporProses === 'pdf' ? 'Menyiapkan...' : 'Unduh PDF'}</span>
            </button>
          </div>
        }
      />

      {/* Kontrol Periode & Tab */}
      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="baris-filter" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="grup-tombol-segmen">
            {[
              ['harian', 'Harian'],
              ['mingguan', 'Mingguan'],
              ['bulanan', 'Bulanan'],
              ['tahunan', 'Tahunan'],
            ].map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                className={`segmen-btn ${jenis === val ? 'aktif' : ''}`}
                onClick={() => setJenis(val)}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="input-icon-wrap" style={{ width: 190 }}>
              <IconCalendar size={16} className="input-icon-kiri" />
              <input
                type="date"
                max={hariIni}
                value={tanggal}
                onChange={(e) => setTanggal(e.target.value || hariIni)}
              />
            </div>

            <div className="grup-tombol-segmen">
              <button type="button" className={`segmen-btn ${tab === 'laporan' ? 'aktif' : ''}`} onClick={() => setTab('laporan')}>
                Laporan
              </button>
              <button type="button" className={`segmen-btn ${tab === 'audit' ? 'aktif' : ''}`} onClick={() => setTab('audit')}>
                Audit ({auditList.length})
              </button>
              <button type="button" className={`segmen-btn ${tab === 'midtrans' ? 'aktif' : ''}`} onClick={() => setTab('midtrans')}>
                Webhook ({logMidtrans.length})
              </button>
            </div>
          </div>
        </div>
      </div>

      {galat && (
        <div className="kotak-galat" style={{ marginBottom: 16 }}>
          <IconAlertCircle size={18} />
          <span>{galat}</span>
        </div>
      )}

      {memuat && !data ? (
        <div className="kosong">Memuat rekapan pembukuan...</div>
      ) : tab === 'laporan' && data ? (
        <>
          <div className="kisi-kartu">
            <StatCard
              judul="Penjualan Barang (P)"
              nilai={rupiah(data.penjualan)}
              ket={`${data.jumlah_transaksi} transaksi • ${data.jumlah_botol} botol`}
              icon={<IconBarChart size={20} />}
              status="gold"
            />
            <StatCard
              judul="Modal Produk (M)"
              nilai={rupiah(data.modal)}
              ket={`Laba kotor: ${rupiah(data.laba_kotor)}`}
              icon={<IconBottle size={20} />}
              status="default"
            />
            <StatCard
              judul="Biaya Operasional (E)"
              nilai={rupiah(data.pengeluaran_lain)}
              ket={`Total pengeluaran: ${rupiah(data.total_pengeluaran)}`}
              icon={<IconWallet size={20} />}
              status="amber"
            />
            <StatCard
              judul="Keuntungan Bersih"
              nilai={rupiah(data.untung)}
              ket={data.label_periode}
              icon={<IconReceipt size={20} />}
              status={data.untung >= 0 ? 'emerald' : 'crimson'}
            />
          </div>

          <div className="panel" style={{ marginBottom: 18 }}>
            <div className="panel-kepala-bar">
              <div>
                <h2>Grafik Penjualan & Keuntungan ({data.label_periode})</h2>
                <p className="redup">Perbandingan penjualan bersih produk terhadap keuntungan bersih setelah modal dan operasional.</p>
              </div>
            </div>
            <GrafikTrenPeriode grafik={data.grafik} />
          </div>

          <div className="baris2">
            <div className="panel">
              <h3 className="teks-emas" style={{ marginBottom: 12 }}>Rincian Transaksi ({data.transaksi?.length || 0})</h3>
              {!data.transaksi?.length ? (
                <div className="kosong">Belum ada transaksi pada periode ini.</div>
              ) : (
                <div className="wadah-tabel">
                  <table className="tabel">
                    <thead>
                      <tr>
                        <th>Invoice</th>
                        <th>Pelanggan</th>
                        <th className="angka">Total</th>
                        <th className="angka">Untung</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.transaksi.map((t) => (
                        <tr key={t.no_pesanan}>
                          <td><Link to={`/pesanan/${t.no_pesanan}`} className="kode-pill">{t.no_pesanan}</Link></td>
                          <td>
                            <strong>{t.nama_pembeli}</strong>
                            <div className="redup" style={{ fontSize: 12 }}>{formatTanggal(t.tanggal, true)}</div>
                          </td>
                          <td className="angka">{rupiah(t.total)}</td>
                          <td className="angka"><strong className="teks-hijau">{rupiah(t.keuntungan)}</strong></td>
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
              <h3 className="teks-emas" style={{ marginBottom: 12 }}>Rincian Pengeluaran & Metode Bayar</h3>
              <div className="detail-kv-list" style={{ marginBottom: 16 }}>
                <div className="detail-kv"><span>Pemasukan Tunai</span><strong>{rupiah(data.rincian_metode?.tunai)}</strong></div>
                <div className="detail-kv"><span>Pemasukan QRIS</span><strong>{rupiah(data.rincian_metode?.qris)}</strong></div>
                <div className="detail-kv"><span>Pemasukan Transfer Bank</span><strong>{rupiah(data.rincian_metode?.transfer)}</strong></div>
              </div>
              {!data.pengeluaran?.length ? (
                <div className="kosong">Tidak ada pengeluaran operasional pada periode ini.</div>
              ) : (
                <div className="wadah-tabel">
                  <table className="tabel">
                    <thead>
                      <tr>
                        <th>Tanggal</th>
                        <th>Keperluan</th>
                        <th className="angka">Nominal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.pengeluaran.map((p) => (
                        <tr key={p.id_pengeluaran}>
                          <td>{formatTanggal(p.tanggal, true)}</td>
                          <td><strong>{p.keperluan}</strong></td>
                          <td className="angka"><strong>{rupiah(p.jumlah)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      ) : tab === 'audit' ? (
        <div className="panel">
          <div className="panel-kepala-bar">
            <div className="panel-judul-wrap">
              <span className="panel-icon-circle emas"><IconHistory size={18} /></span>
              <div>
                <h2>Riwayat Perubahan Data (Audit Log)</h2>
                <p className="redup">Catatan perubahan pengguna, produk, stok, pesanan, dan pengeluaran (KF-27).</p>
              </div>
            </div>
          </div>
          {!auditList.length ? (
            <div className="kosong">Belum ada riwayat perubahan tercatat.</div>
          ) : (
            <div className="wadah-tabel">
              <table className="tabel">
                <thead>
                  <tr>
                    <th style={{ width: 160 }}>Waktu</th>
                    <th style={{ width: 120 }}>Entitas</th>
                    <th style={{ width: 160 }}>ID Entitas</th>
                    <th>Pelaku & Alasan</th>
                  </tr>
                </thead>
                <tbody>
                  {auditList.map((a) => (
                    <tr key={a.id_riwayat}>
                      <td className="redup" style={{ fontSize: 12.5 }}>{formatTanggalJam(a.waktu)}</td>
                      <td><span className="kode-pill">{a.entitas}</span></td>
                      <td><code>{a.id_entitas}</code></td>
                      <td>
                        <strong>{a.nama_pengguna || '-'}</strong>
                        {a.alasan && <div className="redup" style={{ fontSize: 12.5 }}>Alasan: {a.alasan}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="panel">
          <div className="panel-kepala-bar">
            <div>
              <h2>Log Notifikasi Webhook Midtrans (UC-08)</h2>
              <p className="redup">Mencatat seluruh notifikasi pembayaran QRIS otomatis beserta hasil verifikasi signature & idempotensi.</p>
            </div>
          </div>
          {!logMidtrans.length ? (
            <div className="kosong">Belum ada notifikasi webhook Midtrans yang masuk.</div>
          ) : (
            <div className="wadah-tabel">
              <table className="tabel">
                <thead>
                  <tr>
                    <th style={{ width: 165 }}>Waktu</th>
                    <th style={{ width: 185 }}>Order ID</th>
                    <th style={{ width: 140 }}>Hasil</th>
                    <th>Ringkasan Payload</th>
                  </tr>
                </thead>
                <tbody>
                  {logMidtrans.map((l) => (
                    <tr key={l.id_log}>
                      <td className="redup" style={{ fontSize: 12.5 }}>{formatTanggalJam(l.waktu)}</td>
                      <td><span className="kode-pill">{l.order_id || '-'}</span></td>
                      <td>
                        <span className={`lencana ${l.hasil === 'diproses' ? 'hijau' : l.hasil === 'tidak_valid' ? 'merah' : 'kuning'}`}>
                          {l.hasil}
                        </span>
                      </td>
                      <td className="redup" style={{ fontSize: 12, wordBreak: 'break-all' }}>
                        {typeof l.payload_json === 'string' ? l.payload_json : JSON.stringify(l.payload_json)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
