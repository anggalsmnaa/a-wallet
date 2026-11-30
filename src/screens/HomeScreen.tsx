import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  ChevronRight,
  Database,
  Eye,
  EyeOff,
  MoreHorizontal,
  PieChart,
  Plus,
  SlidersHorizontal,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppCurrency,
  AppLanguage,
  PentyCategory,
  PentyGoal,
  PentyTransaction,
  PentyUser,
} from '../types/penty';
import {
  formatMoney,
  formatShortMoney,
  getCategoryName,
  getDefaultMonthlyBudget,
  getNumberLocale,
  useT,
} from '../i18n/translations';
import { getMonthKey, getTodayISO, formatMonthTitle } from '../utils/format';
import { buildNotifications, NotificationsModal } from '../components/NotificationsModal';

interface HomeScreenProps {
  language: AppLanguage;
  currency: AppCurrency;
  user: PentyUser | null;
  balance: number;
  monthlyBudget: number;
  hideBalances: boolean;
  hasDemoData: boolean;
  categories: PentyCategory[];
  transactions: PentyTransaction[];
  goals: PentyGoal[];
  onToggleHide: () => void;
  onOpenAdd: () => void;
  onGoTab: (tab: 'home' | 'history' | 'goals' | 'insights' | 'profile') => void;
  onSetBudget: (amount: number) => void;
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
  categories,
  transactions,
  goals,
  onToggleHide,
  onOpenAdd,
  onGoTab,
  onSetBudget,
  onLoadDemo,
  onClearDemo,
}: HomeScreenProps) {
  const t = useT(language);
  const numLocale = getNumberLocale(currency, language);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifReadSignature, setNotifReadSignature] = useState('');
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [budgetDraft, setBudgetDraft] = useState('');
  const [moreOpen, setMoreOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'loadDemo' | 'clearDemo' | null>(null);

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
  const activeNotifs = buildNotifications(language, currency, monthlyBudget, monthExpense, goals);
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
    <div className="space-y-5 pb-4">
      {/* Top Header */}
      <header className="flex items-center justify-between pt-2">
        <button
          type="button"
          onClick={() => onGoTab('profile')}
          className="flex items-center gap-3 text-left"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E8F5EF] text-sm font-bold text-[#047857]">
            {initials}
          </span>
          <div>
            <p className="text-xs text-[#5A665F]">{t.greeting}</p>
            <h1 className="text-lg font-bold leading-tight text-[#1C1B1B]">{firstName}</h1>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setNotifOpen(true)}
          aria-label={t.notificationsTitle}
          className="relative flex h-11 w-11 items-center justify-center rounded-full border border-[#E3E8E5] bg-[#F5F7F6] text-[#1C1B1B]"
        >
          <Bell className="h-5 w-5" aria-hidden="true" />
          {hasUnreadNotif && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#C4271B]" />}
        </button>
      </header>

      {/* Total Balance Hero Card (Penty Signature #047857 + Gold Curve Accent) */}
      <section className="relative overflow-hidden rounded-3xl bg-[#047857] p-5 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[#065F46]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-4 top-6 h-16 w-16 rounded-full border-4 border-[#DEB223]/40"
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
          <div className="rounded-2xl bg-[#065F46]/90 p-3">
            <div className="flex items-center gap-1 text-[11px] text-white/80">
              <ArrowDownLeft className="h-3.5 w-3.5 text-[#E8F5EF]" aria-hidden="true" />
              <span>
                {t.income} · {shortMonth}
              </span>
            </div>
            <p className="mt-1 text-sm font-bold tabular-nums">
              +{formatShortMoney(monthIncome, currency, hideBalances, language)}
            </p>
          </div>

          <div className="rounded-2xl bg-[#065F46]/90 p-3">
            <div className="flex items-center gap-1 text-[11px] text-white/80">
              <ArrowUpRight className="h-3.5 w-3.5 text-[#FCF4DA]" aria-hidden="true" />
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
          <span className="flex h-13 w-13 items-center justify-center rounded-full bg-[#047857] text-white hover:bg-[#065F46]">
            <Plus className="h-6 w-6" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold text-[#1C1B1B]">{t.add}</span>
        </button>

        <button type="button" onClick={() => onGoTab('insights')} className="flex flex-col items-center gap-1.5">
          <span className="flex h-13 w-13 items-center justify-center rounded-full border border-[#E3E8E5] bg-[#F5F7F6] text-[#1C1B1B] hover:border-[#047857]">
            <PieChart className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold text-[#3E4943]">{t.tabInsights}</span>
        </button>

        <button type="button" onClick={() => onGoTab('goals')} className="flex flex-col items-center gap-1.5">
          <span className="flex h-13 w-13 items-center justify-center rounded-full border border-[#E3E8E5] bg-[#F5F7F6] text-[#1C1B1B] hover:border-[#047857]">
            <Target className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold text-[#3E4943]">{t.tabGoals}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setConfirmAction(null);
            setMoreOpen(true);
          }}
          className="flex flex-col items-center gap-1.5"
        >
          <span className="flex h-13 w-13 items-center justify-center rounded-full border border-[#E3E8E5] bg-[#F5F7F6] text-[#1C1B1B] hover:border-[#047857]">
            <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-xs font-semibold text-[#3E4943]">{t.more}</span>
        </button>
      </section>

      {/* Monthly Budget Card */}
      {monthlyBudget > 0 ? (
        <section className="rounded-2xl border border-[#E3E8E5] bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1C1B1B]">
              {t.budgetWord} · {formatMonthTitle(currentMonth, language)}
            </h2>
            <button
              type="button"
              onClick={openBudgetModal}
              className="text-xs font-semibold text-[#047857]"
            >
              {t.details}
            </button>
          </div>
          <p className="mt-2 text-sm font-bold tabular-nums text-[#1C1B1B]">
            {formatMoney(monthExpense, currency, hideBalances, language)}{' '}
            <span className="font-normal text-[#5A665F]">
              {t.ofWord} {formatMoney(monthlyBudget, currency, hideBalances, language)}
            </span>
          </p>
          <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#F5F7F6]">
            <div
              className={`h-full rounded-full transition-all ${
                budgetPct >= 100 ? 'bg-[#C4271B]' : budgetPct >= 80 ? 'bg-[#DEB223]' : 'bg-[#047857]'
              }`}
              style={{ width: `${budgetPct}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-[#5A665F]">
            {formatMoney(budgetLeft, currency, hideBalances, language)} {t.leftWord} · {daysLeft}{' '}
            {t.daysToGo}
          </p>
        </section>
      ) : (
        <button
          type="button"
          onClick={openBudgetModal}
          className="flex w-full items-center justify-between rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-4 text-left"
        >
          <div>
            <p className="text-sm font-bold text-[#1C1B1B]">{t.setFirstBudget}</p>
            <p className="mt-0.5 text-xs text-[#5A665F]">{t.setFirstBudgetSub}</p>
          </div>
          <ChevronRight className="h-5 w-5 text-[#047857]" aria-hidden="true" />
        </button>
      )}

      {/* Spending by Category Preview OR First-Day Empty State */}
      {byCategory.length > 0 ? (
        <section className="rounded-2xl border border-[#E3E8E5] bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1C1B1B]">{t.spendingByCategory}</h2>
            <button
              type="button"
              onClick={() => onGoTab('insights')}
              className="text-xs font-semibold text-[#047857]"
            >
              {t.thisMonth}
            </button>
          </div>

          {/* Multi-color stacked bar */}
          <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-[#F5F7F6]">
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
                <span className="flex min-w-0 items-center gap-1.5 text-[#3E4943]">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.color }} />
                  <span className="truncate">{getCategoryName(c, language)}</span>
                </span>
                <span className="shrink-0 font-bold tabular-nums text-[#1C1B1B]">
                  {formatShortMoney(c.spent, currency, hideBalances, language)}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-6 text-center">
          <p className="text-sm font-bold text-[#1C1B1B]">{t.noTxYet}</p>
          <p className="mt-1 text-xs text-[#5A665F]">{t.noTxSub}</p>
          <button
            type="button"
            onClick={() => {
              setConfirmAction('loadDemo');
              setMoreOpen(true);
            }}
            className="mt-4 min-h-10 rounded-full bg-[#E8F5EF] px-4 text-xs font-semibold text-[#047857]"
          >
            {t.loadDemoData}
          </button>
        </section>
      )}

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
        onMarkRead={() => setNotifReadSignature(notifSignature)}
        onGoProfile={() => onGoTab('profile')}
      />

      {/* Monthly Budget Detail & Editor Modal */}
      {budgetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 sm:items-center">
          <form onSubmit={handleSaveBudget} className="w-full max-w-lg space-y-4 rounded-3xl bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#1C1B1B]">{t.editBudgetTitle}</h2>
              <button
                type="button"
                onClick={() => setBudgetModalOpen(false)}
                aria-label={t.closeAria}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F5F7F6]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div>
              <label htmlFor="budget-input" className="mb-1.5 block text-xs font-semibold text-[#5A665F]">
                {t.monthlyBudgetLabel} ({currency})
              </label>
              <input
                id="budget-input"
                type="text"
                inputMode="numeric"
                required
                value={budgetDraft ? new Intl.NumberFormat(numLocale).format(Number(budgetDraft)) : ''}
                onChange={(e) => setBudgetDraft(e.target.value.replace(/\D/g, ''))}
                className="min-h-12 w-full rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] px-3.5 text-lg font-bold outline-none focus-visible:border-[#047857] focus-visible:bg-white"
              />
            </div>
            <button
              type="submit"
              className="min-h-12 w-full rounded-full bg-[#047857] text-sm font-semibold text-white"
            >
              {t.saveBudgetBtn}
            </button>
          </form>
        </div>
      )}

      {/* More Actions ("Lainnya") Sheet with Safe Confirmation & Bulk Demo Delete */}
      {moreOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 sm:items-center">
          <div className="w-full max-w-lg space-y-3 rounded-3xl bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#1C1B1B]">{t.moreTitle}</h2>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setConfirmAction(null);
                }}
                aria-label={t.closeAria}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F5F7F6]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {confirmAction === 'loadDemo' ? (
              <div className="space-y-3 rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-4">
                <p className="text-sm font-bold text-[#1C1B1B]">{t.confirmLoadDemoTitle}</p>
                <p className="text-xs text-[#5A665F]">{t.confirmLoadDemoSub}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="min-h-11 flex-1 rounded-full border border-[#E3E8E5] bg-white text-xs font-semibold text-[#5A665F]"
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
                    className="min-h-11 flex-1 rounded-full bg-[#047857] text-xs font-semibold text-white"
                  >
                    {t.loadDemoTitle}
                  </button>
                </div>
              </div>
            ) : confirmAction === 'clearDemo' ? (
              <div className="space-y-3 rounded-2xl border border-[#C4271B]/25 bg-[#FEF3F2] p-4">
                <p className="text-sm font-bold text-[#C4271B]">{t.clearDemoConfirmTitle}</p>
                <p className="text-xs text-[#3E4943]">{t.clearDemoConfirmSub}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmAction(null)}
                    className="min-h-11 flex-1 rounded-full border border-[#E3E8E5] bg-white text-xs font-semibold text-[#5A665F]"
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
                    openBudgetModal();
                  }}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[#E3E8E5] bg-white p-3.5 text-left hover:border-[#047857]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F5EF] text-[#047857]">
                    <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#1C1B1B]">{t.editBudgetTitle}</p>
                    <p className="text-xs text-[#5A665F]">
                      {formatMoney(monthlyBudget, currency, hideBalances, language)}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmAction('loadDemo')}
                  className="flex w-full items-center gap-3 rounded-2xl border border-[#E3E8E5] bg-white p-3.5 text-left hover:border-[#047857]"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F5EF] text-[#047857]">
                    <Database className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#1C1B1B]">{t.loadDemoTitle}</p>
                    <p className="text-xs text-[#5A665F]">{t.loadDemoSub}</p>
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
                      <p className="text-xs text-[#3E4943]">{t.clearDemoSub}</p>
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
