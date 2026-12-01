import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Cloud,
  Delete,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Lock,
  Mail,
  Sparkles,
} from 'lucide-react';
import type { AppLanguage, PentySecuritySettings, PentyUser } from '../types/penty';
import { LANGUAGE_OPTIONS, useT } from '../i18n/translations';
import {
  checkWeakPin,
  formatCountdown,
  generateRecoveryCode,
  verifyPinHash,
} from '../utils/security';
import {
  mapFirebaseAuthError,
  sendCloudPasswordReset,
  signInCloudAccount,
  signUpCloudAccount,
} from '../lib/cloudFamily';
import { TallyoLogo } from './TallyoLogo';

interface OnboardingFlowProps {
  language: AppLanguage;
  existingUser: PentyUser | null;
  security: PentySecuritySettings;
  onSelectLanguage: (lang: AppLanguage, syncCurrency: boolean) => void;
  onComplete: (
    user: Omit<PentyUser, 'memberSince' | 'familyCode'>,
    pinOptions?: { pin?: string; recoveryCode?: string }
  ) => void;
  onResetCredentials: (newPassword: string, newPin?: string) => void;
  onRecordPinFailure: () => void;
  onResetPinFailures: () => void;
}

type Step = 'language' | 'welcome' | 'signup' | 'login' | 'recover' | 'pin' | 'allset';
const ONBOARDING_STEP_KEY = 'tallyo:onboarding-step:v1';
const VALID_STEPS: Step[] = ['language', 'welcome', 'signup', 'login', 'recover', 'pin', 'allset'];

function loadOnboardingStep(): Step {
  try {
    const saved = localStorage.getItem(ONBOARDING_STEP_KEY) as Step | null;
    if (saved && VALID_STEPS.includes(saved)) return saved;
  } catch {
    // Ignore storage errors
  }
  return 'language';
}

