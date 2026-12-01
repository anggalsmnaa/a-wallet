import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Gift,
  Laptop,
  PieChart,
  Plane,
  Plus,
  Shield,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AppCurrency,
  AppLanguage,
  PentyBill,
  PentyCategory,
  PentyGoal,
  PentyLedger,
  PentyTransaction,
  PentyUser,
  PentyWallet,
} from '../types/penty';
import type { FamilyAlert } from '../types/family';
import {
  formatMoney,
  formatShortMoney,
  getCategoryName,
  getDefaultMonthlyBudget,
  getNumberLocale,
  useT,
} from '../i18n/translations';
import { formatDateLabel, getMonthKey, getTodayISO } from '../utils/format';
import { getWalletName } from '../utils/exportData';
import { buildNotifications, NotificationsModal } from '../components/NotificationsModal';
import { CategoryBudgetsModal } from '../components/CategoryBudgetsModal';
import { getLedgerName, LedgersModal } from '../components/LedgersModal';
import { CategoryIcon } from '../components/CategoryIcon';

export type HomeNavTab =
  | 'home'
  | 'history'
  | 'wallets'
  | 'goals'
  | 'insights'
  | 'family'
  | 'profile';

interface HomeScreenProps {
  language: AppLanguage;
  currency: AppCurrency;
  user: PentyUser | null;
  balance: number;
  monthlyBudget: number;
  hideBalances: boolean;
  hasDemoData: boolean;
  ledgers: PentyLedger[];
  activeLedgerId: string;
  categories: PentyCategory[];
  wallets: PentyWallet[];
  walletBalances: Record<string, number>;
  bills: PentyBill[];
  transactions: PentyTransaction[];
  goals: PentyGoal[];
  familyAlerts?: FamilyAlert[];
  onToggleHide: () => void;
  onOpenAdd: () => void;
  onOpenTransfer: () => void;
  onOpenAddWallet: () => void;
  onGoTab: (tab: HomeNavTab) => void;
  onSelectLedger: (id: string) => void;
  onAddLedger: (ledger: Omit<PentyLedger, 'id'>) => void;
  onUpdateLedger: (id: string, patch: Partial<Omit<PentyLedger, 'id'>>) => void;
  onDeleteLedger: (id: string) => void;
  onSetBudget: (amount: number) => void;
  onSetCategoryBudget: (categoryId: string, monthlyBudget?: number) => void;
  onLoadDemo: () => void;
}

function getShortWalletPillLabel(w: PentyWallet, language: AppLanguage): string {
  const isId = language === 'id';
  if (w.id === 'cash') return isId ? 'Tunai' : 'Cash';
  if (w.id === 'bank') return 'Bank';
  if (w.id === 'ewallet') return isId ? 'Digital' : 'E-Wallet';
  return getWalletName(w, language);
}

function GoalCardIcon({ icon }: { icon: PentyGoal['icon'] }) {
  if (icon === 'plane') return <Plane className="h-4.5 w-4.5" aria-hidden="true" />;
  if (icon === 'laptop') return <Laptop className="h-4.5 w-4.5" aria-hidden="true" />;
  if (icon === 'shield') return <Shield className="h-4.5 w-4.5" aria-hidden="true" />;
  return <Gift className="h-4.5 w-4.5" aria-hidden="true" />;
}

