import { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import type {
  AppCurrency,
  AppLanguage,
  PentyCategory,
  PentyTransaction,
} from '../types/penty';
import { formatMoney, formatShortMoney, useT } from '../i18n/translations';
import { formatDateLabel, getMonthKey, getTodayISO } from '../utils/format';
import { CategoryIcon } from '../components/CategoryIcon';

interface HistoryScreenProps {
  language: AppLanguage;
  currency: AppCurrency;
  hideBalances: boolean;
  categories: PentyCategory[];
  transactions: PentyTransaction[];
  onDeleteTransaction: (id: string) => void;
}

export function HistoryScreen({
  language,
  currency,
  hideBalances,
  categories,
  transactions,
  onDeleteTransaction,
}: HistoryScreenProps) {
  const t = useT(language);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [selectedTx, setSelectedTx] = useState<PentyTransaction | null>(null);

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
      const catName = (t.isId ? cat?.nameId : cat?.name)?.toLowerCase() ?? '';
      return tx.note.toLowerCase().includes(q) || catName.includes(q);
    });
  }, [transactions, filter, query, catMap, t.isId]);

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
          <h1 className="text-2xl font-bold text-[#1C1B1B]">{t.historyTitle}</h1>
          <p className="text-xs text-[#5A665F]">{t.historySub}</p>
        </div>
        <button
          type="button"
          onClick={() => setFilter((f) => (f === 'all' ? 'expense' : f === 'expense' ? 'income' : 'all'))}
          aria-label="Filter"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E3E8E5] bg-[#F5F7F6] text-[#1C1B1B]"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      </header>

      {/* Search Bar */}
      <search>
        <form onSubmit={(e) => e.preventDefault()} className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A665F]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            className={`min-h-12 w-full rounded-2xl border bg-[#F5F7F6] pl-10 pr-10 outline-none ${
              query ? 'border-[#047857] bg-white' : 'border-[#E3E8E5] focus-visible:border-[#047857] focus-visible:bg-white'
            }`}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full hover:bg-[#F5F7F6]"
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
                ? 'bg-[#047857] text-white'
                : 'border border-[#E3E8E5] bg-[#F5F7F6] text-[#3E4943]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Summary Cards OR Search Result Summary */}
      {query ? (
        <div className="flex items-center justify-between rounded-2xl bg-[#F5F7F6] px-4 py-3 text-xs">
          <span className="font-semibold text-[#5A665F]">
            {filtered.length} {t.isId ? 'hasil' : 'results'}
          </span>
          <span className="font-bold tabular-nums text-[#1C1B1B]">
            Total {searchNet >= 0 ? '+' : ''}
            {formatMoney(searchNet, currency, hideBalances)}
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-3.5">
            <p className="text-xs text-[#5A665F]">{t.moneyIn}</p>
            <p className="mt-1 text-base font-bold tabular-nums text-[#047857]">
              +{formatShortMoney(monthTotals.moneyIn, currency, hideBalances)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-3.5">
            <p className="text-xs text-[#5A665F]">{t.moneyOut}</p>
            <p className="mt-1 text-base font-bold tabular-nums text-[#1C1B1B]">
              -{formatShortMoney(monthTotals.moneyOut, currency, hideBalances)}
            </p>
          </div>
        </div>
      )}

      {/* Grouped Transactions */}
      {grouped.length === 0 ? (
        <div className="rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-8 text-center">
          <p className="text-sm font-bold text-[#1C1B1B]">
            {t.isId ? 'Tidak ada transaksi' : 'No matching transactions'}
          </p>
          <p className="mt-1 text-xs text-[#5A665F]">
            {t.isId ? 'Coba ubah filter atau kata kunci pencarian.' : 'Try adjusting your search or filter.'}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map(([date, group]) => (
            <div key={date} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#5A665F]">
                  {formatDateLabel(date)}
                </h2>
                <span
                  className={`text-xs font-bold tabular-nums ${
                    group.net >= 0 ? 'text-[#047857]' : 'text-[#5A665F]'
                  }`}
                >
                  {group.net >= 0 ? '+' : ''}
                  {formatShortMoney(group.net, currency, hideBalances)}
                </span>
              </div>

              <div className="space-y-2">
                {group.items.map((tx) => {
                  const cat = catMap[tx.categoryId];
                  const catLabel = (t.isId ? cat?.nameId : cat?.name) ?? 'Other';
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => setSelectedTx(tx)}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#E3E8E5] bg-white p-3.5 text-left hover:border-[#047857]/40"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
                          style={{ backgroundColor: cat?.color ?? '#047857' }}
                        >
                          <CategoryIcon name={cat?.icon} className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-semibold text-[#1C1B1B]">
                            {tx.note || catLabel}
                          </p>
                          <p className="mt-0.5 text-xs text-[#5A665F]">
                            {catLabel} · {tx.time}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 font-bold tabular-nums ${
                          tx.type === 'income' ? 'text-[#047857]' : 'text-[#1C1B1B]'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatMoney(tx.amount, currency, hideBalances)}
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
              <h2 className="text-lg font-bold text-[#1C1B1B]">
                {t.isId ? 'Detail Transaksi' : 'Transaction details'}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                aria-label="Close"
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F5F7F6]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 divide-y divide-[#E3E8E5] rounded-2xl border border-[#E3E8E5] text-sm">
              <div className="flex justify-between px-4 py-3">
                <span className="text-[#5A665F]">{t.isId ? 'Nominal' : 'Amount'}</span>
                <span className="font-bold tabular-nums">
                  {selectedTx.type === 'income' ? '+' : '-'}
                  {formatMoney(selectedTx.amount, currency)}
                </span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-[#5A665F]">{t.isId ? 'Tanggal' : 'Date'}</span>
                <span className="font-semibold">{selectedTx.date} · {selectedTx.time}</span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-[#5A665F]">{t.isId ? 'Berulang' : 'Repeat'}</span>
                <span className="font-semibold">
                  {selectedTx.repeatMonthly ? (t.isId ? 'Tiap bulan' : 'Monthly') : (t.isId ? 'Tidak berulang' : "Doesn't repeat")}
                </span>
              </div>
              {selectedTx.note && (
                <div className="flex justify-between px-4 py-3">
                  <span className="text-[#5A665F]">{t.isId ? 'Catatan' : 'Note'}</span>
                  <span className="font-semibold">{selectedTx.note}</span>
                </div>
              )}
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  onDeleteTransaction(selectedTx.id);
                  setSelectedTx(null);
                }}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FEF3F2] text-sm font-semibold text-[#C4271B]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {t.isId ? 'Hapus transaksi' : 'Delete transaction'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