export function OnboardingFlow({
  language,
  existingUser,
  security,
  onSelectLanguage,
  onComplete,
  onRecordPinFailure,
  onResetPinFailures,
}: OnboardingFlowProps) {
  const t = useT(language);
  const isId = language === 'id';

  const initialUsername =
    existingUser?.username && existingUser.username !== 'guest' ? existingUser.username : '';
  const initialFullName =
    existingUser?.username && existingUser.username !== 'guest' ? existingUser.fullName : '';
  const initialEmail = existingUser?.email || '';

  const [step, setStep] = useState<Step>(loadOnboardingStep);
  const [fullName, setFullName] = useState(initialFullName);
  const [username, setUsername] = useState(initialUsername);
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  // Login state
  const [loginEmail, setLoginEmail] = useState(initialEmail);
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginWithPin, setLoginWithPin] = useState(false);

  const [agreed, setAgreed] = useState(true);
  const [pin, setPin] = useState('');
  const [signupRecoveryCode, setSignupRecoveryCode] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState('');
  const [recoverEmail, setRecoverEmail] = useState(initialEmail);
  const [recoverNotice, setRecoverNotice] = useState('');

  const remainingLockMs = Math.max(0, (security.lockoutUntil ?? 0) - now);
  const isPinLockedOut = remainingLockMs > 0;

  useEffect(() => {
    if (!isPinLockedOut) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [isPinLockedOut]);

  useEffect(() => {
    try {
      localStorage.setItem(ONBOARDING_STEP_KEY, step);
    } catch {
      // Ignore storage errors
    }
  }, [step]);

  const clearSavedStep = () => {
    try {
      localStorage.removeItem(ONBOARDING_STEP_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const handleSignupNext = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!fullName.trim()) {
      setError(t.errNameRequired);
      return;
    }
    const cleanUser = username.trim().replace(/^@+/, '');
    if (cleanUser.length < 3 || /\s/.test(cleanUser)) {
      setError(t.errUsernameInvalid);
      return;
    }
    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError(isId ? 'Masukkan alamat email yang valid.' : 'Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError(t.errPasswordShort);
      return;
    }
    if (password !== confirmPassword) {
      setError(t.errPasswordMismatch);
      return;
    }
    if (!agreed) {
      setError(t.errAgreeRequired);
      return;
    }

    setAuthBusy(true);
    try {
      await signUpCloudAccount({
        email: cleanEmail,
        password,
        fullName: fullName.trim(),
        username: cleanUser,
      });
      setUsername(cleanUser);
      setPin('');
      setStep('pin');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanEmail = loginEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError(isId ? 'Masukkan alamat email yang valid.' : 'Enter a valid email address.');
      return;
    }
    if (loginPassword.length < 6) {
      setError(t.errPasswordShort);
      return;
    }

    setAuthBusy(true);
    try {
      const profile = await signInCloudAccount(cleanEmail, loginPassword);
      clearSavedStep();
      onComplete({
        username: profile.username || cleanEmail.split('@')[0],
        fullName: profile.fullName || cleanEmail.split('@')[0],
        firstName: profile.firstName,
        lastName: profile.lastName,
        email: profile.email,
        avatarUrl: profile.avatarUrl,
        biometricsEnabled: false,
        notificationsEnabled: true,
      });
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handlePinDigit = (digit: string, isLogin = false) => {
    setError('');
    if (isLogin) {
      if (isPinLockedOut || loginPin.length >= 6) return;
      const next = loginPin + digit;
      setLoginPin(next);
      if (next.length === 6) {
        const matched = security.pinHash ? verifyPinHash(next, security.pinHash) : false;
        if (matched) {
          onResetPinFailures();
          const fallbackUser = existingUser?.username || 'user';
          clearSavedStep();
          onComplete({
            username: fallbackUser,
            fullName: existingUser?.fullName || fallbackUser,
            email: existingUser?.email,
            firstName: existingUser?.firstName,
            lastName: existingUser?.lastName,
            avatarUrl: existingUser?.avatarUrl,
            biometricsEnabled: false,
            notificationsEnabled: true,
          });
        } else {
          onRecordPinFailure();
          const nextAttempts = (security.failedPinAttempts || 0) + 1;
          setLoginPin('');
          setError(
            nextAttempts >= 5
              ? isId
                ? 'Terlalu banyak percobaan salah. Tunggu hingga hitung mundur selesai.'
                : 'Too many failed attempts. Wait until countdown finishes.'
              : `${t.errPinWrong} ${nextAttempts}/5.`
          );
        }
      }
      return;
    }

    if (pin.length >= 6) return;
    const next = pin + digit;
    setPin(next);
    if (next.length === 6) {
      if (checkWeakPin(next).weak) {
        setPin('');
        setError(isId ? 'PIN terlalu mudah ditebak' : 'PIN is too easy to guess');
        return;
      }
      setSignupRecoveryCode(generateRecoveryCode());
      setTimeout(() => setStep('allset'), 180);
    }
  };

  const handleBackspace = (isLogin = false) => {
    if (isLogin) setLoginPin((p) => p.slice(0, -1));
    else setPin((p) => p.slice(0, -1));
  };

  const handleRecoverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanEmail = recoverEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError(isId ? 'Masukkan alamat email akun yang valid.' : 'Enter a valid account email.');
      return;
    }
    setAuthBusy(true);
    try {
      await sendCloudPasswordReset(cleanEmail);
      setLoginEmail(cleanEmail);
      setLoginPassword('');
      setRecoverNotice(
        isId
          ? `Link reset kata sandi telah dikirim ke ${cleanEmail}. Cek inbox atau folder spam Anda.`
          : `Password reset link sent to ${cleanEmail}. Check your inbox or spam folder.`
      );
      setStep('login');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const finishAllSet = () => {
    const cleanUser = username.trim().replace(/^@+/, '') || email.split('@')[0] || 'user';
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    clearSavedStep();
    onComplete(
      {
        username: cleanUser,
        fullName: fullName.trim() || cleanUser,
        firstName: parts[0] || cleanUser,
        lastName: parts.slice(1).join(' '),
        email: email.trim().toLowerCase(),
        biometricsEnabled: false,
        notificationsEnabled: true,
      },
      {
        pin: pin || undefined,
        recoveryCode: signupRecoveryCode || undefined,
      }
    );
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-white px-5 pb-8 text-[#111111] safe-top">
      {/* STEP 1: CHOOSE LANGUAGE */}
      {step === 'language' && (
        <div className="flex flex-1 flex-col pt-4">
          <div className="mb-6 flex items-center gap-2.5">
            <TallyoLogo className="h-10 w-10 shrink-0" variant="dark" />
            <span className="font-display text-xl font-extrabold text-[#111111]">Tallyo</span>
          </div>

          <h1 className="text-[28px] font-bold leading-tight text-[#111111]">
            {t.chooseLanguageTitle}
          </h1>
          <p className="mt-2 text-sm text-[#666666]">{t.chooseLanguageSub}</p>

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
                      ? 'border-[#111111] bg-[#FEF9C3]/50'
                      : 'border-[#E5E5E0] bg-white hover:border-[#111111]/40'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[15px] font-semibold text-[#111111]">
                        {opt.nativeName}
                      </span>
                      {opt.isDefault && (
                        <span className="rounded-full bg-[#FEF9C3] px-2.5 py-0.5 text-[11px] font-semibold text-[#111111]">
                          {t.defaultBadge}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[#666666]">{opt.subtitle}</p>
                  </div>

                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                      active
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : 'border-[#E5E5E0] bg-white'
                    }`}
                  >
                    {active && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-[#F7F7F5] p-3.5 text-xs text-[#404040]">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#111111]" aria-hidden="true" />
            <p>{t.localeInfo}</p>
          </div>

          <div className="mt-auto pt-6">
            <button
              type="button"
              onClick={() => setStep('welcome')}
              className="min-h-13 w-full rounded-full bg-[#111111] text-base font-semibold text-white transition-colors hover:bg-[#222222]"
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
            aria-label={t.backAria}
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="mt-8 rounded-3xl bg-[#111111] p-6 text-white">
            <div className="flex items-center justify-between">
              <TallyoLogo className="h-12 w-12" variant="glass" />
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FACC15] px-3 py-1 text-[11px] font-bold text-[#111111]">
                <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                Cloud Sync
              </span>
            </div>
            <h1 className="mt-5 text-[28px] font-bold leading-tight">{t.welcomeHeroTitle}</h1>
            <p className="mt-2.5 text-sm text-white/80">
              {isId
                ? 'Sinkronisasi otomatis antar HP dengan Buku Pribadi, Buku Keluarga, dan Buku Anak yang terpisah.'
                : t.welcomeHeroSub}
            </p>
          </div>

          <div className="mt-auto space-y-3 pt-8">
            <button
              type="button"
              onClick={() => {
                setError('');
                setStep('signup');
              }}
              className="min-h-13 w-full rounded-full bg-[#111111] text-base font-semibold text-white hover:bg-[#222222]"
            >
              {isId ? 'Buat Akun Cloud' : t.createAccount}
            </button>
            <button
              type="button"
              onClick={() => {
                setError('');
                setLoginPin('');
                setLoginPassword('');
                setLoginWithPin(false);
                setStep('login');
              }}
              className="min-h-13 w-full rounded-full border border-[#111111] bg-white text-base font-semibold text-[#111111] hover:bg-[#FEF9C3]"
            >
              {t.logIn}
            </button>
            <button
              type="button"
              onClick={() => {
                clearSavedStep();
                onComplete({
                  username: 'guest',
                  fullName: t.guestName,
                  biometricsEnabled: false,
                  notificationsEnabled: true,
                });
              }}
              className="min-h-11 w-full text-sm font-semibold text-[#666666] hover:text-[#111111]"
            >
              {isId ? 'Lanjut sebagai Tamu (Lokal Saja)' : t.guestMode}
            </button>
          </div>
        </div>
      )}

      {/* STEP 3A: CREATE CLOUD ACCOUNT */}
      {step === 'signup' && (
        <form onSubmit={handleSignupNext} className="flex flex-1 flex-col pt-2" noValidate>
          <button
            type="button"
            onClick={() => setStep('welcome')}
            aria-label={t.backAria}
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <h1 className="mt-4 text-[26px] font-bold text-[#111111]">
            {isId ? 'Buat Akun Cloud' : t.createAccount}
          </h1>
          <p className="mt-1 text-sm text-[#666666]">
            {isId
              ? 'Setiap anggota keluarga punya akun & PIN sendiri yang tersinkron real-time.'
              : t.createAccountSub}
          </p>

          <div className="mt-5 space-y-3.5">
            <div>
              <label htmlFor="ob-fullname" className="mb-1.5 block text-xs font-semibold text-[#404040]">
                {t.fullName}
              </label>
              <input
                id="ob-fullname"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={t.fullNamePlaceholder}
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111] focus-visible:bg-white"
              />
            </div>

            <div>
              <label htmlFor="ob-username" className="mb-1.5 block text-xs font-semibold text-[#404040]">
                {t.username}
              </label>
              <input
                id="ob-username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={t.usernamePlaceholder}
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111] focus-visible:bg-white"
              />
            </div>

            <div>
              <label htmlFor="ob-email" className="mb-1.5 block text-xs font-semibold text-[#404040]">
                Email
              </label>
              <input
                id="ob-email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111] focus-visible:bg-white"
              />
            </div>

            <div>
              <label htmlFor="ob-password" className="mb-1.5 block text-xs font-semibold text-[#404040]">
                {t.password}
              </label>
              <div className="relative">
                <input
                  id="ob-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t.passwordPlaceholder}
                  className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] pl-3.5 pr-12 outline-none focus-visible:border-[#111111] focus-visible:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? t.hidePasswordAria : t.showPasswordAria}
                  className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#666666] hover:text-[#111111]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4.5 w-4.5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4.5 w-4.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="ob-confirm-password" className="mb-1.5 block text-xs font-semibold text-[#404040]">
                {t.confirmPassword}
              </label>
              <div className="relative">
                <input
                  id="ob-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={t.confirmPasswordPlaceholder}
                  className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] pl-3.5 pr-12 outline-none focus-visible:border-[#111111] focus-visible:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((s) => !s)}
                  aria-label={showConfirmPassword ? t.hidePasswordAria : t.showPasswordAria}
                  className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#666666] hover:text-[#111111]"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4.5 w-4.5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4.5 w-4.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <label className="flex items-start gap-2.5 pt-1 text-xs text-[#404040]">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[#111111]"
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
              disabled={authBusy}
              className="flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-[#111111] text-base font-semibold text-white hover:bg-[#222222] disabled:opacity-60"
            >
              {authBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {authBusy
                ? isId
                  ? 'Membuat akun...'
                  : 'Creating account...'
                : t.continueBtn}
            </button>
          </div>
        </form>
      )}

      {/* STEP 3B: LOG IN (EMAIL + PASSWORD OR QUICK LOCAL PIN) */}
      {step === 'login' && (
        <div className="flex flex-1 flex-col pt-2">
          <button
            type="button"
            onClick={() => setStep('welcome')}
            aria-label={t.backAria}
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          {!loginWithPin ? (
            <form onSubmit={handlePasswordLogin} className="flex flex-1 flex-col" noValidate>
              <h1 className="mt-4 text-[26px] font-bold text-[#111111]">{t.logIn}</h1>
              <p className="mt-1 text-sm text-[#666666]">
                {isId
                  ? 'Masuk dengan email & kata sandi akun cloud Tallyo kamu.'
                  : t.logInSub}
              </p>

              <div className="mt-6 space-y-4">
                <div>
                  <label htmlFor="login-email" className="mb-1.5 block text-xs font-semibold text-[#404040]">
                    Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111] focus-visible:bg-white"
                  />
                </div>

                <div>
                  <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold text-[#404040]">
                    {t.password}
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showLoginPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder={t.passwordPlaceholder}
                      className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] pl-3.5 pr-12 outline-none focus-visible:border-[#111111] focus-visible:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((s) => !s)}
                      aria-label={showLoginPassword ? t.hidePasswordAria : t.showPasswordAria}
                      className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#666666] hover:text-[#111111]"
                    >
                      {showLoginPassword ? (
                        <EyeOff className="h-4.5 w-4.5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4.5 w-4.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {recoverNotice && (
                  <p role="status" className="rounded-xl bg-[#FEF9C3] px-3.5 py-2.5 text-xs font-semibold text-[#111111]">
                    {recoverNotice}
                  </p>
                )}
                {error && (
                  <p role="alert" className="rounded-xl bg-[#FEF3F2] px-3.5 py-2.5 text-xs font-semibold text-[#C4271B]">
                    {error}
                  </p>
                )}
              </div>

              <div className="mt-auto space-y-2.5 pt-6">
                <button
                  type="submit"
                  disabled={authBusy}
                  className="flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-[#111111] text-base font-semibold text-white hover:bg-[#222222] disabled:opacity-60"
                >
                  {authBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {authBusy ? (isId ? 'Memeriksa akun...' : 'Signing in...') : t.logIn}
                </button>
                <div className="flex items-center justify-between gap-2">
                  {security.pinHash && (
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setRecoverNotice('');
                        setLoginPin('');
                        setLoginWithPin(true);
                      }}
                      className="min-h-10 flex-1 text-xs font-semibold text-[#111111]"
                    >
                      {t.orLoginWithPin}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setRecoverNotice('');
                      setRecoverEmail(loginEmail || existingUser?.email || '');
                      setStep('recover');
                    }}
                    className="min-h-10 flex-1 text-xs font-semibold text-[#666666] underline underline-offset-4 hover:text-[#111111]"
                  >
                    {isId ? 'Lupa Kata Sandi?' : 'Forgot Password?'}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div className="flex flex-1 flex-col">
              <div className="mt-4 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FEF9C3] text-[#111111]">
                  <Lock className="h-6 w-6" aria-hidden="true" />
                </div>
                <h1 className="mt-3 text-2xl font-bold text-[#111111]">{t.logIn}</h1>
                <p className="mt-1 text-sm text-[#666666]">
                  {existingUser?.username ? `@${existingUser.username}` : 'PIN 6 digit'}
                </p>

                <div className="mx-auto mt-6 grid max-w-xs grid-cols-6 gap-2.5">
                  {Array.from({ length: 6 }, (_, i) => (
                    <span
                      key={i}
                      className={`flex h-12 items-center justify-center rounded-2xl border-2 transition-colors ${
                        i < loginPin.length
                          ? 'border-[#111111] bg-[#FEF9C3]/40'
                          : 'border-[#E5E5E0] bg-[#F7F7F5]'
                      }`}
                    >
                      {i < loginPin.length ? (
                        <span className="h-3 w-3 rounded-full bg-[#111111]" />
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#D4D4CC]" />
                      )}
                    </span>
                  ))}
                </div>

                {isPinLockedOut && (
                  <p role="alert" className="mt-4 rounded-xl bg-[#FEF3F2] px-3.5 py-2.5 text-xs font-semibold text-[#C4271B]">
                    {isId
                      ? `Terkunci sementara. Coba lagi dalam ${formatCountdown(remainingLockMs)}.`
                      : `Temporarily locked. Try again in ${formatCountdown(remainingLockMs)}.`}
                  </p>
                )}
                {!isPinLockedOut && error && (
                  <p role="alert" className="mt-4 rounded-xl bg-[#FEF3F2] px-3.5 py-2 text-xs font-semibold text-[#C4271B]">
                    {error}
                  </p>
                )}
              </div>

              <div className="mt-auto space-y-4 pt-6">
                <div className="grid grid-cols-3 gap-3">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handlePinDigit(d, true)}
                      className="flex h-14 items-center justify-center rounded-2xl bg-[#F7F7F5] text-xl font-bold text-[#111111] hover:bg-[#FEF9C3]"
                    >
                      {d}
                    </button>
                  ))}
                  <div />
                  <button
                    type="button"
                    onClick={() => handlePinDigit('0', true)}
                    className="flex h-14 items-center justify-center rounded-2xl bg-[#F7F7F5] text-xl font-bold text-[#111111] hover:bg-[#FEF9C3]"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBackspace(true)}
                    aria-label={t.deleteAria}
                    className="flex h-14 items-center justify-center rounded-2xl bg-[#F7F7F5] text-[#111111] hover:bg-[#FEF3F2]"
                  >
                    <Delete className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setLoginWithPin(false);
                  }}
                  className="min-h-10 w-full text-xs font-semibold text-[#111111]"
                >
                  {t.orLoginWithPassword}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* STEP 3C: FORGOT PASSWORD (EMAIL RESET) */}
      {step === 'recover' && (
        <form onSubmit={handleRecoverSubmit} className="flex flex-1 flex-col pt-2" noValidate>
          <button
            type="button"
            onClick={() => {
              setError('');
              setStep('login');
            }}
            aria-label={t.backAria}
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="mt-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEF9C3] text-[#111111]">
            <Mail className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-3 text-[26px] font-bold text-[#111111]">
            {isId ? 'Reset Kata Sandi Akun' : 'Reset Account Password'}
          </h1>
          <p className="mt-1 text-sm text-[#666666]">
            {isId
              ? 'Masukkan email akun Tallyo kamu. Kami akan mengirim tautan reset kata sandi langsung ke email tersebut.'
              : 'Enter your Tallyo account email. We will send a password reset link directly to your inbox.'}
          </p>

          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="recover-email" className="mb-1.5 block text-xs font-semibold text-[#404040]">
                Email
              </label>
              <input
                id="recover-email"
                type="email"
                required
                value={recoverEmail}
                onChange={(e) => setRecoverEmail(e.target.value)}
                placeholder="nama@email.com"
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111] focus-visible:bg-white"
              />
            </div>

            {error && (
              <p role="alert" className="rounded-xl bg-[#FEF3F2] px-3.5 py-2.5 text-xs font-semibold text-[#C4271B]">
                {error}
              </p>
            )}
          </div>

          <div className="mt-auto pt-6">
            <button
              type="submit"
              disabled={authBusy}
              className="flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-[#111111] text-base font-semibold text-white hover:bg-[#222222] disabled:opacity-60"
            >
              {authBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {isId ? 'Kirim Tautan Reset Email' : 'Send Reset Email'}
            </button>
          </div>
        </form>
      )}

      {/* STEP 4: CREATE 6-DIGIT DEVICE PIN */}
      {step === 'pin' && (
        <div className="flex flex-1 flex-col pt-2">
          <div className="mt-8 text-center">
            <h1 className="text-2xl font-bold text-[#111111]">{t.createPinTitle}</h1>
            <p className="mt-1 text-sm text-[#666666]">
              {isId
                ? 'PIN ini hanya untuk mengunci Tallyo di HP ini (terpisah dari kata sandi login).'
                : t.createPinSub}
            </p>

            <div className="mx-auto mt-8 grid max-w-xs grid-cols-6 gap-2.5">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <span
                  key={i}
                  className={`flex h-12 items-center justify-center rounded-2xl border-2 transition-colors ${
                    error
                      ? 'border-[#C4271B] bg-[#FEF3F2]'
                      : i < pin.length
                        ? 'border-[#111111] bg-[#FEF9C3]/40'
                        : 'border-[#E5E5E0] bg-[#F7F7F5]'
                  }`}
                >
                  {i < pin.length ? (
                    <span className="h-3 w-3 rounded-full bg-[#111111]" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#D4D4CC]" />
                  )}
                </span>
              ))}
            </div>
            {error && (
              <p role="alert" className="mt-4 rounded-xl bg-[#FEF3F2] px-3.5 py-2 text-xs font-semibold text-[#C4271B]">
                {error}
              </p>
            )}
          </div>

          <div className="mt-auto space-y-3 pt-8">
            <div className="grid grid-cols-3 gap-3">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handlePinDigit(d, false)}
                  className="flex h-14 items-center justify-center rounded-2xl bg-[#F7F7F5] text-xl font-bold text-[#111111] hover:bg-[#FEF9C3]"
                >
                  {d}
                </button>
              ))}
              <div />
              <button
                type="button"
                onClick={() => handlePinDigit('0', false)}
                className="flex h-14 items-center justify-center rounded-2xl bg-[#F7F7F5] text-xl font-bold text-[#111111] hover:bg-[#FEF9C3]"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => handleBackspace(false)}
                aria-label={t.deleteAria}
                className="flex h-14 items-center justify-center rounded-2xl bg-[#F7F7F5] text-[#111111]"
              >
                <Delete className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setPin('');
                setSignupRecoveryCode('');
                setStep('allset');
              }}
              className="min-h-10 w-full text-xs font-semibold text-[#666666] hover:text-[#111111]"
            >
              {isId ? 'Lewati PIN dulu (bisa diaktifkan di Keamanan)' : 'Skip PIN for now'}
            </button>
          </div>
        </div>
      )}

      {/* STEP 5: YOU'RE ALL SET! */}
      {step === 'allset' && (
        <div className="flex flex-1 flex-col pt-8 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#111111] text-white">
            <Check className="h-10 w-10" aria-hidden="true" />
          </div>
          <h1 className="mt-5 text-[28px] font-bold text-[#111111]">{t.allSetTitle}</h1>
          <p className="mt-2 text-sm text-[#666666]">{t.allSetSub}</p>

          <div className="mt-6 divide-y divide-[#E5E5E0] rounded-2xl border border-[#E5E5E0] bg-white text-left text-sm">
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[#666666]">{t.fullName}</span>
              <span className="font-semibold text-[#111111]">{fullName.trim() || 'Pengguna'}</span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[#666666]">{t.username}</span>
              <span className="font-semibold text-[#111111]">@{username.trim() || 'user'}</span>
            </div>
            {email && (
              <div className="flex items-center justify-between px-4 py-3">
                <span className="text-[#666666]">Email Cloud</span>
                <span className="font-semibold text-[#111111]">{email.trim().toLowerCase()}</span>
              </div>
            )}
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[#666666]">{t.security}</span>
              <span className="font-semibold text-[#111111]">{pin ? '✓ PIN HP Aktif' : 'Belum diatur'}</span>
            </div>
          </div>

          {signupRecoveryCode && (
            <div className="mt-4 rounded-2xl border-2 border-[#111111] bg-[#FEF9C3] p-4 text-left">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#111111]">
                {isId ? 'Kode Pemulihan PIN (Catat & Simpan!)' : 'PIN Recovery Code (Save Safely!)'}
              </p>
              <p className="mt-1 font-mono text-lg font-extrabold tracking-widest text-[#111111]">
                {signupRecoveryCode}
              </p>
              <p className="mt-1 text-[11px] text-[#404040]">
                {isId
                  ? 'Gunakan kode ini jika suatu saat lupa PIN agar data lokal kamu tetap aman.'
                  : 'Use this code if you ever forget your PIN so your local data stays safe.'}
              </p>
            </div>
          )}

          <div className="mt-4 flex items-start gap-3 rounded-2xl bg-[#FEF9C3] p-4 text-left">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-[#111111]" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold text-[#111111]">
                {isId ? 'Siap hubungkan keluarga?' : t.allSetTipTitle}
              </p>
              <p className="mt-0.5 text-xs text-[#404040]">
                {isId
                  ? 'Buka menu Keluarga untuk buat grup baru atau masukkan kode undangan 24 jam dari pasangan/orang tua.'
                  : t.allSetTipSub}
              </p>
            </div>
          </div>

          <div className="mt-auto pt-8">
            <button
              type="button"
              onClick={finishAllSet}
              className="min-h-13 w-full rounded-full bg-[#111111] text-base font-semibold text-white hover:bg-[#222222]"
            >
              {t.goToHome}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
