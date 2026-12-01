import { useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Camera,
  Check,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Globe,
  Lock,
  LogOut,
  Shield,
  SlidersHorizontal,
  Trash2,
  Upload,
  User as UserIcon,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { AppCurrency, AppLanguage, PentyUser } from '../types/penty';
import {
  formatMoney,
  getNumberLocale,
  LANGUAGE_OPTIONS,
  useT,
} from '../i18n/translations';
import { compressAvatarImage } from '../utils/exportData';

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
  onJoinFamily: (code: string) => void;
  onLeaveFamily: () => void;
  onExportCSV: () => void;
  onExportPDF: () => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => { ok: boolean; error?: string };
  onClearDemo: () => void;
  onLogout: () => void;
  onDeleteAccount: () => void;
}

const CURRENCIES: AppCurrency[] = ['IDR', 'USD', 'EUR', 'SGD', 'JPY', 'GBP', 'AMD'];

function splitName(user: PentyUser | null): { first: string; last: string } {
  if (user?.firstName !== undefined || user?.lastName !== undefined) {
    return { first: user.firstName ?? '', last: user.lastName ?? '' };
  }
  const parts = (user?.fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { first: '', last: '' };
  return { first: parts[0], last: parts.slice(1).join(' ') };
}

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
  onJoinFamily,
  onLeaveFamily,
  onExportCSV,
  onExportPDF,
  onExportBackup,
  onImportBackup,
  onClearDemo,
  onLogout,
  onDeleteAccount,
}: ProfileScreenProps) {
  const t = useT(language);
  const isId = language === 'id';
  const numLocale = getNumberLocale(currency, language);

  // Personal info modal state (first name, last name, avatar, locked username + change username flow)
  const [personalInfoOpen, setPersonalInfoOpen] = useState(false);
  const [firstNameDraft, setFirstNameDraft] = useState('');
  const [lastNameDraft, setLastNameDraft] = useState('');
  const [changeUsernameOpen, setChangeUsernameOpen] = useState(false);
  const [prevUsernameInput, setPrevUsernameInput] = useState('');
  const [verifyPasswordInput, setVerifyPasswordInput] = useState('');
  const [newUsernameInput, setNewUsernameInput] = useState('');
  const [usernameError, setUsernameError] = useState('');
  const [usernameSavedMsg, setUsernameSavedMsg] = useState(false);

  // Change 6-digit PIN state
  const [pinEditorOpen, setPinEditorOpen] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [pinSavedMsg, setPinSavedMsg] = useState(false);

  // Family connection via username state
  const [familyOpen, setFamilyOpen] = useState(false);
  const [familyUsernameDraft, setFamilyUsernameDraft] = useState('');
  const [familyError, setFamilyError] = useState('');

  // Monthly budget editor state
  const [budgetEditorOpen, setBudgetEditorOpen] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudget));

  // Backup / Restore feedback
  const [backupFeedback, setBackupFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const [langPickerOpen, setLangPickerOpen] = useState(false);
  const [currPickerOpen, setCurrPickerOpen] = useState(false);
  const [copiedUsername, setCopiedUsername] = useState(false);
  const [confirmClearDemo, setConfirmClearDemo] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [confirmDeleteAcc, setConfirmDeleteAcc] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const openPersonalInfo = () => {
    const { first, last } = splitName(user);
    setFirstNameDraft(first);
    setLastNameDraft(last);
    setChangeUsernameOpen(false);
    setPrevUsernameInput('');
    setVerifyPasswordInput('');
    setNewUsernameInput('');
    setUsernameError('');
    setUsernameSavedMsg(false);
    setPersonalInfoOpen(true);
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressAvatarImage(file);
      onUpdateUser({ avatarUrl: dataUrl });
    } catch {
      // Ignore invalid image
    }
    e.target.value = '';
  };

  const handleSavePersonalName = (e: React.FormEvent) => {
    e.preventDefault();
    const first = firstNameDraft.trim();
    const last = lastNameDraft.trim();
    const combined = [first, last].filter(Boolean).join(' ');
    onUpdateUser({
      firstName: first,
      lastName: last,
      fullName: combined || user?.username || user?.fullName || t.guestName,
    });
    setPersonalInfoOpen(false);
  };

  const handleChangeUsernameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUsernameError('');
    const currentUsername = (user?.username || '').trim().toLowerCase();
    const prevInput = prevUsernameInput.trim().replace(/^@+/, '').toLowerCase();
    const nextInput = newUsernameInput.trim().replace(/^@+/, '');

    if (!prevInput || prevInput !== currentUsername) {
      setUsernameError(
        isId ? 'Username sebelumnya tidak cocok.' : 'Previous username does not match.'
      );
      return;
    }
    if (user?.password) {
      if (verifyPasswordInput !== user.password) {
        setUsernameError(isId ? 'Password tidak cocok.' : 'Incorrect password.');
        return;
      }
    } else if (verifyPasswordInput.length < 6) {
      setUsernameError(t.errPasswordShort);
      return;
    }
    if (nextInput.length < 3 || /\s/.test(nextInput)) {
      setUsernameError(t.errUsernameInvalid);
      return;
    }
    if (nextInput.toLowerCase() === currentUsername) {
      setUsernameError(
        isId ? 'Username baru harus berbeda dari sebelumnya.' : 'New username must be different.'
      );
      return;
    }

    onUpdateUser({ username: nextInput });
    setChangeUsernameOpen(false);
    setPrevUsernameInput('');
    setVerifyPasswordInput('');
    setNewUsernameInput('');
    setUsernameSavedMsg(true);
    setTimeout(() => setUsernameSavedMsg(false), 3000);
  };

  const handleJoinFamilySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFamilyError('');
    const clean = familyUsernameDraft.trim().replace(/^@+/, '').replace(/\s+/g, '').toLowerCase();
    if (clean.length < 3) {
      setFamilyError(
        isId
          ? 'Masukkan username keluarga minimal 3 karakter.'
          : 'Enter a family username (min 3 chars).'
      );
      return;
    }
    if (user?.username && clean === user.username.toLowerCase()) {
      setFamilyError(
        isId ? 'Tidak bisa menghubungkan dengan username milikmu sendiri.' : 'Cannot connect to your own username.'
      );
      return;
    }
    onJoinFamily(clean);
    setFamilyUsernameDraft('');
    setFamilyOpen(false);
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = onImportBackup(text);
      setBackupFeedback({
        ok: res.ok,
        msg: res.ok
          ? isId
            ? 'Backup berhasil dipulihkan!'
            : 'Backup restored successfully!'
          : res.error || (isId ? 'File backup tidak valid.' : 'Invalid backup file.'),
      });
    } catch {
      setBackupFeedback({
        ok: false,
        msg: isId ? 'Gagal membaca file backup.' : 'Failed to read backup file.',
      });
    }
    e.target.value = '';
    setTimeout(() => setBackupFeedback(null), 4000);
  };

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

  const handleCopyUsername = async () => {
    if (!user?.username) return;
    await navigator.clipboard.writeText(`@${user.username}`);
    setCopiedUsername(true);
    setTimeout(() => setCopiedUsername(false), 2000);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-6">
      <header className="pt-2">
        <h1 className="text-2xl font-bold text-[#111111]">{t.profileTitle}</h1>
      </header>

      {/* Clickable User Card (No Edit button — clicking opens Personal Info, avatar supports photo) */}
      <button
        type="button"
        onClick={openPersonalInfo}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#E5E5E0] bg-white p-4 text-left transition-colors hover:border-[#111111]"
      >
        <div className="flex items-center gap-3.5">
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user.fullName || user.username || 'Avatar'}
              className="h-14 w-14 shrink-0 rounded-full border border-[#E5E5E0] object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#FEF9C3] text-lg font-bold text-[#111111]">
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate font-bold text-[#111111]">
              {user?.fullName || user?.username || t.guestName}
            </p>
            <p className="truncate text-xs text-[#666666]">
              {user?.username ? `@${user.username}` : '@tallyo'}
            </p>
          </div>
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-[#666666]" aria-hidden="true" />
      </button>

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
            onClick={openPersonalInfo}
            className="flex min-h-13 w-full items-center justify-between px-4 text-left hover:bg-[#F7F7F5]"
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

          {/* Family Connection via Username only (no Family ID) */}
          <button
            type="button"
            onClick={() => {
              setFamilyError('');
              setFamilyOpen((o) => !o);
            }}
            className="flex min-h-13 w-full items-center justify-between px-4 text-left hover:bg-[#F7F7F5]"
          >
            <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
              <Users className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              {isId ? 'Koneksi Keluarga' : 'Family Connection'}
            </span>
            <span className="flex items-center gap-1 text-xs font-semibold text-[#666666]">
              {user?.joinedFamilyCode ? (
                <span className="rounded-full bg-[#FEF9C3] px-2.5 py-0.5 font-bold text-[#111111]">
                  @{user.joinedFamilyCode.replace(/^@+/, '')}
                </span>
              ) : (
                <span>{isId ? 'Belum terhubung' : 'Not connected'}</span>
              )}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </button>

          {familyOpen && (
            <div className="space-y-3 bg-[#F7F7F5] px-4 py-3.5">
              {user?.username && (
                <div className="flex items-center justify-between rounded-xl border border-[#E5E5E0] bg-white px-3 py-2.5">
                  <div>
                    <p className="text-[11px] text-[#666666]">
                      {isId ? 'Username kamu (bagikan ke keluarga)' : 'Your username (share with family)'}
                    </p>
                    <p className="text-xs font-bold text-[#111111]">@{user.username}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyUsername}
                    className="inline-flex items-center gap-1 rounded-full bg-[#FEF9C3] px-3 py-1 text-xs font-semibold text-[#111111]"
                  >
                    {copiedUsername ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        {isId ? 'Tersalin' : 'Copied'}
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        {isId ? 'Salin' : 'Copy'}
                      </>
                    )}
                  </button>
                </div>
              )}

              {user?.joinedFamilyCode ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E5E0] bg-white px-3 py-2.5">
                  <div>
                    <p className="text-xs font-bold text-[#111111]">
                      {isId ? 'Terhubung dengan akun keluarga' : 'Connected with family account'}
                    </p>
                    <p className="text-xs text-[#666666]">
                      @{user.joinedFamilyCode.replace(/^@+/, '')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onLeaveFamily();
                      setFamilyOpen(false);
                    }}
                    className="rounded-full border border-[#C4271B]/30 bg-[#FEF3F2] px-3.5 py-1.5 text-xs font-semibold text-[#C4271B]"
                  >
                    {isId ? 'Putuskan' : 'Disconnect'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleJoinFamilySubmit} className="space-y-2.5">
                  <input
                    type="text"
                    value={familyUsernameDraft}
                    onChange={(e) => setFamilyUsernameDraft(e.target.value)}
                    placeholder={isId ? 'Masukkan username keluarga (mis. @budi123)' : 'Enter family username (e.g. @budi123)'}
                    className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-white px-3 text-sm outline-none focus-visible:border-[#111111]"
                  />
                  {familyError && (
                    <p role="alert" className="text-xs font-semibold text-[#C4271B]">
                      {familyError}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setFamilyOpen(false)}
                      className="min-h-10 flex-1 rounded-full border border-[#E5E5E0] bg-white text-xs font-semibold text-[#666666]"
                    >
                      {t.cancelBtn}
                    </button>
                    <button
                      type="submit"
                      className="min-h-10 flex-1 rounded-full bg-[#111111] text-xs font-semibold text-white"
                    >
                      {isId ? 'Hubungkan' : 'Connect'}
                    </button>
                  </div>
                </form>
              )}
            </div>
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

      {/* DATA & BACKUP Section */}
      <section className="space-y-2">
        <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-[#666666]">
          {isId ? 'Data, Export & Backup' : 'Data, Export & Backup'}
        </h2>
        <div className="divide-y divide-[#E5E5E0] rounded-2xl border border-[#E5E5E0] bg-white">
          <button
            type="button"
            onClick={onExportCSV}
            className="flex min-h-13 w-full items-center justify-between px-4 text-left hover:bg-[#F7F7F5]"
          >
            <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
              <FileSpreadsheet className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              {isId ? 'Export Transaksi ke CSV (Excel)' : 'Export Transactions to CSV'}
            </span>
            <ChevronRight className="h-4 w-4 text-[#666666]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onExportPDF}
            className="flex min-h-13 w-full items-center justify-between px-4 text-left hover:bg-[#F7F7F5]"
          >
            <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
              <FileText className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              {isId ? 'Export Laporan Keuangan (PDF)' : 'Export Financial Report (PDF)'}
            </span>
            <ChevronRight className="h-4 w-4 text-[#666666]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onExportBackup}
            className="flex min-h-13 w-full items-center justify-between px-4 text-left hover:bg-[#F7F7F5]"
          >
            <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
              <Download className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              {isId ? 'Backup Seluruh Data (JSON)' : 'Backup All Data (JSON)'}
            </span>
            <ChevronRight className="h-4 w-4 text-[#666666]" aria-hidden="true" />
          </button>

          <label className="flex min-h-13 w-full cursor-pointer items-center justify-between px-4 text-left hover:bg-[#F7F7F5]">
            <span className="flex items-center gap-3 text-sm font-medium text-[#111111]">
              <Upload className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              {isId ? 'Pulihkan / Restore Backup (JSON)' : 'Restore Backup (JSON)'}
            </span>
            <ChevronRight className="h-4 w-4 text-[#666666]" aria-hidden="true" />
            <input
              type="file"
              accept=".json,application/json"
              onChange={handleRestoreFile}
              className="hidden"
            />
          </label>
        </div>

        {backupFeedback && (
          <p
            role="status"
            className={`rounded-2xl px-4 py-2.5 text-xs font-semibold ${
              backupFeedback.ok
                ? 'bg-[#FEF9C3] text-[#111111]'
                : 'bg-[#FEF3F2] text-[#C4271B]'
            }`}
          >
            {backupFeedback.msg}
          </p>
        )}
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

      {/* Delete Account Danger Zone */}
      {confirmDeleteAcc ? (
        <div className="space-y-3 rounded-2xl border border-[#C4271B]/40 bg-[#FEF3F2] p-4">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#C4271B]" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold text-[#C4271B]">
                {isId ? 'Hapus Akun Permanen?' : 'Delete Account Permanently?'}
              </p>
              <p className="mt-0.5 text-xs text-[#404040]">
                {isId
                  ? 'Semua transaksi, dompet, target, tagihan, dan pengaturan akan dihapus permanen. Ketik HAPUS untuk melanjutkan.'
                  : 'All transactions, wallets, goals, bills, and settings will be permanently erased. Type DELETE to confirm.'}
              </p>
            </div>
          </div>
          <input
            type="text"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value.toUpperCase())}
            placeholder={isId ? 'Ketik HAPUS' : 'Type DELETE'}
            className="min-h-11 w-full rounded-xl border border-[#C4271B]/30 bg-white px-3 text-sm font-bold uppercase outline-none focus-visible:border-[#C4271B]"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setConfirmDeleteAcc(false);
                setDeleteConfirmText('');
              }}
              className="min-h-10 flex-1 rounded-full border border-[#E5E5E0] bg-white text-xs font-semibold text-[#666666]"
            >
              {t.cancelBtn}
            </button>
            <button
              type="button"
              disabled={deleteConfirmText !== (isId ? 'HAPUS' : 'DELETE')}
              onClick={() => {
                setConfirmDeleteAcc(false);
                setDeleteConfirmText('');
                onDeleteAccount();
              }}
              className="min-h-10 flex-1 rounded-full bg-[#C4271B] text-xs font-semibold text-white disabled:opacity-40"
            >
              {isId ? 'Hapus Permanen' : 'Delete Forever'}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setDeleteConfirmText('');
            setConfirmDeleteAcc(true);
          }}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-[#C4271B]/25 bg-white text-xs font-semibold text-[#C4271B] hover:bg-[#FEF3F2]"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {isId ? 'Hapus Akun & Semua Data' : 'Delete Account & All Data'}
        </button>
      )}
      {/* Personal Information Modal (Avatar, First/Last Name, Locked Username + Verified Change Username) */}
      {personalInfoOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 pb-24 sm:items-center sm:pb-4">
          <div className="max-h-[84dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#111111]">{t.personalInfo}</h2>
              <button
                type="button"
                onClick={() => setPersonalInfoOpen(false)}
                aria-label={t.closeAria}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Profile Photo Uploader */}
            <div className="mt-4 flex flex-col items-center gap-2.5">
              <div className="relative">
                {user?.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.fullName || 'Avatar'}
                    className="h-20 w-20 rounded-full border-2 border-[#111111] object-cover"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#FEF9C3] text-2xl font-bold text-[#111111]">
                    {initials}
                  </div>
                )}
                <label className="absolute bottom-0 right-0 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#111111] text-[#FACC15] shadow hover:bg-[#222222]">
                  <Camera className="h-4 w-4" aria-hidden="true" />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarChange}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="flex items-center gap-3">
                <label className="cursor-pointer text-xs font-semibold text-[#111111] underline decoration-[#FACC15] decoration-2 underline-offset-4">
                  {isId ? 'Ganti foto profil' : 'Change profile photo'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarChange}
                    className="hidden"
                  />
                </label>
                {user?.avatarUrl && (
                  <button
                    type="button"
                    onClick={() => onUpdateUser({ avatarUrl: undefined })}
                    className="text-xs font-semibold text-[#C4271B]"
                  >
                    {isId ? 'Hapus foto' : 'Remove photo'}
                  </button>
                )}
              </div>
            </div>

            {/* First Name & Last Name Form */}
            <form onSubmit={handleSavePersonalName} className="mt-5 space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="pi-first-name" className="mb-1 block text-xs font-semibold text-[#666666]">
                    {isId ? 'Nama depan' : 'First name'}
                  </label>
                  <input
                    id="pi-first-name"
                    type="text"
                    required
                    value={firstNameDraft}
                    onChange={(e) => setFirstNameDraft(e.target.value)}
                    placeholder={isId ? 'Nama depan' : 'First name'}
                    className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-sm outline-none focus-visible:border-[#111111] focus-visible:bg-white"
                  />
                </div>
                <div>
                  <label htmlFor="pi-last-name" className="mb-1 block text-xs font-semibold text-[#666666]">
                    {isId ? 'Nama belakang' : 'Last name'}
                  </label>
                  <input
                    id="pi-last-name"
                    type="text"
                    value={lastNameDraft}
                    onChange={(e) => setLastNameDraft(e.target.value)}
                    placeholder={isId ? 'Nama belakang (opsional)' : 'Last name (optional)'}
                    className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-sm outline-none focus-visible:border-[#111111] focus-visible:bg-white"
                  />
                </div>
              </div>

              {/* Locked Username Display + Verified Change Username Link */}
              <div className="rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-[#666666]">{t.username}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-sm font-bold text-[#111111]">
                      <Lock className="h-3.5 w-3.5 text-[#666666]" aria-hidden="true" />
                      @{user?.username || 'tallyo'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUsernameError('');
                      setPrevUsernameInput('');
                      setVerifyPasswordInput('');
                      setNewUsernameInput('');
                      setChangeUsernameOpen((o) => !o);
                    }}
                    className="text-xs font-semibold text-[#111111] underline decoration-[#FACC15] decoration-2 underline-offset-4"
                  >
                    {isId ? 'Ganti username' : 'Change username'}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-[#666666]">
                  {isId
                    ? 'Username tetap sejak pendaftaran. Untuk mengganti, verifikasi username sebelumnya dan password.'
                    : 'Username is fixed at signup. Verify your previous username and password to change it.'}
                </p>
                {usernameSavedMsg && (
                  <p className="mt-2 rounded-lg bg-[#FEF9C3] px-2.5 py-1.5 text-xs font-semibold text-[#111111]">
                    {isId ? 'Username berhasil diperbarui!' : 'Username updated successfully!'}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="min-h-12 w-full rounded-full bg-[#111111] text-sm font-semibold text-white hover:bg-[#222222]"
              >
                {t.saveBtn}
              </button>
            </form>

            {/* Verified Change Username Sub-Form */}
            {changeUsernameOpen && (
              <form
                onSubmit={handleChangeUsernameSubmit}
                className="mt-4 space-y-3 rounded-2xl border border-[#111111]/20 bg-[#F7F7F5] p-4"
              >
                <p className="text-xs font-bold text-[#111111]">
                  {isId ? 'Verifikasi Ganti Username' : 'Verify Username Change'}
                </p>
                <input
                  type="text"
                  required
                  value={prevUsernameInput}
                  onChange={(e) => setPrevUsernameInput(e.target.value)}
                  placeholder={isId ? 'Username sebelumnya' : 'Previous username'}
                  className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-white px-3 text-sm outline-none focus-visible:border-[#111111]"
                />
                <input
                  type="password"
                  required
                  value={verifyPasswordInput}
                  onChange={(e) => setVerifyPasswordInput(e.target.value)}
                  placeholder={isId ? 'Password akun saat ini' : 'Current account password'}
                  className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-white px-3 text-sm outline-none focus-visible:border-[#111111]"
                />
                <input
                  type="text"
                  required
                  value={newUsernameInput}
                  onChange={(e) => setNewUsernameInput(e.target.value)}
                  placeholder={isId ? 'Username baru (tanpa spasi)' : 'New username (no spaces)'}
                  className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-white px-3 text-sm outline-none focus-visible:border-[#111111]"
                />
                {usernameError && (
                  <p role="alert" className="text-xs font-semibold text-[#C4271B]">
                    {usernameError}
                  </p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setChangeUsernameOpen(false)}
                    className="min-h-10 flex-1 rounded-full border border-[#E5E5E0] bg-white text-xs font-semibold text-[#666666]"
                  >
                    {t.cancelBtn}
                  </button>
                  <button
                    type="submit"
                    className="min-h-10 flex-1 rounded-full bg-[#FACC15] text-xs font-bold text-[#111111]"
                  >
                    {isId ? 'Konfirmasi Ganti' : 'Confirm Change'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
