import { useNavigate } from 'react-router-dom';
import { rupiah } from '../api';
import { useTransaksi, BIAYA_PO_PER_BOTOL } from '../transaksiState';
import { Foto, Kepala } from '../components/ui';
import {
  IconBag,
  IconPlus,
  IconMinus,
  IconTrash,
  IconArrowRight,
  IconCatalog,
} from '../components/icons';

/** L-11 Keranjang Belanja (UC-05, D-16, SDD Gambar 6.20). */
export default function Keranjang() {
  const nav = useNavigate();
  const {
    tipe,
    setTipe,
    items,
    biayaPO,
    totalBotol,
    totalBiayaPO,
    subtotalBarang,
    ubahJumlah,
    hapusItem,
  } = useTransaksi();

  return (
    <div className="halaman-keranjang">
      <Kepala
        judul="Keranjang"
        sub="Periksa pilihan produk sebelum melanjutkan"
        icon={<IconBag size={22} />}
      />

      <div className="keranjang-breadcrumb-bar">
        <span className="breadcrumb-teks">TRANSAKSI / KERANJANG</span>
        <div className="tipe-toggle-grup">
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
              PO (+Rp5.000)
            </button>
          </div>
          <span className={`lencana ${tipe === 0 ? 'kuning' : 'hijau'}`}>
            Tipe pesanan: {tipe === 0 ? 'PO' : 'Ready'}
          </span>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="panel keranjang-kosong">
          <IconBag size={44} className="ikon-redup" />
          <h3>Keranjang masih kosong</h3>
          <p>Pilih aroma dan ukuran parfum dari Katalog Produk terlebih dahulu.</p>
          <button type="button" className="btn" onClick={() => nav('/katalog')}>
            <IconCatalog size={16} />
            <span>Buka Katalog Produk</span>
          </button>
        </div>
      ) : (
        <>
          <div className="keranjang-list">
            {items.map((it) => {
              const hargaSatuan = Number(it.harga_jual) + biayaPO;
              const sub = hargaSatuan * it.jumlah;
              const batasMax = tipe === 1 ? Number(it.stok || 0) : 9999;
              return (
                <div key={it.id_produk} className="kartu-keranjang-item">
                  <div className="keranjang-item-kiri">
                    <Foto src={it.foto} nama={it.nama_aroma} size={64} />
                    <div>
                      <div className="keranjang-item-nama">{it.nama_aroma}</div>
                      <div className="keranjang-item-ukuran">{it.ukuran_ml} ml • {it.kode_produk}</div>
                      <div className="keranjang-item-harga">
                        {tipe === 0
                          ? `Harga satuan (termasuk PO): `
                          : `Harga satuan: `}
                        <strong className="teks-emas">{rupiah(hargaSatuan)}</strong>
                      </div>
                    </div>
                  </div>

                  <div className="keranjang-item-kanan">
                    <div className="keranjang-qty-kolom">
                      <span className="keranjang-kolom-label">JUMLAH</span>
                      <div className="stepper-kotak kecil">
                        <button
                          type="button"
                          onClick={() => ubahJumlah(it.id_produk, it.jumlah - 1)}
                          aria-label="Kurangi"
                        >
                          <IconMinus size={14} />
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={batasMax}
                          value={it.jumlah}
                          onChange={(e) => ubahJumlah(it.id_produk, Math.max(1, Number(e.target.value) || 1))}
                        />
                        <button
                          type="button"
                          disabled={tipe === 1 && it.jumlah >= batasMax}
                          onClick={() => ubahJumlah(it.id_produk, it.jumlah + 1)}
                          aria-label="Tambah"
                        >
                          <IconPlus size={14} />
                        </button>
                      </div>
                    </div>

                    <div className="keranjang-subtotal-kolom">
                      <span className="keranjang-kolom-label">SUBTOTAL</span>
                      <strong className="keranjang-subtotal-nilai">{rupiah(sub)}</strong>
                    </div>

                    <button
                      type="button"
                      className="btn-teks-hapus"
                      onClick={() => hapusItem(it.id_produk)}
                      title="Hapus dari keranjang"
                    >
                      <IconTrash size={15} />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="panel keranjang-ringkasan">
            <div className="keranjang-ringkasan-kiri">
              <strong>Ringkasan Pesanan</strong>
              <div>Total {totalBotol} botol dari {items.length} varian aroma</div>
              <div className="petunjuk-teks">
                {tipe === 0
                  ? 'Biaya PO Rp5.000/botol sudah termasuk dalam harga satuan.'
                  : 'Stok akan dikurangi otomatis setelah pesanan disimpan pada tahap pembayaran.'}
              </div>
            </div>
            <div className="keranjang-ringkasan-kanan">
              {tipe === 0 && (
                <div className="ringkasan-baris">
                  <span>Biaya PO ({totalBotol} × {rupiah(BIAYA_PO_PER_BOTOL)})</span>
                  <span>{rupiah(totalBiayaPO)}</span>
                </div>
              )}
              <div className="ringkasan-baris total">
                <span className="teks-emas">Total Pesanan</span>
                <strong>{rupiah(subtotalBarang)}</strong>
              </div>
            </div>
          </div>

          <div className="aksi-bawah-antara">
            <button type="button" className="btn garis" onClick={() => nav('/katalog')}>
              <IconPlus size={16} />
              <span>TAMBAH PRODUK</span>
            </button>
            <button type="button" className="btn" onClick={() => nav('/transaksi/pelanggan')}>
              <span>LANJUT PEMBAYARAN</span>
              <IconArrowRight size={16} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
