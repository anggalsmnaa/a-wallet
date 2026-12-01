import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  BookOpen,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Database,
  Eye,
  EyeOff,
  Layers,
  MoreHorizontal,
  PieChart,
  Plus,
  SlidersHorizontal,
  Target,
  Trash2,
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
import { formatFullDate, getMonthKey, getTodayISO, formatMonthTitle } from '../utils/format';
import { getWalletName } from '../utils/exportData';
import { buildNotifications, NotificationsModal } from '../components/NotificationsModal';
import { WalletsModal, WalletTypeIcon } from '../components/WalletsModal';
import { CategoryBudgetsModal } from '../components/CategoryBudgetsModal';
import { BillsModal } from '../components/BillsModal';
import { getLedgerName, LedgersModal } from '../components/LedgersModal';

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
  onGoTab: (tab: 'home' | 'history' | 'family' | 'goals' | 'insights' | 'profile') => void;
  onSelectLedger: (id: string) => void;
  onAddLedger: (ledger: Omit<PentyLedger, 'id'>) => void;
  onUpdateLedger: (id: string, patch: Partial<Omit<PentyLedger, 'id'>>) => void;
  onDeleteLedger: (id: string) => void;
  onSetBudget: (amount: number) => void;
  onSetCategoryBudget: (categoryId: string, monthlyBudget?: number) => void;
  onAddWallet: (w: Omit<PentyWallet, 'id'>) => void;
  onUpdateWallet: (id: string, patch: Partial<Omit<PentyWallet, 'id'>>) => void;
  onDeleteWallet: (id: string) => void;
  onRestoreWallet: (w: PentyWallet) => void;
  onAddBill: (b: Omit<PentyBill, 'id'>) => void;
  onPayBill: (id: string) => void;
  onDeleteBill: (id: string) => void;
  onRestoreBill: (b: PentyBill) => void;
  onLoadDemo: () => void;
  onClearDemo: () => void;
}

