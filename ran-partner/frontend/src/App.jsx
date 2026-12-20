import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth';
import { TransaksiProvider } from './transaksiState';
import { ToastProvider } from './components/Toast';
import Layout, { MENU } from './components/Layout';
import Login from './pages/Login';
import Beranda from './pages/Beranda';
import Produk from './pages/Produk';
import ProdukForm from './pages/ProdukForm';
import Stok from './pages/Stok';
import StokForm from './pages/StokForm';
import Katalog from './pages/Katalog';
import PilihVarian from './pages/PilihVarian';
import Keranjang from './pages/Keranjang';
import DataPelanggan from './pages/DataPelanggan';
import MetodePembayaran from './pages/MetodePembayaran';
import StatusPembayaran from './pages/StatusPembayaran';
import Pembayaran from './pages/Pembayaran';
import DetailPesanan from './pages/DetailPesanan';
import Pengeluaran from './pages/Pengeluaran';
import Pengguna from './pages/Pengguna';
import PenggunaForm from './pages/PenggunaForm';
import Riwayat from './pages/Riwayat';
import PesananUbah from './pages/PesananUbah';
import BuktiTransaksi from './pages/BuktiTransaksi';
import Rekap from './pages/Rekap';
import Rekapan from './pages/Rekapan';
import Segera from './pages/Segera';

function Terlindungi() {
  const { pengguna, siap, ruteMasuk } = useAuth();
  if (!siap) return <div className="kosong" style={{ padding: 60 }}>Memuat...</div>;
  if (!pengguna) return <Navigate to={ruteMasuk || '/login'} replace />;
  return <Layout />;
}
/** Rute khusus pemilik. Pemeriksaan sebenarnya tetap di backend (KNF-02), ini hanya merapikan antarmuka. */
function KhususPemilik({ children }) {
  const { pengguna } = useAuth();
  return pengguna.peran === 'pemilik' ? children : <Navigate to="/beranda" replace />;
}

export default function App() {
  const segera = [...new Set(Object.values(MENU).flat().filter((m) => !m.siap).map((m) => m.to))];
  return (
    <BrowserRouter>
      <AuthProvider>
        <TransaksiProvider>
          <ToastProvider>
            <Routes>
              <Route path="/login" element={<Login portal="kasir" />} />
              <Route path="/login-pemilik" element={<Login portal="pemilik" />} />
              <Route path="/bukti/:token" element={<BuktiTransaksi />} />
              <Route element={<Terlindungi />}>
                <Route path="/beranda" element={<Beranda />} />
                <Route path="/katalog" element={<Katalog />} />
                <Route path="/katalog/pilih/:id" element={<PilihVarian />} />
                <Route path="/transaksi" element={<Keranjang />} />
                <Route path="/transaksi/pelanggan" element={<DataPelanggan />} />
                <Route path="/transaksi/metode" element={<MetodePembayaran />} />
                <Route path="/transaksi/status/:no" element={<StatusPembayaran />} />
                <Route path="/pembayaran" element={<Pembayaran />} />
                <Route path="/riwayat" element={<Riwayat />} />
                <Route path="/pesanan/:no" element={<DetailPesanan />} />
                <Route path="/pesanan/:no/ubah" element={<PesananUbah />} />
                <Route path="/pesanan/:no/bukti" element={<BuktiTransaksi />} />
                <Route path="/pengeluaran" element={<Pengeluaran />} />
                <Route path="/rekap" element={<Rekap />} />
                <Route path="/stok" element={<Stok />} />
                <Route path="/stok/ubah" element={<KhususPemilik><StokForm /></KhususPemilik>} />
                <Route path="/produk" element={<KhususPemilik><Produk /></KhususPemilik>} />
                <Route path="/produk/baru" element={<KhususPemilik><ProdukForm /></KhususPemilik>} />
                <Route path="/produk/aroma/:id" element={<KhususPemilik><ProdukForm /></KhususPemilik>} />
                <Route path="/rekapan" element={<KhususPemilik><Rekapan /></KhususPemilik>} />
                <Route path="/pengguna" element={<KhususPemilik><Pengguna /></KhususPemilik>} />
                <Route path="/pengguna/baru" element={<KhususPemilik><PenggunaForm /></KhususPemilik>} />
                <Route path="/pengguna/:id" element={<KhususPemilik><PenggunaForm /></KhususPemilik>} />
                {segera.map((p) => <Route key={p} path={p} element={<Segera />} />)}
              </Route>
              <Route path="*" element={<Navigate to="/beranda" replace />} />
            </Routes>
          </ToastProvider>
        </TransaksiProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
