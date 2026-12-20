import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { useToast } from '../components/Toast';
import { Field, Kepala } from '../components/ui';
import {
  IconArrowLeft,
  IconEye,
  IconEyeOff,
  IconInfo,
  IconLock,
  IconUsers,
} from '../components/icons';

/** L-04 Form Tambah / Edit Akun Kasir & Reset Kata Sandi (UC-02). */
export default function PenggunaForm() {
  const { id } = useParams();
  const modeEdit = Boolean(id);
  const nav = useNavigate();
  const toast = useToast();

  const [memuat, setMemuat] = useState(modeEdit);
  const [simpan, setSimpan] = useState(false);
  const [galatUmum, setGalatUmum] = useState('');
  const [galat, setGalat] = useState({});
  const [tampilSandi, setTampilSandi] = useState(false);

  const [form, setForm] = useState({
    nama: '',
    nama_pengguna: '',
    kata_sandi: '',
    konfirmasi_kata_sandi: '',
    no_whatsapp: '',
    email: '',
    status_aktif: 1,
  });

  // Form terpisah untuk atur ulang kata sandi pada mode edit
  const [sandiBaru, setSandiBaru] = useState('');
  const [konfSandiBaru, setKonfSandiBaru] = useState('');
  const [galatSandi, setGalatSandi] = useState({});
  const [prosesSandi, setProsesSandi] = useState(false);

  useEffect(() => {
    if (!modeEdit) return;
    let batal = false;
    setMemuat(true);
    api.get(`/api/pengguna/${id}`)
      .then((u) => {
        if (!batal) {
          setForm({
            nama: u.nama || '',
            nama_pengguna: u.nama_pengguna || '',
            kata_sandi: '',
            konfirmasi_kata_sandi: '',
            no_whatsapp: u.no_whatsapp || '',
            email: u.email || '',
            status_aktif: Number(u.status_aktif ?? 1),
          });
          setMemuat(false);
        }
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
  }, [id, modeEdit]);

  async function onSubmit(e) {
    e.preventDefault();
    setSimpan(true);
    setGalat({});
    setGalatUmum('');
    try {
      if (modeEdit) {
        await api.put(`/api/pengguna/${id}`, {
          nama: form.nama,
          nama_pengguna: form.nama_pengguna,
          no_whatsapp: form.no_whatsapp,
          email: form.email,
          status_aktif: form.status_aktif,
        });
        toast('Data akun kasir diperbarui');
      } else {
        await api.post('/api/pengguna', form);
        toast('Akun kasir baru berhasil ditambahkan');
      }
      nav('/pengguna');
    } catch (err) {
      setGalat(err.galat || {});
      setGalatUmum(err.message);
    } finally {
      setSimpan(false);
    }
  }

  async function onResetSandi(e) {
    e.preventDefault();
    setProsesSandi(true);
    setGalatSandi({});
    try {
      await api.patch(`/api/pengguna/${id}/sandi`, {
        kata_sandi_baru: sandiBaru,
        konfirmasi_kata_sandi: konfSandiBaru,
      });
      setSandiBaru('');
      setKonfSandiBaru('');
      toast('Kata sandi kasir berhasil diatur ulang');
    } catch (err) {
      setGalatSandi(err.galat || {});
      toast(err.message, 'galat');
    } finally {
      setProsesSandi(false);
    }
  }

  if (memuat) return <div className="kosong">Memuat data pengguna...</div>;

  return (
    <div className="halaman-pengguna-form">
      <Kepala
        judul={modeEdit ? 'Edit Akun Kasir' : 'Tambah Akun Kasir'}
        sub={
          modeEdit
            ? 'Perbarui identitas, status aktif, atau atur ulang kata sandi kasir'
            : 'Buat akun kasir baru untuk mencatat transaksi dan pengeluaran'
        }
        icon={<IconUsers size={22} />}
        kanan={
          <button type="button" className="btn garis btn-icon" onClick={() => nav('/pengguna')}>
            <IconArrowLeft size={16} />
            <span>Kembali</span>
          </button>
        }
      />

      {galatUmum && (
        <div className="kotak-galat" style={{ marginBottom: 16 }}>
          <span>{galatUmum}</span>
        </div>
      )}

      <div className="baris2">
        <form className="panel" onSubmit={onSubmit}>
          <h3 className="teks-emas" style={{ marginBottom: 16 }}>Informasi Akun</h3>

          <Field label="Nama Lengkap" galat={galat.nama}>
            <input
              type="text"
              placeholder="Contoh: Dina Permata"
              value={form.nama}
              onChange={(e) => setForm({ ...form, nama: e.target.value })}
            />
          </Field>

          <Field label="Username" galat={galat.nama_pengguna} petunjuk="4-20 karakter huruf, angka, titik, garis bawah, atau strip">
            <input
              type="text"
              placeholder="Contoh: kasir02"
              value={form.nama_pengguna}
              onChange={(e) => setForm({ ...form, nama_pengguna: e.target.value })}
            />
          </Field>

          <div className="baris2">
            <Field label="No. WhatsApp (Opsional)" galat={galat.no_whatsapp}>
              <input
                type="text"
                placeholder="081234567890"
                value={form.no_whatsapp}
                onChange={(e) => setForm({ ...form, no_whatsapp: e.target.value })}
              />
            </Field>
            <Field label="Email (Opsional)" galat={galat.email}>
              <input
                type="email"
                placeholder="kasir@ranpartner.id"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </Field>
          </div>

          <div className="baris2">
            <Field label="Peran Akun">
              <input type="text" value="Kasir (Terkunci)" disabled />
            </Field>
            <Field label="Status Akun" galat={galat.status_aktif}>
              <select
                value={form.status_aktif}
                onChange={(e) => setForm({ ...form, status_aktif: Number(e.target.value) })}
              >
                <option value={1}>Aktif (Dapat masuk)</option>
                <option value={0}>Nonaktif (Diblokir)</option>
              </select>
            </Field>
          </div>

          {!modeEdit && (
            <div className="baris2">
              <Field label="Kata Sandi" galat={galat.kata_sandi} petunjuk="Minimal 6 karakter">
                <div className="input-icon-wrap">
                  <input
                    type={tampilSandi ? 'text' : 'password'}
                    value={form.kata_sandi}
                    onChange={(e) => setForm({ ...form, kata_sandi: e.target.value })}
                  />
                  <button
                    type="button"
                    className="input-icon-btn-kanan"
                    onClick={() => setTampilSandi((s) => !s)}
                    title="Lihat kata sandi"
                  >
                    {tampilSandi ? <IconEyeOff size={16} /> : <IconEye size={16} />}
                  </button>
                </div>
              </Field>
              <Field label="Konfirmasi Kata Sandi" galat={galat.konfirmasi_kata_sandi}>
                <input
                  type={tampilSandi ? 'text' : 'password'}
                  value={form.konfirmasi_kata_sandi}
                  onChange={(e) => setForm({ ...form, konfirmasi_kata_sandi: e.target.value })}
                />
              </Field>
            </div>
          )}

          {modeEdit && (
            <div className="info-banner-subtle" style={{ marginTop: 10 }}>
              <IconInfo size={16} />
              <span>Seluruh perubahan status maupun profil pengguna dicatat dalam log audit sistem.</span>
            </div>
          )}

          <div className="panel-footer-aksi" style={{ marginTop: 20 }}>
            <button type="button" className="btn garis" onClick={() => nav('/pengguna')}>
              Batal
            </button>
            <button type="submit" className="btn" disabled={simpan}>
              {simpan ? 'Menyimpan...' : modeEdit ? 'Simpan Perubahan' : 'Buat Akun Kasir'}
            </button>
          </div>
        </form>

        {modeEdit && (
          <form className="panel" onSubmit={onResetSandi} style={{ alignSelf: 'start' }}>
            <h3 className="teks-emas" style={{ marginBottom: 6 }}>Atur Ulang Kata Sandi</h3>
            <p className="redup" style={{ marginBottom: 16 }}>
              Gunakan fitur ini bila kasir lupa kata sandi. Password baru minimal 6 karakter.
            </p>
            <Field label="Kata Sandi Baru" galat={galatSandi.kata_sandi_baru} icon={<IconLock size={14} />}>
              <input
                type="password"
                value={sandiBaru}
                onChange={(e) => setSandiBaru(e.target.value)}
                placeholder="Minimal 6 karakter"
              />
            </Field>
            <Field label="Konfirmasi Kata Sandi Baru" galat={galatSandi.konfirmasi_kata_sandi} icon={<IconLock size={14} />}>
              <input
                type="password"
                value={konfSandiBaru}
                onChange={(e) => setKonfSandiBaru(e.target.value)}
                placeholder="Ulangi kata sandi baru"
              />
            </Field>
            <div className="panel-footer-aksi" style={{ marginTop: 16 }}>
              <button type="submit" className="btn garis" disabled={prosesSandi}>
                {prosesSandi ? 'Memproses...' : 'Atur Ulang Kata Sandi'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
