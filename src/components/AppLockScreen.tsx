import { useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, Delete, Fingerprint, KeyRound, Lock, Trash2 } from 'lucide-react';
import type { AppLanguage, PentySecuritySettings } from '../types/penty';
import {
  checkWeakPin,
  formatCountdown,
  generateRecoveryCode,
  verifyBiometricCredential,
  verifyPinHash,
  verifyRecoveryCode,
} from '../utils/security';
import { TallyoLogo } from './TallyoLogo';
import { PinBoxesInput } from './PinBoxesInput';

interface AppLockScreenProps {
  language: AppLanguage;
  security: PentySecuritySettings;
  onUnlock: () => void;
  onRecordFailure: () => void;
  onResetFailures: () => void;
  onSetDevicePin: (newPin: string, recoveryCode?: string) => void;
  onDeleteAllLocalData: () => void;
}

export function AppLockScreen({
  language,
  security,
  onUnlock,
  onRecordFailure,
  onResetFailures,
  onSetDevicePin,
  onDeleteAllLocalData,
}: AppLockScreenProps) {
  const isId = language === 'id';
  const [mode, setMode] = useState<'pin' | 'forgot' | 'set-new' | 'show-code'>('pin');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());

  // Recovery flow states
  const [recoveryInput, setRecoveryInput] = useState('');
  const [recoveryError, setRecoveryError] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [newRecoveryCode, setNewRecoveryCode] = useState('');
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wipeText, setWipeText] = useState('');

  const remainingMs = Math.max(0, (security.lockoutUntil ?? 0) - now);
  const isLockedOut = remainingMs > 0;

  useEffect(() => {
    if (!isLockedOut) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [isLockedOut]);

  const handleBiometricUnlock = async () => {
    if (!security.biometricEnabled || !security.biometricCredentialId) return;
    setError('');
    const ok = await verifyBiometricCredential(security.biometricCredentialId);
    if (ok) {
      onResetFailures();
      onUnlock();
    } else {
      setError(
        isId
          ? 'Verifikasi biometrik dibatalkan atau gagal. Masukkan PIN.'
          : 'Biometric verification failed. Please enter PIN.'
      );
    }
  };

  // Auto-prompt biometrics once when lock screen opens if enabled & not locked out
  useEffect(() => {
    if (mode === 'pin' && !isLockedOut && security.biometricEnabled && security.biometricCredentialId) {
      void handleBiometricUnlock();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDigit = (d: string) => {
    if (isLockedOut || pin.length >= 6) return;
    setError('');
    const next = pin + d;
    setPin(next);
    if (next.length === 6) {
      if (verifyPinHash(next, security.pinHash)) {
        onResetFailures();
        setPin('');
        onUnlock();
      } else {
        onRecordFailure();
        setPin('');
        const nextCount = (security.failedPinAttempts || 0) + 1;
        if (nextCount >= 5) {
          setError(
            isId
              ? 'Terlalu banyak percobaan salah. Coba lagi setelah hitung mundur selesai.'
              : 'Too many failed attempts. Please wait until countdown ends.'
          );
        } else {
          setError(
            isId
              ? `PIN salah (${nextCount}/5 percobaan sebelum terkunci sementara).`
              : `Incorrect PIN (${nextCount}/5 attempts before temporary lockout).`
          );
        }
      }
    }
  };

  const handleRecoveryVerify = (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError('');
    if (!security.recoveryCodeHash) {
      setRecoveryError(
        isId
          ? 'Belum ada kode pemulihan tersimpan. Gunakan opsi reset data lokal di bawah.'
          : 'No recovery code saved. Use the local data reset option below.'
      );
      return;
    }
    if (verifyRecoveryCode(recoveryInput, security.recoveryCodeHash)) {
      setNewPin('');
      setConfirmNewPin('');
      setMode('set-new');
    } else {
      setRecoveryError(isId ? 'Kode pemulihan tidak cocok.' : 'Invalid recovery code.');
    }
  };

  const weakCheck = checkWeakPin(newPin);
  const canSaveNewPin =
    newPin.length === 6 &&
    confirmNewPin.length === 6 &&
    newPin === confirmNewPin &&
    !weakCheck.weak;

  const handleSaveRecoveredPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSaveNewPin) return;
    const freshCode = generateRecoveryCode();
    onSetDevicePin(newPin, freshCode);
    setNewRecoveryCode(freshCode);
    setMode('show-code');
  };

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-white text-[#111111]">
      <div className="mx-auto flex h-full w-full max-w-md flex-col px-6 pb-8 pt-6 safe-top">
        {mode === 'pin' && (
          <>
            <div className="mt-6 flex flex-col items-center text-center">
              <TallyoLogo className="h-12 w-12" variant="dark" />
              <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#FEF9C3] px-3 py-1 text-xs font-bold text-[#111111]">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                {isId ? 'Tallyo Terkunci' : 'Tallyo Locked'}
              </div>
              <h1 className="mt-3 text-xl font-bold text-[#111111]">
                {isId ? 'Masukkan PIN 6 Angka' : 'Enter 6-Digit PIN'}
              </h1>
              {security.hideBalanceWhenLocked && (
                <p className="mt-1 text-xs text-[#666666]">
                  {isId ? 'Saldo disembunyikan saat aplikasi terkunci.' : 'Balances are hidden while locked.'}
                </p>
              )}

              {/* 6 Dot Boxes */}
              <div className="mt-6 grid w-full max-w-xs grid-cols-6 gap-2.5">
                {Array.from({ length: 6 }, (_, i) => {
                  const filled = i < pin.length;
                  return (
                    <div
                      key={i}
                      className={`flex h-12 items-center justify-center rounded-2xl border-2 transition-colors ${
                        error
                          ? 'border-[#C4271B] bg-[#FEF3F2]'
                          : filled
                            ? 'border-[#111111] bg-[#FEF9C3]/40'
                            : 'border-[#E5E5E0] bg-[#F7F7F5]'
                      }`}
                    >
                      {filled ? (
                        <span className="h-3 w-3 rounded-full bg-[#111111]" />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#D4D4CC]" />
                      )}
                    </div>
                  );
                })}
              </div>

              {isLockedOut && (
                <div className="mt-4 w-full rounded-2xl border border-[#C4271B]/30 bg-[#FEF3F2] px-4 py-3 text-xs font-semibold text-[#C4271B]">
                  {isId
                    ? `Terkunci sementara karena terlalu banyak salah. Coba lagi dalam ${formatCountdown(remainingMs)}.`
                    : `Temporarily locked due to failed attempts. Try again in ${formatCountdown(remainingMs)}.`}
                </div>
              )}

              {!isLockedOut && error && (
                <p role="alert" className="mt-3 text-xs font-semibold text-[#C4271B]">
                  {error}
                </p>
              )}
            </div>

            {/* Numeric Keypad */}
            <div className="mt-auto space-y-4 pt-6">
              <div className="grid grid-cols-3 gap-3">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={isLockedOut}
                    onClick={() => handleDigit(d)}
                    className="flex h-14 items-center justify-center rounded-2xl bg-[#F7F7F5] text-xl font-bold text-[#111111] hover:bg-[#FEF9C3] disabled:opacity-40"
                  >
                    {d}
                  </button>
                ))}
                {security.biometricEnabled && security.biometricCredentialId ? (
                  <button
                    type="button"
                    disabled={isLockedOut}
                    onClick={() => void handleBiometricUnlock()}
                    aria-label={isId ? 'Buka dengan biometrik' : 'Unlock with biometrics'}
                    className="flex h-14 items-center justify-center rounded-2xl bg-[#FEF9C3] text-[#111111] hover:bg-[#FACC15] disabled:opacity-40"
                  >
                    <Fingerprint className="h-6 w-6" aria-hidden="true" />
                  </button>
                ) : (
                  <div className="h-14" />
                )}
                <button
                  type="button"
                  disabled={isLockedOut}
                  onClick={() => handleDigit('0')}
                  className="flex h-14 items-center justify-center rounded-2xl bg-[#F7F7F5] text-xl font-bold text-[#111111] hover:bg-[#FEF9C3] disabled:opacity-40"
                >
                  0
                </button>
                <button
                  type="button"
                  disabled={isLockedOut}
                  onClick={() => setPin((p) => p.slice(0, -1))}
                  aria-label="Hapus digit"
                  className="flex h-14 items-center justify-center rounded-2xl bg-[#F7F7F5] text-[#111111] hover:bg-[#FEF3F2] disabled:opacity-40"
                >
                  <Delete className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setRecoveryInput('');
                  setRecoveryError('');
                  setConfirmWipe(false);
                  setWipeText('');
                  setMode('forgot');
                }}
                className="min-h-10 w-full text-xs font-semibold text-[#666666] underline underline-offset-4 hover:text-[#111111]"
              >
                {isId ? 'Lupa PIN?' : 'Forgot PIN?'}
              </button>
            </div>
          </>
        )}

        {mode === 'forgot' && (
          <div className="flex flex-1 flex-col overflow-y-auto">
            <button
              type="button"
              onClick={() => setMode('pin')}
              aria-label={isId ? 'Kembali' : 'Back'}
              className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>

            <h1 className="mt-3 text-2xl font-bold text-[#111111]">
              {isId ? 'Lupa PIN?' : 'Forgot PIN?'}
            </h1>
            <p className="mt-1 text-xs text-[#666666]">
              {isId
                ? 'Masukkan kode pemulihan agar data tetap aman, atau reset seluruh data lokal di perangkat ini.'
                : 'Enter your recovery code to keep your data safe, or wipe all local data on this device.'}
            </p>

            {/* Option 1: Recovery Code */}
            <form onSubmit={handleRecoveryVerify} className="mt-5 space-y-3 rounded-2xl border border-[#E5E5E0] bg-white p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-[#111111]">
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                {isId ? 'Pulihkan dengan Kode Pemulihan' : 'Recover with Recovery Code'}
              </div>
              <input
                type="text"
                value={recoveryInput}
                onChange={(e) => {
                  setRecoveryError('');
                  setRecoveryInput(e.target.value.toUpperCase());
                }}
                placeholder="TLY-XXXX-XXXX"
                className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 font-mono text-sm font-bold uppercase outline-none focus-visible:border-[#111111]"
              />
              {recoveryError && (
                <p role="alert" className="text-xs font-semibold text-[#C4271B]">
                  {recoveryError}
                </p>
              )}
              <button
                type="submit"
                className="min-h-11 w-full rounded-full bg-[#111111] text-xs font-semibold text-white"
              >
                {isId ? 'Verifikasi Kode Pemulihan' : 'Verify Recovery Code'}
              </button>
            </form>

            {/* Option 2: Reset PIN & Wipe Local Data */}
            <div className="mt-5 space-y-3 rounded-2xl border border-[#C4271B]/30 bg-[#FEF3F2] p-4">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#C4271B]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-bold text-[#C4271B]">
                    {isId ? 'Tidak punya kode pemulihan?' : 'Don’t have your recovery code?'}
                  </p>
                  <p className="mt-0.5 text-xs text-[#404040]">
                    {isId
                      ? 'Untuk melindungi data lokal kamu, mereset PIN tanpa kode pemulihan akan menghapus permanen seluruh transaksi, dompet, target, dan pengaturan di perangkat ini.'
                      : 'To protect your local data, resetting your PIN without a recovery code will permanently erase all transactions, wallets, goals, and settings on this device.'}
                  </p>
                </div>
              </div>

              {confirmWipe ? (
                <div className="space-y-2.5">
                  <input
                    type="text"
                    value={wipeText}
                    onChange={(e) => setWipeText(e.target.value.toUpperCase())}
                    placeholder={isId ? 'Ketik HAPUS untuk konfirmasi' : 'Type DELETE to confirm'}
                    className="min-h-11 w-full rounded-xl border border-[#C4271B]/30 bg-white px-3 text-sm font-bold uppercase outline-none focus-visible:border-[#C4271B]"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmWipe(false)}
                      className="min-h-10 flex-1 rounded-full border border-[#E5E5E0] bg-white text-xs font-semibold text-[#666666]"
                    >
                      {isId ? 'Batal' : 'Cancel'}
                    </button>
                    <button
                      type="button"
                      disabled={wipeText !== (isId ? 'HAPUS' : 'DELETE')}
                      onClick={onDeleteAllLocalData}
                      className="min-h-10 flex-1 rounded-full bg-[#C4271B] text-xs font-semibold text-white disabled:opacity-40"
                    >
                      {isId ? 'Reset & Hapus Data' : 'Reset & Wipe Data'}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmWipe(true)}
                  className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-full bg-[#C4271B] text-xs font-semibold text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {isId ? 'Reset PIN & Hapus Semua Data Lokal' : 'Reset PIN & Erase All Local Data'}
                </button>
              )}
            </div>
          </div>
        )}

        {mode === 'set-new' && (
          <form onSubmit={handleSaveRecoveredPin} className="flex flex-1 flex-col space-y-5">
            <div>
              <h1 className="text-2xl font-bold text-[#111111]">
                {isId ? 'Buat PIN Baru' : 'Create New PIN'}
              </h1>
              <p className="mt-1 text-xs text-[#666666]">
                {isId
                  ? 'Kode pemulihan cocok. Buat PIN 6 angka baru yang kuat.'
                  : 'Recovery code verified. Create a strong new 6-digit PIN.'}
              </p>
            </div>

            <PinBoxesInput
              id="recover-new-pin"
              label={isId ? 'PIN Baru (6 angka)' : 'New PIN (6 digits)'}
              value={newPin}
              onChange={setNewPin}
              autoFocus
              error={
                newPin.length === 6 && weakCheck.weak
                  ? isId
                    ? 'PIN terlalu mudah ditebak'
                    : 'PIN is too easy to guess'
                  : undefined
              }
            />

            <PinBoxesInput
              id="recover-confirm-pin"
              label={isId ? 'Konfirmasi PIN Baru' : 'Confirm New PIN'}
              value={confirmNewPin}
              onChange={setConfirmNewPin}
              error={
                confirmNewPin.length === 6 && confirmNewPin !== newPin
                  ? isId
                    ? 'Konfirmasi PIN tidak sama'
                    : 'PIN confirmation does not match'
                  : undefined
              }
            />

            <button
              type="submit"
              disabled={!canSaveNewPin}
              className="mt-auto min-h-12 w-full rounded-full bg-[#111111] text-sm font-semibold text-white disabled:opacity-40"
            >
              {isId ? 'Simpan PIN Baru' : 'Save New PIN'}
            </button>
          </form>
        )}

        {mode === 'show-code' && (
          <div className="flex flex-1 flex-col justify-center text-center">
            <h1 className="text-2xl font-bold text-[#111111]">
              {isId ? 'Simpan Kode Pemulihan Baru' : 'Save Your New Recovery Code'}
            </h1>
            <p className="mt-2 text-xs text-[#666666]">
              {isId
                ? 'Catat kode ini di tempat aman. Diperlukan jika suatu saat kamu lupa PIN lagi.'
                : 'Write this code down somewhere safe. You will need it if you ever forget your PIN again.'}
            </p>
            <div className="mt-5 rounded-2xl border-2 border-[#111111] bg-[#FEF9C3] px-4 py-4 font-mono text-xl font-extrabold tracking-widest text-[#111111]">
              {newRecoveryCode}
            </div>
            <button
              type="button"
              onClick={onUnlock}
              className="mt-6 min-h-12 w-full rounded-full bg-[#111111] text-sm font-semibold text-white"
            >
              {isId ? 'Saya Sudah Mencatatnya · Buka Tallyo' : 'I Saved It · Open Tallyo'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
