import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Lightbulb } from 'lucide-react';
import type {
  AppCurrency,
  AppLanguage,
  PentyCategory,
  PentyGoal,
  PentyTransaction,
  PentyWallet,
} from '../types/penty';
import {
  formatMoney,
  formatShortMoney,
  getCategoryName,
  useT,
} from '../i18n/translations';
import { formatMonthTitle, getMonthKey, getTodayISO } from '../utils/format';

interface InsightsScreenProps {
  language: AppLanguage;
  currency: AppCurrency;
  hideBalances: boolean;
  categories: PentyCategory[];
  wallets?: PentyWallet[];
  goals?: PentyGoal[];
  transactions: PentyTransaction[];
}

export function InsightsScreen({
  language,
  currency,
  hideBalances,
  categories,
  wallets = [],
  goals = [],
  transactions,
}: InsightsScreenProps) {
  const t = useT(language);
  const isId = language === 'id';
  const [analysisType, setAnalysisType] = useState<'expense' | 'income'>('expense');
  const [period, setPeriod] = useState<'week' | 'month' | 'year'>('month');
  const [viewMode, setViewMode] = useState<'chart' | 'list'>('chart');
  const [monthOffset, setMonthOffset] = useState(0);

  const activeMonthKey = useMemo(() => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + monthOffset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }, [monthOffset]);

  const prevMonthKey = useMemo(() => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + monthOffset - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }, [monthOffset]);

  const periodTx = useMemo(() => {
    const now = new Date();
    return transactions.filter((tx) => {
      if (period === 'month') return getMonthKey(tx.date) === activeMonthKey;
      if (period === 'year') return tx.date.startsWith(activeMonthKey.slice(0, 4));
      const txDate = new Date(tx.date);
      const diffDays = (now.getTime() - txDate.getTime()) / 86400000;
      return diffDays >= 0 && diffDays <= 7;
    });
  }, [transactions, period, activeMonthKey]);

  const filteredTx = useMemo(
    () => periodTx.filter((tx) => tx.type === analysisType),
    [periodTx, analysisType]
  );

  const totalAmount = useMemo(
    () => filteredTx.reduce((acc, tx) => acc + tx.amount, 0),
    [filteredTx]
  );

  const periodIncome = useMemo(
    () => periodTx.filter((tx) => tx.type === 'income').reduce((a, b) => a + b.amount, 0),
    [periodTx]
  );

  const periodExpense = useMemo(
    () => periodTx.filter((tx) => tx.type === 'expense').reduce((a, b) => a + b.amount, 0),
    [periodTx]
  );

  const prevMonthAmount = useMemo(
    () =>
      transactions
        .filter((tx) => tx.type === analysisType && getMonthKey(tx.date) === prevMonthKey)
        .reduce((a, b) => a + b.amount, 0),
    [transactions, analysisType, prevMonthKey]
  );

  const savingsRate = useMemo(() => {
    if (periodIncome <= 0) return null;
    return Math.round(((periodIncome - periodExpense) / periodIncome) * 100);
  }, [periodIncome, periodExpense]);

  const breakdown = useMemo(() => {
    return categories
      .filter((c) => c.type === analysisType || c.type === 'both')
      .map((c) => {
        const spent = filteredTx
          .filter((tx) => tx.categoryId === c.id)
          .reduce((a, b) => a + b.amount, 0);
        const pct = totalAmount > 0 ? Math.round((spent / totalAmount) * 100) : 0;
        return { ...c, spent, pct };
      })
      .filter((c) => c.spent > 0)
      .sort((a, b) => b.spent - a.spent);
  }, [categories, analysisType, filteredTx, totalAmount]);

  // Build SVG donut segments
  const donutSegments = useMemo(() => {
    const r = 52;
    const circ = 2 * Math.PI * r;
    let accOffset = 0;
    return breakdown.map((item) => {
      const len = totalAmount > 0 ? (item.spent / totalAmount) * circ : 0;
      const seg = {
        ...item,
        dashArray: `${len} ${circ - len}`,
        dashOffset: -accOffset,
      };
      accOffset += len;
      return seg;
    });
  }, [breakdown, totalAmount]);

  // 6-month bar chart data
  const monthlyBars = useMemo(() => {
    const bars: { key: string; label: string; amount: number; active: boolean }[] = [];
    const base = new Date();
    base.setDate(1);
    for (let i = 5; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = new Intl.DateTimeFormat(t.locale, { month: 'short' }).format(d);
      const amount = transactions
        .filter((tx) => tx.type === analysisType && getMonthKey(tx.date) === key)
        .reduce((a, b) => a + b.amount, 0);
      bars.push({ key, label, amount, active: key === activeMonthKey });
    }
    const max = Math.max(1, ...bars.map((b) => b.amount));
    return { bars, max };
  }, [transactions, analysisType, activeMonthKey, t.locale]);

  // 6-month Net Worth / Asset Trend
  const assetTrend = useMemo(() => {
    const initialSum = wallets.reduce((acc, w) => acc + w.initialBalance, 0);
    const goalSavedSum = goals.reduce((acc, g) => acc + g.savedAmount, 0);
    const points: { key: string; label: string; value: number }[] = [];
    const base = new Date();
    base.setDate(1);
    for (let i = 5; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = new Intl.DateTimeFormat(t.locale, { month: 'short' }).format(d);
      const netCashflowUpToMonth = transactions
        .filter((tx) => tx.type !== 'transfer' && getMonthKey(tx.date) <= key)
        .reduce((acc, tx) => acc + (tx.type === 'income' ? tx.amount : -tx.amount), 0);
      const value = initialSum + netCashflowUpToMonth + (i === 0 ? goalSavedSum : 0);
      points.push({ key, label, value });
    }
    const vals = points.map((p) => p.value);
    const min = Math.min(0, ...vals);
    const max = Math.max(1, ...vals);
    const range = Math.max(1, max - min);
    return { points, min, max, range };
  }, [wallets, goals, transactions, t.locale]);

  const topCategory = breakdown[0];
  const daysElapsed = Math.max(1, new Date(getTodayISO()).getDate());

  const smartInsight = useMemo(() => {
    const parts: string[] = [];
    if (period === 'month' && prevMonthAmount > 0 && totalAmount > 0) {
      const diffPct = Math.round(((totalAmount - prevMonthAmount) / prevMonthAmount) * 100);
      if (diffPct > 0) {
        parts.push(`+${diffPct}% ${t.vsLastMonthHigher}`);
      } else if (diffPct < 0) {
        parts.push(`${diffPct}% ${t.vsLastMonthLower}`);
      }
    }
    if (savingsRate !== null) {
      parts.push(
        savingsRate >= 20
          ? `${t.savingsRateLabel}: ${savingsRate}% — ${t.savingsRateGood}`
          : `${t.savingsRateLabel}: ${savingsRate}%`
      );
    }
    if (topCategory) {
      parts.push(
        `${getCategoryName(topCategory, language)} (${topCategory.pct}% · ${formatShortMoney(
          topCategory.spent,
          currency,
          hideBalances,
          language
        )})`
      );
    }
    return parts.join(' · ');
  }, [
    period,
    prevMonthAmount,
    totalAmount,
    savingsRate,
    topCategory,
    t.vsLastMonthHigher,
    t.vsLastMonthLower,
    t.savingsRateLabel,
    t.savingsRateGood,
    language,
    currency,
    hideBalances,
  ]);

  return (
    <div className="space-y-5 pb-4">
      <header className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#111111]">{t.insightsTitle}</h1>
          <p className="text-xs text-[#666666]">{t.insightsSub}</p>
        </div>

        {/* Expense / Income Analysis Toggle */}
        <div className="grid grid-cols-2 gap-1 rounded-full border border-[#E5E5E0] bg-[#F7F7F5] p-1 sm:w-64">
          <button
            type="button"
            onClick={() => setAnalysisType('expense')}
            className={`min-h-9 rounded-full px-3 text-xs font-semibold transition-colors ${
              analysisType === 'expense' ? 'bg-[#111111] text-white' : 'text-[#666666]'
            }`}
          >
            {t.expenses}
          </button>
          <button
            type="button"
            onClick={() => setAnalysisType('income')}
            className={`min-h-9 rounded-full px-3 text-xs font-semibold transition-colors ${
              analysisType === 'income' ? 'bg-[#FACC15] text-[#111111]' : 'text-[#666666]'
            }`}
          >
            {t.income}
          </button>
        </div>
      </header>

      {/* Period Selector */}
      <div className="grid grid-cols-3 gap-1 rounded-full bg-[#F7F7F5] p-1">
        {(
          [
            { id: 'week', label: t.week },
            { id: 'month', label: t.month },
            { id: 'year', label: t.year },
          ] as const
        ).map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPeriod(p.id)}
            className={`min-h-10 rounded-full text-xs font-semibold transition-colors ${
              period === p.id ? 'bg-[#111111] text-white' : 'text-[#666666]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Month Navigator */}
      {period === 'month' && (
        <div className="flex items-center justify-between px-2">
          <button
            type="button"
            onClick={() => setMonthOffset((m) => m - 1)}
            aria-label={t.prevMonthAria}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E5E0] bg-[#F7F7F5]"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="text-sm font-bold text-[#111111]">{formatMonthTitle(activeMonthKey, language)}</span>
          <button
            type="button"
            onClick={() => setMonthOffset((m) => Math.min(0, m + 1))}
            disabled={monthOffset >= 0}
            aria-label={t.nextMonthAria}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E5E0] bg-[#F7F7F5] disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Total Hero Card */}
      <section className="rounded-3xl bg-[#111111] p-5 text-white">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-white/80">
              {analysisType === 'expense' ? t.totalSpent : t.totalIncomeLabel}
            </p>
            <p className="mt-1 text-[28px] font-bold tabular-nums">
              {formatMoney(totalAmount, currency, hideBalances, language)}
            </p>
          </div>
          {savingsRate !== null && (
            <div className="rounded-2xl bg-[#FACC15] px-3 py-1.5 text-right text-[#111111]">
              <p className="text-[10px] font-bold uppercase tracking-wider">{t.savingsRateLabel}</p>
              <p className="text-sm font-extrabold tabular-nums">{savingsRate}%</p>
            </div>
          )}
        </div>
        <p className="mt-2 text-xs text-white/80">
          {t.aboutWord}{' '}
          {formatShortMoney(Math.round(totalAmount / daysElapsed), currency, hideBalances, language)}{' '}
          {t.perDaySuffix} · {daysElapsed} {t.daysSoFarSuffix}
        </p>
      </section>

      {/* Actionable Top Insight Yellow Banner */}
      {smartInsight && (
        <div className="flex items-start gap-3 rounded-2xl border border-[#FACC15]/50 bg-[#FEF9C3] p-4">
          <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-[#CC6F2C]" aria-hidden="true" />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#CC6F2C]">
              {t.topInsightBadge}
            </p>
            <p className="mt-0.5 text-xs font-medium leading-relaxed text-[#111111]">
              {smartInsight}
            </p>
          </div>
        </div>
      )}

      {/* Responsive 2-column grid on desktop */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* By Category Donut Chart / List View */}
        <section className="rounded-2xl border border-[#E5E5E0] bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#111111]">
              {analysisType === 'expense' ? t.spendingByCategory : t.incomeByCategory}
            </h2>
            <div className="flex rounded-full bg-[#F7F7F5] p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setViewMode('chart')}
                className={`rounded-full px-3 py-1 ${
                  viewMode === 'chart' ? 'bg-[#111111] text-white' : 'text-[#666666]'
                }`}
              >
                {t.chartView}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`rounded-full px-3 py-1 ${
                  viewMode === 'list' ? 'bg-[#111111] text-white' : 'text-[#666666]'
                }`}
              >
                {t.listView}
              </button>
            </div>
          </div>

          {breakdown.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#666666]">
              {analysisType === 'expense' ? t.noExpensesPeriod : t.noIncomePeriod}
            </p>
          ) : viewMode === 'chart' ? (
            <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
              <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
                <svg className="h-36 w-36 -rotate-90" viewBox="0 0 140 140">
                  <circle cx="70" cy="70" r="52" fill="none" stroke="#F7F7F5" strokeWidth="18" />
                  {donutSegments.map((seg) => (
                    <circle
                      key={seg.id}
                      cx="70"
                      cy="70"
                      r="52"
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="18"
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                    />
                  ))}
                </svg>
                <div className="absolute text-center">
                  <p className="text-base font-bold text-[#111111]">{breakdown.length}</p>
                  <p className="text-[10px] text-[#666666]">{t.categoriesWord}</p>
                </div>
              </div>

              <div className="w-full space-y-2">
                {breakdown.map((item) => (
                  <div key={item.id} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-[#404040]">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                      <span>{getCategoryName(item, language)}</span>
                    </span>
                    <span className="font-bold tabular-nums text-[#111111]">{item.pct}%</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {breakdown.map((item) => (
                <div key={item.id}>
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-[#111111]">
                      {getCategoryName(item, language)}
                    </span>
                    <span className="font-bold tabular-nums text-[#111111]">
                      {formatMoney(item.spent, currency, hideBalances, language)}{' '}
                      <span className="font-normal text-[#666666]">({item.pct}%)</span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#F7F7F5]">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${item.pct}%`, backgroundColor: item.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Monthly Bar Chart with Value Labels */}
        <section className="rounded-2xl border border-[#E5E5E0] bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#111111]">{t.last6Months}</h2>
            <span className="text-[11px] font-semibold text-[#666666]">
              {analysisType === 'expense' ? t.expenses : t.income}
            </span>
          </div>
          <div className="mt-4 flex h-40 items-end justify-between gap-2 px-1">
            {monthlyBars.bars.map((bar) => {
              const heightPct = bar.amount > 0 ? Math.max(12, Math.round((bar.amount / monthlyBars.max) * 100)) : 6;
              return (
                <div key={bar.key} className="flex flex-1 flex-col items-center gap-1">
                  <span
                    className={`truncate text-[10px] font-bold tabular-nums ${
                      bar.amount > 0 ? (bar.active ? 'text-[#111111]' : 'text-[#666666]') : 'text-[#B0B0A8]'
                    }`}
                  >
                    {bar.amount > 0
                      ? formatShortMoney(bar.amount, currency, hideBalances, language)
                      : '–'}
                  </span>
                  <div className="flex h-24 w-full items-end justify-center">
                    <div
                      className={`w-full max-w-9 rounded-t-lg transition-all ${
                        bar.active
                          ? analysisType === 'income'
                            ? 'bg-[#FACC15]'
                            : 'bg-[#111111]'
                          : 'bg-[#E5E5E0]'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className={`text-[11px] font-semibold ${bar.active ? 'text-[#111111]' : 'text-[#666666]'}`}>
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* 6-Month Net Worth / Asset Trend Chart */}
      <section className="rounded-2xl border border-[#E5E5E0] bg-white p-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-[#111111]">
              {isId ? 'Tren Kekayaan Bersih (6 Bulan)' : 'Net Worth & Asset Trend (6 Months)'}
            </h2>
            <p className="text-[11px] text-[#666666]">
              {isId ? 'Saldo dompet + tabungan target' : 'Wallet balances + goal savings'}
            </p>
          </div>
          <span className="rounded-full bg-[#FEF9C3] px-3 py-1 text-xs font-bold tabular-nums text-[#111111]">
            {formatShortMoney(
              assetTrend.points[assetTrend.points.length - 1]?.value ?? 0,
              currency,
              hideBalances,
              language
            )}
          </span>
        </div>

        <div className="mt-4">
          {(() => {
            const w = 520;
            const h = 130;
            const padX = 28;
            const padY = 18;
            const coords = assetTrend.points.map((pt, idx) => {
              const x = padX + (idx * (w - padX * 2)) / Math.max(1, assetTrend.points.length - 1);
              const y =
                h -
                padY -
                ((pt.value - assetTrend.min) / assetTrend.range) * (h - padY * 2);
              return { ...pt, x, y };
            });
            const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
            const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${h - padY} L ${coords[0].x} ${h - padY} Z`;
            return (
              <>
                <svg viewBox={`0 0 ${w} ${h}`} className="h-32 w-full overflow-visible">
                  <defs>
                    <linearGradient id="tallyo-asset-grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FACC15" stopOpacity="0.45" />
                      <stop offset="100%" stopColor="#FEF9C3" stopOpacity="0.05" />
                    </linearGradient>
                  </defs>
                  <path d={areaPath} fill="url(#tallyo-asset-grad)" />
                  <path d={linePath} fill="none" stroke="#111111" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                  {coords.map((c) => (
                    <g key={c.key}>
                      <circle cx={c.x} cy={c.y} r="4.5" fill="#FACC15" stroke="#111111" strokeWidth="2" />
                    </g>
                  ))}
                </svg>
                <div className="mt-1 grid grid-cols-6 text-center">
                  {coords.map((c) => (
                    <div key={c.key}>
                      <p className="truncate text-[10px] font-bold tabular-nums text-[#111111]">
                        {formatShortMoney(c.value, currency, hideBalances, language)}
                      </p>
                      <p className="text-[11px] font-semibold text-[#666666]">{c.label}</p>
                    </div>
                  ))}
                </div>
              </>
            );
          })()}
        </div>
      </section>
    </div>
  );
}
