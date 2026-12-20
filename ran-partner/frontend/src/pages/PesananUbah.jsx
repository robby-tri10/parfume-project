import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, rupiah } from '../api';
import { useAuth } from '../auth';
import { useToast } from '../components/Toast';
import Dialog from '../components/Dialog';
import { Field, Kepala } from '../components/ui';
import {
  IconAlertCircle,
  IconAlertTriangle,
  IconArrowLeft,
  IconBag,
  IconMinus,
  IconPlus,
  IconTrash,
} from '../components/icons';

/** L-18 Ubah atau Batalkan Pesanan (UC-06, KF-08, KF-15, KF-27). */
export default function PesananUbah() {
  const { no } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const { pengguna } = useAuth();
  const isPemilik = pengguna.peran === 'pemilik';

  const [detail, setDetail] = useState(null);
  const [katalog, setKatalog] = useState([]);
  const [memuat, setMemuat] = useState(true);
  const [galatUmum, setGalatUmum] = useState('');
  const [galat, setGalat] = useState({});
  const [simpan, setSimpan] = useState(false);

  const [form, setForm] = useState({
    nama_pembeli: '',
    kontak: '',
    jenis_pembeli: 0,
    cara_serah: 'ambil_di_toko',
    alamat: '',
    lokasi_cod: '',
    kurir: '',
    ongkos_kirim: 0,
    catatan: '',
    alasan: '',
  });
  const [itemList, setItemList] = useState([]);
  const [pilihTambah, setPilihTambah] = useState('');

  // Dialog pembatalan
  const [bukaBatal, setBukaBatal] = useState(false);
  const [alasanBatal, setAlasanBatal] = useState('');
  const [prosesBatal, setProsesBatal] = useState(false);

  useEffect(() => {
    let batal = false;
    setMemuat(true);
    api.get(`/api/pesanan/${no}`)
      .then(async (d) => {
        if (batal) return;
        const tipeParam = Number(d.tipe) === 0 ? 'po' : 'ready';
        const kat = await api.get(`/api/katalog?tipe=${tipeParam}`);
        if (batal) return;

        setDetail(d);
        setKatalog(kat.katalog || []);
        const py = d.penyerahan || {};
        setForm({
          nama_pembeli: d.nama_pembeli || '',
          kontak: d.kontak || '',
          jenis_pembeli: Number(d.jenis_pembeli || 0),
          cara_serah: py.cara_serah || 'ambil_di_toko',
          alamat: py.alamat || '',
          lokasi_cod: py.lokasi_cod || '',
          kurir: py.kurir || '',
          ongkos_kirim: Number(py.ongkos_kirim || 0),
          catatan: d.catatan || '',
          alasan: '',
        });
        setItemList(
          (d.item || []).map((x) => ({
            id_produk: x.id_produk,
            nama_aroma: x.nama_aroma,
            ukuran_ml: x.ukuran_ml,
            harga_satuan: Number(x.harga_satuan),
            jumlah: Number(x.jumlah),
          }))
        );
        setMemuat(false);
      })
      .catch((e) => {
        if (!batal) {
          setGalatUmum(e.message);
          setMemuat(false);
        }
      });
    return () => {
      batal = true;
    };
  }, [no]);

  const semuaVarian = [];
  for (const a of katalog) {
    for (const v of a.varian || []) {
      semuaVarian.push({
        id_produk: v.id_produk,
        nama_aroma: a.nama_aroma,
        ukuran_ml: v.ukuran_ml,
        harga_satuan: Number(v.harga_satuan),
        stok: Number(v.stok || 0),
      });
    }
  }

  function ubahQty(id_produk, delta) {
    setItemList((prev) =>
      prev
        .map((it) => (it.id_produk === id_produk ? { ...it, jumlah: it.jumlah + delta } : it))
        .filter((it) => it.jumlah > 0)
    );
  }

  function hapusItem(id_produk) {
    setItemList((prev) => prev.filter((it) => it.id_produk !== id_produk));
  }

  function tambahItem() {
    const idProd = Number(pilihTambah);
    if (!idProd) return;
    const ada = itemList.find((x) => x.id_produk === idProd);
    if (ada) {
      ubahQty(idProd, 1);
      setPilihTambah('');
      return;
    }
    const v = semuaVarian.find((x) => x.id_produk === idProd);
    if (!v) return;
    setItemList((prev) => [
      ...prev,
      {
        id_produk: v.id_produk,
        nama_aroma: v.nama_aroma,
        ukuran_ml: v.ukuran_ml,
        harga_satuan: v.harga_satuan,
        jumlah: 1,
      },
    ]);
    setPilihTambah('');
  }

  if (memuat) return <div className="kosong">Memuat data pesanan...</div>;
  if (!detail) {
    return (
      <div className="panel">
        <div className="kotak-galat">{galatUmum || 'Pesanan tidak ditemukan'}</div>
        <button type="button" className="btn garis" onClick={() => nav('/riwayat')}>Kembali</button>
      </div>
    );
  }

  const sudahKirimAtauSelesai = ['dikirim', 'diambil', 'selesai'].includes(detail.status_pesanan);
  const terkunciKasir = sudahKirimAtauSelesai && !isPemilik;
  const sudahBatal = detail.status_pesanan === 'dibatalkan';

  const subtotalBaru = itemList.reduce((acc, it) => acc + it.harga_satuan * it.jumlah, 0);
  const ongkirBaru = form.cara_serah === 'kurir' ? Number(form.ongkos_kirim || 0) : 0;
  const totalBaru = subtotalBaru + ongkirBaru;
  const dibayar = Number(detail.total_dibayar || 0);
  const sisaBaru = Math.max(0, totalBaru - dibayar);

  async function onSimpan(e) {
    e.preventDefault();
    setSimpan(true);
    setGalat({});
    setGalatUmum('');
    try {
      await api.put(`/api/pesanan/${no}`, {
        nama_pembeli: form.nama_pembeli,
        kontak: form.kontak,
        jenis_pembeli: Number(form.jenis_pembeli),
        catatan: form.catatan,
        alasan: form.alasan,
        penyerahan: {
          cara_serah: form.cara_serah,
          alamat: form.cara_serah === 'kurir' ? form.alamat : undefined,
          lokasi_cod: form.cara_serah === 'cod' ? form.lokasi_cod : undefined,
          kurir: form.cara_serah === 'kurir' ? form.kurir : undefined,
          ongkos_kirim: form.cara_serah === 'kurir' ? Number(form.ongkos_kirim || 0) : 0,
        },
        item: itemList.map((it) => ({ id_produk: it.id_produk, jumlah: it.jumlah })),
      });
      toast('Perubahan pesanan disimpan dan stok disesuaikan');
      nav(`/pesanan/${no}`);
    } catch (err) {
      setGalat(err.galat || {});
      setGalatUmum(err.message);
    } finally {
      setSimpan(false);
    }
  }

  async function onKonfirmasiBatal(e) {
    e.preventDefault();
    setProsesBatal(true);
    try {
      await api.post(`/api/pesanan/${no}/batal`, { alasan_batal: alasanBatal });
      toast('Pesanan dibatalkan dan stok Ready dikembalikan');
      setBukaBatal(false);
      nav(`/pesanan/${no}`);
    } catch (err) {
      toast(err.message, 'galat');
    } finally {
      setProsesBatal(false);
    }
  }

  return (
    <div className="halaman-ubah-pesanan">
      <Kepala
        judul={`Ubah Pesanan ${detail.no_pesanan}`}
        sub={`Tipe ${detail.tipe === 0 ? 'Pre-Order (PO)' : 'Ready Stock'} • Perubahan dicatat ke log audit`}
        icon={<IconBag size={22} />}
        kanan={
          <button type="button" className="btn garis btn-icon" onClick={() => nav(`/pesanan/${no}`)}>
            <IconArrowLeft size={16} />
            <span>Kembali ke Detail</span>
          </button>
        }
      />

      {(sudahBatal || terkunciKasir) && (
        <div className="kotak-galat" style={{ marginBottom: 16 }}>
          <IconAlertTriangle size={18} />
          <span>
            {sudahBatal
              ? 'Pesanan yang sudah dibatalkan tidak dapat diubah lagi.'
              : 'Pesanan yang sudah dikirim, diambil, atau selesai hanya dapat diubah oleh Pemilik.'}
          </span>
        </div>
      )}

      {galatUmum && (
        <div className="kotak-galat" style={{ marginBottom: 16 }}>
          <IconAlertCircle size={18} />
          <span>{galatUmum}</span>
        </div>
      )}

      <form onSubmit={onSimpan} className="ubah-pesanan-grid">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Data Pembeli & Pengambilan */}
          <div className="panel">
            <h3 className="teks-emas" style={{ marginBottom: 14 }}>Data Pembeli & Penyerahan</h3>
            <div className="baris2">
              <Field label="Nama Pembeli" galat={galat.nama_pembeli}>
                <input
                  type="text"
                  disabled={sudahBatal || terkunciKasir}
                  value={form.nama_pembeli}
                  onChange={(e) => setForm({ ...form, nama_pembeli: e.target.value })}
                />
              </Field>
              <Field label="No. WhatsApp" galat={galat.kontak}>
                <input
                  type="text"
                  disabled={sudahBatal || terkunciKasir}
                  value={form.kontak}
                  onChange={(e) => setForm({ ...form, kontak: e.target.value })}
                />
              </Field>
            </div>

            <div className="baris2">
              <Field label="Jenis Pembeli">
                <select
                  disabled={sudahBatal || terkunciKasir}
                  value={form.jenis_pembeli}
                  onChange={(e) => setForm({ ...form, jenis_pembeli: Number(e.target.value) })}
                >
                  <option value={0}>Langsung</option>
                  <option value={1}>Reseller</option>
                </select>
              </Field>
              <Field label="Cara Pengambilan">
                <select
                  disabled={sudahBatal || terkunciKasir}
                  value={form.cara_serah}
                  onChange={(e) => setForm({ ...form, cara_serah: e.target.value })}
                >
                  <option value="ambil_di_toko">Ambil di Toko</option>
                  <option value="cod">COD</option>
                  <option value="kurir">Kirim Kurir</option>
                </select>
              </Field>
            </div>

            {form.cara_serah === 'cod' && (
              <Field label="Lokasi COD" galat={galat.lokasi_cod}>
                <input
                  type="text"
                  disabled={sudahBatal || terkunciKasir}
                  value={form.lokasi_cod}
                  onChange={(e) => setForm({ ...form, lokasi_cod: e.target.value })}
                />
              </Field>
            )}

            {form.cara_serah === 'kurir' && (
              <div className="baris2">
                <Field label="Alamat Pengiriman" galat={galat.alamat}>
                  <input
                    type="text"
                    disabled={sudahBatal || terkunciKasir}
                    value={form.alamat}
                    onChange={(e) => setForm({ ...form, alamat: e.target.value })}
                  />
                </Field>
                <div className="baris2">
                  <Field label="Kurir">
                    <input
                      type="text"
                      disabled={sudahBatal || terkunciKasir}
                      placeholder="JNE / J&T / SiCepat"
                      value={form.kurir}
                      onChange={(e) => setForm({ ...form, kurir: e.target.value })}
                    />
                  </Field>
                  <Field label="Ongkos Kirim (Rp)" galat={galat.ongkos_kirim}>
                    <input
                      type="number"
                      min={0}
                      disabled={sudahBatal || terkunciKasir}
                      value={form.ongkos_kirim}
                      onChange={(e) => setForm({ ...form, ongkos_kirim: e.target.value })}
                    />
                  </Field>
                </div>
              </div>
            )}

            <Field label="Catatan Pesanan">
              <input
                type="text"
                disabled={sudahBatal || terkunciKasir}
                value={form.catatan}
                onChange={(e) => setForm({ ...form, catatan: e.target.value })}
                placeholder="Catatan tambahan..."
              />
            </Field>
          </div>

          {/* Item Pesanan */}
          <div className="panel">
            <h3 className="teks-emas" style={{ marginBottom: 14 }}>Rincian Item Pesanan</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
              {itemList.map((it) => (
                <div className="ubah-item-row" key={it.id_produk}>
                  <div style={{ flex: 1 }}>
                    <strong>{it.nama_aroma}</strong>
                    <div className="redup" style={{ fontSize: 12 }}>
                      {it.ukuran_ml} ml • {rupiah(it.harga_satuan)} / botol
                    </div>
                  </div>
                  <div className="qty-stepper">
                    <button
                      type="button"
                      className="btn-ikon"
                      disabled={sudahBatal || terkunciKasir}
                      onClick={() => ubahQty(it.id_produk, -1)}
                    >
                      <IconMinus size={14} />
                    </button>
                    <strong>{it.jumlah}</strong>
                    <button
                      type="button"
                      className="btn-ikon"
                      disabled={sudahBatal || terkunciKasir}
                      onClick={() => ubahQty(it.id_produk, 1)}
                    >
                      <IconPlus size={14} />
                    </button>
                  </div>
                  <div style={{ minWidth: 110, textAlign: 'right' }}>
                    <strong>{rupiah(it.harga_satuan * it.jumlah)}</strong>
                  </div>
                  {itemList.length > 1 && !sudahBatal && !terkunciKasir && (
                    <button
                      type="button"
                      className="btn garis kecil"
                      onClick={() => hapusItem(it.id_produk)}
                      title="Hapus item"
                    >
                      <IconTrash size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {!sudahBatal && !terkunciKasir && (
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <select
                  value={pilihTambah}
                  onChange={(e) => setPilihTambah(e.target.value)}
                  style={{ flex: 1, minWidth: 200 }}
                >
                  <option value="">-- Tambah Varian dari Katalog --</option>
                  {semuaVarian.map((v) => (
                    <option key={v.id_produk} value={v.id_produk}>
                      {v.nama_aroma} ({v.ukuran_ml} ml) — {rupiah(v.harga_satuan)}
                      {Number(detail.tipe) === 1 ? ` [Stok: ${v.stok}]` : ''}
                    </option>
                  ))}
                </select>
                <button type="button" className="btn garis btn-icon" onClick={tambahItem} disabled={!pilihTambah}>
                  <IconPlus size={15} />
                  <span>Tambah Item</span>
                </button>
              </div>
            )}
          </div>

          <div className="panel">
            <Field label="Alasan Perubahan (Wajib)" galat={galat.alasan} petunjuk="Akan tercatat pada riwayat perubahan (audit) dan mutasi stok.">
              <input
                type="text"
                disabled={sudahBatal || terkunciKasir}
                placeholder="Contoh: Pembeli menambah 1 botol / ganti alamat pengiriman"
                value={form.alasan}
                onChange={(e) => setForm({ ...form, alasan: e.target.value })}
              />
            </Field>
          </div>
        </div>

        {/* Kolom Kanan: Ringkasan & Aksi */}
        <div className="panel" style={{ alignSelf: 'start', position: 'sticky', top: 20 }}>
          <h3 className="teks-emas" style={{ marginBottom: 14 }}>Ringkasan Perubahan</h3>
          <div className="detail-kv-list">
            <div className="detail-kv"><span>Total sebelumnya</span><span>{rupiah(detail.total)}</span></div>
            <div className="detail-kv"><span>Subtotal produk baru</span><span>{rupiah(subtotalBaru)}</span></div>
            <div className="detail-kv"><span>Ongkos kirim baru</span><span>{rupiah(ongkirBaru)}</span></div>
            <div className="detail-kv"><span>Total tagihan baru</span><strong className="teks-emas">{rupiah(totalBaru)}</strong></div>
            <div className="detail-kv"><span>Pembayaran tercatat</span><strong className="teks-hijau">{rupiah(dibayar)}</strong></div>
            <div className="detail-kv">
              <span>Sisa tagihan</span>
              <strong className={sisaBaru > 0 ? 'teks-kuning' : 'teks-hijau'}>{rupiah(sisaBaru)}</strong>
            </div>
          </div>

          {dibayar > totalBaru && (
            <div className="info-banner-subtle" style={{ marginTop: 12 }}>
              <IconAlertTriangle size={16} />
              <span>Total baru lebih kecil dari pembayaran tercatat. Pastikan selisih diselesaikan dengan pembeli.</span>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 20 }}>
            <button
              type="submit"
              className="btn blok"
              disabled={simpan || sudahBatal || terkunciKasir || itemList.length === 0}
            >
              {simpan ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
            {!sudahBatal && !terkunciKasir && (
              <button
                type="button"
                className="btn bahaya blok"
                onClick={() => setBukaBatal(true)}
              >
                Batalkan Pesanan
              </button>
            )}
          </div>
        </div>
      </form>

      {bukaBatal && (
        <Dialog
          judul={`Batalkan Pesanan ${detail.no_pesanan}`}
          icon={<IconAlertTriangle size={18} />}
          onTutup={() => setBukaBatal(false)}
          aksi={
            <>
              <button type="button" className="btn garis" onClick={() => setBukaBatal(false)}>Tutup</button>
              <button
                type="submit"
                form="form-batal-pesanan"
                className="btn bahaya"
                disabled={prosesBatal || !alasanBatal.trim()}
              >
                {prosesBatal ? 'Membatalkan...' : 'Konfirmasi Batalkan'}
              </button>
            </>
          }
        >
          <form id="form-batal-pesanan" onSubmit={onKonfirmasiBatal}>
            <p className="redup" style={{ marginBottom: 14 }}>
              Pesanan berstatus Ready akan mengembalikan stok ke gudang secara otomatis. Pesanan batal tidak dihitung ke penjualan.
            </p>
            {dibayar > 0 && (
              <div className="kotak-galat" style={{ marginBottom: 14 }}>
                <IconAlertTriangle size={16} />
                <span>Sudah tercatat pembayaran {rupiah(dibayar)}. Lakukan pengembalian dana manual kepada pembeli bila diperlukan.</span>
              </div>
            )}
            <Field label="Alasan Pembatalan (Wajib)">
              <textarea
                rows={3}
                value={alasanBatal}
                onChange={(e) => setAlasanBatal(e.target.value)}
                placeholder="Contoh: Pembeli membatalkan pesanan sebelum dikirim"
              />
            </Field>
          </form>
        </Dialog>
      )}
    </div>
  );
}
