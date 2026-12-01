import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Lock,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { TallyoLogo } from './TallyoLogo';

interface PublicDownloadGateProps {
  onUnlockOwner: () => void;
}

const OWNER_PASSCODE = import.meta.env.VITE_OWNER_PASSCODE || 'tallyo2026';

export function PublicDownloadGate({ onUnlockOwner }: PublicDownloadGateProps) {
  const [modalOpen, setModalOpen] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).has('owner');
    } catch {
      return false;
    }
  });
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (passcode.trim() === OWNER_PASSCODE) {
      try {
        localStorage.setItem('tallyo:owner-access:v1', '1');
      } catch {
        // Ignore storage errors
      }
      setError('');
      onUnlockOwner();
      return;
    }
    setError('Kode akses pemilik tidak valid.');
  };

  return (
    <div className="min-h-dvh bg-[#F7F7F5] text-[#111111]">
      <header className="mx-auto flex max-w-4xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2.5">
          <TallyoLogo className="h-10 w-10" variant="dark" />
          <span className="text-xl font-extrabold tracking-tight text-[#111111]">Tallyo</span>
        </div>
        <button
          type="button"
          onClick={() => {
            setError('');
            setPasscode('');
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5E0] bg-white px-3.5 py-2 text-xs font-semibold text-[#404040] hover:border-[#111111] hover:text-[#111111]"
        >
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          Akses Pemilik
        </button>
      </header>

      <main className="mx-auto max-w-4xl px-5 pb-14 pt-2">
        {/* Hero Card */}
        <section className="relative overflow-hidden rounded-3xl bg-[#111111] p-6 text-white sm:p-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-[#222222]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-4 top-10 h-20 w-20 rounded-full border-4 border-[#FACC15]/40"
          />

          <div className="relative max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FACC15] px-3 py-1 text-xs font-bold text-[#111111]">
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              Versi Android Resmi · Gratis & Tanpa Iklan
            </span>
            <h1 className="mt-4 text-3xl font-extrabold leading-tight sm:text-4xl">
              Catat keuangan harian & keluarga lebih rapi dengan Tallyo.
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-white/80 sm:text-base">
              Kelola multi-dompet, multi-buku, transfer antar-dompet, target tabungan, pengingat
              tagihan, hingga laporan CSV & PDF langsung dari HP Android kamu — 100% offline-first.
            </p>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
              <a
                href="/Tallyo.apk"
                download="Tallyo.apk"
                className="inline-flex min-h-13 items-center justify-center gap-2.5 rounded-full bg-[#FACC15] px-7 text-base font-bold text-[#111111] transition-colors hover:bg-[#EAB308]"
              >
                <Download className="h-5 w-5" aria-hidden="true" />
                Download Tallyo.apk
              </a>
              <span className="text-xs text-white/70">
                Android 7.0+ · v1.0 · ~4,2 MB
              </span>
            </div>
          </div>
        </section>

        {/* Feature Highlights */}
        <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#E5E5E0] bg-white p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF9C3] text-[#111111]">
              <Wallet className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-3 text-sm font-bold text-[#111111]">Multi-Dompet & Multi-Buku</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#666666]">
              Pisahkan Tunai, Bank, E-Wallet, Kartu Kredit, serta buku harian, bisnis, atau liburan.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E5E0] bg-white p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF9C3] text-[#111111]">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-3 text-sm font-bold text-[#111111]">Kalkulator & Analisis Lengkap</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#666666]">
              Keypad kalkulator bawaan, grafik tren aset 6 bulan, anggaran per kategori, dan pengingat tagihan.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E5E0] bg-white p-5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF9C3] text-[#111111]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-3 text-sm font-bold text-[#111111]">Privasi Terjaga & Backup Mudah</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#666666]">
              Data tersimpan aman di perangkat dengan kunci PIN 6 digit, export CSV/PDF, dan backup JSON.
            </p>
          </div>
        </section>

        {/* How to Install */}
        <section className="mt-6 rounded-2xl border border-[#E5E5E0] bg-white p-5">
          <h2 className="text-sm font-bold text-[#111111]">Cara Instal di HP Android</h2>
          <ol className="mt-3 space-y-2 text-xs text-[#404040] sm:grid sm:grid-cols-3 sm:gap-4 sm:space-y-0">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#111111]" aria-hidden="true" />
              <span>Ketuk tombol <strong>Download Tallyo.apk</strong> di atas dari browser HP Android.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#111111]" aria-hidden="true" />
              <span>Buka file APK yang terunduh dan pilih <strong>Izinkan dari sumber ini</strong> jika diminta.</span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#111111]" aria-hidden="true" />
              <span>Ketuk <strong>Instal</strong>, lalu buka aplikasi Tallyo dari layar utama HP kamu.</span>
            </li>
          </ol>
        </section>
      </main>

      {/* Owner Access Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 rounded-3xl bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#111111]">Akses Web Pemilik</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup"
                className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <p className="text-xs text-[#666666]">
              Halaman web Tallyo dikhususkan untuk pemilik. Pengunjung umum silakan unduh versi APK Android.
            </p>
            <input
              type="password"
              required
              autoFocus
              value={passcode}
              onChange={(e) => {
                setError('');
                setPasscode(e.target.value);
              }}
              placeholder="Masukkan kode akses pemilik"
              className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-sm outline-none focus-visible:border-[#111111] focus-visible:bg-white"
            />
            {error && (
              <p role="alert" className="text-xs font-semibold text-[#C4271B]">
                {error}
              </p>
            )}
            <button
              type="submit"
              className="min-h-11 w-full rounded-full bg-[#111111] text-sm font-semibold text-white hover:bg-[#222222]"
            >
              Masuk ke Web Tallyo
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
