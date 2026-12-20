import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatTanggalJam, qs } from '../api';
import { Kepala, LencanaStatus, StatCard } from '../components/ui';
import UbahSandiDialog from '../components/UbahSandiDialog';
import {
  IconCheckCircle,
  IconAlertCircle,
  IconPencil,
  IconPlus,
  IconSearch,
  IconUsers,
  IconCrown,
  IconLock,
} from '../components/icons';

/** L-03 Daftar Akun Kasir & Pengguna (UC-02, khusus Pemilik). */
export default function Pengguna() {
  const [data, setData] = useState(null);
  const [cari, setCari] = useState('');
  const [status, setStatus] = useState('');
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');
  const [bukaUbahSandi, setBukaUbahSandi] = useState(false);

  const muat = useCallback(async () => {
    setMemuat(true);
    try {
      const res = await api.get(`/api/pengguna${qs({ cari, status })}`);
      setData(res);
      setGalat('');
    } catch (e) {
      setGalat(e.message);
    } finally {
      setMemuat(false);
    }
  }, [cari, status]);

  useEffect(() => {
    const t = setTimeout(muat, 180);
    return () => clearTimeout(t);
  }, [muat]);

  const ring = data?.ringkasan || { total_pengguna: 0, akun_aktif: 0, akun_nonaktif: 0 };
  const daftar = data?.pengguna || [];

  return (
    <div className="halaman-pengguna">
      <Kepala
        judul="Kelola Pengguna"
        sub="Kelola akun kasir, status akses, dan keamanan kata sandi pemilik"
        icon={<IconUsers size={22} />}
        kanan={
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn garis btn-icon" onClick={() => setBukaUbahSandi(true)}>
              <IconLock size={15} />
              <span>Ubah Kata Sandi Pemilik</span>
            </button>
            <Link className="btn btn-icon" to="/pengguna/baru">
              <IconPlus size={16} />
              <span>Tambah Kasir</span>
            </Link>
          </div>
        }
      />

      <div className="kisi-kartu kisi-kartu-3">
        <StatCard
          judul="Total Pengguna"
          nilai={String(ring.total_pengguna)}
          ket="Pemilik dan seluruh akun kasir"
          icon={<IconUsers size={20} />}
          status="gold"
        />
        <StatCard
          judul="Akun Aktif"
          nilai={String(ring.akun_aktif)}
          ket="Dapat masuk ke sistem"
          icon={<IconCheckCircle size={20} />}
          status="emerald"
        />
        <StatCard
          judul="Akun Nonaktif"
          nilai={String(ring.akun_nonaktif)}
          ket="Akses login diblokir"
          icon={<IconAlertCircle size={20} />}
          status={ring.akun_nonaktif > 0 ? 'crimson' : 'default'}
        />
      </div>

      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="baris-filter">
          <div className="input-icon-wrap" style={{ flex: 1, minWidth: 220 }}>
            <IconSearch size={16} className="input-icon-kiri" />
            <input
              type="text"
              placeholder="Cari nama atau username..."
              value={cari}
              onChange={(e) => setCari(e.target.value)}
            />
          </div>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Semua Status</option>
            <option value="aktif">Aktif</option>
            <option value="nonaktif">Nonaktif</option>
          </select>
        </div>
      </div>

      {galat && (
        <div className="kotak-galat" style={{ marginBottom: 16 }}>
          <IconAlertCircle size={18} />
          <span>{galat}</span>
        </div>
      )}

      <div className="panel">
        <div className="panel-kepala-bar">
          <div>
            <h2>Daftar Akun</h2>
            <p className="redup">Menampilkan {daftar.length} pengguna terdaftar.</p>
          </div>
        </div>

        {memuat && !data ? (
          <div className="kosong">Memuat data pengguna...</div>
        ) : daftar.length === 0 ? (
          <div className="kosong">Tidak ada pengguna yang sesuai pencarian.</div>
        ) : (
          <>
            <div className="wadah-tabel sembunyi-ponsel">
              <table className="tabel">
                <thead>
                  <tr>
                    <th style={{ width: 105 }}>ID</th>
                    <th>Nama Pengguna</th>
                    <th style={{ width: 145 }}>Username</th>
                    <th style={{ width: 110 }}>Peran</th>
                    <th style={{ width: 115 }}>Status</th>
                    <th style={{ width: 170 }}>Terakhir Aktif</th>
                    <th className="tengah" style={{ width: 120 }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {daftar.map((u) => {
                    const isPemilik = u.peran === 'pemilik';
                    return (
                      <tr key={u.id_pengguna}>
                        <td><span className="kode-pill">{u.kode_pengguna}</span></td>
                        <td>
                          <strong>{u.nama}</strong>
                          {(u.no_whatsapp || u.email) && (
                            <div className="redup" style={{ fontSize: 12 }}>
                              {[u.no_whatsapp, u.email].filter(Boolean).join(' • ')}
                            </div>
                          )}
                        </td>
                        <td><code>@{u.nama_pengguna}</code></td>
                        <td>
                          <span className={`lencana ${isPemilik ? 'kuning' : 'hijau'}`}>
                            {isPemilik ? <IconCrown size={11} /> : null}
                            <span>{isPemilik ? 'Pemilik' : 'Kasir'}</span>
                          </span>
                        </td>
                        <td><LencanaStatus aktif={Number(u.status_aktif) === 1} /></td>
                        <td className="redup" style={{ fontSize: 12.5 }}>
                          {u.terakhir_aktif ? formatTanggalJam(u.terakhir_aktif) : 'Belum pernah masuk'}
                        </td>
                        <td className="tengah">
                          {isPemilik ? (
                            <button
                              type="button"
                              className="btn garis kecil btn-icon"
                              onClick={() => setBukaUbahSandi(true)}
                            >
                              <IconLock size={13} />
                              <span>Ubah Sandi</span>
                            </button>
                          ) : (
                            <Link className="btn garis kecil btn-icon" to={`/pengguna/${u.id_pengguna}`}>
                              <IconPencil size={13} />
                              <span>Edit</span>
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="tampil-ponsel daftar-kartu-mobile">
              {daftar.map((u) => {
                const isPemilik = u.peran === 'pemilik';
                return (
                  <div className="kartu-mobile-item" key={u.id_pengguna}>
                    <div className="kartu-mobile-atas">
                      <div>
                        <span className="kode-pill">{u.kode_pengguna}</span>
                        <div style={{ marginTop: 6 }}><strong>{u.nama}</strong></div>
                        <div className="redup" style={{ fontSize: 12 }}>@{u.nama_pengguna}</div>
                      </div>
                      <LencanaStatus aktif={Number(u.status_aktif) === 1} />
                    </div>
                    <div className="kartu-mobile-bawah">
                      <span className="redup" style={{ fontSize: 12 }}>
                        {isPemilik ? 'Pemilik (Akun utama)' : 'Kasir'}
                      </span>
                      {isPemilik ? (
                        <button
                          type="button"
                          className="btn garis kecil btn-icon"
                          onClick={() => setBukaUbahSandi(true)}
                        >
                          <IconLock size={13} />
                          <span>Ubah Sandi</span>
                        </button>
                      ) : (
                        <Link className="btn garis kecil btn-icon" to={`/pengguna/${u.id_pengguna}`}>
                          <IconPencil size={13} />
                          <span>Edit</span>
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {bukaUbahSandi && <UbahSandiDialog onTutup={() => setBukaUbahSandi(false)} />}
    </div>
  );
}
