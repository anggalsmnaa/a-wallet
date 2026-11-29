import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Lightbulb } from 'lucide-react';
import type {
  AppCurrency,
  AppLanguage,
  PentyCategory,
  PentyTransaction,
} from '../types/penty';
import { formatMoney, formatShortMoney, useT } from '../i18n/translations';
import { formatMonthTitle, getMonthKey, getTodayISO } from '../utils/format';

interface InsightsScreenProps {
  language: AppLanguage;
  currency: AppCurrency;
  hideBalances: boolean;
  categories: PentyCategory[];
  transactions: PentyTransaction[];
}

export function InsightsScreen({
  language,
  currency,
  hideBalances,
  categories,
  transactions,
}: InsightsScreenProps) {
  const t = useT(language);
  const [period, setPeriod] = useState<'week' | 'month' | 'year'>('month');
  const [viewMode, setViewMode] = useState<'chart' | 'list'>('chart');
  const [monthOffset, setMonthOffset] = useState(0);

  const activeMonthKey = useMemo(() => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + monthOffset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }, [monthOffset]);

  const filteredExpenses = useMemo(() => {
    const now = new Date();
    return transactions.filter((tx) => {
      if (tx.type !== 'expense') return false;
      if (period === 'month') return getMonthKey(tx.date) === activeMonthKey;
      if (period === 'year') return tx.date.startsWith(activeMonthKey.slice(0, 4));
      const txDate = new Date(tx.date);
      const diffDays = (now.getTime() - txDate.getTime()) / 86400000;
      return diffDays >= 0 && diffDays <= 7;
    });
  }, [transactions, period, activeMonthKey]);

  const totalSpent = useMemo(
    () => filteredExpenses.reduce((acc, tx) => acc + tx.amount, 0),
    [filteredExpenses]
  );

  const breakdown = useMemo(() => {
    return categories
      .filter((c) => c.type === 'expense')
      .map((c) => {
        const spent = filteredExpenses
          .filter((tx) => tx.categoryId === c.id)
          .reduce((a, b) => a + b.amount, 0);
        const pct = totalSpent > 0 ? Math.round((spent / totalSpent) * 100) : 0;
        return { ...c, spent, pct };
      })
      .filter((c) => c.spent > 0)
      .sort((a, b) => b.spent - a.spent);
  }, [categories, filteredExpenses, totalSpent]);

  // Build SVG donut segments
  const donutSegments = useMemo(() => {
    const r = 52;
    const circ = 2 * Math.PI * r;
    let accOffset = 0;
    return breakdown.map((item) => {
      const len = totalSpent > 0 ? (item.spent / totalSpent) * circ : 0;
      const seg = {
        ...item,
        dashArray: `${len} ${circ - len}`,
        dashOffset: -accOffset,
      };
      accOffset += len;
      return seg;
    });
  }, [breakdown, totalSpent]);

  // 6-month bar chart data
  const monthlyBars = useMemo(() => {
    const bars: { key: string; label: string; amount: number; active: boolean }[] = [];
    const base = new Date();
    base.setDate(1);
    for (let i = 5; i >= 0; i--) {
      const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = new Intl.DateTimeFormat(t.isId ? 'id-ID' : 'en-US', { month: 'short' }).format(d);
      const amount = transactions
        .filter((tx) => tx.type === 'expense' && getMonthKey(tx.date) === key)
        .reduce((a, b) => a + b.amount, 0);
      bars.push({ key, label, amount, active: key === activeMonthKey });
    }
    const max = Math.max(1, ...bars.map((b) => b.amount));
    return { bars, max };
  }, [transactions, activeMonthKey, t.isId]);

  const topCategory = breakdown[0];
  const daysElapsed = Math.max(1, new Date(getTodayISO()).getDate());

  return (
    <div className="space-y-5 pb-4">
      <header className="pt-2">
        <h1 className="text-2xl font-bold text-[#1C1B1B]">{t.insightsTitle}</h1>
        <p className="text-xs text-[#5A665F]">{t.insightsSub}</p>
      </header>

      {/* Period Selector */}
      <div className="grid grid-cols-3 gap-1 rounded-full bg-[#F5F7F6] p-1">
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
              period === p.id ? 'bg-[#047857] text-white' : 'text-[#5A665F]'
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
            aria-label="Bulan sebelumnya"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E3E8E5] bg-[#F5F7F6]"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="text-sm font-bold text-[#1C1B1B]">{formatMonthTitle(activeMonthKey)}</span>
          <button
            type="button"
            onClick={() => setMonthOffset((m) => Math.min(0, m + 1))}
            disabled={monthOffset >= 0}
            aria-label="Bulan berikutnya"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E3E8E5] bg-[#F5F7F6] disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Total Spent Hero Card */}
      <section className="rounded-3xl bg-[#047857] p-5 text-white">
        <p className="text-xs font-medium text-white/80">
          {t.isId ? 'Total pengeluaran' : 'Total spent'}
        </p>
        <p className="mt-1 text-[28px] font-bold tabular-nums">
          {formatMoney(totalSpent, currency, hideBalances)}
        </p>
        <p className="mt-2 text-xs text-white/80">
          {t.isId ? 'Rata-rata' : 'About'}{' '}
          {formatShortMoney(Math.round(totalSpent / daysElapsed), currency, hideBalances)}{' '}
          {t.isId ? `/ hari · ${daysElapsed} hari berjalan` : `a day · ${daysElapsed} days so far`}
        </p>
      </section>

      {/* Top Insight Yellow Banner (Penty) */}
      {topCategory && (
        <div className="flex items-start gap-3 rounded-2xl border border-[#DEB223]/50 bg-[#FCF4DA] p-4">
          <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-[#CC6F2C]" aria-hidden="true" />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#CC6F2C]">
              TOP INSIGHT
            </p>
            <p className="mt-0.5 text-xs font-medium text-[#1C1B1B]">
              {t.isId
                ? `Pengeluaran terbesarmu ada di ${topCategory.nameId} (${topCategory.pct}% dari total pengeluaran).`
                : `Your biggest spending category is ${topCategory.name} (${topCategory.pct}% of total spending).`}
            </p>
          </div>
        </div>
      )}

      {/* By Category Donut Chart / List View */}
      <section className="rounded-2xl border border-[#E3E8E5] bg-white p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#1C1B1B]">{t.spendingByCategory}</h2>
          <div className="flex rounded-full bg-[#F5F7F6] p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('chart')}
              className={`rounded-full px-3 py-1 ${
                viewMode === 'chart' ? 'bg-[#047857] text-white' : 'text-[#5A665F]'
              }`}
            >
              {t.chartView}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`rounded-full px-3 py-1 ${
                viewMode === 'list' ? 'bg-[#047857] text-white' : 'text-[#5A665F]'
              }`}
            >
              {t.listView}
            </button>
          </div>
        </div>

        {breakdown.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#5A665F]">
            {t.isId ? 'Belum ada pengeluaran pada periode ini.' : 'No expenses in this period yet.'}
          </p>
        ) : viewMode === 'chart' ? (
          <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
            <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
              <svg className="h-36 w-36 -rotate-90" viewBox="0 0 140 140">
                <circle cx="70" cy="70" r="52" fill="none" stroke="#F5F7F6" strokeWidth="18" />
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
                <p className="text-base font-bold text-[#1C1B1B]">{breakdown.length}</p>
                <p className="text-[10px] text-[#5A665F]">{t.isId ? 'kategori' : 'categories'}</p>
              </div>
            </div>

            <div className="w-full space-y-2">
              {breakdown.map((item) => (
                <div key={item.id} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-[#3E4943]">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                    <span>{t.isId ? item.nameId : item.name}</span>
                  </span>
                  <span className="font-bold tabular-nums text-[#1C1B1B]">{item.pct}%</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {breakdown.map((item) => (
              <div key={item.id}>
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-[#1C1B1B]">
                    {t.isId ? item.nameId : item.name}
                  </span>
                  <span className="font-bold tabular-nums text-[#1C1B1B]">
                    {formatMoney(item.spent, currency, hideBalances)}{' '}
                    <span className="font-normal text-[#5A665F]">({item.pct}%)</span>
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#F5F7F6]">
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

      {/* Monthly Bar Chart */}
      <section className="rounded-2xl border border-[#E3E8E5] bg-white p-4">
        <h2 className="text-sm font-bold text-[#1C1B1B]">
          {t.isId ? 'Perbandingan 6 bulan terakhir' : 'Last 6 months comparison'}
        </h2>
        <div className="mt-4 flex h-32 items-end justify-between gap-2 px-1">
          {monthlyBars.bars.map((bar) => {
            const heightPct = Math.max(8, Math.round((bar.amount / monthlyBars.max) * 100));
            return (
              <div key={bar.key} className="flex flex-1 flex-col items-center gap-1.5">
                <div className="flex h-24 w-full items-end justify-center">
                  <div
                    className={`w-full max-w-8 rounded-t-lg transition-all ${
                      bar.active ? 'bg-[#047857]' : 'bg-[#E3E8E5]'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <span className={`text-[11px] font-semibold ${bar.active ? 'text-[#047857]' : 'text-[#5A665F]'}`}>
                  {bar.label}
                </span>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