export function HomeScreen({
  language,
  currency,
  user,
  balance,
  monthlyBudget,
  hideBalances,
  ledgers,
  activeLedgerId,
  categories,
  wallets,
  walletBalances,
  bills,
  transactions,
  goals,
  familyAlerts = [],
  onToggleHide,
  onOpenAdd,
  onOpenTransfer,
  onOpenAddWallet,
  onGoTab,
  onSelectLedger,
  onAddLedger,
  onUpdateLedger,
  onDeleteLedger,
  onSetBudget,
  onSetCategoryBudget,
  onLoadDemo,
}: HomeScreenProps) {
  const t = useT(language);
  const isId = language === 'id';
  const numLocale = getNumberLocale(currency, language);

  const [selectedWalletId, setSelectedWalletId] = useState<string>('all');
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifReadSignature, setNotifReadSignature] = useState('');
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState(String(monthlyBudget));
  const [catBudgetsOpen, setCatBudgetsOpen] = useState(false);
  const [ledgersOpen, setLedgersOpen] = useState(false);

  const activeLedger = ledgers.find((l) => l.id === activeLedgerId) ?? ledgers[0];
  const today = getTodayISO();
  const currentMonth = getMonthKey(today);
  const monthTx = useMemo(
    () => transactions.filter((tx) => getMonthKey(tx.date) === currentMonth && tx.type !== 'transfer'),
    [transactions, currentMonth]
  );

  const monthIncome = monthTx.filter((tx) => tx.type === 'income').reduce((a, b) => a + b.amount, 0);
  const monthExpense = monthTx.filter((tx) => tx.type === 'expense').reduce((a, b) => a + b.amount, 0);

  // Selected wallet filter inside the sleek Total Balance card
  const selectedWallet =
    selectedWalletId === 'all' ? null : wallets.find((w) => w.id === selectedWalletId) ?? null;

  const displayedBalance = selectedWallet
    ? (walletBalances[selectedWallet.id] ?? selectedWallet.initialBalance)
    : balance;

  const displayedBalanceLabel = selectedWallet
    ? `${isId ? 'Saldo' : 'Balance'} · ${getWalletName(selectedWallet, language)}`
    : t.totalBalance;

  // Budget progress
  const budgetPct =
    monthlyBudget > 0 ? Math.min(100, Math.round((monthExpense / monthlyBudget) * 100)) : 0;

  // Top spending category for compact Analisis preview
  const topCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tx of monthTx) {
      if (tx.type !== 'expense') continue;
      map[tx.categoryId] = (map[tx.categoryId] ?? 0) + tx.amount;
    }
    let topId = '';
    let topAmt = 0;
    for (const [id, amt] of Object.entries(map)) {
      if (amt > topAmt) {
        topId = id;
        topAmt = amt;
      }
    }
    if (!topId) return null;
    const cat = categories.find((c) => c.id === topId);
    return cat ? { cat, amount: topAmt } : null;
  }, [monthTx, categories]);

  // Nearest 1 Goal ("Target terdekat: 1 kartu saja")
  const nearestGoal = useMemo(() => {
    if (goals.length === 0) return null;
    const incomplete = goals.filter((g) => g.savedAmount < g.targetAmount);
    const pool = incomplete.length > 0 ? incomplete : goals;
    // Prefer goals with a deadline, otherwise closest to completion
    return [...pool].sort((a, b) => {
      if (a.deadline && !b.deadline) return -1;
      if (!a.deadline && b.deadline) return 1;
      const pctA = a.savedAmount / Math.max(1, a.targetAmount);
      const pctB = b.savedAmount / Math.max(1, b.targetAmount);
      return pctB - pctA;
    })[0];
  }, [goals]);

  // Latest 3 transactions
  const recentThreeTx = useMemo(() => {
    return [...transactions]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 3);
  }, [transactions]);

  const firstName = user?.fullName?.split(' ')[0] || user?.username || (isId ? 'Tamu' : 'Guest');
  const initials = (user?.fullName || user?.username || 'T')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const shortMonth = new Intl.DateTimeFormat(t.locale, { month: 'short' }).format(new Date());

  const notificationsEnabled = user?.notificationsEnabled ?? true;
  const activeNotifs = buildNotifications(
    language,
    currency,
    monthlyBudget,
    monthExpense,
    goals,
    bills,
    familyAlerts
  );
  const notifSignature = activeNotifs.map((n) => n.id).join('|');
  const hasUnreadNotif = notificationsEnabled && notifSignature !== notifReadSignature;

  const openBudgetModal = () => {
    setBudgetDraft(String(monthlyBudget > 0 ? monthlyBudget : getDefaultMonthlyBudget(currency)));
    setBudgetModalOpen(true);
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(budgetDraft.replace(/\D/g, ''));
    if (val > 0) {
      onSetBudget(val);
    }
    setBudgetModalOpen(false);
  };

  return (
    <div className="space-y-4 pb-6">
      {/* 1. HEADER: Selamat datang, [Nama] + Buku Harian + Bel */}
      <header className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={() => onGoTab('profile')}
          className="flex items-center gap-2.5 text-left"
        >
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={firstName}
              className="h-10 w-10 rounded-full border border-[#E5E5E0] object-cover"
            />
          ) : (
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FEF9C3] text-sm font-bold text-[#111111]">
              {initials}
            </span>
          )}
          <div>
            <p className="text-[11px] text-[#666666]">{t.greeting}</p>
            <h1 className="text-base font-bold leading-tight text-[#111111]">{firstName}</h1>
          </div>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLedgersOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#E5E5E0] bg-white px-3 text-xs font-bold text-[#111111] hover:border-[#111111]"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
            <span className="max-w-24 truncate">{getLedgerName(activeLedger, language)}</span>
            <ChevronDown className="h-3.5 w-3.5 text-[#666666]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            aria-label={t.notificationsTitle}
            className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E5E0] bg-[#F7F7F5] text-[#111111]"
          >
            <Bell className="h-4.5 w-4.5" aria-hidden="true" />
            {hasUnreadNotif && (
              <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#C4271B]" />
            )}
          </button>
        </div>
      </header>

      {/* Responsive 2-column Layout on Desktop / Exact 1→6 Order on Mobile */}
      <div className="space-y-4 lg:grid lg:grid-cols-12 lg:items-start lg:gap-6 lg:space-y-0">
        <div className="space-y-4 lg:col-span-7">
          {/* 2. KARTU TOTAL SALDO (Lebih Ramping + Pemilih Dompet Kecil + Tap buka Halaman Dompet) */}
          <section
            role="button"
            tabIndex={0}
            onClick={() => onGoTab('wallets')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onGoTab('wallets');
              }
            }}
            aria-label={isId ? 'Buka halaman Dompet' : 'Open Wallets page'}
            className="relative cursor-pointer overflow-hidden rounded-3xl bg-[#111111] px-4 py-4 text-white transition-transform active:scale-[0.99]"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-[#222222]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-3 top-5 h-12 w-12 rounded-full border-4 border-[#FACC15]/35"
            />

            <div className="relative flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-white/75">{displayedBalanceLabel}</span>
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-0.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-[#FACC15]">
                  {isId ? 'Dompet' : 'Wallets'}
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleHide();
                  }}
                  aria-label="Toggle visibility"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
                >
                  {hideBalances ? (
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <p className="relative mt-1 text-[28px] font-extrabold leading-tight tracking-tight tabular-nums">
              {formatMoney(displayedBalance, currency, hideBalances, language)}
            </p>

            {/* Small inline wallet switcher pills: Semua | Tunai | Bank | Digital */}
            <div
              className="relative mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedWalletId('all');
                }}
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                  selectedWalletId === 'all'
                    ? 'bg-[#FACC15] text-[#111111]'
                    : 'bg-white/10 text-white/80 hover:bg-white/20'
                }`}
              >
                {isId ? 'Semua' : 'All'}
              </button>
              {wallets.map((w) => {
                const active = selectedWalletId === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedWalletId(w.id);
                    }}
                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                      active
                        ? 'bg-[#FACC15] text-[#111111]'
                        : 'bg-white/10 text-white/80 hover:bg-white/20'
                    }`}
                  >
                    {getShortWalletPillLabel(w, language)}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. TOMBOL CEPAT: Catat (Besar), Transfer, Tambah Dompet */}
          <section aria-label="Quick actions" className="grid grid-cols-12 gap-2">
            <button
              type="button"
              onClick={onOpenAdd}
              className="col-span-5 flex min-h-13 items-center justify-center gap-2 rounded-2xl bg-[#FACC15] px-3 text-sm font-extrabold text-[#111111] transition-colors hover:bg-[#EAB308] active:scale-[0.98]"
            >
              <Plus className="h-5 w-5 stroke-[2.5]" aria-hidden="true" />
              <span>{t.add}</span>
            </button>

            <button
              type="button"
              onClick={onOpenTransfer}
              className="col-span-3 flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-2xl border border-[#E5E5E0] bg-white px-2 text-[11px] font-bold text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#F7F7F5]"
            >
              <ArrowLeftRight className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              <span>Transfer</span>
            </button>

            <button
              type="button"
              onClick={onOpenAddWallet}
              className="col-span-4 flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-2xl border border-[#E5E5E0] bg-white px-2 text-[11px] font-bold text-[#111111] transition-colors hover:border-[#111111] hover:bg-[#F7F7F5]"
            >
              <Wallet className="h-4 w-4 text-[#111111]" aria-hidden="true" />
              <span className="truncate">{isId ? 'Tambah Dompet' : 'Add Wallet'}</span>
            </button>
          </section>

          {/* 4. ANGGARAN [BULAN] + KARTU ANALISIS */}
          <section className="rounded-2xl border border-[#E5E5E0] bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#111111]">
                {t.budgetWord} {shortMonth}
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openBudgetModal}
                  className="text-xs font-semibold text-[#666666] hover:text-[#111111]"
                >
                  {isId ? 'Ubah' : 'Edit'}
                </button>
                <button
                  type="button"
                  onClick={() => onGoTab('insights')}
                  className="inline-flex items-center gap-1 rounded-full bg-[#FEF9C3] px-2.5 py-1 text-[11px] font-bold text-[#111111] hover:bg-[#FACC15]"
                >
                  <PieChart className="h-3 w-3" aria-hidden="true" />
                  {t.tabInsights}
                  <ChevronRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="mt-2 flex items-baseline justify-between gap-2">
              <p className="text-sm font-extrabold tabular-nums text-[#111111]">
                {formatMoney(monthExpense, currency, hideBalances, language)}{' '}
                <span className="font-medium text-[#666666]">
                  / {formatMoney(monthlyBudget, currency, hideBalances, language)}
                </span>
              </p>
              <span className="text-xs font-bold tabular-nums text-[#666666]">{budgetPct}%</span>
            </div>

            <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#F7F7F5]">
              <div
                className={`h-full rounded-full transition-all ${
                  budgetPct >= 100
                    ? 'bg-[#C4271B]'
                    : budgetPct >= 80
                      ? 'bg-[#FACC15]'
                      : 'bg-[#111111]'
                }`}
                style={{ width: `${budgetPct}%` }}
              />
            </div>

            {/* Compact Analisis Strip inside Card 4 (click opens full Analisis) */}
            <button
              type="button"
              onClick={() => onGoTab('insights')}
              className="mt-3 flex w-full items-center justify-between gap-2 rounded-xl bg-[#F7F7F5] px-3 py-2 text-left text-xs transition-colors hover:bg-[#FEF9C3]/60"
            >
              <span className="truncate text-[#404040]">
                {topCategory ? (
                  <>
                    {isId ? 'Terbesar:' : 'Top:'}{' '}
                    <strong className="text-[#111111]">
                      {getCategoryName(topCategory.cat, language)}
                    </strong>{' '}
                    ({formatShortMoney(topCategory.amount, currency, hideBalances, language)})
                  </>
                ) : (
                  <>
                    {t.income}{' '}
                    <strong className="text-[#111111]">
                      +{formatShortMoney(monthIncome, currency, hideBalances, language)}
                    </strong>{' '}
                    · {isId ? 'Lihat grafik analisis' : 'View charts & trends'}
                  </>
                )}
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#666666]" aria-hidden="true" />
            </button>
          </section>
        </div>

        <div className="space-y-4 lg:col-span-5">
          {/* 5. TARGET TERDEKAT: 1 Kartu Saja */}
          <section className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-sm font-bold text-[#111111]">
                {isId ? 'Target Terdekat' : 'Nearest Goal'}
              </h2>
              <button
                type="button"
                onClick={() => onGoTab('goals')}
                className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#666666] hover:text-[#111111]"
              >
                {isId ? 'Semua Target' : 'All Goals'}
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {nearestGoal ? (
              (() => {
                const pct = Math.min(
                  100,
                  Math.round((nearestGoal.savedAmount / Math.max(1, nearestGoal.targetAmount)) * 100)
                );
                return (
                  <button
                    type="button"
                    onClick={() => onGoTab('goals')}
                    className="w-full rounded-2xl border border-[#E5E5E0] bg-white p-4 text-left transition-colors hover:border-[#111111]"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                          style={{ backgroundColor: nearestGoal.color || '#111111' }}
                        >
                          <GoalCardIcon icon={nearestGoal.icon} />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#111111]">
                            {nearestGoal.name}
                          </p>
                          <p className="text-xs text-[#666666] tabular-nums">
                            {formatMoney(nearestGoal.savedAmount, currency, hideBalances, language)}{' '}
                            / {formatMoney(nearestGoal.targetAmount, currency, hideBalances, language)}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#FEF9C3] px-2.5 py-1 text-xs font-extrabold tabular-nums text-[#111111]">
                        {pct}%
                      </span>
                    </div>
                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#F7F7F5]">
                      <div
                        className="h-full rounded-full bg-[#111111] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })()
            ) : (
              <button
                type="button"
                onClick={() => onGoTab('goals')}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-dashed border-[#E5E5E0] bg-white p-4 text-left hover:border-[#111111]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF9C3] text-[#111111]">
                    <Target className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#111111]">
                      {isId ? 'Buat Target Tabungan' : 'Create a Savings Goal'}
                    </p>
                    <p className="text-xs text-[#666666]">
                      {isId ? 'Mis. Liburan Bali atau Dana Darurat · 0%' : 'e.g. Vacation or Emergency Fund · 0%'}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#666666]" aria-hidden="true" />
              </button>
            )}
          </section>

          {/* 6. TRANSAKSI TERAKHIR: 3 Transaksi + Lihat Semua ke Riwayat */}
          <section className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-sm font-bold text-[#111111]">
                {isId ? 'Transaksi Terakhir' : 'Recent Transactions'}
              </h2>
              <button
                type="button"
                onClick={() => onGoTab('history')}
                className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#111111] hover:underline"
              >
                {isId ? 'Lihat Semua' : 'See All'}
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {recentThreeTx.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E5E5E0] bg-white p-5 text-center">
                <p className="text-sm font-bold text-[#111111]">
                  {isId ? 'Belum ada transaksi' : 'No transactions yet'}
                </p>
                <p className="mt-1 text-xs text-[#666666]">
                  {isId
                    ? 'Ketuk tombol Catat untuk mencatat transaksi pertamamu.'
                    : 'Tap Add to record your first transaction.'}
                </p>
                <button
                  type="button"
                  onClick={onLoadDemo}
                  className="mt-3 min-h-9 rounded-full bg-[#FEF9C3] px-4 text-xs font-bold text-[#111111] hover:bg-[#FACC15]"
                >
                  {t.loadDemoData}
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#F0F0EC] overflow-hidden rounded-2xl border border-[#E5E5E0] bg-white">
                {recentThreeTx.map((tx) => {
                  const cat = categories.find((c) => c.id === tx.categoryId);
                  const w = wallets.find((item) => item.id === tx.walletId);
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => onGoTab('history')}
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[#F7F7F5]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                          style={{
                            backgroundColor:
                              tx.type === 'transfer' ? '#111111' : cat?.color || '#111111',
                          }}
                        >
                          {tx.type === 'transfer' ? (
                            <ArrowLeftRight className="h-4 w-4 text-[#FACC15]" aria-hidden="true" />
                          ) : (
                            <CategoryIcon name={cat?.icon || 'package'} className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#111111]">
                            {tx.note || (cat ? getCategoryName(cat, language) : 'Transaksi')}
                          </p>
                          <p className="truncate text-[11px] text-[#666666]">
                            {formatDateLabel(tx.date, language)}
                            {w ? ` · ${getWalletName(w, language)}` : ''}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 text-sm font-bold tabular-nums ${
                          tx.type === 'expense' ? 'text-[#C4271B]' : 'text-[#111111]'
                        }`}
                      >
                        {tx.type === 'expense' ? '-' : tx.type === 'income' ? '+' : '⇄ '}
                        {formatShortMoney(tx.amount, currency, hideBalances, language)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Notifications Drawer/Modal */}
      <NotificationsModal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        language={language}
        currency={currency}
        notificationsEnabled={notificationsEnabled}
        monthlyBudget={monthlyBudget}
        monthExpense={monthExpense}
        goals={goals}
        bills={bills}
        familyAlerts={familyAlerts}
        onMarkRead={() => setNotifReadSignature(notifSignature)}
        onGoProfile={() => onGoTab('profile')}
      />

      {/* Per-Category Budgets Modal */}
      <CategoryBudgetsModal
        open={catBudgetsOpen}
        onClose={() => setCatBudgetsOpen(false)}
        language={language}
        currency={currency}
        categories={categories}
        transactions={transactions}
        onSetCategoryBudget={onSetCategoryBudget}
      />

      {/* Multi-Ledger Manager Modal */}
      <LedgersModal
        open={ledgersOpen}
        onClose={() => setLedgersOpen(false)}
        language={language}
        ledgers={ledgers}
        activeLedgerId={activeLedgerId}
        onSelectLedger={onSelectLedger}
        onAddLedger={onAddLedger}
        onUpdateLedger={onUpdateLedger}
        onDeleteLedger={onDeleteLedger}
      />

      {/* Monthly Budget Detail & Editor Modal */}
      {budgetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 pb-24 sm:items-center sm:pb-4">
          <form onSubmit={handleSaveBudget} className="w-full max-w-lg space-y-4 rounded-3xl bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#111111]">{t.editBudgetTitle}</h2>
              <button
                type="button"
                onClick={() => setBudgetModalOpen(false)}
                aria-label={t.closeAria}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div>
              <label htmlFor="budget-input" className="mb-1.5 block text-xs font-semibold text-[#666666]">
                {t.monthlyBudgetLabel} ({currency})
              </label>
              <input
                id="budget-input"
                type="text"
                inputMode="numeric"
                required
                value={budgetDraft ? new Intl.NumberFormat(numLocale).format(Number(budgetDraft)) : ''}
                onChange={(e) => setBudgetDraft(e.target.value.replace(/\D/g, ''))}
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-lg font-bold outline-none focus-visible:border-[#111111] focus-visible:bg-white"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setBudgetModalOpen(false);
                  setCatBudgetsOpen(true);
                }}
                className="min-h-12 flex-1 rounded-full border border-[#E5E5E0] bg-white text-xs font-bold text-[#111111]"
              >
                {isId ? 'Atur Per Kategori' : 'By Category'}
              </button>
              <button
                type="submit"
                className="min-h-12 flex-1 rounded-full bg-[#111111] text-sm font-semibold text-white"
              >
                {t.saveBudgetBtn}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
