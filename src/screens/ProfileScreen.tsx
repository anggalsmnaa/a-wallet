import { useState } from 'react';
import {
  Bell,
  Check,
  ChevronRight,
  Copy,
  Globe,
  LogOut,
  Shield,
  SlidersHorizontal,
  Trash2,
  User as UserIcon,
  Users,
  Wallet,
} from 'lucide-react';
import type { AppCurrency, AppLanguage, PentyUser } from '../types/penty';
import {
  formatMoney,
  getNumberLocale,
  LANGUAGE_OPTIONS,
  useT,
} from '../i18n/translations';

interface ProfileScreenProps {
  language: AppLanguage;
  currency: AppCurrency;
  user: PentyUser | null;
  monthlyBudget: number;
  transactionCount: number;
  goalCount: number;
  hasDemoData: boolean;
  onUpdateUser: (patch: Partial<PentyUser>) => void;
  onChangeLanguage: (lang: AppLanguage) => void;
  onChangeCurrency: (curr: AppCurrency) => void;
  onSetBudget: (amount: number) => void;
  onClearDemo: () => void;
  onLogout: () => void;
}

const CURRENCIES: AppCurrency[] = ['IDR', 'USD', 'EUR', 'SGD', 'JPY', 'GBP', 'AMD'];

export function ProfileScreen({
  language,
  currency,
  user,
  monthlyBudget,
  transactionCount,
  goalCount,
  hasDemoData,
  onUpdateUser,
  onChangeLanguage,
  onChangeCurrency,
  onSetBudget,
  onClearDemo,
  onLogout,
}: ProfileScreenProps) {
  const t = useT(language);
  const numLocale = getNumberLocale(currency, language);

  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState(user?.fullName ?? '');
  const [usernameDraft, setUsernameDraft] = useState(user?.username ?? '');

  // Change 6-digit PIN state
  const [pinEditorOpen, setPinEditorOpen] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinSavedMsg, setPinSavedMsg] = useState(false);

  // Monthly budget editor state
  const [budgetEditorOpen, setBudgetEditorOpen] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudget));

  const [langPickerOpen, setLangPickerOpen] = useState(false);
  const [currPickerOpen, setCurrPickerOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    if (!/^\d{6}$/.test(newPin)) {
      setPinError(t.errPin6Digits);
      return;
    }
    if (newPin !== confirmNewPin) {
      setPinError(t.errPinMismatch);
      return;
    }
    onUpdateUser({ pin: newPin });
    setNewPin('');
    setConfirmNewPin('');
    setPinEditorOpen(false);
    setPinSavedMsg(true);
    setTimeout(() => setPinSavedMsg(false), 3000);
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(budgetDraft.replace(/\D/g, ''));
    if (val > 0) {
      onSetBudget(val);
    }
    setBudgetEditorOpen(false);
  };

  const initials = (user?.fullName || user?.username || 'TY')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const currentLangLabel =
    LANGUAGE_OPTIONS.find((l) => l.code === language)?.nativeName ?? 'Bahasa Indonesia';

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = usernameDraft.trim().replace(/\s+/g, '');
    onUpdateUser({
      fullName: nameDraft.trim() || cleanUser || user?.fullName,
      username: cleanUser || user?.username,
    });
    setEditing(false);
  };

  const handleCopyFamily = async () => {
    if (!user?.familyCode) return;
    await navigator.clipboard.writeText(user.familyCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-6">
      <header className="pt-2">
        <h1 className="text-2xl font-bold text-[#111111]">{t.profileTitle}</h1>
      </header>

      {/* User Card */}
      <section className="rounded-2xl border border-[#E5E5E0] bg-white p-4">
        {editing ? (
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <input
              type="text"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder={t.fullName}
              className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 outline-none focus-visible:border-[#111111]"
            />
            <input
              type="text"
              value={usernameDraft}
              onChange={(e) => setUsernameDraft(e.target.value)}
              placeholder={t.username}
              className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 outline-none focus-visible:border-[#111111]"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="min-h-10 flex-1 rounded-full bg-[#111111] text-xs font-semibold text-white"
              >
                {t.saveBtn}
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="min-h-10 flex-1 rounded-full border border-[#E5E5E0] text-xs font-semibold text-[#666666]"
              >
                {t.cancelBtn}
              </button>
            </div>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FEF9C3] text-base font-bold text-[#111111]">
                {initials}
              </div>
              <div>
                <p className="font-bold text-[#111111]">{user?.fullName || user?.username || t.guestName}</p>
                <p className="text-xs text-[#666666]">
                  {user?.username ? `@${user.username}` : user?.phone || '@tallyo'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setNameDraft(user?.fullName ?? '');
                setUsernameDraft(user?.username ?? '');
                setEditing(true);
              }}
              className="rounded-full bg-[#FEF9C3] px-3.5 py-1.5 text-xs font-semibold text-[#111111]"
            >
              {t.editBtn}
            </button>
          </div>
        )}
      </section>

      {/* 3 Stats Row (Penty) */}
      <section className="grid grid-cols-3 gap-2.5 text-center">
        <div className="rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-3">
          <p className="text-[11px] text-[#666666]">{t.memberSinceLabel}</p>
          <p className="mt-1 text-xs font-bold text-[#111111]">{user?.memberSince || 'Nov 2026'}</p>
        </div>
        <div className="rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-3">
          <p className="text-[11px] text-[#666666]">{t.transactionsLabel}</p>
          <p className="mt-1 text-xs font-bold tabular-nums text-[#111111]">{transactionCount}</p>
        </div>
        <div className="rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-3">
          <p className="text-[11px] text-[#666666]">{t.tabGoals}</p>
          <p className="mt-1 text-xs font-bold tabular-nums text-[#111111]">
            {goalCount} {t.activeWord}
          </p>
        </div>
      </section>

      {/* ACCOUNT Section */}
      <section className="space-y-2">
        <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-[#666666]">
          {t.account}
        </h2>
        <div className="divide-y divide-[#E5E5E0] rounded-2xl border border-[#E5E5E0] bg-white">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="flex min-h-13 w-full items-center justify-between px-4 text-left"
          >
            <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
              <UserIcon className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              {t.personalInfo}
            </span>
            <ChevronRight className="h-4 w-4 text-[#666666]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              setPinError('');
              setNewPin('');
              setConfirmNewPin('');
              setPinEditorOpen((o) => !o);
            }}
            className="flex min-h-13 w-full items-center justify-between px-4 text-left"
          >
            <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
              <Shield className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              {t.security}
            </span>
            <span className="flex items-center gap-1 text-xs font-medium text-[#666666]">
              {pinSavedMsg ? t.pinUpdatedToast : `PIN (${user?.pin?.length || 6})`}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </button>

          {pinEditorOpen && (
            <form onSubmit={handleSavePin} className="space-y-3 bg-[#F7F7F5] px-4 py-3.5">
              <p className="text-xs font-bold text-[#111111]">{t.changePinTitle}</p>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                required
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder={t.newPinLabel}
                className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-white px-3 text-sm outline-none focus-visible:border-[#111111]"
              />
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                required
                value={confirmNewPin}
                onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder={t.confirmNewPinLabel}
                className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-white px-3 text-sm outline-none focus-visible:border-[#111111]"
              />
              {pinError && (
                <p role="alert" className="text-xs font-semibold text-[#C4271B]">
                  {pinError}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPinEditorOpen(false)}
                  className="min-h-10 flex-1 rounded-full border border-[#E5E5E0] bg-white text-xs font-semibold text-[#666666]"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="submit"
                  className="min-h-10 flex-1 rounded-full bg-[#111111] text-xs font-semibold text-white"
                >
                  {t.saveBtn}
                </button>
              </div>
            </form>
          )}

          {user?.familyCode && (
            <button
              type="button"
              onClick={handleCopyFamily}
              className="flex min-h-13 w-full items-center justify-between px-4 text-left"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
                <Users className="h-4 w-4 text-[#111111]" aria-hidden="true" />
                Family ID
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#111111]">
                {user.familyCode}
                {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* PREFERENCES Section */}
      <section className="space-y-2">
        <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-[#666666]">
          {t.preferences}
        </h2>
        <div className="divide-y divide-[#E5E5E0] rounded-2xl border border-[#E5E5E0] bg-white">
          <label className="flex min-h-13 items-center justify-between px-4">
            <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
              <Bell className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              {t.notifications}
            </span>
            <input
              type="checkbox"
              checked={user?.notificationsEnabled ?? true}
              onChange={(e) => onUpdateUser({ notificationsEnabled: e.target.checked })}
              className="h-5 w-5 accent-[#111111]"
            />
          </label>

          <button
            type="button"
            onClick={() => {
              setBudgetDraft(String(monthlyBudget));
              setBudgetEditorOpen((o) => !o);
            }}
            className="flex min-h-13 w-full items-center justify-between px-4 text-left"
          >
            <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
              <SlidersHorizontal className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              {t.monthlyBudgetPref}
            </span>
            <span className="flex items-center gap-1 text-xs font-medium text-[#666666]">
              {formatMoney(monthlyBudget, currency, false, language)}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </button>

          {budgetEditorOpen && (
            <form onSubmit={handleSaveBudget} className="space-y-3 bg-[#F7F7F5] px-4 py-3.5">
              <input
                type="text"
                inputMode="numeric"
                required
                value={budgetDraft ? new Intl.NumberFormat(numLocale).format(Number(budgetDraft)) : ''}
                onChange={(e) => setBudgetDraft(e.target.value.replace(/\D/g, ''))}
                placeholder={t.monthlyBudgetLabel}
                className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-white px-3 font-bold outline-none focus-visible:border-[#111111]"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setBudgetEditorOpen(false)}
                  className="min-h-10 flex-1 rounded-full border border-[#E5E5E0] bg-white text-xs font-semibold text-[#666666]"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="submit"
                  className="min-h-10 flex-1 rounded-full bg-[#111111] text-xs font-semibold text-white"
                >
                  {t.saveBudgetBtn}
                </button>
              </div>
            </form>
          )}

          <button
            type="button"
            onClick={() => setLangPickerOpen((o) => !o)}
            className="flex min-h-13 w-full items-center justify-between px-4 text-left"
          >
            <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
              <Globe className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              {t.language}
            </span>
            <span className="flex items-center gap-1 text-xs font-medium text-[#666666]">
              {currentLangLabel}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </button>

          {langPickerOpen && (
            <div className="flex flex-wrap gap-2 bg-[#F7F7F5] px-4 py-3">
              {LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => {
                    onChangeLanguage(opt.code);
                    setLangPickerOpen(false);
                  }}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                    language === opt.code
                      ? 'bg-[#111111] text-white'
                      : 'border border-[#E5E5E0] bg-white text-[#404040]'
                  }`}
                >
                  {opt.nativeName}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setCurrPickerOpen((o) => !o)}
            className="flex min-h-13 w-full items-center justify-between px-4 text-left"
          >
            <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
              <Wallet className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              {t.currency}
            </span>
            <span className="flex items-center gap-1 text-xs font-medium text-[#666666]">
              {currency}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </button>

          {currPickerOpen && (
            <div className="flex flex-wrap gap-2 bg-[#F7F7F5] px-4 py-3">
              {CURRENCIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    onChangeCurrency(c);
                    setCurrPickerOpen(false);
                  }}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                    currency === c
                      ? 'bg-[#111111] text-white'
                      : 'border border-[#E5E5E0] bg-white text-[#404040]'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {hasDemoData && (
        confirmClearDemo ? (
          <div className="space-y-2.5 rounded-2xl border border-[#C4271B]/25 bg-[#FEF3F2] p-4">
            <p className="text-sm font-bold text-[#C4271B]">{t.clearDemoConfirmTitle}</p>
            <p className="text-xs text-[#404040]">{t.clearDemoConfirmSub}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearDemo(false)}
                className="min-h-10 flex-1 rounded-full border border-[#E5E5E0] bg-white text-xs font-semibold text-[#666666]"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearDemo();
                  setConfirmClearDemo(false);
                }}
                className="min-h-10 flex-1 rounded-full bg-[#C4271B] text-xs font-semibold text-white"
              >
                {t.confirmDeleteBtn}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmClearDemo(true)}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-[#E5E5E0] bg-white text-sm font-semibold text-[#C4271B]"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {t.clearDemoTitle}
          </button>
        )
      )}

      {confirmLogout ? (
        <div className="space-y-2.5 rounded-2xl border border-[#C4271B]/25 bg-[#FEF3F2] p-4">
          <p className="text-sm font-bold text-[#C4271B]">{t.confirmLogoutTitle}</p>
          <p className="text-xs text-[#404040]">{t.confirmLogoutSub}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmLogout(false)}
              className="min-h-10 flex-1 rounded-full border border-[#E5E5E0] bg-white text-xs font-semibold text-[#666666]"
            >
              {t.cancelBtn}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmLogout(false);
                onLogout();
              }}
              className="min-h-10 flex-1 rounded-full bg-[#C4271B] text-xs font-semibold text-white"
            >
              {t.confirmLogoutBtn}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirmLogout(true)}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FEF3F2] text-sm font-semibold text-[#C4271B]"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          {t.logOut}
        </button>
      )}
    </div>
  );
}
