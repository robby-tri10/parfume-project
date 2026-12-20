import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTransaksi } from '../transaksiState';
import { Field, Kepala } from '../components/ui';
import { IconUser, IconArrowLeft, IconArrowRight, IconTruck } from '../components/icons';

const WA_RE = /^08\d{8,11}$/;

/** L-12 Isi Data Diri / Data Pelanggan (UC-05, Tabel 6.6, Note 5). */
export default function DataPelanggan() {
  const nav = useNavigate();
  const { tipe, items, pelanggan, setPelanggan } = useTransaksi();
  const [form, setForm] = useState(pelanggan);
  const [galat, setGalat] = useState({});

  useEffect(() => {
    if (items.length === 0) nav('/transaksi', { replace: true });
  }, [items.length, nav]);

  function ubah(k, val) {
    setForm((s) => ({ ...s, [k]: val }));
  }

  function lanjut(e) {
    e.preventDefault();
    const g = {};
    const nama = form.nama_pembeli.trim();
    const wa = form.kontak.replace(/[\s-]/g, '');

    if (form.jenis_pembeli !== 0 && form.jenis_pembeli !== 1) g.jenis_pembeli = 'Pilih jenis pembeli';
    if (!nama) g.nama_pembeli = 'Nama pembeli wajib diisi';
    else if (nama.length > 100) g.nama_pembeli = 'Nama pembeli maksimal 100 karakter';
    if (!wa || !WA_RE.test(wa)) g.kontak = 'Nomor WhatsApp tidak valid (contoh: 081234567890)';

    if (!form.cara_serah) {
      g.cara_serah = 'Pilih metode pengambilan';
    } else if (form.cara_serah === 'cod') {
      if (!form.lokasi_cod.trim()) g.lokasi_cod = 'Alamat atau lokasi wajib diisi';
    } else if (form.cara_serah === 'kurir') {
      if (!form.alamat.trim()) g.alamat = 'Alamat atau lokasi wajib diisi';
      if (form.ongkos_kirim !== '' && (Number(form.ongkos_kirim) < 0 || !Number.isInteger(Number(form.ongkos_kirim)))) {
        g.ongkos_kirim = 'Ongkos kirim harus angka 0 atau lebih';
      }
    }

    setGalat(g);
    if (Object.keys(g).length) return;

    setPelanggan({
      ...form,
      nama_pembeli: nama,
      kontak: wa,
      ongkos_kirim: form.cara_serah === 'kurir' ? Number(form.ongkos_kirim || 0) : 0,
      lokasi_cod: form.cara_serah === 'cod' ? form.lokasi_cod.trim() : '',
      alamat: form.cara_serah === 'kurir' ? form.alamat.trim() : '',
      kurir: form.cara_serah === 'kurir' ? form.kurir.trim() : '',
      no_resi: form.cara_serah === 'kurir' ? form.no_resi.trim() : '',
    });
    nav('/transaksi/metode');
  }

  if (items.length === 0) return null;

  return (
    <div className="halaman-pelanggan">
      <Kepala
        judul="Isi Data Diri"
        sub="Lengkapi informasi pelanggan sebelum memilih metode pembayaran"
        icon={<IconUser size={22} />}
      />

      <div className="keranjang-breadcrumb-bar">
        <span className="breadcrumb-teks">TRANSAKSI / DATA PELANGGAN</span>
        <span className={`lencana ${tipe === 0 ? 'kuning' : 'hijau'}`}>
          Tipe pesanan: {tipe === 0 ? 'PO' : 'Ready'}
        </span>
      </div>

      <form onSubmit={lanjut} noValidate>
        <div className="panel panel-pelanggan">
          <div className="pelanggan-header-seksi">
            <div>
              <h2>Data Pelanggan</h2>
              <p>Masukkan data pelanggan untuk mencatat pesanan.</p>
            </div>
          </div>

          <Field label="Jenis Pembeli *" galat={galat.jenis_pembeli}>
            <div className="radio-card-grid2">
              <button
                type="button"
                className={`radio-card ${form.jenis_pembeli === 0 ? 'aktif' : ''}`}
                onClick={() => ubah('jenis_pembeli', 0)}
              >
                <span className="radio-dot" />
                <span>Langsung</span>
              </button>
              <button
                type="button"
                className={`radio-card ${form.jenis_pembeli === 1 ? 'aktif' : ''}`}
                onClick={() => ubah('jenis_pembeli', 1)}
              >
                <span className="radio-dot" />
                <span>Reseller</span>
              </button>
            </div>
          </Field>

          <div className="baris2">
            <Field label="Nama Lengkap *" galat={galat.nama_pembeli}>
              <input
                type="text"
                placeholder="Masukkan nama lengkap"
                value={form.nama_pembeli}
                onChange={(e) => ubah('nama_pembeli', e.target.value)}
                className={galat.nama_pembeli ? 'salah' : ''}
              />
            </Field>
            <Field label="No. WhatsApp *" galat={galat.kontak}>
              <input
                type="tel"
                inputMode="numeric"
                placeholder="Contoh: 081234567890"
                value={form.kontak}
                onChange={(e) => ubah('kontak', e.target.value)}
                className={galat.kontak ? 'salah' : ''}
              />
            </Field>
          </div>

          <div className="baris2">
            <Field label="Metode Pengambilan *" galat={galat.cara_serah}>
              <select
                value={form.cara_serah}
                onChange={(e) => ubah('cara_serah', e.target.value)}
                className={galat.cara_serah ? 'salah' : ''}
              >
                <option value="">Pilih metode pengambilan</option>
                <option value="cod">COD</option>
                <option value="kurir">Kurir</option>
                <option value="ambil_di_toko">Ambil di toko</option>
              </select>
            </Field>

            {form.cara_serah === 'cod' && (
              <Field label="Lokasi COD *" galat={galat.lokasi_cod}>
                <input
                  type="text"
                  placeholder="Contoh: Ruko RAN / Kopipin"
                  value={form.lokasi_cod}
                  onChange={(e) => ubah('lokasi_cod', e.target.value)}
                  className={galat.lokasi_cod ? 'salah' : ''}
                />
              </Field>
            )}

            {form.cara_serah === 'kurir' && (
              <Field label="Alamat Pengiriman *" galat={galat.alamat}>
                <input
                  type="text"
                  placeholder="Masukkan alamat tujuan pengiriman"
                  value={form.alamat}
                  onChange={(e) => ubah('alamat', e.target.value)}
                  className={galat.alamat ? 'salah' : ''}
                />
              </Field>
            )}

            {form.cara_serah === 'ambil_di_toko' && (
              <Field label="Lokasi Pengambilan">
                <input type="text" value="Diambil langsung di toko RAN Partner" disabled />
              </Field>
            )}
          </div>

          {form.cara_serah === 'kurir' && (
            <div className="subpanel-kurir">
              <div className="subpanel-judul">
                <IconTruck size={15} />
                <span>Informasi Pengiriman Kurir (KF-14)</span>
              </div>
              <div className="baris3">
                <Field label="Kurir" galat={galat.kurir}>
                  <input
                    type="text"
                    placeholder="Contoh: J&T, JNE"
                    value={form.kurir}
                    onChange={(e) => ubah('kurir', e.target.value)}
                  />
                </Field>
                <Field label="Nomor Resi (Opsional)" galat={galat.no_resi}>
                  <input
                    type="text"
                    placeholder="Isi bila resi sudah ada"
                    value={form.no_resi}
                    onChange={(e) => ubah('no_resi', e.target.value)}
                  />
                </Field>
                <Field label="Ongkos Kirim (Rp)" galat={galat.ongkos_kirim}>
                  <input
                    type="number"
                    min={0}
                    placeholder="0"
                    value={form.ongkos_kirim}
                    onChange={(e) => ubah('ongkos_kirim', e.target.value)}
                    className={galat.ongkos_kirim ? 'salah' : ''}
                  />
                </Field>
              </div>
            </div>
          )}

          <Field label="Catatan Pesanan (Opsional)" galat={galat.catatan}>
            <input
              type="text"
              placeholder="Tambahkan catatan khusus untuk pesanan ini..."
              value={form.catatan}
              onChange={(e) => ubah('catatan', e.target.value)}
            />
          </Field>
        </div>

        <div className="aksi-bawah-antara">
          <button type="button" className="btn garis" onClick={() => nav('/transaksi')}>
            <IconArrowLeft size={16} />
            <span>KEMBALI</span>
          </button>
          <button type="submit" className="btn">
            <span>LANJUT KE PEMBAYARAN</span>
            <IconArrowRight size={16} />
          </button>
        </div>
      </form>
    </div>
  );
}