export function HomeScreen({
  language,
  currency,
  user,
  balance,
  monthlyBudget,
  hideBalances,
  hasDemoData,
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
  onGoTab,
  onSelectLedger,
  onAddLedger,
  onUpdateLedger,
  onDeleteLedger,
  onSetBudget,
  onSetCategoryBudget,
  onAddWallet,
  onUpdateWallet,
  onDeleteWallet,
  onRestoreWallet,
  onAddBill,
  onPayBill,
  onDeleteBill,
  onRestoreBill,
  onLoadDemo,
  onClearDemo,
}: HomeScreenProps) {
  const t = useT(language);
  const isId = language === 'id';
  const numLocale = getNumberLocale(currency, language);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifReadSignature, setNotifReadSignature] = useState('');
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [catBudgetsOpen, setCatBudgetsOpen] = useState(false);
  const [walletsOpen, setWalletsOpen] = useState(false);
  const [billsOpen, setBillsOpen] = useState(false);
  const [ledgersOpen, setLedgersOpen] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'loadDemo' | 'clearDemo' | null>(null);

  const activeLedger = ledgers.find((l) => l.id === activeLedgerId) ?? ledgers[0];

  const currentMonth = getMonthKey(getTodayISO());
  const todayDay = new Date().getDate();
  const daysInMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(1, daysInMonth - todayDay);

  const monthTx = transactions.filter((tx) => getMonthKey(tx.date) === currentMonth);
  const monthIncome = monthTx.filter((tx) => tx.type === 'income').reduce((a, b) => a + b.amount, 0);
  const monthExpense = monthTx.filter((tx) => tx.type === 'expense').reduce((a, b) => a + b.amount, 0);

  const byCategory = categories
    .filter((c) => c.type === 'expense')
    .map((c) => ({
      ...c,
      spent: monthTx
        .filter((tx) => tx.type === 'expense' && tx.categoryId === c.id)
        .reduce((a, b) => a + b.amount, 0),
    }))
    .filter((c) => c.spent > 0)
    .sort((a, b) => b.spent - a.spent);

  const budgetPct = monthlyBudget > 0 ? Math.min(100, Math.round((monthExpense / monthlyBudget) * 100)) : 0;
  const budgetLeft = Math.max(0, monthlyBudget - monthExpense);

  const firstName = user?.fullName?.split(' ')[0] || user?.username || 'User';
  const initials = (user?.fullName || user?.username || 'TY')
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

  const unpaidBills = bills
    .filter((b) => b.paidMonth !== currentMonth)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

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
    <div className="space-y-5 pb-4">
      {/* Top Header */}
      <header className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={() => onGoTab('profile')}
          className="flex items-center gap-3 text-left"
        >
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={firstName}
              className="h-11 w-11 rounded-full border border-[#E5E5E0] object-cover"
            />
          ) : (
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FEF9C3] text-sm font-bold text-[#111111]">
              {initials}
            </span>
          )}
          <div>
            <p className="text-xs text-[#666666]">{t.greeting}</p>
            <h1 className="text-lg font-bold leading-tight text-[#111111]">{firstName}</h1>
          </div>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLedgersOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#E5E5E0] bg-white px-3 text-xs font-bold text-[#111111] hover:border-[#111111]"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#111111]" aria-hidden="true" />
            <span className="max-w-24 truncate">{getLedgerName(activeLedger, language)}</span>
            <ChevronDown className="h-3.5 w-3.5 text-[#666666]" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            aria-label={t.notificationsTitle}
            className="relative flex h-11 w-11 items-center justify-center rounded-full border border-[#E5E5E0] bg-[#F7F7F5] text-[#111111]"
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            {hasUnreadNotif && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#C4271B]" />}
          </button>
        </div>
      </header>

      {/* Responsive 2-column Dashboard Grid on Desktop */}
      <div className="space-y-5 lg:grid lg:grid-cols-12 lg:items-start lg:gap-6 lg:space-y-0">
        <div className="space-y-5 lg:col-span-7">
          {/* Total Balance Hero Card (Tallyo Signature #111111 + Yellow Curve Accent) */}
          <section className="relative overflow-hidden rounded-3xl bg-[#111111] p-5 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[#222222]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-4 top-6 h-16 w-16 rounded-full border-4 border-[#FACC15]/40"
        />

        <div className="relative flex items-center justify-between">
          <span className="text-xs font-medium text-white/80">{t.totalBalance}</span>
          <button
            type="button"
            onClick={onToggleHide}
            aria-label="Toggle visibility"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
          >
            {hideBalances ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        <p className="relative mt-1.5 text-[28px] font-bold tracking-tight tabular-nums">
          {formatMoney(balance, currency, hideBalances, language)}
        </p>

        <div className="relative mt-5 grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-[#222222]/90 p-3">
            <div className="flex items-center gap-1 text-[11px] text-white/80">
              <ArrowDownLeft className="h-3.5 w-3.5 text-[#FEF9C3]" aria-hidden="true" />
              <span>
                {t.income} · {shortMonth}
              </span>
            </div>
            <p className="mt-1 text-sm font-bold tabular-nums text-[#FACC15]">
              +{formatShortMoney(monthIncome, currency, hideBalances, language)}
            </p>
          </div>

          <div className="rounded-2xl bg-[#222222]/90 p-3">
            <div className="flex items-center gap-1 text-[11px] text-white/80">
              <ArrowUpRight className="h-3.5 w-3.5 text-[#FEF9C3]" aria-hidden="true" />
              <span>
                {t.expenses} · {shortMonth}
              </span>
            </div>
            <p className="mt-1 text-sm font-bold tabular-nums">
              -{formatShortMoney(monthExpense, currency, hideBalances, language)}
            </p>
          </div>
        </div>
      </section>

      {/* Quick Actions Row */}
      <section aria-label="Quick actions" className="grid grid-cols-4 gap-2 text-center">
        <button type="button" onClick={onOpenAdd} className="flex flex-col items-center gap-1.5">
          <span className="flex h-13 w-13 items-center justify-center rounded-full bg-[#FACC15] text-[#111111] hover:bg-[#EAB308]">
            <Plus className="h-6 w-6" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold text-[#111111]">{t.add}</span>
        </button>

        <button type="button" onClick={() => onGoTab('insights')} className="flex flex-col items-center gap-1.5">
          <span className="flex h-13 w-13 items-center justify-center rounded-full border border-[#E5E5E0] bg-[#F7F7F5] text-[#111111] hover:border-[#111111]">
            <PieChart className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold text-[#404040]">{t.tabInsights}</span>
        </button>

        <button type="button" onClick={() => onGoTab('goals')} className="flex flex-col items-center gap-1.5">
          <span className="flex h-13 w-13 items-center justify-center rounded-full border border-[#E5E5E0] bg-[#F7F7F5] text-[#111111] hover:border-[#111111]">
            <Target className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold text-[#404040]">{t.tabGoals}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setConfirmAction(null);
            setMoreOpen(true);
          }}
          className="flex flex-col items-center gap-1.5"
        >
          <span className="flex h-13 w-13 items-center justify-center rounded-full border border-[#E5E5E0] bg-[#F7F7F5] text-[#111111] hover:border-[#111111]">
            <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold text-[#404040]">{t.more}</span>
        </button>
      </section>

      {/* Multi-Wallet Strip */}
      <section className="rounded-2xl border border-[#E5E5E0] bg-white p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#111111]">
            {isId ? 'Dompet Saya' : 'My Wallets'}
          </h2>
          <button
            type="button"
            onClick={() => setWalletsOpen(true)}
            className="text-xs font-semibold text-[#111111] underline decoration-[#FACC15] decoration-2 underline-offset-4"
          >
            {isId ? 'Kelola' : 'Manage'}
          </button>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {wallets.map((w) => {
            const bal = walletBalances[w.id] ?? w.initialBalance;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => setWalletsOpen(true)}
                className="flex items-center gap-2.5 rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] p-2.5 text-left hover:border-[#111111]"
              >
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white"
                  style={{ backgroundColor: w.color }}
                >
                  <WalletTypeIcon type={w.type} className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-medium text-[#666666]">
                    {getWalletName(w, language)}
                  </p>
                  <p className="truncate text-xs font-bold tabular-nums text-[#111111]">
                    {formatShortMoney(bal, currency, hideBalances, language)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Upcoming Bills Reminder Card */}
      <button
        type="button"
        onClick={() => setBillsOpen(true)}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#E5E5E0] bg-white p-4 text-left hover:border-[#111111]"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF9C3] text-[#111111]">
            <CalendarClock className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#111111]">
              {isId ? 'Pengingat Tagihan' : 'Bill Reminders'}
              {unpaidBills.length > 0 && (
                <span className="ml-2 rounded-full bg-[#111111] px-2 py-0.5 text-[10px] font-bold text-[#FACC15]">
                  {unpaidBills.length}
                </span>
              )}
            </p>
            <p className="truncate text-xs text-[#666666]">
              {unpaidBills.length > 0
                ? `${unpaidBills[0].name} · ${formatShortMoney(unpaidBills[0].amount, currency, hideBalances, language)} · ${formatFullDate(unpaidBills[0].dueDate, language)}`
                : isId
                  ? 'Kelola jadwal tagihan rutin & jatuh tempo'
                  : 'Manage recurring bills & due dates'}
            </p>
          </div>
        </div>
        <ChevronRight className="h-5 w-5 shrink-0 text-[#666666]" aria-hidden="true" />
      </button>
        </div>

        <div className="space-y-5 lg:col-span-5">
      {/* Monthly Budget Card */}
      {monthlyBudget > 0 ? (
        <section className="rounded-2xl border border-[#E5E5E0] bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#111111]">
              {t.budgetWord} · {formatMonthTitle(currentMonth, language)}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCatBudgetsOpen(true)}
                className="rounded-full bg-[#FEF9C3] px-2.5 py-1 text-[11px] font-semibold text-[#111111]"
              >
                {isId ? 'Per kategori' : 'By category'}
              </button>
              <button
                type="button"
                onClick={openBudgetModal}
                className="text-xs font-semibold text-[#111111]"
              >
                {t.details}
              </button>
            </div>
          </div>
          <p className="mt-2 text-sm font-bold tabular-nums text-[#111111]">
            {formatMoney(monthExpense, currency, hideBalances, language)}{' '}
            <span className="font-normal text-[#666666]">
              {t.ofWord} {formatMoney(monthlyBudget, currency, hideBalances, language)}
            </span>
          </p>
          <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#F7F7F5]">
            <div
              className={`h-full rounded-full transition-all ${
                budgetPct >= 100 ? 'bg-[#C4271B]' : budgetPct >= 80 ? 'bg-[#FACC15]' : 'bg-[#111111]'
              }`}
              style={{ width: `${budgetPct}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-[#666666]">
            {formatMoney(budgetLeft, currency, hideBalances, language)} {t.leftWord} · {daysLeft}{' '}
            {t.daysToGo}
          </p>
        </section>
      ) : (
        <button
          type="button"
          onClick={openBudgetModal}
          className="flex w-full items-center justify-between rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-4 text-left"
        >
          <div>
            <p className="text-sm font-bold text-[#111111]">{t.setFirstBudget}</p>
            <p className="mt-0.5 text-xs text-[#666666]">{t.setFirstBudgetSub}</p>
          </div>
          <ChevronRight className="h-5 w-5 text-[#111111]" aria-hidden="true" />
        </button>
      )}

      {/* Spending by Category Preview OR First-Day Empty State */}
      {byCategory.length > 0 ? (
        <section className="rounded-2xl border border-[#E5E5E0] bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#111111]">{t.spendingByCategory}</h2>
            <button
              type="button"
              onClick={() => onGoTab('insights')}
              className="text-xs font-semibold text-[#111111]"
            >
              {t.thisMonth}
            </button>
          </div>

          {/* Multi-color stacked bar */}
          <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-[#F7F7F5]">
            {byCategory.map((c) => {
              const widthPct = monthExpense > 0 ? (c.spent / monthExpense) * 100 : 0;
              return (
                <div
                  key={c.id}
                  style={{ width: `${widthPct}%`, backgroundColor: c.color }}
                  className="h-full"
                />
              );
            })}
          </div>

          {/* 2-column category list */}
          <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5">
            {byCategory.slice(0, 6).map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="flex min-w-0 items-center gap-1.5 text-[#404040]">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                  <span className="truncate">{getCategoryName(c, language)}</span>
                </span>
                <span className="shrink-0 font-bold tabular-nums text-[#111111]">
                  {formatShortMoney(c.spent, currency, hideBalances, language)}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-6 text-center">
          <p className="text-sm font-bold text-[#111111]">{t.noTxYet}</p>
          <p className="mt-1 text-xs text-[#666666]">{t.noTxSub}</p>
          <button
            type="button"
            onClick={() => {
              setConfirmAction('loadDemo');
              setMoreOpen(true);
            }}
            className="mt-4 min-h-10 rounded-full bg-[#FEF9C3] px-4 text-xs font-semibold text-[#111111]"
          >
            {t.loadDemoData}
          </button>
        </section>
      )}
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

      {/* Multi-Wallet Manager Modal */}
      <WalletsModal
        open={walletsOpen}
        onClose={() => setWalletsOpen(false)}
        language={language}
        currency={currency}
        hideBalances={hideBalances}
        wallets={wallets}
        walletBalances={walletBalances}
        onAddWallet={onAddWallet}
        onUpdateWallet={onUpdateWallet}
        onDeleteWallet={onDeleteWallet}
        onRestoreWallet={onRestoreWallet}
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

      {/* Bill Reminders Modal */}
      <BillsModal
        open={billsOpen}
        onClose={() => setBillsOpen(false)}
        language={language}
        currency={currency}
        bills={bills}
        categories={categories}
        wallets={wallets}
        onAddBill={onAddBill}
        onPayBill={onPayBill}
        onDeleteBill={onDeleteBill}
        onRestoreBill={onRestoreBill}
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
            <button
              type="submit"
              className="min-h-12 w-full rounded-full bg-[#111111] text-sm font-semibold text-white"
            >
              {t.saveBudgetBtn}
            </button>
          </form>
        </div>
      )}

      {/* More Actions ("Lainnya") Sheet with Safe Confirmation & Bulk Demo Delete */}
      {moreOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 pb-24 sm:items-center sm:pb-4">
          <div className="w-full max-w-lg space-y-3 rounded-3xl bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#111111]">{t.moreTitle}</h2>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setConfirmAction(null);
                }}
                aria-label={t.closeAria}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {confirmAction === 'loadDemo' ? (
              <div className="space-y-3 rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-4">
                <p className="text-sm font-bold text-[#111111]">{t.confirmLoadDemoTitle}</p>
                <p className="text-xs text-[#666666]">{t.confirmLoadDemoSub}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="min-h-11 flex-1 rounded-full border border-[#E5E5E0] bg-white text-xs font-semibold text-[#666666]"
                  >
                    {t.cancelBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onLoadDemo();
                      setConfirmAction(null);
                      setMoreOpen(false);
                    }}
                    className="min-h-11 flex-1 rounded-full bg-[#111111] text-xs font-semibold text-white"
                  >
                    {t.loadDemoTitle}
                  </button>
                </div>
              </div>
            ) : confirmAction === 'clearDemo' ? (
              <div className="space-y-3 rounded-2xl border border-[#C4271B]/25 bg-[#FEF3F2] p-4">
                <p className="text-sm font-bold text-[#C4271B]">{t.clearDemoConfirmTitle}</p>
                <p className="text-xs text-[#404040]">{t.clearDemoConfirmSub}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="min-h-11 flex-1 rounded-full border border-[#E5E5E0] bg-white text-xs font-semibold text-[#666666]"
                  >
                    {t.cancelBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearDemo();
                      setConfirmAction(null);
                      setMoreOpen(false);
                    }}
                    className="min-h-11 flex-1 rounded-full bg-[#C4271B] text-xs font-semibold text-white"
                  >
                    {t.confirmDeleteBtn}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    setWalletsOpen(true);
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[#E5E5E0] bg-white p-3.5 text-left hover:border-[#111111]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF9C3] text-[#111111]">
                    <Wallet className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#111111]">
                      {isId ? 'Kelola Multi-Dompet' : 'Manage Wallets'}
                    </p>
                    <p className="text-xs text-[#666666]">
                      {wallets.length} {isId ? 'dompet aktif' : 'active wallets'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    setCatBudgetsOpen(true);
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[#E5E5E0] bg-white p-3.5 text-left hover:border-[#111111]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF9C3] text-[#111111]">
                    <Layers className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#111111]">
                      {isId ? 'Anggaran per Kategori' : 'Category Budgets'}
                    </p>
                    <p className="text-xs text-[#666666]">
                      {isId ? 'Atur limit pengeluaran per kategori' : 'Set monthly limits per category'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    setBillsOpen(true);
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[#E5E5E0] bg-white p-3.5 text-left hover:border-[#111111]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF9C3] text-[#111111]">
                    <CalendarClock className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#111111]">
                      {isId ? 'Pengingat Tagihan' : 'Bill Reminders'}
                    </p>
                    <p className="text-xs text-[#666666]">
                      {unpaidBills.length} {isId ? 'tagihan menunggu bulan ini' : 'bills due this month'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    openBudgetModal();
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[#E5E5E0] bg-white p-3.5 text-left hover:border-[#111111]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF9C3] text-[#111111]">
                    <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#111111]">{t.editBudgetTitle}</p>
                    <p className="text-xs text-[#666666]">
                      {formatMoney(monthlyBudget, currency, hideBalances, language)}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmAction('loadDemo')}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[#E5E5E0] bg-white p-3.5 text-left hover:border-[#111111]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF9C3] text-[#111111]">
                    <Database className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#111111]">{t.loadDemoTitle}</p>
                    <p className="text-xs text-[#666666]">{t.loadDemoSub}</p>
                  </div>
                </button>

                {hasDemoData && (
                  <button
                    type="button"
                    onClick={() => setConfirmAction('clearDemo')}
                    className="flex w-full items-center gap-3 rounded-2xl border border-[#C4271B]/25 bg-[#FEF3F2] p-3.5 text-left"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#C4271B]">
                      <Trash2 className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#C4271B]">{t.clearDemoTitle}</p>
                      <p className="text-xs text-[#404040]">{t.clearDemoSub}</p>
                    </div>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
