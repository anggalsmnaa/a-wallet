import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Delete,
  Fingerprint,
  Info,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { AppLanguage, PentyUser } from '../types/penty';
import { LANGUAGE_OPTIONS, useT } from '../i18n/translations';

interface OnboardingFlowProps {
  language: AppLanguage;
  existingUser: PentyUser | null;
  onSelectLanguage: (lang: AppLanguage, syncCurrency: boolean) => void;
  onComplete: (user: Omit<PentyUser, 'memberSince' | 'familyCode'>) => void;
}

type Step = 'language' | 'welcome' | 'signup' | 'login' | 'pin' | 'biometrics' | 'allset';

export function OnboardingFlow({
  language,
  existingUser,
  onSelectLanguage,
  onComplete,
}: OnboardingFlowProps) {
  const t = useT(language);
  const [step, setStep] = useState<Step>('language');
  const [fullName, setFullName] = useState(existingUser?.fullName ?? '');
  const [email, setEmail] = useState(existingUser?.email ?? '');
  const [countryCode, setCountryCode] = useState('+62');
  const [phone, setPhone] = useState(existingUser?.phone?.replace(/^\+\d+\s*/, '') ?? '');
  const [agreed, setAgreed] = useState(true);
  const [pin, setPin] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [biometricsEnabled, setBiometricsEnabled] = useState(false);
  const [error, setError] = useState('');

  const handleSignupNext = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!fullName.trim()) {
      setError(t.isId ? 'Nama lengkap wajib diisi.' : 'Please enter your full name.');
      return;
    }
    if (!email.includes('@') || !email.includes('.')) {
      setError(
        t.isId
          ? 'Masukkan alamat email yang valid, misal nama@example.com'
          : 'Enter a valid email address, e.g. name@example.com'
      );
      return;
    }
    if (phone.replace(/\D/g, '').length < 8) {
      setError(t.isId ? 'Masukkan nomor HP yang valid.' : 'Enter a valid phone number.');
      return;
    }
    if (!agreed) {
      setError(
        t.isId
          ? 'Centang persetujuan Syarat & Kebijakan Privasi.'
          : 'Please agree to the Terms of use and Privacy policy.'
      );
      return;
    }
    setPin('');
    setStep('pin');
  };

  const handlePinDigit = (digit: string, isLogin = false) => {
    setError('');
    if (isLogin) {
      if (loginPin.length >= 4) return;
      const next = loginPin + digit;
      setLoginPin(next);
      if (next.length === 4) {
        const expectedPin = existingUser?.pin || '1234';
        if (next === expectedPin) {
          onComplete({
            fullName: existingUser?.fullName || 'Angga',
            email: existingUser?.email || 'user@a-wallet.app',
            phone: existingUser?.phone || `${countryCode} ${phone || '812 3456 7890'}`,
            pin: expectedPin,
            biometricsEnabled: existingUser?.biometricsEnabled ?? true,
            notificationsEnabled: true,
          });
        } else {
          const nextAttempts = attempts + 1;
          setAttempts(nextAttempts);
          setLoginPin('');
          setError(
            nextAttempts >= 3
              ? t.isId
                ? 'Terlalu banyak percobaan salah. Silakan reset PIN atau buat akun baru.'
                : 'Too many attempts. Reset PIN or create a new account.'
              : t.isId
                ? `PIN salah (default demo: 1234). Percobaan ${nextAttempts}/3.`
                : `Wrong PIN (demo default: 1234). Attempt ${nextAttempts}/3.`
          );
        }
      }
      return;
    }

    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    if (next.length === 4) {
      setTimeout(() => setStep('biometrics'), 180);
    }
  };

  const handleBackspace = (isLogin = false) => {
    if (isLogin) setLoginPin((p) => p.slice(0, -1));
    else setPin((p) => p.slice(0, -1));
  };

  const finishAllSet = () => {
    onComplete({
      fullName: fullName.trim() || 'User',
      email: email.trim() || 'user@a-wallet.app',
      phone: `${countryCode} ${phone.trim() || '812 3456 7890'}`,
      pin: pin || '1234',
      biometricsEnabled,
      notificationsEnabled: true,
    });
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-white px-5 pb-8 text-[#1C1B1B] safe-top">
      {/* STEP 1: CHOOSE LANGUAGE */}
      {step === 'language' && (
        <div className="flex flex-1 flex-col pt-4">
          <div className="mb-6 flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#047857] text-lg font-extrabold text-white">
              A
            </div>
            <span className="font-display text-xl font-extrabold text-[#1C1B1B]">A-wallet</span>
          </div>

          <h1 className="text-[28px] font-bold leading-tight text-[#1C1B1B]">
            {t.chooseLanguageTitle}
          </h1>
          <p className="mt-2 text-sm text-[#5A665F]">{t.chooseLanguageSub}</p>

          <div className="mt-6 space-y-2.5">
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = language === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => onSelectLanguage(opt.code, true)}
                  className={`flex w-full items-center justify-between rounded-2xl border p-4 text-left transition-colors ${
                    active
                      ? 'border-[#047857] bg-[#E8F5EF]/50'
                      : 'border-[#E3E8E5] bg-white hover:border-[#047857]/40'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[15px] font-semibold text-[#1C1B1B]">
                        {opt.nativeName}
                      </span>
                      {opt.isDefault && (
                        <span className="rounded-full bg-[#E8F5EF] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[#5A665F]">{opt.subtitle}</p>
                  </div>

                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                      active
                        ? 'border-[#047857] bg-[#047857] text-white'
                        : 'border-[#E3E8E5] bg-white'
                    }`}
                  >
                    {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-[#F5F7F6] p-3.5 text-xs text-[#3E4943]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" aria-hidden="true" />
            <p>{t.localeInfo}</p>
          </div>

          <div className="mt-auto pt-6">
            <button
              type="button"
              onClick={() => setStep('welcome')}
              className="min-h-13 w-full rounded-full bg-[#047857] text-base font-semibold text-white transition-colors hover:bg-[#065F46]"
            >
              {t.continueBtn}
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: WELCOME (SIGNUP / LOGIN / GUEST) */}
      {step === 'welcome' && (
        <div className="flex flex-1 flex-col pt-2">
          <button
            type="button"
            onClick={() => setStep('language')}
            aria-label="Kembali"
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F5F7F6]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="mt-8 rounded-3xl bg-[#047857] p-6 text-white">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-2xl font-extrabold">
              A
            </div>
            <h1 className="mt-5 text-[28px] font-bold leading-tight">
              {t.isId ? 'Kendalikan uangmu tanpa ribet' : 'Track every expense in under 10 seconds'}
            </h1>
            <p className="mt-2.5 text-sm text-white/80">
              {t.isId
                ? 'Catat pengeluaran harian, atur anggaran bulanan, dan capai target tabunganmu dengan tenang.'
                : 'Calm, clear expense tracking, monthly budgets, and savings goals in one place.'}
            </p>
          </div>

          <div className="mt-auto space-y-3 pt-8">
            <button
              type="button"
              onClick={() => {
                setError('');
                setStep('signup');
              }}
              className="min-h-13 w-full rounded-full bg-[#047857] text-base font-semibold text-white hover:bg-[#065F46]"
            >
              {t.createAccount}
            </button>
            <button
              type="button"
              onClick={() => {
                setError('');
                setLoginPin('');
                setStep('login');
              }}
              className="min-h-13 w-full rounded-full border border-[#047857] bg-white text-base font-semibold text-[#047857] hover:bg-[#E8F5EF]"
            >
              {t.logIn}
            </button>
            <button
              type="button"
              onClick={() => {
                onComplete({
                  fullName: t.isId ? 'Tamu' : 'Guest',
                  email: 'guest@a-wallet.app',
                  phone: '+62 812 0000 0000',
                  pin: '1234',
                  biometricsEnabled: false,
                  notificationsEnabled: true,
                });
              }}
              className="min-h-11 w-full text-sm font-semibold text-[#5A665F] hover:text-[#1C1B1B]"
            >
              {t.guestMode}
            </button>
          </div>
        </div>
      )}

      {/* STEP 3A: CREATE ACCOUNT */}
      {step === 'signup' && (
        <form onSubmit={handleSignupNext} className="flex flex-1 flex-col pt-2" noValidate>
          <button
            type="button"
            onClick={() => setStep('welcome')}
            aria-label="Kembali"
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F5F7F6]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <h1 className="mt-4 text-[26px] font-bold text-[#1C1B1B]">{t.createAccount}</h1>
          <p className="mt-1 text-sm text-[#5A665F]">{t.createAccountSub}</p>

          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="ob-name" className="mb-1.5 block text-xs font-semibold text-[#3E4943]">
                {t.fullName}
              </label>
              <input
                id="ob-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t.isId ? 'Misal: Angga Lesmana' : 'e.g. Anna Petrosyan'}
                className="min-h-12 w-full rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] px-3.5 outline-none focus-visible:border-[#047857] focus-visible:bg-white"
              />
            </div>

            <div>
              <label htmlFor="ob-email" className="mb-1.5 block text-xs font-semibold text-[#3E4943]">
                {t.emailAddress}
              </label>
              <input
                id="ob-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="min-h-12 w-full rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] px-3.5 outline-none focus-visible:border-[#047857] focus-visible:bg-white"
              />
            </div>

            <div>
              <label htmlFor="ob-phone" className="mb-1.5 block text-xs font-semibold text-[#3E4943]">
                {t.phoneNumber}
              </label>
              <div className="flex gap-2">
                <select
                  aria-label="Kode negara"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="min-h-12 rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] px-3 text-sm font-semibold outline-none focus-visible:border-[#047857]"
                >
                  <option value="+62">+62</option>
                  <option value="+1">+1</option>
                  <option value="+374">+374</option>
                  <option value="+65">+65</option>
                </select>
                <input
                  id="ob-phone"
                  type="tel"
                  inputMode="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="812 3456 7890"
                  className="min-h-12 flex-1 rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] px-3.5 outline-none focus-visible:border-[#047857] focus-visible:bg-white"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 pt-1 text-xs text-[#3E4943]">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[#047857]"
              />
              <span>{t.agreeTerms}</span>
            </label>

            {error && (
              <p role="alert" className="rounded-xl bg-[#FEF3F2] px-3.5 py-2.5 text-xs font-semibold text-[#C4271B]">
                {error}
              </p>
            )}
          </div>

          <div className="mt-auto pt-6">
            <button
              type="submit"
              className="min-h-13 w-full rounded-full bg-[#047857] text-base font-semibold text-white hover:bg-[#065F46]"
            >
              {t.continueBtn}
            </button>
          </div>
        </form>
      )}

      {/* STEP 3B: LOG IN (PHONE + PIN KEYPAD) */}
      {step === 'login' && (
        <div className="flex flex-1 flex-col pt-2">
          <button
            type="button"
            onClick={() => setStep('welcome')}
            aria-label="Kembali"
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F5F7F6]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="mt-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#E8F5EF] text-[#047857]">
              <Lock className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-3 text-2xl font-bold text-[#1C1B1B]">{t.logIn}</h1>
            <p className="mt-1 text-sm text-[#5A665F]">
              {existingUser ? existingUser.phone : t.logInSub}
            </p>

            {/* 4 PIN dots */}
            <div className="mt-6 flex justify-center gap-4">
              {[0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  className={`h-4 w-4 rounded-full border-2 transition-colors ${
                    i < loginPin.length
                      ? 'border-[#047857] bg-[#047857]'
                      : 'border-[#E3E8E5] bg-[#F5F7F6]'
                  }`}
                />
              ))}
            </div>

            {error && (
              <p role="alert" className="mt-4 rounded-xl bg-[#FEF3F2] px-3.5 py-2 text-xs font-semibold text-[#C4271B]">
                {error}
              </p>
            )}
          </div>

          {/* Numeric Keypad */}
          <div className="mt-auto grid grid-cols-3 gap-3 pt-6">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handlePinDigit(d, true)}
                className="flex h-14 items-center justify-center rounded-2xl bg-[#F5F7F6] text-xl font-bold text-[#1C1B1B] hover:bg-[#E8F5EF]"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setAttempts(0);
                setError('');
                setStep('signup');
              }}
              className="flex h-14 items-center justify-center rounded-2xl text-xs font-semibold text-[#047857]"
            >
              {t.isId ? 'Reset' : 'Reset'}
            </button>
            <button
              type="button"
              onClick={() => handlePinDigit('0', true)}
              className="flex h-14 items-center justify-center rounded-2xl bg-[#F5F7F6] text-xl font-bold text-[#1C1B1B] hover:bg-[#E8F5EF]"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => handleBackspace(true)}
              aria-label="Hapus digit"
              className="flex h-14 items-center justify-center rounded-2xl bg-[#F5F7F6] text-[#1C1B1B] hover:bg-[#FEF3F2]"
            >
              <Delete className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: CREATE 4-DIGIT PIN */}
      {step === 'pin' && (
        <div className="flex flex-1 flex-col pt-2">
          <button
            type="button"
            onClick={() => setStep('signup')}
            aria-label="Kembali"
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F5F7F6]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="mt-4 text-center">
            <h1 className="text-2xl font-bold text-[#1C1B1B]">{t.createPinTitle}</h1>
            <p className="mt-1 text-sm text-[#5A665F]">{t.createPinSub}</p>

            <div className="mt-8 flex justify-center gap-4">
              {[0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  className={`h-4 w-4 rounded-full border-2 transition-colors ${
                    i < pin.length
                      ? 'border-[#047857] bg-[#047857]'
                      : 'border-[#E3E8E5] bg-[#F5F7F6]'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="mt-auto grid grid-cols-3 gap-3 pt-8">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handlePinDigit(d, false)}
                className="flex h-14 items-center justify-center rounded-2xl bg-[#F5F7F6] text-xl font-bold text-[#1C1B1B] hover:bg-[#E8F5EF]"
              >
                {d}
              </button>
            ))}
            <div />
            <button
              type="button"
              onClick={() => handlePinDigit('0', false)}
              className="flex h-14 items-center justify-center rounded-2xl bg-[#F5F7F6] text-xl font-bold text-[#1C1B1B] hover:bg-[#E8F5EF]"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => handleBackspace(false)}
              aria-label="Hapus digit"
              className="flex h-14 items-center justify-center rounded-2xl bg-[#F5F7F6] text-[#1C1B1B]"
            >
              <Delete className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 5: ENABLE BIOMETRICS */}
      {step === 'biometrics' && (
        <div className="flex flex-1 flex-col pt-8 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#E8F5EF] text-[#047857]">
            <Fingerprint className="h-10 w-10" aria-hidden="true" />
          </div>
          <h1 className="mt-6 text-2xl font-bold text-[#1C1B1B]">
            {t.isId ? 'Aktifkan Face ID / Biometrik' : 'Enable biometrics'}
          </h1>
          <p className="mt-2 text-sm text-[#5A665F]">
            {t.isId
              ? 'Masuk lebih cepat dan pastikan hanya kamu yang bisa melihat catatan keuanganmu.'
              : 'Unlock A-wallet faster while keeping your data private.'}
          </p>

          <div className="mt-6 space-y-2.5 text-left">
            <div className="flex items-center gap-3 rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-4">
              <ShieldCheck className="h-5 w-5 text-[#047857]" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-[#1C1B1B]">
                  {t.isId ? 'Akses lebih cepat' : 'Faster access'}
                </p>
                <p className="text-xs text-[#5A665F]">
                  {t.isId ? 'Buka aplikasi tanpa mengetik PIN setiap saat.' : 'Open the app without typing your PIN.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-4">
              <Lock className="h-5 w-5 text-[#047857]" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-[#1C1B1B]">
                  {t.isId ? 'Hanya kamu' : 'Only you'}
                </p>
                <p className="text-xs text-[#5A665F]">
                  {t.isId ? 'Data tetap aman di perangkatmu.' : 'Your financial records stay protected.'}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-auto space-y-2.5 pt-8">
            <button
              type="button"
              onClick={() => {
                setBiometricsEnabled(true);
                setStep('allset');
              }}
              className="min-h-13 w-full rounded-full bg-[#047857] text-base font-semibold text-white hover:bg-[#065F46]"
            >
              {t.isId ? 'Aktifkan biometrik' : 'Enable biometrics'}
            </button>
            <button
              type="button"
              onClick={() => {
                setBiometricsEnabled(false);
                setStep('allset');
              }}
              className="min-h-11 w-full text-sm font-semibold text-[#5A665F]"
            >
              {t.isId ? 'Nanti saja' : 'Maybe later'}
            </button>
          </div>
        </div>
      )}

      {/* STEP 6: YOU'RE ALL SET! */}
      {step === 'allset' && (
        <div className="flex flex-1 flex-col pt-8 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#047857] text-white">
            <Check className="h-10 w-10" aria-hidden="true" />
          </div>
          <h1 className="mt-5 text-[28px] font-bold text-[#1C1B1B]">{t.allSetTitle}</h1>
          <p className="mt-2 text-sm text-[#5A665F]">{t.allSetSub}</p>

          <div className="mt-6 divide-y divide-[#E3E8E5] rounded-2xl border border-[#E3E8E5] bg-white text-left text-sm">
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[#5A665F]">{t.phoneNumber}</span>
              <span className="font-semibold text-[#1C1B1B]">
                {countryCode} {phone || '812 3456 7890'}
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[#5A665F]">{t.security}</span>
              <span className="font-semibold text-[#047857]">
                ✓ PIN{biometricsEnabled ? ' + Face ID' : ''}
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[#5A665F]">{t.notifications}</span>
              <span className="font-semibold text-[#047857]">✓ On</span>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-3 rounded-2xl bg-[#E8F5EF] p-4 text-left">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-[#047857]" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold text-[#047857]">
                {t.isId ? 'Mulai dari satu transaksi' : 'Start with one transaction'}
              </p>
              <p className="mt-0.5 text-xs text-[#3E4943]">
                {t.isId
                  ? 'Catat kopi atau ongkos hari ini agar grafik dan analisis langsung muncul.'
                  : "Add today's coffee or bus ride and your insights will start to appear."}
              </p>
            </div>
          </div>

          <div className="mt-auto pt-8">
            <button
              type="button"
              onClick={finishAllSet}
              className="min-h-13 w-full rounded-full bg-[#047857] text-base font-semibold text-white hover:bg-[#065F46]"
            >
              {t.goToHome}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
