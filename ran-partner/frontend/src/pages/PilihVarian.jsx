import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, qs, rupiah } from '../api';
import { useTransaksi } from '../transaksiState';
import { useToast } from '../components/Toast';
import { Kepala } from '../components/ui';
import {
  IconBottle,
  IconArrowLeft,
  IconPlus,
  IconMinus,
  IconCheck,
  IconBag,
} from '../components/icons';

/** L-10 Pilih Varian & Jumlah Produk sebelum masuk keranjang (UC-05, Tabel 6.5). */
export default function PilihVarian() {
  const { id } = useParams();
  const nav = useNavigate();
  const { tipe, items, tambahItem } = useTransaksi();
  const toast = useToast();

  const [aroma, setAroma] = useState(null);
  const [varianId, setVarianId] = useState(null);
  const [jumlah, setJumlah] = useState(1);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');

  useEffect(() => {
    let batal = false;
    setMemuat(true);
    api
      .get(`/api/katalog/${id}${qs({ tipe: tipe === 0 ? 'po' : 'ready' })}`)
      .then((d) => {
        if (!batal) {
          setAroma(d.aroma);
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
  }, [id, tipe]);

  if (memuat) return <div className="kosong">Memuat detail aroma...</div>;
  if (galat) {
    return (
      <div className="panel">
        <div className="kotak-galat">{galat}</div>
        <button className="btn garis" onClick={() => nav('/katalog')}>
          <IconArrowLeft size={16} /> Kembali ke Katalog
        </button>
      </div>
    );
  }
  if (!aroma) return null;

  const varianTerpilih = aroma.varian.find((v) => v.id_produk === varianId) || null;
  const qtyDiKeranjang = varianTerpilih
    ? (items.find((x) => x.id_produk === varianTerpilih.id_produk)?.jumlah || 0)
    : 0;
  const sisaBolehTambah = varianTerpilih
    ? tipe === 1
      ? Math.max(0, varianTerpilih.stok - qtyDiKeranjang)
      : 999
    : 0;

  function pilihVarian(v) {
    if (tipe === 1 && v.stok <= 0) return;
    setVarianId(v.id_produk);
    setJumlah(1);
  }

  function ubahQty(val) {
    const num = Math.max(1, Number(val) || 1);
    if (tipe === 1 && varianTerpilih) {
      setJumlah(Math.min(num, Math.max(1, sisaBolehTambah)));
    } else {
      setJumlah(num);
    }
  }

  function simpanKeKeranjang() {
    if (!varianTerpilih) {
      toast('Pilih ukuran terlebih dahulu', 'galat');
      return;
    }
    if (tipe === 1 && sisaBolehTambah < jumlah) {
      toast(`Jumlah melebihi stok, sisa stok: ${sisaBolehTambah}`, 'galat');
      return;
    }
    tambahItem({
      id_produk: varianTerpilih.id_produk,
      kode_produk: varianTerpilih.kode_produk,
      id_aroma: aroma.id_aroma,
      nama_aroma: aroma.nama_aroma,
      foto: aroma.foto,
      ukuran_ml: varianTerpilih.ukuran_ml,
      harga_jual: varianTerpilih.harga_jual,
      harga_modal: varianTerpilih.harga_modal,
      stok: varianTerpilih.stok,
      jumlah,
    });
    toast(`${aroma.nama_aroma} (${varianTerpilih.ukuran_ml} ml) ditambahkan ke keranjang`);
    nav('/transaksi');
  }

  const subtotal = varianTerpilih ? jumlah * varianTerpilih.harga_satuan : 0;

  return (
    <div className="halaman-pilih-varian">
      <Kepala
        judul="Pilih Varian"
        sub="Pilih ukuran dan jumlah produk"
        icon={<IconBottle size={22} />}
      />

      <div className="pilih-varian-grid">
        {/* Kiri: Foto Aroma + Tombol Kembali (SDD Gambar 6.18) */}
        <div className="pilih-foto-kolom">
          <div className="pilih-foto-bingkai">
            {aroma.foto ? (
              <img src={aroma.foto} alt={aroma.nama_aroma} className="pilih-foto-besar" />
            ) : (
              <div className="pilih-foto-kosong">
                <IconBottle size={76} />
                <span>{aroma.kode_aroma}</span>
              </div>
            )}
          </div>
          <button type="button" className="btn garis" onClick={() => nav('/katalog')}>
            <IconArrowLeft size={16} />
            <span>KEMBALI</span>
          </button>
        </div>

        {/* Kanan: Detail Aroma, Pilihan Ukuran, Jumlah, Subtotal */}
        <div className="panel pilih-detail-kolom">
          <div className="pilih-tipe-bar">
            <span className={`lencana ${tipe === 0 ? 'kuning' : 'hijau'}`}>
              Tipe pesanan: {tipe === 0 ? 'PO' : 'Ready'}
            </span>
            <span className="petunjuk-teks">
              {tipe === 0 ? 'Stok tidak berkurang' : 'Stok berkurang saat dipesan'}
            </span>
          </div>

          <h2 className="pilih-aroma-judul">{aroma.nama_aroma}</h2>
          {aroma.deskripsi_aroma && <p className="pilih-aroma-desk">{aroma.deskripsi_aroma}</p>}
          {tipe === 0 && (
            <div className="pilih-info-po">
              Harga satuan sudah termasuk biaya PO Rp5.000/botol.
            </div>
          )}

          <div className="pilih-seksi">
            <label className="f-label">Ukuran tersedia</label>
            <div className="varian-radio-list">
              {aroma.varian.map((v) => {
                const terpilih = varianId === v.id_produk;
                const habis = tipe === 1 && v.stok <= 0;
                const stokDiKeranjang = items.find((x) => x.id_produk === v.id_produk)?.jumlah || 0;
                const sisaTersedia = Math.max(0, v.stok - stokDiKeranjang);
                return (
                  <button
                    key={v.id_produk}
                    type="button"
                    disabled={habis}
                    onClick={() => pilihVarian(v)}
                    className={`varian-opsi-kartu ${terpilih ? 'aktif' : ''} ${habis ? 'nonaktif' : ''}`}
                  >
                    <div className="varian-opsi-kiri">
                      <div className="varian-ukuran-teks">{v.ukuran_ml} ml</div>
                      <div className="varian-stok-sub">
                        {tipe === 0
                          ? 'PO • tanpa batas stok'
                          : habis
                            ? 'Stok habis'
                            : `Ready • sisa ${sisaTersedia} botol${stokDiKeranjang > 0 ? ` (${stokDiKeranjang} di keranjang)` : ''}`}
                      </div>
                    </div>
                    <div className="varian-opsi-kanan">
                      <span className="varian-harga-teks">{rupiah(v.harga_satuan)}</span>
                      {terpilih && (
                        <span className="varian-centang">
                          <IconCheck size={14} />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pilih-seksi">
            <label className="f-label">Jumlah</label>
            <div className="stepper-bar">
              <div className="stepper-kotak">
                <button
                  type="button"
                  disabled={!varianTerpilih || jumlah <= 1}
                  onClick={() => ubahQty(jumlah - 1)}
                  aria-label="Kurangi jumlah"
                >
                  <IconMinus size={16} />
                </button>
                <input
                  type="number"
                  min={1}
                  max={tipe === 1 ? Math.max(1, sisaBolehTambah) : 9999}
                  value={varianTerpilih ? jumlah : ''}
                  placeholder="—"
                  disabled={!varianTerpilih}
                  onChange={(e) => ubahQty(e.target.value)}
                />
                <button
                  type="button"
                  disabled={!varianTerpilih || (tipe === 1 && jumlah >= sisaBolehTambah)}
                  onClick={() => ubahQty(jumlah + 1)}
                  aria-label="Tambah jumlah"
                >
                  <IconPlus size={16} />
                </button>
              </div>
              <span className="petunjuk-teks">
                {!varianTerpilih
                  ? 'Pilih ukuran terlebih dahulu'
                  : tipe === 0
                    ? 'PO tidak dibatasi stok'
                    : sisaBolehTambah === 0
                      ? 'Seluruh stok sudah masuk keranjang'
                      : `Maksimal ${sisaBolehTambah} botol`}
              </span>
            </div>
          </div>

          <div className="pilih-subtotal-bar">
            <span>Subtotal</span>
            <strong className="pilih-subtotal-nilai">
              {varianTerpilih ? rupiah(subtotal) : 'Subtotal tampil setelah ukuran dipilih'}
            </strong>
          </div>

          <button
            type="button"
            className="btn blok"
            disabled={!varianTerpilih || (tipe === 1 && sisaBolehTambah <= 0)}
            onClick={simpanKeKeranjang}
          >
            <IconBag size={17} />
            <span>TAMBAH KE KERANJANG</span>
          </button>
        </div>
      </div>
    </div>
  );
}
