import { useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { useTransaksi } from '../transaksiState';
import { useToast } from './Toast';
import Dialog from './Dialog';
import { Field } from './ui';
import { IconCheck, IconEye, IconEyeOff, IconInfo, IconLock } from './icons';

/** Dialog ubah kata sandi khusus Pemilik. Berhasil -> akhiri sesi & minta login ulang. */
export default function UbahSandiDialog({ onTutup }) {
  const { keluar } = useAuth();
  const { resetTransaksi } = useTransaksi();
  const toast = useToast();

  const [lama, setLama] = useState('');
  const [baru, setBaru] = useState('');
  const [konfirmasi, setKonfirmasi] = useState('');
  const [lihatLama, setLihatLama] = useState(false);
  const [lihatBaru, setLihatBaru] = useState(false);
  const [galat, setGalat] = useState({});
  const [pesan, setPesan] = useState('');
  const [proses, setProses] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    const g = {};
    if (!lama) g.kata_sandi_lama = 'Kata sandi lama wajib diisi';
    if (!baru || baru.length < 6) g.kata_sandi_baru = 'Kata sandi baru minimal 6 karakter';
    if (!konfirmasi) g.konfirmasi_kata_sandi = 'Konfirmasi kata sandi wajib diisi';
    else if (konfirmasi !== baru) g.konfirmasi_kata_sandi = 'Konfirmasi kata sandi tidak cocok';
    if (lama && baru && lama === baru) g.kata_sandi_baru = 'Kata sandi baru harus berbeda dari kata sandi lama';
    setGalat(g);
    setPesan('');
    if (Object.keys(g).length) return;

    setProses(true);
    try {
      await api.patch('/api/auth/sandi', {
        kata_sandi_lama: lama,
        kata_sandi_baru: baru,
        konfirmasi_kata_sandi: konfirmasi,
      });
      toast('Kata sandi diperbarui. Silakan masuk kembali.');
      resetTransaksi();
      onTutup();
      await keluar('Kata sandi berhasil diubah. Silakan masuk kembali menggunakan kata sandi baru.', '/login-pemilik');
    } catch (err) {
      setGalat(err.galat || {});
      setPesan(err.message);
    } finally {
      setProses(false);
    }
  }

  return (
    <Dialog
      judul="Ubah Kata Sandi Pemilik"
      icon={<IconLock size={18} />}
      onTutup={onTutup}
      aksi={
        <>
          <button type="button" className="btn garis" onClick={onTutup} disabled={proses}>
            Batal
          </button>
          <button type="submit" form="form-ubah-sandi-pemilik" className="btn btn-icon" disabled={proses}>
            <IconCheck size={15} />
            <span>{proses ? 'Menyimpan...' : 'Simpan & Login Ulang'}</span>
          </button>
        </>
      }
    >
      <form id="form-ubah-sandi-pemilik" onSubmit={onSubmit}>
        <div className="info-banner-subtle" style={{ marginBottom: 16 }}>
          <IconInfo size={16} />
          <span>
            Setelah kata sandi berhasil diubah, sesi dan token lama otomatis dihentikan dan Anda akan diminta login ulang.
          </span>
        </div>

        {pesan && !Object.keys(galat).length && (
          <div className="kotak-galat" style={{ marginBottom: 14 }}>{pesan}</div>
        )}

        <Field label="Kata Sandi Lama" galat={galat.kata_sandi_lama} icon={<IconLock size={14} />}>
          <div className="input-icon-wrap">
            <input
              type={lihatLama ? 'text' : 'password'}
              value={lama}
              onChange={(e) => setLama(e.target.value)}
              placeholder="Masukkan kata sandi saat ini"
              autoComplete="current-password"
            />
            <button
              type="button"
              className="input-icon-btn-kanan"
              onClick={() => setLihatLama((s) => !s)}
              aria-label="Lihat kata sandi lama"
            >
              {lihatLama ? <IconEyeOff size={16} /> : <IconEye size={16} />}
            </button>
          </div>
        </Field>

        <Field
          label="Kata Sandi Baru"
          galat={galat.kata_sandi_baru}
          petunjuk="Minimal 6 karakter dan berbeda dari kata sandi lama"
          icon={<IconLock size={14} />}
        >
          <div className="input-icon-wrap">
            <input
              type={lihatBaru ? 'text' : 'password'}
              value={baru}
              onChange={(e) => setBaru(e.target.value)}
              placeholder="Minimal 6 karakter"
              autoComplete="new-password"
            />
            <button
              type="button"
              className="input-icon-btn-kanan"
              onClick={() => setLihatBaru((s) => !s)}
              aria-label="Lihat kata sandi baru"
            >
              {lihatBaru ? <IconEyeOff size={16} /> : <IconEye size={16} />}
            </button>
          </div>
        </Field>

        <Field label="Konfirmasi Kata Sandi Baru" galat={galat.konfirmasi_kata_sandi} icon={<IconLock size={14} />}>
          <input
            type={lihatBaru ? 'text' : 'password'}
            value={konfirmasi}
            onChange={(e) => setKonfirmasi(e.target.value)}
            placeholder="Ulangi kata sandi baru"
            autoComplete="new-password"
          />
        </Field>
      </form>
    </Dialog>
  );
}
