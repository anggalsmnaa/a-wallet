import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import type {
  AppCurrency,
  AppLanguage,
  PentyCategory,
  PentyTransaction,
} from '../types/penty';
import {
  formatMoney,
  formatShortMoney,
  getCategoryName,
  useT,
} from '../i18n/translations';
import { formatDateLabel, getMonthKey, getTodayISO } from '../utils/format';
import { CategoryIcon } from '../components/CategoryIcon';

interface HistoryScreenProps {
  language: AppLanguage;
  currency: AppCurrency;
  hideBalances: boolean;
  categories: PentyCategory[];
  transactions: PentyTransaction[];
  onDeleteTransaction: (id: string) => void;
  onRestoreTransaction: (tx: PentyTransaction) => void;
}

export function HistoryScreen({
  language,
  currency,
  hideBalances,
  categories,
  transactions,
  onDeleteTransaction,
  onRestoreTransaction,
}: HistoryScreenProps) {
  const t = useT(language);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [selectedTx, setSelectedTx] = useState<PentyTransaction | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [undoTx, setUndoTx] = useState<PentyTransaction | null>(null);

  useEffect(() => {
    if (!undoTx) return;
    const timer = setTimeout(() => setUndoTx(null), 5000);
    return () => clearTimeout(timer);
  }, [undoTx]);

  const catMap = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories]);
  const currentMonth = getMonthKey(getTodayISO());

  const monthTotals = useMemo(() => {
    let moneyIn = 0;
    let moneyOut = 0;
    for (const tx of transactions) {
      if (getMonthKey(tx.date) !== currentMonth) continue;
      if (tx.type === 'income') moneyIn += tx.amount;
      else moneyOut += tx.amount;
    }
    return { moneyIn, moneyOut };
  }, [transactions, currentMonth]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (filter !== 'all' && tx.type !== filter) return false;
      if (!q) return true;
      const cat = catMap[tx.categoryId];
      const catName = getCategoryName(cat, language).toLowerCase();
      return tx.note.toLowerCase().includes(q) || catName.includes(q);
    });
  }, [transactions, filter, query, catMap, language]);

  const searchNet = useMemo(
    () => filtered.reduce((acc, tx) => acc + (tx.type === 'income' ? tx.amount : -tx.amount), 0),
    [filtered]
  );

  const grouped = useMemo(() => {
    const map: Record<string, { items: PentyTransaction[]; net: number }> = {};
    for (const tx of filtered) {
      if (!map[tx.date]) map[tx.date] = { items: [], net: 0 };
      map[tx.date].items.push(tx);
      map[tx.date].net += tx.type === 'income' ? tx.amount : -tx.amount;
    }
    return Object.entries(map).sort(([a], [b]) => b.localeCompare(a));
  }, [filtered]);

  return (
    <div className="space-y-4 pb-4">
      <header className="flex items-center justify-between pt-2">
        <div>
          <h1 className="text-2xl font-bold text-[#111111]">{t.historyTitle}</h1>
          <p className="text-xs text-[#666666]">{t.historySub}</p>
        </div>
        <button
          type="button"
          onClick={() => setFilter((f) => (f === 'all' ? 'expense' : f === 'expense' ? 'income' : 'all'))}
          aria-label="Filter"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E5E5E0] bg-[#F7F7F5] text-[#111111]"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      </header>

      {/* Search Bar */}
      <search>
        <form onSubmit={(e) => e.preventDefault()} className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#666666]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            className={`min-h-12 w-full rounded-2xl border bg-[#F7F7F5] pl-10 pr-10 outline-none ${
              query ? 'border-[#111111] bg-white' : 'border-[#E5E5E0] focus-visible:border-[#111111] focus-visible:bg-white'
            }`}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </form>
      </search>

      {/* Filter Pills */}
      <div className="flex gap-2">
        {(
          [
            { id: 'all', label: t.all },
            { id: 'expense', label: t.expenses },
            { id: 'income', label: t.income },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setFilter(item.id)}
            className={`min-h-10 rounded-full px-4 text-xs font-semibold transition-colors ${
              filter === item.id
                ? 'bg-[#111111] text-white'
                : 'border border-[#E5E5E0] bg-[#F7F7F5] text-[#404040]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Summary Cards OR Search Result Summary */}
      {query ? (
        <div className="flex items-center justify-between rounded-2xl bg-[#F7F7F5] px-4 py-3 text-xs">
          <span className="font-semibold text-[#666666]">
            {filtered.length} {t.resultsWord}
          </span>
          <span className="font-bold tabular-nums text-[#111111]">
            {t.totalWord} {searchNet >= 0 ? '+' : ''}
            {formatMoney(searchNet, currency, hideBalances, language)}
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-3.5">
            <p className="text-xs text-[#666666]">{t.moneyIn}</p>
            <p className="mt-1 text-base font-bold tabular-nums text-[#111111]">
              +{formatShortMoney(monthTotals.moneyIn, currency, hideBalances, language)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-3.5">
            <p className="text-xs text-[#666666]">{t.moneyOut}</p>
            <p className="mt-1 text-base font-bold tabular-nums text-[#111111]">
              -{formatShortMoney(monthTotals.moneyOut, currency, hideBalances, language)}
            </p>
          </div>
        </div>
      )}

      {/* Grouped Transactions */}
      {grouped.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-8 text-center">
          <p className="text-sm font-bold text-[#111111]">{t.noMatchingTx}</p>
          <p className="mt-1 text-xs text-[#666666]">{t.noMatchingTxSub}</p>
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map(([date, group]) => (
            <div key={date} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#666666]">
                  {formatDateLabel(date, language)}
                </h2>
                <span
                  className={`text-xs font-bold tabular-nums ${
                    group.net >= 0 ? 'text-[#111111]' : 'text-[#666666]'
                  }`}
                >
                  {group.net >= 0 ? '+' : ''}
                  {formatShortMoney(group.net, currency, hideBalances, language)}
                </span>
              </div>

              <div className="space-y-2">
                {group.items.map((tx) => {
                  const cat = catMap[tx.categoryId];
                  const catLabel = getCategoryName(cat, language);
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => {
                        setConfirmDelete(false);
                        setSelectedTx(tx);
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#E5E5E0] bg-white p-3.5 text-left hover:border-[#111111]/40"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
                          style={{ backgroundColor: cat?.color ?? '#111111' }}
                        >
                          <CategoryIcon name={cat?.icon} className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-semibold text-[#111111]">
                            {tx.note || catLabel}
                          </p>
                          <p className="mt-0.5 text-xs text-[#666666]">
                            {catLabel} · {tx.time}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 font-bold tabular-nums ${
                          tx.type === 'income' ? 'text-[#111111]' : 'text-[#111111]'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatMoney(tx.amount, currency, hideBalances, language)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Transaction Detail Sheet */}
      {selectedTx && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#111111]">{t.txDetailsTitle}</h2>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                aria-label={t.closeAria}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 divide-y divide-[#E5E5E0] rounded-2xl border border-[#E5E5E0] text-sm">
              <div className="flex justify-between px-4 py-3">
                <span className="text-[#666666]">{t.amountLabel}</span>
                <span className="font-bold tabular-nums">
                  {selectedTx.type === 'income' ? '+' : '-'}
                  {formatMoney(selectedTx.amount, currency, false, language)}
                </span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-[#666666]">{t.dateLabel}</span>
                <span className="font-semibold">{selectedTx.date} · {selectedTx.time}</span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-[#666666]">{t.repeatLabel}</span>
                <span className="font-semibold">
                  {selectedTx.repeatMonthly ? t.repeatMonthlyVal : t.doesNotRepeat}
                </span>
              </div>
              {selectedTx.note && (
                <div className="flex justify-between px-4 py-3">
                  <span className="text-[#666666]">{t.noteLabel}</span>
                  <span className="font-semibold">{selectedTx.note}</span>
                </div>
              )}
            </div>

            <div className="mt-5 space-y-2.5">
              {confirmDelete ? (
                <div className="space-y-2.5 rounded-2xl border border-[#C4271B]/25 bg-[#FEF3F2] p-3.5">
                  <p className="text-center text-xs font-semibold text-[#C4271B]">
                    {t.confirmDeleteTx}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="min-h-11 flex-1 rounded-full border border-[#E5E5E0] bg-white text-xs font-semibold text-[#666666]"
                    >
                      {t.cancelBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const deleted = selectedTx;
                        onDeleteTransaction(deleted.id);
                        setConfirmDelete(false);
                        setSelectedTx(null);
                        setUndoTx(deleted);
                      }}
                      className="min-h-11 flex-1 rounded-full bg-[#C4271B] text-xs font-semibold text-white"
                    >
                      {t.confirmDeleteBtn}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FEF3F2] text-sm font-semibold text-[#C4271B]"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  {t.deleteTx}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5-second Undo Toast */}
      {undoTx && (
        <div className="fixed bottom-20 left-4 right-4 z-40 mx-auto flex max-w-lg items-center justify-between rounded-2xl bg-[#111111] px-4 py-3 text-white shadow-lg">
          <span className="text-xs font-medium">{t.txDeletedToast}</span>
          <button
            type="button"
            onClick={() => {
              onRestoreTransaction(undoTx);
              setUndoTx(null);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-[#111111] px-3 py-1 text-xs font-semibold text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t.undoBtn}
          </button>
        </div>
      )}
    </div>
  );
}
