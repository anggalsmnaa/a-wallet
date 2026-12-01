import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronRight,
  Clock,
  Copy,
  EyeOff,
  Fingerprint,
  KeyRound,
  Lock,
  Shield,
  Trash2,
} from 'lucide-react';
import type {
  AppLanguage,
  AutoLockDelay,
  PentySecuritySettings,
  PentyUser,
} from '../types/penty';
import {
  checkWeakPin,
  formatCountdown,
  generateRecoveryCode,
  isBiometricSupported,
  registerBiometricCredential,
  verifyPinHash,
  verifyRecoveryCode,
} from '../utils/security';
import { PinBoxesInput } from '../components/PinBoxesInput';

interface SecurityScreenProps {
  language: AppLanguage;
  user: PentyUser | null;
  security: PentySecuritySettings;
  onBack: () => void;
  onUpdateSecurity: (patch: Partial<PentySecuritySettings>) => void;
  onSetDevicePin: (newPin: string, recoveryCode?: string) => void;
  onSetRecoveryCode: (code: string) => void;
  onRecordPinFailure: () => void;
  onResetPinFailures: () => void;
  onUpdatePassword: (newPassword: string) => void;
  onDeleteAllLocalData: () => void;
}

type SecurityView =
  | 'menu'
  | 'setup-pin'
  | 'change-pin'
  | 'confirm-recall'
  | 'disable-pin'
  | 'recovery-code'
  | 'forgot-pin'
  | 'recover-new-pin'
  | 'change-password';

