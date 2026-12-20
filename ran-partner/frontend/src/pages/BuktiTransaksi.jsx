import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ambilToken, api, formatTanggalJam, rupiah } from '../api';
import { useToast } from '../components/Toast';
import {
  IconAlertCircle,
  IconArrowLeft,
  IconCheckCircle,
  IconCopy,
  IconDownload,
  IconSend,
} from '../components/icons';

/** L-20 Bukti Pembayaran Digital & Publik (/pesanan/:no/bukti atau /bukti/:token). */
export default function BuktiTransaksi() {
  const { no, token } = useParams();
  const isPublik = Boolean(token);
  const nav = useNavigate();
  const toast = useToast();

  const [data, setData] = useState(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');
  const [unduhProses, setUnduhProses] = useState(false);

  useEffect(() => {
    let batal = false;
    setMemuat(true);
    const endpoint = isPublik ? `/api/bukti/${token}` : `/api/pesanan/${no}/bukti`;
    const fetcher = isPublik
      ? fetch(endpoint).then(async (r) => {
          const j = await r.json();
          if (!r.ok) throw new Error(j.pesan || 'Bukti transaksi tidak ditemukan');
          return j;
        })
      : api.get(endpoint);

    fetcher
      .then((d) => {
        if (!batal) {
          setData(d);
          setGalat('');
          setMemuat(false);
        }
      })
      .catch((e) => {
        if (!batal) {
          setGalat(e.message);
          setMemuat(false);
        }
      });

    return () => {
      batal = true;
    };
  }, [no, token, isPublik]);

  async function unduhPdf() {
    if (!data) return;
    setUnduhProses(true);
    try {
      const url = isPublik ? `/api/bukti/${token}/pdf` : `/api/pesanan/${no}/bukti.pdf`;
      const headers = {};
      if (!isPublik && ambilToken()) headers.Authorization = `Bearer ${ambilToken()}`;
      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error('Gagal mengunduh PDF bukti transaksi');
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `Bukti-${data.no_pesanan}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      toast('Bukti transaksi PDF diunduh');
    } catch (e) {
      toast(e.message, 'galat');
    } finally {
      setUnduhProses(false);
    }
  }

  function salinTautan() {
    if (!data?.tautan_publik) return;
    navigator.clipboard?.writeText(data.tautan_publik);
    toast('Tautan bukti disalin');
  }

  if (memuat) {
    return (
      <div className={isPublik ? 'bukti-publik-shell' : ''}>
        <div className="kosong" style={{ padding: 60 }}>Memuat bukti transaksi...</div>
      </div>
    );
  }

  if (galat || !data) {
    return (
      <div className={isPublik ? 'bukti-publik-shell' : ''}>
        <div className="panel" style={{ maxWidth: 520, margin: '40px auto' }}>
          <div className="kotak-galat">
            <IconAlertCircle size={18} />
            <span>{galat || 'Bukti transaksi tidak ditemukan'}</span>
          </div>
          {!isPublik && (
            <button type="button" className="btn garis" onClick={() => nav(-1)}>Kembali</button>
          )}
        </div>
      </div>
    );
  }

  const lunas = Number(data.status_bayar) === 1;
  const batal = data.status_pesanan === 'dibatalkan';
  const ongkir = Number(data.penyerahan?.ongkos_kirim || 0);

  return (
    <div className={isPublik ? 'bukti-publik-shell' : 'halaman-bukti'}>
      <div className="bukti-container">
        {!isPublik && (
          <div className="bukti-topbar-actions">
            <button type="button" className="btn garis btn-icon" onClick={() => nav(`/pesanan/${no}`)}>
              <IconArrowLeft size={16} />
              <span>Kembali ke Detail</span>
            </button>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn garis btn-icon" onClick={salinTautan}>
                <IconCopy size={15} />
                <span>Salin Tautan</span>
              </button>
              <a
                className="btn garis btn-icon"
                href={data.wa_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <IconSend size={15} />
                <span>Bagikan ke WhatsApp</span>
              </a>
              <button type="button" className="btn btn-icon" onClick={unduhPdf} disabled={unduhProses}>
                <IconDownload size={15} />
                <span>{unduhProses ? 'Mengunduh...' : 'Unduh Bukti PDF'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Kartu Kertas Bukti Pembayaran (SDD L-20 Gambar 6.36) */}
        <article className="kertas-bukti">
          <header className="bukti-head">
            <div>
              <div className="bukti-brand">{data.usaha?.nama || 'RAN PARTNER'}</div>
              <div className="bukti-subbrand">PREMIUM PERFUME • BUKTI TRANSAKSI</div>
              {data.usaha?.kontak && <div className="bukti-kontak">Kontak Usaha: {data.usaha.kontak}</div>}
            </div>
            <div className="bukti-invoice-kanan">
              <div className="bukti-invoice-no">{data.no_pesanan}</div>
              <div className="bukti-tanggal">{formatTanggalJam(data.tanggal)}</div>
              <span
                className={`bukti-status-pill ${
                  batal ? 'batal' : lunas ? 'lunas' : 'belum'
                }`}
              >
                {batal ? 'DIBATALKAN' : lunas ? 'LUNAS' : 'BELUM LUNAS'}
              </span>
            </div>
          </header>

          <hr className="bukti-divider" />

          <section className="bukti-info-pembeli">
            <div>
              <div className="bukti-sec-label">DATA PEMBELI</div>
              <div className="bukti-nama">{data.nama_pembeli}</div>
              <div className="bukti-meta-teks">
                {data.kontak} • {data.jenis_pembeli === 1 ? 'Reseller' : 'Pelanggan Langsung'}
              </div>
            </div>
            <div>
              <div className="bukti-sec-label">PENGAMBILAN & TIPE</div>
              <div className="bukti-nama">
                {data.tipe === 0 ? 'Pre-Order (PO)' : 'Ready Stock'}
              </div>
              <div className="bukti-meta-teks">
                {data.penyerahan?.cara_serah === 'cod'
                  ? `COD (${data.penyerahan.lokasi_cod || '-'})`
                  : data.penyerahan?.cara_serah === 'kurir'
                    ? `Kurir${data.penyerahan.kurir ? ` ${data.penyerahan.kurir}` : ''}${data.penyerahan.no_resi ? ` • Resi ${data.penyerahan.no_resi}` : ''}`
                    : 'Ambil di Toko'}
              </div>
            </div>
          </section>

          <section style={{ marginTop: 18 }}>
            <div className="bukti-sec-label" style={{ marginBottom: 8 }}>RINCIAN PRODUK</div>
            <table className="bukti-tabel">
              <thead>
                <tr>
                  <th>Aroma & Ukuran</th>
                  <th className="tengah" style={{ width: 55 }}>Qty</th>
                  <th className="angka" style={{ width: 110 }}>Harga</th>
                  <th className="angka" style={{ width: 120 }}>Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {(data.item || []).map((it) => (
                  <tr key={it.id_detail || it.id_produk}>
                    <td>
                      <strong>{it.nama_aroma}</strong> ({it.ukuran_ml} ml)
                    </td>
                    <td className="tengah">{it.jumlah}</td>
                    <td className="angka">{rupiah(it.harga_satuan)}</td>
                    <td className="angka"><strong>{rupiah(it.subtotal)}</strong></td>
                  </tr>
                ))}
                {ongkir > 0 && (
                  <tr>
                    <td colSpan={3}>Ongkos Kirim</td>
                    <td className="angka">{rupiah(ongkir)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>

          <hr className="bukti-divider" />

          <section className="bukti-ringkasan-bawah">
            <div className="bukti-row">
              <span>Total Tagihan</span>
              <strong className="bukti-total-angka">{rupiah(data.total)}</strong>
            </div>
            <div className="bukti-row">
              <span>Total Dibayar</span>
              <strong>{rupiah(data.total_dibayar)}</strong>
            </div>
            <div className="bukti-row">
              <span>Sisa Tagihan</span>
              <strong style={{ color: data.sisa_tagihan > 0 ? '#b45309' : '#15803d' }}>
                {rupiah(data.sisa_tagihan)}
              </strong>
            </div>
          </section>

          {data.catatan && (
            <div className="bukti-catatan">Catatan: {data.catatan}</div>
          )}

          <footer className="bukti-foot">
            <IconCheckCircle size={15} />
            <span>Terima kasih telah bertransaksi bersama RAN PARTNER.</span>
          </footer>
        </article>

        {isPublik && (
          <div className="bukti-publik-footer">
            <button type="button" className="btn btn-icon" onClick={unduhPdf} disabled={unduhProses}>
              <IconDownload size={15} />
              <span>{unduhProses ? 'Mengunduh...' : 'Unduh Bukti PDF'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
