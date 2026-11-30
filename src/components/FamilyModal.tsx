import { useEffect, useRef, useState } from 'react';
import { Check, Copy, LogOut, RefreshCw, Users, X } from 'lucide-react';
import type { FamilyProfile } from '../types';
import { getSupabaseConfig } from '../lib/supabase';

interface FamilyModalProps {
  open: boolean;
  onClose: () => void;
  profile: FamilyProfile | null;
  cloudConfigured: boolean;
  syncing: boolean;
  onConfigureSupabase: (url: string, anonKey: string) => void;
  onCreateLocal: (name: string) => void;
  onSignUpCloud: (email: string, password: string, name: string) => Promise<{ ok: boolean; error?: string }>;
  onSignInCloud: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  onJoinFamily: (code: string) => Promise<{ ok: boolean; error?: string }>;
  onSyncNow: () => void;
  onSignOut: () => void;
}

export function FamilyModal({
  open,
  onClose,
  profile,
  cloudConfigured,
  syncing,
  onConfigureSupabase,
  onCreateLocal,
  onSignUpCloud,
  onSignInCloud,
  onJoinFamily,
  onSyncNow,
  onSignOut,
}: FamilyModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [authMode, setAuthMode] = useState<'signup' | 'signin'>('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showCloudSetup, setShowCloudSetup] = useState(false);
  const [sbUrl, setSbUrl] = useState(() => getSupabaseConfig()?.url ?? '');
  const [sbKey, setSbKey] = useState(() => getSupabaseConfig()?.anonKey ?? '');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setError('');
      setJoinCode('');
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  const handleCopy = async () => {
    if (!profile?.familyCode) return;
    await navigator.clipboard.writeText(profile.familyCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!cloudConfigured) {
      if (!name.trim()) {
        setError('Masukkan nama panggilan (misal: Suami / Andi).');
        return;
      }
      onCreateLocal(name.trim());
      return;
    }

    setBusy(true);
    try {
      if (authMode === 'signup') {
        if (!name.trim() || !email.trim() || password.length < 6) {
          setError('Isi nama, email valid, dan password minimal 6 karakter.');
          return;
        }
        const res = await onSignUpCloud(email, password, name);
        if (!res.ok) setError(res.error ?? 'Gagal mendaftar.');
      } else {
        const res = await onSignInCloud(email, password);
        if (!res.ok) setError(res.error ?? 'Gagal masuk.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await onJoinFamily(joinCode);
      if (!res.ok) setError(res.error ?? 'Gagal bergabung.');
      else setJoinCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="family-modal-title"
      className="m-auto w-[min(100%-1.5rem,28rem)] rounded-3xl border border-[#E5E5E0] bg-white p-0 text-[#111111]"
    >
      <div className="flex items-center justify-between border-b border-[#E5E5E0] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FEF9C3] text-[#111111]">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 id="family-modal-title" className="text-lg font-bold">
            Akun & Keluarga
          </h1>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Tutup dialog"
          className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-4 p-5">
        {profile ? (
          <>
            {/* Profile & Family ID Card */}
            <div className="rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-[#666666]">Masuk sebagai</p>
                  <p className="text-base font-bold">{profile.displayName}</p>
                </div>
                <span className="rounded-full bg-[#FEF9C3] px-3 py-1 text-xs font-semibold text-[#111111]">
                  {profile.familyId.startsWith('local-') ? 'Mode Offline' : 'Cloud Sync Aktif'}
                </span>
              </div>

              <div className="mt-4 rounded-xl border border-[#E5E5E0] bg-white p-3">
                <p className="text-xs font-medium text-[#666666]">
                  Family ID (Bagikan ke Suami / Istri)
                </p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="font-mono text-lg font-extrabold tracking-wider text-[#111111]">
                    {profile.familyCode}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#FEF9C3] px-3 text-xs font-semibold text-[#111111]"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                    {copied ? 'Tersalin' : 'Salin'}
                  </button>
                </div>
              </div>

              {profile.members.length > 0 && (
                <div className="mt-3">
                  <p className="text-xs font-medium text-[#666666]">
                    Anggota Keluarga ({profile.members.length})
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {profile.members.map((m) => (
                      <span
                        key={m.id}
                        className="rounded-full border border-[#E5E5E0] bg-white px-2.5 py-1 text-xs font-medium"
                      >
                        {m.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Join Existing Family */}
            <form onSubmit={handleJoinSubmit} className="space-y-2">
              <label htmlFor="join-code" className="block text-xs font-semibold text-[#404040]">
                Gabung ke Family ID Pasangan
              </label>
              <div className="flex gap-2">
                <input
                  id="join-code"
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Misal: FAM-8821"
                  className="min-h-11 flex-1 rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 uppercase outline-none focus-visible:border-[#111111]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-11 rounded-full bg-[#111111] px-4 text-xs font-semibold text-white hover:bg-[#222222]"
                >
                  Gabung
                </button>
              </div>
            </form>

            <div className="flex items-center justify-between gap-2 pt-1">
              {!profile.familyId.startsWith('local-') && (
                <button
                  type="button"
                  onClick={onSyncNow}
                  disabled={syncing}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#E5E5E0] px-4 text-xs font-semibold text-[#404040]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
                  Sinkronkan
                </button>
              )}
              <button
                type="button"
                onClick={onSignOut}
                className="ml-auto inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#FEF3F2] px-4 text-xs font-semibold text-[#C4271B]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Keluar Akun
              </button>
            </div>
          </>
        ) : (
          <>
            {cloudConfigured && (
              <div className="grid grid-cols-2 gap-1 rounded-full bg-[#F7F7F5] p-1">
                <button
                  type="button"
                  onClick={() => setAuthMode('signup')}
                  className={`min-h-10 rounded-full text-xs font-semibold ${
                    authMode === 'signup' ? 'bg-[#111111] text-white' : 'text-[#666666]'
                  }`}
                >
                  Daftar Baru
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('signin')}
                  className={`min-h-10 rounded-full text-xs font-semibold ${
                    authMode === 'signin' ? 'bg-[#111111] text-white' : 'text-[#666666]'
                  }`}
                >
                  Masuk
                </button>
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-3" noValidate>
              {(!cloudConfigured || authMode === 'signup') && (
                <div>
                  <label htmlFor="acc-name" className="mb-1 block text-xs font-semibold text-[#404040]">
                    Nama Panggilan (untuk label pencatat)
                  </label>
                  <input
                    id="acc-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Misal: Andi (Suami) / Siti (Istri)"
                    className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 outline-none focus-visible:border-[#111111]"
                  />
                </div>
              )}

              {cloudConfigured && (
                <>
                  <div>
                    <label htmlFor="acc-email" className="mb-1 block text-xs font-semibold text-[#404040]">
                      Email
                    </label>
                    <input
                      id="acc-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@email.com"
                      className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 outline-none focus-visible:border-[#111111]"
                    />
                  </div>
                  <div>
                    <label htmlFor="acc-pass" className="mb-1 block text-xs font-semibold text-[#404040]">
                      Password
                    </label>
                    <input
                      id="acc-pass"
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 outline-none focus-visible:border-[#111111]"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={busy}
                className="min-h-12 w-full rounded-full bg-[#111111] px-4 font-semibold text-white hover:bg-[#222222]"
              >
                {!cloudConfigured
                  ? 'Buat Profil & Family ID'
                  : authMode === 'signup'
                    ? 'Daftar & Buat Family ID'
                    : 'Masuk Akun'}
              </button>
            </form>
          </>
        )}

        {error && (
          <p role="alert" className="rounded-xl bg-[#FEF3F2] px-3 py-2 text-xs font-medium text-[#C4271B]">
            {error}
          </p>
        )}

        {/* Supabase Cloud Sync Setup Toggle */}
        <div className="border-t border-[#E5E5E0] pt-3">
          <button
            type="button"
            onClick={() => setShowCloudSetup((s) => !s)}
            className="text-xs font-semibold text-[#111111]"
          >
            {showCloudSetup
              ? 'Tutup Pengaturan Cloud Sync (Supabase)'
              : cloudConfigured
                ? 'Pengaturan Cloud Sync (Terhubung)'
                : 'Aktifkan Sinkronisasi Cloud Suami-Istri (Supabase)'}
          </button>

          {showCloudSetup && (
            <div className="mt-3 space-y-2.5 rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-3 text-xs">
              <p className="text-[#666666]">
                Masukkan <strong>Project URL</strong> & <strong>Anon Key</strong> dari dashboard Supabase gratis Anda untuk sinkronisasi real-time antar HP.
              </p>
              <input
                type="url"
                aria-label="Supabase URL"
                value={sbUrl}
                onChange={(e) => setSbUrl(e.target.value)}
                placeholder="https://xxxxx.supabase.co"
                className="min-h-10 w-full rounded-xl border border-[#E5E5E0] bg-white px-3 outline-none focus-visible:border-[#111111]"
              />
              <input
                type="text"
                aria-label="Supabase Anon Key"
                value={sbKey}
                onChange={(e) => setSbKey(e.target.value)}
                placeholder="eyJhbGciOi..."
                className="min-h-10 w-full rounded-xl border border-[#E5E5E0] bg-white px-3 outline-none focus-visible:border-[#111111]"
              />
              <button
                type="button"
                onClick={() => {
                  onConfigureSupabase(sbUrl, sbKey);
                  setShowCloudSetup(false);
                }}
                className="min-h-10 w-full rounded-full bg-[#111111] font-semibold text-white"
              >
                Simpan Konfigurasi Cloud
              </button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