export function SecurityScreen({
  language,
  user,
  security,
  onBack,
  onUpdateSecurity,
  onSetDevicePin,
  onSetRecoveryCode,
  onRecordPinFailure,
  onResetPinFailures,
  onUpdatePassword,
  onDeleteAllLocalData,
}: SecurityScreenProps) {
  const isId = language === 'id';
  const isGuest = !user?.username || user.username === 'guest';

  const [view, setView] = useState<SecurityView>('menu');
  const [statusBanner, setStatusBanner] = useState('');
  const [autoLockPickerOpen, setAutoLockPickerOpen] = useState(false);

  // Biometric support detection
  const [bioSupported, setBioSupported] = useState<boolean | null>(null);
  const [bioMsg, setBioMsg] = useState('');

  useEffect(() => {
    void isBiometricSupported().then(setBioSupported);
  }, []);

  // Lockout live timer
  const [now, setNow] = useState(Date.now());
  const remainingMs = Math.max(0, (security.lockoutUntil ?? 0) - now);
  const isLockedOut = remainingMs > 0;

  useEffect(() => {
    if (!isLockedOut) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [isLockedOut]);

  // PIN change / setup / recall states
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinFormError, setPinFormError] = useState('');
  const [pendingRecallPin, setPendingRecallPin] = useState('');
  const [recallInput, setRecallInput] = useState('');
  const [recallError, setRecallError] = useState('');
  const [generatedRecovery, setGeneratedRecovery] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  // Forgot PIN states
  const [recoveryInput, setRecoveryInput] = useState('');
  const [recoveryError, setRecoveryError] = useState('');
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [wipeText, setWipeText] = useState('');

  // Account password states (separate from device PIN)
  const [currPass, setCurrPass] = useState('');
  const [nextPass, setNextPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [passError, setPassError] = useState('');

  const showToast = (msg: string) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(''), 3500);
  };

  const resetPinInputs = () => {
    setOldPin('');
    setNewPin('');
    setConfirmPin('');
    setPinFormError('');
    setRecallInput('');
    setRecallError('');
  };

  const autoLockLabel = (delay: AutoLockDelay) => {
    if (delay === 'immediate') return isId ? 'Segera' : 'Immediately';
    if (delay === '1m') return isId ? '1 menit' : '1 minute';
    return isId ? '5 menit' : '5 minutes';
  };

  const handleTogglePinLock = () => {
    setBioMsg('');
    if (!security.pinLockEnabled) {
      if (security.pinHash) {
        onUpdateSecurity({ pinLockEnabled: true });
        showToast(isId ? 'Kunci PIN diaktifkan.' : 'PIN lock enabled.');
      } else {
        resetPinInputs();
        setView('setup-pin');
      }
    } else {
      resetPinInputs();
      setView('disable-pin');
    }
  };

  const handleToggleBiometric = async () => {
    setBioMsg('');
    if (!security.pinLockEnabled || !security.pinHash) {
      setBioMsg(
        isId
          ? 'Aktifkan Kunci PIN terlebih dahulu sebelum menyalakan biometrik.'
          : 'Enable PIN lock first before turning on biometrics.'
      );
      return;
    }
    if (security.biometricEnabled) {
      onUpdateSecurity({ biometricEnabled: false, biometricCredentialId: undefined });
      showToast(isId ? 'Buka dengan biometrik dimatikan.' : 'Biometric unlock disabled.');
      return;
    }
    const credId = await registerBiometricCredential(user?.username || 'tallyo');
    if (credId) {
      onUpdateSecurity({ biometricEnabled: true, biometricCredentialId: credId });
      showToast(isId ? 'Face ID / Sidik Jari berhasil diaktifkan.' : 'Biometric unlock enabled.');
    } else {
      setBioMsg(
        isId
          ? 'Biometrik tidak tersedia atau dibatalkan pada browser/perangkat ini.'
          : 'Biometrics unavailable or canceled on this browser/device.'
      );
    }
  };

  // Validators for Setup PIN and Change PIN
  const weakCheck = checkWeakPin(newPin);
  const weakError =
    newPin.length === 6 && weakCheck.weak
      ? isId
        ? 'PIN terlalu mudah ditebak'
        : 'PIN is too easy to guess'
      : undefined;
  const mismatchError =
    confirmPin.length === 6 && confirmPin !== newPin
      ? isId
        ? 'Konfirmasi PIN tidak sama'
        : 'PIN confirmation does not match'
      : undefined;
  const sameAsOldError =
    view === 'change-pin' && newPin.length === 6 && oldPin.length === 6 && newPin === oldPin
      ? isId
        ? 'PIN baru harus berbeda dari PIN lama'
        : 'New PIN must differ from current PIN'
      : undefined;

  const canSaveSetupPin =
    newPin.length === 6 &&
    confirmPin.length === 6 &&
    newPin === confirmPin &&
    !weakCheck.weak;

  const canSaveChangePin =
    !isLockedOut &&
    oldPin.length === 6 &&
    newPin.length === 6 &&
    confirmPin.length === 6 &&
    newPin === confirmPin &&
    newPin !== oldPin &&
    !weakCheck.weak;

  const handleSubmitSetupPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSaveSetupPin) return;
    const code = generateRecoveryCode();
    onSetDevicePin(newPin, code);
    setPendingRecallPin(newPin);
    setGeneratedRecovery(code);
    setRecallInput('');
    setRecallError('');
    setView('confirm-recall');
  };

  const handleSubmitChangePin = (e: React.FormEvent) => {
    e.preventDefault();
    setPinFormError('');
    if (!canSaveChangePin) return;
    if (!verifyPinHash(oldPin, security.pinHash)) {
      onRecordPinFailure();
      setOldPin('');
      const nextCount = (security.failedPinAttempts || 0) + 1;
      setPinFormError(
        nextCount >= 5
          ? isId
            ? 'PIN lama salah 5 kali. Terkunci sementara.'
            : 'Incorrect PIN 5 times. Temporarily locked.'
          : isId
            ? `PIN lama tidak sesuai (${nextCount}/5).`
            : `Current PIN is incorrect (${nextCount}/5).`
      );
      return;
    }
    onResetPinFailures();
    const freshCode = !security.recoveryCodeHash ? generateRecoveryCode() : undefined;
    onSetDevicePin(newPin, freshCode);
    setPendingRecallPin(newPin);
    setGeneratedRecovery(freshCode || '');
    setRecallInput('');
    setRecallError('');
    setView('confirm-recall');
  };

  const handleVerifyRecall = (e: React.FormEvent) => {
    e.preventDefault();
    setRecallError('');
    if (recallInput !== pendingRecallPin) {
      setRecallError(
        isId
          ? 'PIN tidak cocok dengan PIN baru yang baru saja disimpan. Coba ketik ulang.'
          : 'Does not match the new PIN you just saved. Please re-enter.'
      );
      setRecallInput('');
      return;
    }
    setPendingRecallPin('');
    setGeneratedRecovery('');
    resetPinInputs();
    setView('menu');
    showToast(isId ? 'PIN 6 angka baru berhasil disimpan & terverifikasi!' : 'New 6-digit PIN saved & verified!');
  };

  const handleConfirmDisablePin = (e: React.FormEvent) => {
    e.preventDefault();
    setPinFormError('');
    if (isLockedOut) return;
    if (!verifyPinHash(oldPin, security.pinHash)) {
      onRecordPinFailure();
      setOldPin('');
      setPinFormError(isId ? 'PIN saat ini tidak sesuai.' : 'Current PIN is incorrect.');
      return;
    }
    onResetPinFailures();
    onUpdateSecurity({ pinLockEnabled: false, biometricEnabled: false });
    resetPinInputs();
    setView('menu');
    showToast(isId ? 'Kunci PIN dimatikan.' : 'PIN lock turned off.');
  };

  const handleGenerateNewRecovery = (e: React.FormEvent) => {
    e.preventDefault();
    setPinFormError('');
    if (isLockedOut) return;
    if (!verifyPinHash(oldPin, security.pinHash)) {
      onRecordPinFailure();
      setOldPin('');
      setPinFormError(isId ? 'PIN saat ini tidak sesuai.' : 'Current PIN is incorrect.');
      return;
    }
    onResetPinFailures();
    const code = generateRecoveryCode();
    onSetRecoveryCode(code);
    setGeneratedRecovery(code);
    setOldPin('');
  };

  const handleVerifyRecoveryCode = (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryError('');
    if (!security.recoveryCodeHash) {
      setRecoveryError(
        isId
          ? 'Belum ada kode pemulihan yang dibuat. Gunakan opsi reset data lokal di bawah.'
          : 'No recovery code created yet. Use the local reset option below.'
      );
      return;
    }
    if (verifyRecoveryCode(recoveryInput, security.recoveryCodeHash)) {
      resetPinInputs();
      setView('recover-new-pin');
    } else {
      setRecoveryError(isId ? 'Kode pemulihan tidak cocok.' : 'Invalid recovery code.');
    }
  };

  const handleSaveRecoveredPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSaveSetupPin) return;
    const freshCode = generateRecoveryCode();
    onSetDevicePin(newPin, freshCode);
    setPendingRecallPin(newPin);
    setGeneratedRecovery(freshCode);
    setRecallInput('');
    setRecallError('');
    setView('confirm-recall');
  };

  const handleChangeAccountPassword = (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');
    if (user?.password && currPass !== user.password) {
      setPassError(isId ? 'Kata sandi saat ini tidak sesuai.' : 'Current password is incorrect.');
      return;
    }
    if (nextPass.length < 6) {
      setPassError(isId ? 'Kata sandi baru minimal 6 karakter.' : 'New password must be at least 6 characters.');
      return;
    }
    if (nextPass !== confirmPass) {
      setPassError(isId ? 'Konfirmasi kata sandi tidak sama.' : 'Password confirmation does not match.');
      return;
    }
    onUpdatePassword(nextPass);
    setCurrPass('');
    setNextPass('');
    setConfirmPass('');
    setView('menu');
    showToast(isId ? 'Kata sandi akun berhasil diperbarui.' : 'Account password updated.');
  };

  const handleCopyRecovery = async () => {
    if (!generatedRecovery) return;
    await navigator.clipboard.writeText(generatedRecovery);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // --- SUB-VIEW HEADER HELPER ---
  const renderHeader = (title: string, backAction: () => void) => (
    <header className="flex items-center gap-3 pt-2">
      <button
        type="button"
        onClick={backAction}
        aria-label={isId ? 'Kembali' : 'Back'}
        className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E5E5E0] bg-white hover:border-[#111111]"
      >
        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
      </button>
      <h1 className="text-xl font-bold text-[#111111]">{title}</h1>
    </header>
  );

  // --- SUB-PAGE: SETUP FIRST PIN ---
  if (view === 'setup-pin' || view === 'recover-new-pin') {
    const isRecover = view === 'recover-new-pin';
    return (
      <div className="mx-auto max-w-xl space-y-5 pb-8">
        {renderHeader(
          isRecover
            ? isId
              ? 'Buat PIN Baru'
              : 'Create New PIN'
            : isId
              ? 'Aktifkan Kunci PIN'
              : 'Enable PIN Lock',
          () => {
            resetPinInputs();
            setView('menu');
          }
        )}

        <form
          onSubmit={isRecover ? handleSaveRecoveredPin : handleSubmitSetupPin}
          className="space-y-5 rounded-3xl border border-[#E5E5E0] bg-white p-5"
        >
          <p className="text-xs leading-relaxed text-[#666666]">
            {isId
              ? 'PIN 6 angka hanya mengunci Tallyo di perangkat ini. Hindari urutan (123456), angka berulang (000000), atau tanggal lahir.'
              : 'Your 6-digit PIN locks Tallyo on this device only. Avoid sequences (123456), repeated digits, or birth dates.'}
          </p>

          <PinBoxesInput
            id="setup-new-pin"
            label={isId ? 'PIN Baru (6 angka)' : 'New PIN (6 digits)'}
            value={newPin}
            onChange={setNewPin}
            autoFocus
            error={weakError}
          />

          <PinBoxesInput
            id="setup-confirm-pin"
            label={isId ? 'Konfirmasi PIN Baru' : 'Confirm New PIN'}
            value={confirmPin}
            onChange={setConfirmPin}
            error={mismatchError}
          />

          <button
            type="submit"
            disabled={!canSaveSetupPin}
            className="min-h-12 w-full rounded-full bg-[#111111] text-sm font-semibold text-white hover:bg-[#222222] disabled:opacity-40"
          >
            {isId ? 'Simpan PIN' : 'Save PIN'}
          </button>
        </form>
      </div>
    );
  }

  // --- SUB-PAGE: CHANGE PIN (OLD PIN -> NEW PIN -> CONFIRM NEW PIN) ---
  if (view === 'change-pin') {
    return (
      <div className="mx-auto max-w-xl space-y-5 pb-8">
        {renderHeader(isId ? 'Ubah PIN' : 'Change PIN', () => {
          resetPinInputs();
          setView('menu');
        })}

        <form
          onSubmit={handleSubmitChangePin}
          className="space-y-5 rounded-3xl border border-[#E5E5E0] bg-white p-5"
        >
          <p className="text-xs leading-relaxed text-[#666666]">
            {isId
              ? 'Masukkan PIN lama terlebih dahulu untuk verifikasi, lalu tentukan PIN 6 angka baru yang kuat.'
              : 'Enter your current PIN first to verify, then choose a strong new 6-digit PIN.'}
          </p>

          {isLockedOut && (
            <div className="rounded-2xl border border-[#C4271B]/30 bg-[#FEF3F2] px-4 py-3 text-xs font-semibold text-[#C4271B]">
              {isId
                ? `Terkunci sementara karena terlalu banyak salah. Coba lagi dalam ${formatCountdown(remainingMs)}.`
                : `Temporarily locked. Try again in ${formatCountdown(remainingMs)}.`}
            </div>
          )}

          <PinBoxesInput
            id="change-old-pin"
            label={isId ? 'PIN Lama (6 angka)' : 'Current PIN (6 digits)'}
            value={oldPin}
            onChange={(v) => {
              setPinFormError('');
              setOldPin(v);
            }}
            disabled={isLockedOut}
            autoFocus
            error={pinFormError || undefined}
          />

          <PinBoxesInput
            id="change-new-pin"
            label={isId ? 'PIN Baru (6 angka)' : 'New PIN (6 digits)'}
            value={newPin}
            onChange={setNewPin}
            disabled={isLockedOut}
            error={weakError || sameAsOldError}
          />

          <PinBoxesInput
            id="change-confirm-pin"
            label={isId ? 'Konfirmasi PIN Baru' : 'Confirm New PIN'}
            value={confirmPin}
            onChange={setConfirmPin}
            disabled={isLockedOut}
            error={mismatchError}
          />

          <button
            type="submit"
            disabled={!canSaveChangePin}
            className="min-h-12 w-full rounded-full bg-[#111111] text-sm font-semibold text-white hover:bg-[#222222] disabled:opacity-40"
          >
            {isId ? 'Simpan' : 'Save'}
          </button>
        </form>
      </div>
    );
  }

  // --- SUB-PAGE: RE-ENTER NEW PIN ONCE + SHOW RECOVERY CODE ---
  if (view === 'confirm-recall') {
    return (
      <div className="mx-auto max-w-xl space-y-5 pb-8">
        <header className="pt-2">
          <h1 className="text-xl font-bold text-[#111111]">
            {isId ? 'Pastikan Kamu Ingat PIN Baru' : 'Confirm You Remember Your New PIN'}
          </h1>
          <p className="mt-1 text-xs text-[#666666]">
            {isId
              ? 'PIN baru sudah tersimpan. Masukkan sekali lagi untuk memastikan kamu benar-benar mengingatnya.'
              : 'Your new PIN has been saved. Enter it one more time to be sure you remember it.'}
          </p>
        </header>

        {generatedRecovery && (
          <div className="space-y-2.5 rounded-3xl border-2 border-[#111111] bg-[#FEF9C3] p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#111111]">
                {isId ? 'Kode Pemulihan PIN (Catat & Simpan!)' : 'PIN Recovery Code (Save Safely!)'}
              </p>
              <button
                type="button"
                onClick={handleCopyRecovery}
                className="inline-flex items-center gap-1 rounded-full bg-[#111111] px-3 py-1 text-[11px] font-semibold text-white"
              >
                {copiedCode ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copiedCode ? (isId ? 'Tersalin' : 'Copied') : isId ? 'Salin' : 'Copy'}
              </button>
            </div>
            <p className="font-mono text-xl font-extrabold tracking-widest text-[#111111]">
              {generatedRecovery}
            </p>
            <p className="text-[11px] text-[#404040]">
              {isId
                ? 'Gunakan kode ini di menu Lupa PIN jika suatu saat kamu lupa, agar data lokal tidak perlu dihapus.'
                : 'Use this code in Forgot PIN if you ever forget your PIN so your local data stays safe.'}
            </p>
          </div>
        )}

        <form
          onSubmit={handleVerifyRecall}
          className="space-y-5 rounded-3xl border border-[#E5E5E0] bg-white p-5"
        >
          <PinBoxesInput
            id="recall-new-pin"
            label={isId ? 'Masukkan PIN Baru Sekali Lagi' : 'Re-enter Your New PIN'}
            value={recallInput}
            onChange={(v) => {
              setRecallError('');
              setRecallInput(v);
            }}
            autoFocus
            error={recallError || undefined}
          />

          <button
            type="submit"
            disabled={recallInput.length !== 6}
            className="min-h-12 w-full rounded-full bg-[#111111] text-sm font-semibold text-white disabled:opacity-40"
          >
            {isId ? 'Konfirmasi & Selesai' : 'Confirm & Done'}
          </button>
        </form>
      </div>
    );
  }

  // --- SUB-PAGE: VERIFY CURRENT PIN BEFORE DISABLING PIN LOCK ---
  if (view === 'disable-pin') {
    return (
      <div className="mx-auto max-w-xl space-y-5 pb-8">
        {renderHeader(isId ? 'Matikan Kunci PIN' : 'Turn Off PIN Lock', () => {
          resetPinInputs();
          setView('menu');
        })}

        <form
          onSubmit={handleConfirmDisablePin}
          className="space-y-5 rounded-3xl border border-[#E5E5E0] bg-white p-5"
        >
          <p className="text-xs text-[#666666]">
            {isId
              ? 'Masukkan PIN saat ini untuk mematikan penguncian aplikasi.'
              : 'Enter your current PIN to turn off app lock.'}
          </p>

          {isLockedOut && (
            <div className="rounded-2xl border border-[#C4271B]/30 bg-[#FEF3F2] px-4 py-3 text-xs font-semibold text-[#C4271B]">
              {isId
                ? `Terkunci sementara. Coba lagi dalam ${formatCountdown(remainingMs)}.`
                : `Temporarily locked. Try again in ${formatCountdown(remainingMs)}.`}
            </div>
          )}

          <PinBoxesInput
            id="disable-pin-input"
            label={isId ? 'PIN Saat Ini (6 angka)' : 'Current PIN (6 digits)'}
            value={oldPin}
            onChange={(v) => {
              setPinFormError('');
              setOldPin(v);
            }}
            disabled={isLockedOut}
            autoFocus
            error={pinFormError || undefined}
          />

          <button
            type="submit"
            disabled={isLockedOut || oldPin.length !== 6}
            className="min-h-12 w-full rounded-full bg-[#111111] text-sm font-semibold text-white disabled:opacity-40"
          >
            {isId ? 'Matikan Kunci PIN' : 'Turn Off PIN Lock'}
          </button>
        </form>
      </div>
    );
  }

  // --- SUB-PAGE: GENERATE / VIEW RECOVERY CODE ---
  if (view === 'recovery-code') {
    return (
      <div className="mx-auto max-w-xl space-y-5 pb-8">
        {renderHeader(isId ? 'Kode Pemulihan PIN' : 'PIN Recovery Code', () => {
          setGeneratedRecovery('');
          resetPinInputs();
          setView('menu');
        })}

        <div className="space-y-4 rounded-3xl border border-[#E5E5E0] bg-white p-5">
          {generatedRecovery ? (
            <>
              <p className="text-xs text-[#666666]">
                {isId
                  ? 'Kode pemulihan baru berhasil dibuat. Catat sekarang karena tidak ditampilkan lagi demi keamanan.'
                  : 'New recovery code generated. Save it now — it will not be shown again for security.'}
              </p>
              <div className="rounded-2xl border-2 border-[#111111] bg-[#FEF9C3] p-4 text-center font-mono text-xl font-extrabold tracking-widest text-[#111111]">
                {generatedRecovery}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCopyRecovery}
                  className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-[#111111] text-xs font-semibold text-[#111111]"
                >
                  {copiedCode ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copiedCode ? (isId ? 'Tersalin' : 'Copied') : isId ? 'Salin Kode' : 'Copy Code'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGeneratedRecovery('');
                    setView('menu');
                  }}
                  className="min-h-11 flex-1 rounded-full bg-[#111111] text-xs font-semibold text-white"
                >
                  {isId ? 'Selesai' : 'Done'}
                </button>
              </div>
            </>
          ) : (
            <form onSubmit={handleGenerateNewRecovery} className="space-y-4">
              <p className="text-xs leading-relaxed text-[#666666]">
                {security.recoveryCodeHash
                  ? isId
                    ? 'Kode pemulihan aktif tersimpan dalam bentuk terenkripsi (hash). Masukkan PIN saat ini untuk membuat kode pemulihan baru.'
                    : 'An active recovery code is stored as a hash. Enter your current PIN to generate a new recovery code.'
                  : isId
                    ? 'Belum ada kode pemulihan. Masukkan PIN saat ini untuk membuat kode pemulihan agar kamu tidak terkunci jika lupa PIN.'
                    : 'No recovery code yet. Enter your current PIN to generate one so you are never locked out.'}
              </p>
              <PinBoxesInput
                id="recovery-verify-pin"
                label={isId ? 'Verifikasi PIN Saat Ini' : 'Verify Current PIN'}
                value={oldPin}
                onChange={(v) => {
                  setPinFormError('');
                  setOldPin(v);
                }}
                disabled={isLockedOut}
                autoFocus
                error={pinFormError || undefined}
              />
              <button
                type="submit"
                disabled={isLockedOut || oldPin.length !== 6}
                className="min-h-12 w-full rounded-full bg-[#111111] text-sm font-semibold text-white disabled:opacity-40"
              >
                {isId ? 'Buat Kode Pemulihan Baru' : 'Generate New Recovery Code'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // --- SUB-PAGE: FORGOT PIN ---
  if (view === 'forgot-pin') {
    return (
      <div className="mx-auto max-w-xl space-y-5 pb-8">
        {renderHeader(isId ? 'Lupa PIN?' : 'Forgot PIN?', () => {
          setRecoveryInput('');
          setRecoveryError('');
          setConfirmWipe(false);
          setWipeText('');
          setView('menu');
        })}

        <form
          onSubmit={handleVerifyRecoveryCode}
          className="space-y-3 rounded-3xl border border-[#E5E5E0] bg-white p-5"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-[#111111]">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            {isId ? 'Pulihkan dengan Kode Pemulihan' : 'Recover with Recovery Code'}
          </div>
          <p className="text-xs text-[#666666]">
            {isId
              ? 'Masukkan kode pemulihan (TLY-XXXX-XXXX) untuk menyetel ulang PIN tanpa menghapus data.'
              : 'Enter your recovery code (TLY-XXXX-XXXX) to reset your PIN without losing data.'}
          </p>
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
            {isId ? 'Verifikasi & Buat PIN Baru' : 'Verify & Set New PIN'}
          </button>
        </form>

        <div className="space-y-3 rounded-3xl border border-[#C4271B]/30 bg-[#FEF3F2] p-5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#C4271B]" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold text-[#C4271B]">
                {isId ? 'Reset PIN & Hapus Semua Data Lokal' : 'Reset PIN & Erase All Local Data'}
              </p>
              <p className="mt-1 text-xs text-[#404040]">
                {isId
                  ? 'Jika kamu tidak memiliki kode pemulihan, satu-satunya cara membuka ulang adalah menghapus seluruh data lokal di perangkat ini secara permanen.'
                  : 'If you do not have a recovery code, the only way to reset your PIN is to permanently delete all local data on this device.'}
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
                  {isId ? 'Hapus Permanen' : 'Erase Forever'}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmWipe(true)}
              className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full bg-[#C4271B] text-xs font-semibold text-white"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {isId ? 'Reset PIN & Hapus Data Lokal' : 'Reset PIN & Erase Local Data'}
            </button>
          )}
        </div>
      </div>
    );
  }

  // --- SUB-PAGE: CHANGE ACCOUNT PASSWORD (REGISTERED USERS ONLY) ---
  if (view === 'change-password') {
    return (
      <div className="mx-auto max-w-xl space-y-5 pb-8">
        {renderHeader(isId ? 'Ubah Kata Sandi Akun' : 'Change Account Password', () => {
          setCurrPass('');
          setNextPass('');
          setConfirmPass('');
          setPassError('');
          setView('menu');
        })}

        <form
          onSubmit={handleChangeAccountPassword}
          className="space-y-3.5 rounded-3xl border border-[#E5E5E0] bg-white p-5"
        >
          <p className="text-xs text-[#666666]">
            {isId
              ? `Kata sandi digunakan untuk login ke akun @${user?.username}, terpisah dari PIN kunci perangkat.`
              : `Password is used to log into @${user?.username}, separate from your device PIN.`}
          </p>

          {user?.password && (
            <input
              type="password"
              required
              value={currPass}
              onChange={(e) => setCurrPass(e.target.value)}
              placeholder={isId ? 'Kata sandi saat ini' : 'Current password'}
              className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-sm outline-none focus-visible:border-[#111111]"
            />
          )}
          <input
            type="password"
            required
            value={nextPass}
            onChange={(e) => setNextPass(e.target.value)}
            placeholder={isId ? 'Kata sandi baru (min. 6 karakter)' : 'New password (min. 6 chars)'}
            className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-sm outline-none focus-visible:border-[#111111]"
          />
          <input
            type="password"
            required
            value={confirmPass}
            onChange={(e) => setConfirmPass(e.target.value)}
            placeholder={isId ? 'Konfirmasi kata sandi baru' : 'Confirm new password'}
            className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-sm outline-none focus-visible:border-[#111111]"
          />
          {passError && (
            <p role="alert" className="text-xs font-semibold text-[#C4271B]">
              {passError}
            </p>
          )}
          <button
            type="submit"
            className="min-h-12 w-full rounded-full bg-[#111111] text-sm font-semibold text-white"
          >
            {isId ? 'Simpan Kata Sandi' : 'Save Password'}
          </button>
        </form>
      </div>
    );
  }

  // --- MAIN SECURITY PAGE ---
  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-8">
      {renderHeader(isId ? 'Keamanan' : 'Security', onBack)}

      {statusBanner && (
        <div
          role="status"
          className="rounded-2xl border border-[#111111]/20 bg-[#FEF9C3] px-4 py-3 text-xs font-semibold text-[#111111]"
        >
          {statusBanner}
        </div>
      )}

      {/* Device App Lock Section (PIN & Biometrics — clearly separate from account password) */}
      <section className="space-y-2">
        <div className="px-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#666666]">
            {isId ? 'Kunci Aplikasi (Perangkat Ini)' : 'App Lock (This Device)'}
          </h2>
          <p className="mt-0.5 text-[11px] text-[#666666]">
            {isId
              ? 'PIN mengunci akses Tallyo di perangkat ini saja — tersedia untuk pengguna akun maupun Tamu.'
              : 'PIN locks Tallyo on this device only — works for both registered and Guest users.'}
          </p>
        </div>

        <div className="divide-y divide-[#E5E5E0] rounded-2xl border border-[#E5E5E0] bg-white">
          {/* Toggle Kunci PIN */}
          <div className="flex min-h-14 items-center justify-between px-4">
            <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
              <Lock className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              {isId ? 'Kunci PIN' : 'PIN Lock'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={security.pinLockEnabled}
              onClick={handleTogglePinLock}
              className={`relative h-7 w-12 rounded-full transition-colors ${
                security.pinLockEnabled ? 'bg-[#111111]' : 'bg-[#E5E5E0]'
              }`}
            >
              <span
                className={`absolute top-1 h-5 w-5 rounded-full transition-transform ${
                  security.pinLockEnabled
                    ? 'translate-x-6 bg-[#FACC15]'
                    : 'translate-x-1 bg-white'
                }`}
              />
            </button>
          </div>

          {/* Ubah PIN */}
          <button
            type="button"
            onClick={() => {
              resetPinInputs();
              setView(security.pinHash ? 'change-pin' : 'setup-pin');
            }}
            className="flex min-h-14 w-full items-center justify-between px-4 text-left hover:bg-[#F7F7F5]"
          >
            <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
              <Shield className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              {security.pinHash
                ? isId
                  ? 'Ubah PIN'
                  : 'Change PIN'
                : isId
                  ? 'Buat PIN 6 Angka'
                  : 'Create 6-Digit PIN'}
            </span>
            <ChevronRight className="h-4 w-4 text-[#666666]" aria-hidden="true" />
          </button>

          {/* Buka dengan Biometrik */}
          <div className="px-4 py-3">
            <div className="flex min-h-8 items-center justify-between">
              <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
                <Fingerprint className="h-4 w-4 text-[#111111]" aria-hidden="true" />
                <span>
                  {isId ? 'Buka dengan biometrik' : 'Unlock with biometrics'}
                  <span className="block text-[11px] font-normal text-[#666666]">
                    {bioSupported === false
                      ? isId
                        ? 'Tidak terdeteksi di browser ini'
                        : 'Not detected on this browser'
                      : isId
                        ? 'Face ID / Sidik jari'
                        : 'Face ID / Fingerprint'}
                  </span>
                </span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={security.biometricEnabled}
                onClick={() => void handleToggleBiometric()}
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                  security.biometricEnabled ? 'bg-[#111111]' : 'bg-[#E5E5E0]'
                }`}
              >
                <span
                  className={`absolute top-1 h-5 w-5 rounded-full transition-transform ${
                    security.biometricEnabled
                      ? 'translate-x-6 bg-[#FACC15]'
                      : 'translate-x-1 bg-white'
                  }`}
                />
              </button>
            </div>
            {bioMsg && <p className="mt-2 text-xs font-medium text-[#C4271B]">{bioMsg}</p>}
          </div>

          {/* Kunci Otomatis */}
          <div>
            <button
              type="button"
              onClick={() => setAutoLockPickerOpen((o) => !o)}
              className="flex min-h-14 w-full items-center justify-between px-4 text-left hover:bg-[#F7F7F5]"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
                <Clock className="h-4 w-4 text-[#111111]" aria-hidden="true" />
                {isId ? 'Kunci otomatis' : 'Auto-lock'}
              </span>
              <span className="flex items-center gap-1 text-xs font-semibold text-[#666666]">
                {autoLockLabel(security.autoLock)}
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </button>

            {autoLockPickerOpen && (
              <div className="flex flex-wrap gap-2 bg-[#F7F7F5] px-4 py-3">
                {(['immediate', '1m', '5m'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      onUpdateSecurity({ autoLock: opt });
                      setAutoLockPickerOpen(false);
                    }}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                      security.autoLock === opt
                        ? 'bg-[#111111] text-white'
                        : 'border border-[#E5E5E0] bg-white text-[#404040]'
                    }`}
                  >
                    {autoLockLabel(opt)}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Sembunyikan Saldo Saat Terkunci */}
          <div className="flex min-h-14 items-center justify-between px-4">
            <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
              <EyeOff className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              {isId ? 'Sembunyikan saldo saat terkunci' : 'Hide balance when locked'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={security.hideBalanceWhenLocked}
              onClick={() =>
                onUpdateSecurity({ hideBalanceWhenLocked: !security.hideBalanceWhenLocked })
              }
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                security.hideBalanceWhenLocked ? 'bg-[#111111]' : 'bg-[#E5E5E0]'
              }`}
            >
              <span
                className={`absolute top-1 h-5 w-5 rounded-full transition-transform ${
                  security.hideBalanceWhenLocked
                    ? 'translate-x-6 bg-[#FACC15]'
                    : 'translate-x-1 bg-white'
                }`}
              />
            </button>
          </div>

          {/* Kode Pemulihan PIN */}
          {security.pinHash && (
            <button
              type="button"
              onClick={() => {
                setGeneratedRecovery('');
                resetPinInputs();
                setView('recovery-code');
              }}
              className="flex min-h-14 w-full items-center justify-between px-4 text-left hover:bg-[#F7F7F5]"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
                <KeyRound className="h-4 w-4 text-[#111111]" aria-hidden="true" />
                {isId ? 'Kode pemulihan PIN' : 'PIN recovery code'}
              </span>
              <span className="flex items-center gap-1 text-xs font-semibold text-[#666666]">
                {security.recoveryCodeHash
                  ? isId
                    ? 'Aktif'
                    : 'Active'
                  : isId
                    ? 'Belum dibuat'
                    : 'Not set'}
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </button>
          )}

          {/* Lupa PIN? */}
          {security.pinHash && (
            <button
              type="button"
              onClick={() => {
                setRecoveryInput('');
                setRecoveryError('');
                setConfirmWipe(false);
                setWipeText('');
                setView('forgot-pin');
              }}
              className="flex min-h-14 w-full items-center justify-between px-4 text-left hover:bg-[#FEF3F2]"
            >
              <span className="text-sm font-semibold text-[#C4271B]">
                {isId ? 'Lupa PIN?' : 'Forgot PIN?'}
              </span>
              <ChevronRight className="h-4 w-4 text-[#C4271B]" aria-hidden="true" />
            </button>
          )}
        </div>
      </section>

      {/* Account Password Section — ONLY for registered accounts, hidden for @guest */}
      {!isGuest && (
        <section className="space-y-2">
          <div className="px-1">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#666666]">
              {isId ? 'Kata Sandi Akun (Login)' : 'Account Password (Login)'}
            </h2>
            <p className="mt-0.5 text-[11px] text-[#666666]">
              {isId
                ? `Digunakan untuk masuk ke akun @${user?.username}, terpisah dari PIN perangkat.`
                : `Used to log into @${user?.username}, separate from your device PIN.`}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E5E0] bg-white">
            <button
              type="button"
              onClick={() => {
                setCurrPass('');
                setNextPass('');
                setConfirmPass('');
                setPassError('');
                setView('change-password');
              }}
              className="flex min-h-14 w-full items-center justify-between px-4 text-left hover:bg-[#F7F7F5]"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
                <KeyRound className="h-4 w-4 text-[#111111]" aria-hidden="true" />
                {isId ? 'Ubah kata sandi akun' : 'Change account password'}
              </span>
              <ChevronRight className="h-4 w-4 text-[#666666]" aria-hidden="true" />
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
