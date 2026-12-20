import { createContext, useContext, useEffect, useState } from 'react';

const KUNCI_SESI = 'ran_keranjang_v2';
export const BIAYA_PO_PER_BOTOL = 5000;

const AWAL = {
  tipe: 1, // 1 = Ready, 0 = PO
  items: [],
  pelanggan: {
    jenis_pembeli: 0,
    nama_pembeli: '',
    kontak: '',
    cara_serah: '',
    lokasi_cod: '',
    alamat: '',
    kurir: '',
    no_resi: '',
    ongkos_kirim: '',
    catatan: '',
  },
};

function bacaAwal() {
  try {
    const raw = sessionStorage.getItem(KUNCI_SESI);
    if (!raw) return AWAL;
    const p = JSON.parse(raw);
    return {
      tipe: p.tipe === 0 ? 0 : 1,
      items: Array.isArray(p.items) ? p.items : [],
      pelanggan: { ...AWAL.pelanggan, ...(p.pelanggan || {}) },
    };
  } catch {
    return AWAL;
  }
}

const Ctx = createContext(null);

export function TransaksiProvider({ children }) {
  const [state, setState] = useState(bacaAwal);

  useEffect(() => {
    try {
      sessionStorage.setItem(KUNCI_SESI, JSON.stringify(state));
    } catch { /* abaikan penyimpanan penuh */ }
  }, [state]);

  function setTipe(tipeBaru) {
    const t = tipeBaru === 0 ? 0 : 1;
    setState((s) => {
      // Saat kembali ke Ready, pastikan item keranjang tidak melebihi stok tersedia
      const items = t === 1
        ? s.items
            .map((it) => ({ ...it, jumlah: Math.min(it.jumlah, Math.max(0, Number(it.stok || 0))) }))
            .filter((it) => it.jumlah > 0)
        : s.items;
      return { ...s, tipe: t, items };
    });
  }

  function tambahItem(baru) {
    setState((s) => {
      const idx = s.items.findIndex((x) => x.id_produk === baru.id_produk);
      if (idx === -1) return { ...s, items: [...s.items, baru] };
      const salin = [...s.items];
      const gabungan = salin[idx].jumlah + baru.jumlah;
      salin[idx] = {
        ...salin[idx],
        ...baru,
        jumlah: s.tipe === 1 ? Math.min(gabungan, baru.stok) : gabungan,
      };
      return { ...s, items: salin };
    });
  }

  function ubahJumlah(id_produk, jumlahBaru) {
    setState((s) => {
      const items = s.items
        .map((it) => {
          if (it.id_produk !== id_produk) return it;
          let j = Math.max(0, Number(jumlahBaru) || 0);
          if (s.tipe === 1) j = Math.min(j, Number(it.stok || 0));
          return { ...it, jumlah: j };
        })
        .filter((it) => it.jumlah > 0);
      return { ...s, items };
    });
  }

  function hapusItem(id_produk) {
    setState((s) => ({ ...s, items: s.items.filter((x) => x.id_produk !== id_produk) }));
  }

  function setPelanggan(data) {
    setState((s) => ({ ...s, pelanggan: { ...s.pelanggan, ...data } }));
  }

  function resetTransaksi() {
    setState(AWAL);
  }

  const biayaPO = state.tipe === 0 ? BIAYA_PO_PER_BOTOL : 0;
  const totalBotol = state.items.reduce((a, b) => a + b.jumlah, 0);
  const totalBiayaPO = state.tipe === 0 ? totalBotol * BIAYA_PO_PER_BOTOL : 0;
  const subtotalBarang = state.items.reduce((a, b) => a + b.jumlah * (Number(b.harga_jual) + biayaPO), 0);
  const ongkosKirim = state.pelanggan.cara_serah === 'kurir' ? Math.max(0, Number(state.pelanggan.ongkos_kirim) || 0) : 0;
  const totalKeseluruhan = subtotalBarang + ongkosKirim;

  return (
    <Ctx.Provider
      value={{
        ...state,
        biayaPO,
        totalBotol,
        totalBiayaPO,
        subtotalBarang,
        ongkosKirim,
        totalKeseluruhan,
        setTipe,
        tambahItem,
        ubahJumlah,
        hapusItem,
        setPelanggan,
        resetTransaksi,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export const useTransaksi = () => useContext(Ctx);
