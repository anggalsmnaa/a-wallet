import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Delete,
  Eye,
  EyeOff,
  Fingerprint,
  Info,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { AppLanguage, PentyUser } from '../types/penty';
import { LANGUAGE_OPTIONS, useT } from '../i18n/translations';
import { TallyoLogo } from './TallyoLogo';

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

  const initialUsername =
    existingUser?.username && existingUser.username !== 'guest' ? existingUser.username : '';
  const initialFullName =
    existingUser?.username && existingUser.username !== 'guest' ? existingUser.fullName : '';

  const [step, setStep] = useState<Step>('language');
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
  const [loginPin, setLoginPin] = useState('');
  const [attempts, setAttempts] = useState(0);
  const [biometricsEnabled, setBiometricsEnabled] = useState(false);
  const [error, setError] = useState('');

  const expectedLoginPin = existingUser?.pin || '123456';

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

    onComplete({
      username: existingUser?.username || cleanUser,
      password: existingUser?.password || loginPassword,
      fullName: existingUser?.fullName || cleanUser,
      pin: existingUser?.pin || '1234',
      biometricsEnabled: existingUser?.biometricsEnabled ?? true,
      notificationsEnabled: true,
    });
  };

  const handlePinDigit = (digit: string, isLogin = false) => {
    setError('');
    if (isLogin) {
      if (loginPin.length >= expectedLoginPin.length) return;
      const next = loginPin + digit;
      setLoginPin(next);
      if (next.length === expectedLoginPin.length) {
        if (next === expectedLoginPin) {
          const fallbackUser = existingUser?.username || 'asepjoko123';
          onComplete({
            username: fallbackUser,
            password: existingUser?.password,
            fullName: existingUser?.fullName || fallbackUser,
            pin: expectedLoginPin,
            biometricsEnabled: existingUser?.biometricsEnabled ?? true,
            notificationsEnabled: true,
          });
        } else {
          const nextAttempts = attempts + 1;
          setAttempts(nextAttempts);
          setLoginPin('');
          setError(
            nextAttempts >= 3
              ? t.errPinTooMany
              : `${t.errPinWrong} ${nextAttempts}/3.`
          );
        }
      }
      return;
    }

    if (pin.length >= 6) return;
    const next = pin + digit;
    setPin(next);
    if (next.length === 6) {
      setTimeout(() => setStep('biometrics'), 180);
    }
  };

  const handleBackspace = (isLogin = false) => {
    if (isLogin) setLoginPin((p) => p.slice(0, -1));
    else setPin((p) => p.slice(0, -1));
  };

  const finishAllSet = () => {
    const cleanUser = username.trim() || 'asepjoko123';
    onComplete({
      username: cleanUser,
      password: password || undefined,
      fullName: fullName.trim() || cleanUser,
      pin: pin || '123456',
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
            <TallyoLogo className="h-10 w-10 shrink-0" variant="emerald" />
            <span className="font-display text-xl font-extrabold text-[#1C1B1B]">Tallyo</span>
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
                          {t.defaultBadge}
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
            aria-label={t.backAria}
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F5F7F6]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="mt-8 rounded-3xl bg-[#047857] p-6 text-white">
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
              className="min-h-13 w-full rounded-full bg-[#047857] text-base font-semibold text-white hover:bg-[#065F46]"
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
              className="min-h-13 w-full rounded-full border border-[#047857] bg-white text-base font-semibold text-[#047857] hover:bg-[#E8F5EF]"
            >
              {t.logIn}
            </button>
            <button
              type="button"
              onClick={() => {
                onComplete({
                  username: 'guest',
                  fullName: t.guestName,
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

      {/* STEP 3A: CREATE ACCOUNT (USERNAME + PASSWORD + CONFIRM PASSWORD) */}
      {step === 'signup' && (
        <form onSubmit={handleSignupNext} className="flex flex-1 flex-col pt-2" noValidate>
          <button
            type="button"
            onClick={() => setStep('welcome')}
            aria-label={t.backAria}
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F5F7F6]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <h1 className="mt-4 text-[26px] font-bold text-[#1C1B1B]">{t.createAccount}</h1>
          <p className="mt-1 text-sm text-[#5A665F]">{t.createAccountSub}</p>

          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="ob-fullname" className="mb-1.5 block text-xs font-semibold text-[#3E4943]">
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
                className="min-h-12 w-full rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] px-3.5 outline-none focus-visible:border-[#047857] focus-visible:bg-white"
              />
            </div>

            <div>
              <label htmlFor="ob-username" className="mb-1.5 block text-xs font-semibold text-[#3E4943]">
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
                className="min-h-12 w-full rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] px-3.5 outline-none focus-visible:border-[#047857] focus-visible:bg-white"
              />
            </div>

            <div>
              <label htmlFor="ob-password" className="mb-1.5 block text-xs font-semibold text-[#3E4943]">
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
                  className="min-h-12 w-full rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] pl-3.5 pr-12 outline-none focus-visible:border-[#047857] focus-visible:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? t.hidePasswordAria : t.showPasswordAria}
                  className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#5A665F] hover:text-[#1C1B1B]"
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
              <label htmlFor="ob-confirm-password" className="mb-1.5 block text-xs font-semibold text-[#3E4943]">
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
                  className="min-h-12 w-full rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] pl-3.5 pr-12 outline-none focus-visible:border-[#047857] focus-visible:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((s) => !s)}
                  aria-label={showConfirmPassword ? t.hidePasswordAria : t.showPasswordAria}
                  className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#5A665F] hover:text-[#1C1B1B]"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4.5 w-4.5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4.5 w-4.5" aria-hidden="true" />
                  )}
                </button>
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

      {/* STEP 3B: LOG IN (USERNAME + PASSWORD OR QUICK PIN) */}
      {step === 'login' && (
        <div className="flex flex-1 flex-col pt-2">
          <button
            type="button"
            onClick={() => setStep('welcome')}
            aria-label={t.backAria}
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F5F7F6]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          {!loginWithPin ? (
            <form onSubmit={handlePasswordLogin} className="flex flex-1 flex-col" noValidate>
              <h1 className="mt-4 text-[26px] font-bold text-[#1C1B1B]">{t.logIn}</h1>
              <p className="mt-1 text-sm text-[#5A665F]">{t.logInSub}</p>

              <div className="mt-6 space-y-4">
                <div>
                  <label htmlFor="login-username" className="mb-1.5 block text-xs font-semibold text-[#3E4943]">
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
                    className="min-h-12 w-full rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] px-3.5 outline-none focus-visible:border-[#047857] focus-visible:bg-white"
                  />
                </div>

                <div>
                  <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold text-[#3E4943]">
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
                      className="min-h-12 w-full rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] pl-3.5 pr-12 outline-none focus-visible:border-[#047857] focus-visible:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((s) => !s)}
                      aria-label={showLoginPassword ? t.hidePasswordAria : t.showPasswordAria}
                      className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#5A665F] hover:text-[#1C1B1B]"
                    >
                      {showLoginPassword ? (
                        <EyeOff className="h-4.5 w-4.5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4.5 w-4.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {error && (
                  <p role="alert" className="rounded-xl bg-[#FEF3F2] px-3.5 py-2.5 text-xs font-semibold text-[#C4271B]">
                    {error}
                  </p>
                )}
              </div>

              <div className="mt-auto space-y-3 pt-6">
                <button
                  type="submit"
                  className="min-h-13 w-full rounded-full bg-[#047857] text-base font-semibold text-white hover:bg-[#065F46]"
                >
                  {t.logIn}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setLoginPin('');
                    setLoginWithPin(true);
                  }}
                  className="min-h-10 w-full text-xs font-semibold text-[#047857]"
                >
                  {t.orLoginWithPin}
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-1 flex-col">
              <div className="mt-4 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#E8F5EF] text-[#047857]">
                  <Lock className="h-6 w-6" aria-hidden="true" />
                </div>
                <h1 className="mt-3 text-2xl font-bold text-[#1C1B1B]">{t.logIn}</h1>
                <p className="mt-1 text-sm text-[#5A665F]">
                  {existingUser?.username ? `@${existingUser.username}` : `PIN ${expectedLoginPin.length} digit`}
                </p>

                {/* PIN dots */}
                <div className="mt-6 flex justify-center gap-3.5">
                  {Array.from({ length: expectedLoginPin.length }, (_, i) => (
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

              <div className="mt-auto space-y-4 pt-6">
                <div className="grid grid-cols-3 gap-3">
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
                    {t.resetBtn}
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
                    aria-label={t.deleteAria}
                    className="flex h-14 items-center justify-center rounded-2xl bg-[#F5F7F6] text-[#1C1B1B] hover:bg-[#FEF3F2]"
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
                  className="min-h-10 w-full text-xs font-semibold text-[#047857]"
                >
                  {t.orLoginWithPassword}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* STEP 4: CREATE 6-DIGIT PIN */}
      {step === 'pin' && (
        <div className="flex flex-1 flex-col pt-2">
          <button
            type="button"
            onClick={() => setStep('signup')}
            aria-label={t.backAria}
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F5F7F6]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="mt-4 text-center">
            <h1 className="text-2xl font-bold text-[#1C1B1B]">{t.createPinTitle}</h1>
            <p className="mt-1 text-sm text-[#5A665F]">{t.createPinSub}</p>

            <div className="mt-8 flex justify-center gap-3.5">
              {[0, 1, 2, 3, 4, 5].map((i) => (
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
              aria-label={t.deleteAria}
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
            {t.biometricsTitle}
          </h1>
          <p className="mt-2 text-sm text-[#5A665F]">
            {t.biometricsSub}
          </p>

          <div className="mt-6 space-y-2.5 text-left">
            <div className="flex items-center gap-3 rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-4">
              <ShieldCheck className="h-5 w-5 text-[#047857]" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-[#1C1B1B]">
                  {t.biometricsFastTitle}
                </p>
                <p className="text-xs text-[#5A665F]">
                  {t.biometricsFastSub}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-4">
              <Lock className="h-5 w-5 text-[#047857]" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-[#1C1B1B]">
                  {t.biometricsPrivateTitle}
                </p>
                <p className="text-xs text-[#5A665F]">
                  {t.biometricsPrivateSub}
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
              {t.enableBiometricsBtn}
            </button>
            <button
              type="button"
              onClick={() => {
                setBiometricsEnabled(false);
                setStep('allset');
              }}
              className="min-h-11 w-full text-sm font-semibold text-[#5A665F]"
            >
              {t.maybeLaterBtn}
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
              <span className="text-[#5A665F]">{t.fullName}</span>
              <span className="font-semibold text-[#1C1B1B]">
                {fullName.trim() || 'Asep Joko'}
              </span>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <span className="text-[#5A665F]">{t.username}</span>
              <span className="font-semibold text-[#1C1B1B]">
                @{username.trim() || 'asepjoko123'}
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
              <span className="font-semibold text-[#047857]">✓ {t.notifOn}</span>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-3 rounded-2xl bg-[#E8F5EF] p-4 text-left">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-[#047857]" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold text-[#047857]">
                {t.allSetTipTitle}
              </p>
              <p className="mt-0.5 text-xs text-[#3E4943]">
                {t.allSetTipSub}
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
