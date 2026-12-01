import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Delete,
  Eye,
  EyeOff,
  Info,
  Lock,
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
  onResetCredentials,
  onRecordPinFailure,
  onResetPinFailures,
}: OnboardingFlowProps) {
  const t = useT(language);
  const isId = language === 'id';

  const initialUsername =
    existingUser?.username && existingUser.username !== 'guest' ? existingUser.username : '';
  const initialFullName =
    existingUser?.username && existingUser.username !== 'guest' ? existingUser.fullName : '';

  const [step, setStep] = useState<Step>(loadOnboardingStep);
  const [fullName, setFullName] = useState(initialFullName);
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Login state
  const [loginUsername, setLoginUsername] = useState(initialUsername);
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginWithPin, setLoginWithPin] = useState(false);

  const [agreed, setAgreed] = useState(true);
  const [pin, setPin] = useState('');
  const [signupRecoveryCode, setSignupRecoveryCode] = useState('');
  const [loginPin, setLoginPin] = useState('');
  const [now, setNow] = useState(Date.now());
  const [error, setError] = useState('');
  const [recoverUsername, setRecoverUsername] = useState(initialUsername);
  const [recoverPassword, setRecoverPassword] = useState('');
  const [recoverPin, setRecoverPin] = useState('');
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

  const handleSignupNext = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!fullName.trim()) {
      setError(t.errNameRequired);
      return;
    }
    const cleanUser = username.trim();
    if (cleanUser.length < 3 || /\s/.test(cleanUser)) {
      setError(t.errUsernameInvalid);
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
    setPin('');
    setStep('pin');
  };

  const handlePasswordLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanUser = loginUsername.trim();
    if (cleanUser.length < 3 || /\s/.test(cleanUser)) {
      setError(t.errUsernameInvalid);
      return;
    }
    if (loginPassword.length < 6) {
      setError(t.errPasswordShort);
      return;
    }

    if (
      existingUser?.username &&
      existingUser?.password &&
      (cleanUser.toLowerCase() !== existingUser.username.toLowerCase() ||
        loginPassword !== existingUser.password)
    ) {
      setError(t.errLoginFailed);
      return;
    }

    clearSavedStep();
    onComplete({
      username: existingUser?.username || cleanUser,
      password: existingUser?.password || loginPassword,
      fullName: existingUser?.fullName || cleanUser,
      biometricsEnabled: false,
      notificationsEnabled: true,
    });
  };

  const handlePinDigit = (digit: string, isLogin = false) => {
    setError('');
    if (isLogin) {
      if (isPinLockedOut || loginPin.length >= 6) return;
      const next = loginPin + digit;
      setLoginPin(next);
      if (next.length === 6) {
        const matched = security.pinHash
          ? verifyPinHash(next, security.pinHash)
          : false;
        if (matched) {
          onResetPinFailures();
          const fallbackUser = existingUser?.username || 'asepjoko123';
          clearSavedStep();
          onComplete({
            username: fallbackUser,
            password: existingUser?.password,
            fullName: existingUser?.fullName || fallbackUser,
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

  const handleRecoverSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanUser = recoverUsername.trim();
    if (
      existingUser?.username &&
      cleanUser.toLowerCase() !== existingUser.username.toLowerCase()
    ) {
      setError(
        isId
          ? 'Username tidak cocok dengan akun yang tersimpan di perangkat ini.'
          : 'Username does not match the account on this device.'
      );
      return;
    }
    if (recoverPassword.length < 6) {
      setError(t.errPasswordShort);
      return;
    }
    if (!/^\d{6}$/.test(recoverPin)) {
      setError(t.errPin6Digits);
      return;
    }
    if (checkWeakPin(recoverPin).weak) {
      setError(isId ? 'PIN terlalu mudah ditebak' : 'PIN is too easy to guess');
      return;
    }
    onResetCredentials(recoverPassword, recoverPin);
    setLoginPassword('');
    setLoginPin('');
    setRecoverNotice(
      isId
        ? 'Password & PIN baru berhasil disimpan. Silakan masuk kembali.'
        : 'New password & PIN saved. You can log in now.'
    );
    setStep('login');
  };

  const finishAllSet = () => {
    const cleanUser = username.trim() || 'asepjoko123';
    clearSavedStep();
    onComplete(
      {
        username: cleanUser,
        password: password || undefined,
        fullName: fullName.trim() || cleanUser,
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
            <TallyoLogo className="h-12 w-12" variant="glass" />
            <h1 className="mt-5 text-[28px] font-bold leading-tight">
              {t.welcomeHeroTitle}
            </h1>
            <p className="mt-2.5 text-sm text-white/80">
              {t.welcomeHeroSub}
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
              {t.createAccount}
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
              {t.guestMode}
            </button>
          </div>
        </div>
      )}

      {/* STEP 3A: CREATE ACCOUNT (USERNAME + PASSWORD + CONFIRM PASSWORD) */}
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

          <h1 className="mt-4 text-[26px] font-bold text-[#111111]">{t.createAccount}</h1>
          <p className="mt-1 text-sm text-[#666666]">{t.createAccountSub}</p>

          <div className="mt-6 space-y-4">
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
              className="min-h-13 w-full rounded-full bg-[#111111] text-base font-semibold text-white hover:bg-[#222222]"
            >
              {t.continueBtn}
            </button>
          </div>
        </form>
      )}

      {/* STEP 3B: LOG IN (USERNAME + PASSWORD OR QUICK PIN) */}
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
              <p className="mt-1 text-sm text-[#666666]">{t.logInSub}</p>

              <div className="mt-6 space-y-4">
                <div>
                  <label htmlFor="login-username" className="mb-1.5 block text-xs font-semibold text-[#404040]">
                    {t.username}
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    placeholder={t.usernamePlaceholder}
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
                  className="min-h-13 w-full rounded-full bg-[#111111] text-base font-semibold text-white hover:bg-[#222222]"
                >
                  {t.logIn}
                </button>
                <div className="flex items-center justify-between gap-2">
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
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setRecoverNotice('');
                      setRecoverUsername(existingUser?.username || loginUsername);
                      setRecoverPassword('');
                      setRecoverPin('');
                      setStep('recover');
                    }}
                    className="min-h-10 flex-1 text-xs font-semibold text-[#666666] underline underline-offset-4 hover:text-[#111111]"
                  >
                    {isId ? 'Lupa Password / PIN?' : 'Forgot Password / PIN?'}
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

                {/* PIN dots (6 boxes) */}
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
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setRecoverUsername(existingUser?.username || loginUsername);
                      setRecoverPassword('');
                      setRecoverPin('');
                      setStep('recover');
                    }}
                    className="flex h-14 items-center justify-center rounded-2xl text-xs font-semibold text-[#111111]"
                  >
                    {isId ? 'Lupa PIN?' : 'Forgot PIN?'}
                  </button>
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

      {/* STEP 3C: FORGOT PASSWORD / PIN RECOVERY */}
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

          <h1 className="mt-4 text-[26px] font-bold text-[#111111]">
            {isId ? 'Reset Password & PIN' : 'Reset Password & PIN'}
          </h1>
          <p className="mt-1 text-sm text-[#666666]">
            {isId
              ? 'Verifikasi username akunmu lalu buat password dan PIN 6 digit baru.'
              : 'Verify your username and set a new password and 6-digit PIN.'}
          </p>

          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="recover-username" className="mb-1.5 block text-xs font-semibold text-[#404040]">
                {t.username}
              </label>
              <input
                id="recover-username"
                type="text"
                required
                value={recoverUsername}
                onChange={(e) => setRecoverUsername(e.target.value)}
                placeholder={t.usernamePlaceholder}
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111] focus-visible:bg-white"
              />
            </div>

            <div>
              <label htmlFor="recover-password" className="mb-1.5 block text-xs font-semibold text-[#404040]">
                {isId ? 'Password baru (min. 6 karakter)' : 'New password (min. 6 chars)'}
              </label>
              <input
                id="recover-password"
                type="password"
                required
                value={recoverPassword}
                onChange={(e) => setRecoverPassword(e.target.value)}
                placeholder={t.passwordPlaceholder}
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111] focus-visible:bg-white"
              />
            </div>

            <div>
              <label htmlFor="recover-pin" className="mb-1.5 block text-xs font-semibold text-[#404040]">
                {t.newPinLabel}
              </label>
              <input
                id="recover-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                required
                value={recoverPin}
                onChange={(e) => setRecoverPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="6 digit PIN"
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
              className="min-h-13 w-full rounded-full bg-[#111111] text-base font-semibold text-white hover:bg-[#222222]"
            >
              {isId ? 'Simpan Password & PIN Baru' : 'Save New Password & PIN'}
            </button>
          </div>
        </form>
      )}

      {/* STEP 4: CREATE 6-DIGIT PIN */}
      {step === 'pin' && (
        <div className="flex flex-1 flex-col pt-2">
          <button
            type="button"
            onClick={() => setStep('signup')}
            aria-label={t.backAria}
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="mt-4 text-center">
            <h1 className="text-2xl font-bold text-[#111111]">{t.createPinTitle}</h1>
            <p className="mt-1 text-sm text-[#666666]">{t.createPinSub}</p>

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

          <div className="mt-auto grid grid-cols-3 gap-3 pt-8">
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
              <span className="font-semibold text-[#111111]">
                {fullName.trim() || 'Asep Joko'}
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[#666666]">{t.username}</span>
              <span className="font-semibold text-[#111111]">
                @{username.trim() || 'asepjoko123'}
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[#666666]">{t.security}</span>
              <span className="font-semibold text-[#111111]">✓ PIN</span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[#666666]">{t.notifications}</span>
              <span className="font-semibold text-[#111111]">✓ {t.notifOn}</span>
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
                {t.allSetTipTitle}
              </p>
              <p className="mt-0.5 text-xs text-[#404040]">
                {t.allSetTipSub}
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
