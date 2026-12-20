import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, qs, rupiah } from '../api';
import { useTransaksi } from '../transaksiState';
import { Kepala } from '../components/ui';
import {
  IconCatalog,
  IconSearch,
  IconBottle,
  IconBag,
  IconArrowRight,
  IconArrowLeft,
} from '../components/icons';

/** L-09 Katalog Produk untuk Kasir (UC-05, KF-05, KF-10). */
export default function Katalog() {
  const nav = useNavigate();
  const { tipe, setTipe, totalBotol, subtotalBarang } = useTransaksi();
  const [cari, setCari] = useState('');
  const [halaman, setHalaman] = useState(1);
  const [data, setData] = useState({ katalog: [], total_halaman: 1, total_aroma: 0, biaya_po: 0 });
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');

  useEffect(() => {
    setHalaman(1);
  }, [cari, tipe]);

  useEffect(() => {
    let batal = false;
    setMemuat(true);
    const t = setTimeout(() => {
      api
        .get(`/api/katalog${qs({ tipe: tipe === 0 ? 'po' : 'ready', cari, halaman, batas: 6 })}`)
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
    }, 180);
    return () => {
      batal = true;
      clearTimeout(t);
    };
  }, [tipe, cari, halaman]);

  return (
    <div className="halaman-katalog">
      <Kepala
        judul="Katalog Produk"
        sub="Pilih aroma parfum dari daftar resmi untuk ditambahkan ke pesanan"
        icon={<IconCatalog size={22} />}
        kanan={
          totalBotol > 0 && (
            <Link to="/transaksi" className="btn">
              <IconBag size={16} />
              <span>Keranjang ({totalBotol} • {rupiah(subtotalBarang)})</span>
            </Link>
          )
        }
      />

      {/* Toggle Tipe Pesanan (Ready vs PO) sesuai SDD Gambar 6.16 */}
      <div className="panel panel-katalog-kontrol">
        <div className="tipe-pesanan-bar">
          <div className="tipe-toggle-grup" role="group" aria-label="Tipe pesanan">
            <span className="tipe-label">Tipe pesanan</span>
            <div className="segmented-control">
              <button
                type="button"
                className={`seg-btn ${tipe === 1 ? 'aktif' : ''}`}
                onClick={() => setTipe(1)}
              >
                Ready
              </button>
              <button
                type="button"
                className={`seg-btn ${tipe === 0 ? 'aktif' : ''}`}
                onClick={() => setTipe(0)}
              >
                PO
              </button>
            </div>
          </div>
          <div className="tipe-keterangan">
            <div>Ready: jumlah dibatasi stok; stok berkurang saat pesanan disimpan.</div>
            <div>PO: +Rp5.000/botol; tidak dibatasi stok dan tidak mengurangi stok.</div>
          </div>
        </div>

        <div className="input-search-wrap" style={{ marginTop: 14 }}>
          <IconSearch size={16} className="search-icon" />
          <input
            type="search"
            placeholder="Cari nama produk atau aroma..."
            value={cari}
            onChange={(e) => setCari(e.target.value)}
          />
        </div>
      </div>

      {galat && <div className="kotak-galat">{galat}</div>}

      {memuat ? (
        <div className="kosong">Memuat katalog parfum...</div>
      ) : data.katalog.length === 0 ? (
        <div className="panel kosong">
          {cari ? 'Aroma tidak ditemukan.' : 'Belum ada produk aktif pada katalog.'}
        </div>
      ) : (
        <>
          <div className="katalog-grid">
            {data.katalog.map((a) => {
              const contoh = a.varian[0];
              const semuaHabis = tipe === 1 && a.varian.every((v) => v.stok === 0);
              const totalStok = a.varian.reduce((acc, v) => acc + Number(v.stok || 0), 0);
              return (
                <div key={a.id_aroma} className={`kartu-katalog ${semuaHabis ? 'redup-kartu' : ''}`}>
                  <div className="katalog-foto-wrap">
                    {a.foto ? (
                      <img src={a.foto} alt={a.nama_aroma} className="katalog-foto" loading="lazy" />
                    ) : (
                      <div className="katalog-foto-placeholder">
                        <IconBottle size={42} />
                      </div>
                    )}
                    <span className="katalog-kode-pill">{a.kode_aroma}</span>
                    {tipe === 1 ? (
                      <span className={`katalog-stok-pill ${semuaHabis ? 'habis' : 'ada'}`}>
                        {semuaHabis ? 'Stok Habis' : `Total ${totalStok} botol`}
                      </span>
                    ) : (
                      <span className="katalog-stok-pill po">PO • +Rp5.000</span>
                    )}
                  </div>

                  <div className="katalog-info">
                    <h3 className="katalog-nama">{a.nama_aroma}</h3>
                    <div className="katalog-meta">
                      {contoh ? (
                        <span>
                          {contoh.ukuran_ml} ml • {rupiah(contoh.harga_satuan)}
                          {a.varian.length > 1 ? ` (+${a.varian.length - 1} ukuran)` : ''}
                        </span>
                      ) : (
                        <span>Tanpa varian</span>
                      )}
                    </div>
                  </div>

                  <div className="katalog-footer">
                    <button
                      type="button"
                      className="btn garis blok-sm"
                      onClick={() => nav(`/katalog/pilih/${a.id_aroma}`)}
                    >
                      <span>PILIH</span>
                      <IconArrowRight size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="katalog-paginasi">
            <div className="paginasi-kontrol">
              <button
                type="button"
                className="btn garis"
                disabled={halaman <= 1}
                onClick={() => setHalaman((h) => Math.max(1, h - 1))}
              >
                <IconArrowLeft size={15} />
                <span>Sebelumnya</span>
              </button>
              <span className="paginasi-info">
                Halaman {data.halaman || halaman} dari {data.total_halaman || 1}
              </span>
              <button
                type="button"
                className="btn garis"
                disabled={halaman >= (data.total_halaman || 1)}
                onClick={() => setHalaman((h) => h + 1)}
              >
                <span>Selanjutnya</span>
                <IconArrowRight size={15} />
              </button>
            </div>
            {totalBotol > 0 && (
              <button type="button" className="btn" onClick={() => nav('/transaksi')}>
                <span>Lanjut ke Keranjang</span>
                <IconArrowRight size={16} />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
