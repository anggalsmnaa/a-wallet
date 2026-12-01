import { useEffect, useMemo, useState } from 'react';
import { Camera, Paperclip, Pencil, RotateCcw, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import type {
  AppCurrency,
  AppLanguage,
  PentyCategory,
  PentyTransaction,
  PentyWallet,
  TransactionType,
} from '../types/penty';
import {
  formatMoney,
  formatShortMoney,
  getCategoryName,
  getNumberLocale,
  useT,
} from '../i18n/translations';
import { formatDateLabel, formatFullDate, getMonthKey, getTodayISO } from '../utils/format';
import { compressReceiptImage, getWalletName } from '../utils/exportData';
import { CategoryIcon } from '../components/CategoryIcon';

interface HistoryScreenProps {
  language: AppLanguage;
  currency: AppCurrency;
  hideBalances: boolean;
  categories: PentyCategory[];
  wallets: PentyWallet[];
  transactions: PentyTransaction[];
  onUpdateTransaction: (
    id: string,
    patch: Partial<Omit<PentyTransaction, 'id' | 'createdAt'>>
  ) => void;
  onDeleteTransaction: (id: string) => void;
  onRestoreTransaction: (tx: PentyTransaction) => void;
}

function daysAgoISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function HistoryScreen({
  language,
  currency,
  hideBalances,
  categories,
  wallets,
  transactions,
  onUpdateTransaction,
  onDeleteTransaction,
  onRestoreTransaction,
}: HistoryScreenProps) {
  const t = useT(language);
  const isId = language === 'id';
  const numLocale = getNumberLocale(currency, language);

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'expense' | 'income' | 'transfer'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [walletFilter, setWalletFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [filterOpen, setFilterOpen] = useState(false);

  const [selectedTx, setSelectedTx] = useState<PentyTransaction | null>(null);
  const [editingTx, setEditingTx] = useState(false);
  const [editType, setEditType] = useState<TransactionType>('expense');
  const [editAmount, setEditAmount] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('food');
  const [editWalletId, setEditWalletId] = useState('cash');
  const [editReceipt, setEditReceipt] = useState<string | undefined>(undefined);
  const [editDate, setEditDate] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editRepeat, setEditRepeat] = useState(false);
  const [fullReceiptUrl, setFullReceiptUrl] = useState<string | null>(null);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [undoTx, setUndoTx] = useState<PentyTransaction | null>(null);

  useEffect(() => {
    if (!undoTx) return;
    const timer = setTimeout(() => setUndoTx(null), 5000);
    return () => clearTimeout(timer);
  }, [undoTx]);

  const catMap = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories]);
  const walletMap = useMemo(() => Object.fromEntries(wallets.map((w) => [w.id, w])), [wallets]);
  const currentMonth = getMonthKey(getTodayISO());
  const activeAdvancedCount =
    (categoryFilter !== 'all' ? 1 : 0) +
    (walletFilter !== 'all' ? 1 : 0) +
    (dateFrom || dateTo ? 1 : 0);

  const monthTotals = useMemo(() => {
    let moneyIn = 0;
    let moneyOut = 0;
    for (const tx of transactions) {
      if (tx.type === 'transfer' || getMonthKey(tx.date) !== currentMonth) continue;
      if (tx.type === 'income') moneyIn += tx.amount;
      else moneyOut += tx.amount;
    }
    return { moneyIn, moneyOut };
  }, [transactions, currentMonth]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (filter !== 'all' && tx.type !== filter) return false;
      if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) return false;
      if (
        walletFilter !== 'all' &&
        (tx.walletId || 'cash') !== walletFilter &&
        tx.toWalletId !== walletFilter
      )
        return false;
      if (dateFrom && tx.date < dateFrom) return false;
      if (dateTo && tx.date > dateTo) return false;
      if (!q) return true;
      const cat = catMap[tx.categoryId];
      const catName = getCategoryName(cat, language).toLowerCase();
      const wName = getWalletName(walletMap[tx.walletId || 'cash'], language).toLowerCase();
      const memberName = (tx.member || '').toLowerCase();
      return (
        tx.note.toLowerCase().includes(q) ||
        catName.includes(q) ||
        wName.includes(q) ||
        memberName.includes(q)
      );
    });
  }, [transactions, filter, categoryFilter, walletFilter, dateFrom, dateTo, query, catMap, walletMap, language]);

  const searchNet = useMemo(
    () =>
      filtered.reduce(
        (acc, tx) => acc + (tx.type === 'transfer' ? 0 : tx.type === 'income' ? tx.amount : -tx.amount),
        0
      ),
    [filtered]
  );

  const grouped = useMemo(() => {
    const map: Record<string, { items: PentyTransaction[]; net: number }> = {};
    for (const tx of filtered) {
      if (!map[tx.date]) map[tx.date] = { items: [], net: 0 };
      map[tx.date].items.push(tx);
      if (tx.type !== 'transfer') {
        map[tx.date].net += tx.type === 'income' ? tx.amount : -tx.amount;
      }
    }
    return Object.entries(map).sort(([a], [b]) => b.localeCompare(a));
  }, [filtered]);

  const startEditTx = (tx: PentyTransaction) => {
    setEditType(tx.type);
    setEditAmount(String(tx.amount));
    setEditCategoryId(tx.categoryId);
    setEditWalletId(tx.walletId || wallets[0]?.id || 'cash');
    setEditReceipt(tx.receiptImage);
    setEditDate(tx.date);
    setEditNote(tx.note);
    setEditRepeat(Boolean(tx.repeatMonthly));
    setConfirmDelete(false);
    setEditingTx(true);
  };

  const handleEditReceiptChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressReceiptImage(file);
      setEditReceipt(compressed);
    } catch {
      // Ignore invalid image
    }
    e.target.value = '';
  };

  const handleSaveEditTx = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTx) return;
    const amt = Number(editAmount.replace(/\D/g, ''));
    if (amt <= 0) return;
    const patch = {
      type: editType,
      amount: amt,
      categoryId: editCategoryId,
      walletId: editWalletId,
      receiptImage: editReceipt,
      date: editDate || selectedTx.date,
      note: editNote.trim(),
      repeatMonthly: editRepeat,
    };
    onUpdateTransaction(selectedTx.id, patch);
    setSelectedTx({ ...selectedTx, ...patch });
    setEditingTx(false);
  };

  const applyDatePreset = (preset: 'all' | '7d' | 'month' | '30d') => {
    const today = getTodayISO();
    if (preset === 'all') {
      setDateFrom('');
      setDateTo('');
    } else if (preset === '7d') {
      setDateFrom(daysAgoISO(7));
      setDateTo(today);
    } else if (preset === 'month') {
      setDateFrom(`${currentMonth}-01`);
      setDateTo(today);
    } else {
      setDateFrom(daysAgoISO(30));
      setDateTo(today);
    }
  };

  return (
    <div className="space-y-4 pb-4">
      <header className="flex items-center justify-between pt-2">
        <div>
          <h1 className="text-2xl font-bold text-[#111111]">{t.historyTitle}</h1>
          <p className="text-xs text-[#666666]">{t.historySub}</p>
        </div>
        <button
          type="button"
          onClick={() => setFilterOpen(true)}
          aria-label={t.filterTitle}
          className={`relative flex h-10 w-10 items-center justify-center rounded-full border ${
            activeAdvancedCount > 0
              ? 'border-[#111111] bg-[#111111] text-[#FACC15]'
              : 'border-[#E5E5E0] bg-[#F7F7F5] text-[#111111]'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          {activeAdvancedCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#FACC15] text-[10px] font-bold text-[#111111]">
              {activeAdvancedCount}
            </span>
          )}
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

      {/* Type Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: t.all },
            { id: 'expense', label: t.expenses },
            { id: 'income', label: t.income },
            { id: 'transfer', label: 'Transfer' },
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

        {/* Active Category / Date Filter Removable Chips */}
        {categoryFilter !== 'all' && (
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#FEF9C3] px-3.5 text-xs font-semibold text-[#111111]"
          >
            {getCategoryName(catMap[categoryFilter], language)}
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
        {walletFilter !== 'all' && (
          <button
            type="button"
            onClick={() => setWalletFilter('all')}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#FEF9C3] px-3.5 text-xs font-semibold text-[#111111]"
          >
            {getWalletName(walletMap[walletFilter], language)}
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
        {(dateFrom || dateTo) && (
          <button
            type="button"
            onClick={() => {
              setDateFrom('');
              setDateTo('');
            }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#FEF9C3] px-3.5 text-xs font-semibold text-[#111111]"
          >
            {dateFrom ? formatFullDate(dateFrom, language) : '…'} → {dateTo ? formatFullDate(dateTo, language) : '…'}
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Summary Cards OR Filtered Result Summary */}
      {query || activeAdvancedCount > 0 ? (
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
                        setEditingTx(false);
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
                          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#666666]">
                            <span>{tx.type === 'transfer' ? 'Transfer' : catLabel}</span>
                            <span>·</span>
                            <span>
                              {tx.type === 'transfer' && tx.toWalletId
                                ? `${getWalletName(walletMap[tx.walletId || 'cash'], language)} → ${getWalletName(
                                    walletMap[tx.toWalletId],
                                    language
                                  )}`
                                : getWalletName(walletMap[tx.walletId || 'cash'], language)}
                            </span>
                            {tx.member && (
                              <>
                                <span>·</span>
                                <span className="rounded-full bg-[#FEF9C3] px-1.5 py-0.5 text-[10px] font-semibold text-[#111111]">
                                  {tx.member}
                                </span>
                              </>
                            )}
                            <span>·</span>
                            <span>{tx.time}</span>
                            {tx.receiptImage && (
                              <Paperclip className="inline h-3.5 w-3.5 text-[#111111]" aria-label="Receipt attached" />
                            )}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-bold tabular-nums text-[#111111]">
                        {tx.type === 'transfer' ? '⇄ ' : tx.type === 'income' ? '+' : '-'}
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

      {/* Real Filter Modal (Category + Date Range) */}
      {filterOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 pb-24 sm:items-center sm:pb-4">
          <div className="max-h-[80dvh] w-full max-w-lg space-y-4 overflow-y-auto rounded-3xl bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#111111]">{t.filterTitle}</h2>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                aria-label={t.closeAria}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Category Filter */}
            <div>
              <p className="mb-2 text-xs font-semibold text-[#666666]">{t.categoryLabel}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                    categoryFilter === 'all'
                      ? 'bg-[#111111] text-white'
                      : 'border border-[#E5E5E0] bg-[#F7F7F5] text-[#404040]'
                  }`}
                >
                  {t.allCategories}
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                      categoryFilter === cat.id
                        ? 'bg-[#111111] text-white'
                        : 'border border-[#E5E5E0] bg-[#F7F7F5] text-[#404040]'
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: cat.color }} />
                    {getCategoryName(cat, language)}
                  </button>
                ))}
              </div>
            </div>

            {/* Wallet Filter */}
            <div>
              <p className="mb-2 text-xs font-semibold text-[#666666]">
                {isId ? 'Dompet' : 'Wallet'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setWalletFilter('all')}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                    walletFilter === 'all'
                      ? 'bg-[#111111] text-white'
                      : 'border border-[#E5E5E0] bg-[#F7F7F5] text-[#404040]'
                  }`}
                >
                  {isId ? 'Semua dompet' : 'All wallets'}
                </button>
                {wallets.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setWalletFilter(w.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                      walletFilter === w.id
                        ? 'bg-[#111111] text-white'
                        : 'border border-[#E5E5E0] bg-[#F7F7F5] text-[#404040]'
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: w.color }} />
                    {getWalletName(w, language)}
                  </button>
                ))}
              </div>
            </div>

            {/* Date Range Filter */}
            <div>
              <p className="mb-2 text-xs font-semibold text-[#666666]">{t.dateRangeLabel}</p>
              <div className="mb-3 flex flex-wrap gap-2">
                {(
                  [
                    { id: 'all', label: t.allTime },
                    { id: '7d', label: t.last7Days },
                    { id: 'month', label: t.thisMonth },
                    { id: '30d', label: t.last30Days },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyDatePreset(preset.id)}
                    className="rounded-full border border-[#E5E5E0] bg-[#F7F7F5] px-3 py-1.5 text-xs font-semibold text-[#111111] hover:border-[#111111]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="filter-from" className="mb-1 block text-[11px] font-semibold text-[#666666]">
                    {t.fromDateLabel}
                  </label>
                  <input
                    id="filter-from"
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 text-xs outline-none focus-visible:border-[#111111]"
                  />
                </div>
                <div>
                  <label htmlFor="filter-to" className="mb-1 block text-[11px] font-semibold text-[#666666]">
                    {t.toDateLabel}
                  </label>
                  <input
                    id="filter-to"
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 text-xs outline-none focus-visible:border-[#111111]"
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter('all');
                  setWalletFilter('all');
                  setDateFrom('');
                  setDateTo('');
                }}
                className="min-h-11 flex-1 rounded-full border border-[#E5E5E0] text-xs font-semibold text-[#666666]"
              >
                {t.resetFilterBtn}
              </button>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                className="min-h-11 flex-1 rounded-full bg-[#111111] text-xs font-semibold text-white"
              >
                {t.applyFilterBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transaction Detail & Edit Sheet */}
      {selectedTx && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 pb-24 sm:items-center sm:pb-4">
          <div className="max-h-[80dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#111111]">
                {editingTx ? t.editTxTitle : t.txDetailsTitle}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setEditingTx(false);
                  setConfirmDelete(false);
                  setSelectedTx(null);
                }}
                aria-label={t.closeAria}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {editingTx ? (
              <form onSubmit={handleSaveEditTx} className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-1.5 rounded-full bg-[#F7F7F5] p-1">
                  <button
                    type="button"
                    onClick={() => setEditType('expense')}
                    className={`min-h-10 rounded-full text-xs font-semibold ${
                      editType === 'expense' ? 'bg-[#111111] text-white' : 'text-[#666666]'
                    }`}
                  >
                    {t.expenses}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditType('income')}
                    className={`min-h-10 rounded-full text-xs font-semibold ${
                      editType === 'income' ? 'bg-[#111111] text-white' : 'text-[#666666]'
                    }`}
                  >
                    {t.income}
                  </button>
                </div>

                <div>
                  <label htmlFor="edit-tx-amount" className="mb-1 block text-xs font-semibold text-[#666666]">
                    {t.amountLabel} ({currency})
                  </label>
                  <input
                    id="edit-tx-amount"
                    type="text"
                    inputMode="numeric"
                    required
                    value={editAmount ? new Intl.NumberFormat(numLocale).format(Number(editAmount)) : ''}
                    onChange={(e) => setEditAmount(e.target.value.replace(/\D/g, ''))}
                    className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 font-bold outline-none focus-visible:border-[#111111]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="edit-tx-cat" className="mb-1 block text-xs font-semibold text-[#666666]">
                      {t.categoryLabel}
                    </label>
                    <select
                      id="edit-tx-cat"
                      value={editCategoryId}
                      onChange={(e) => setEditCategoryId(e.target.value)}
                      className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 text-xs font-semibold outline-none focus-visible:border-[#111111]"
                    >
                      {categories
                        .filter((c) => c.type === editType || c.type === 'both')
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {getCategoryName(c, language)}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <label htmlFor="edit-tx-date" className="text-xs font-semibold text-[#666666]">
                        {t.dateLabel}
                      </label>
                      {editDate && (
                        <span className="truncate text-[10px] font-semibold text-[#111111]">
                          {formatFullDate(editDate, language)}
                        </span>
                      )}
                    </div>
                    <input
                      id="edit-tx-date"
                      type="date"
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 text-xs outline-none focus-visible:border-[#111111]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="edit-tx-note" className="mb-1 block text-xs font-semibold text-[#666666]">
                    {t.noteLabel}
                  </label>
                  <input
                    id="edit-tx-note"
                    type="text"
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder={t.notePlaceholder}
                    className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-sm outline-none focus-visible:border-[#111111]"
                  />
                </div>

                <div>
                  <label htmlFor="edit-tx-wallet" className="mb-1 block text-xs font-semibold text-[#666666]">
                    {isId ? 'Dompet' : 'Wallet'}
                  </label>
                  <select
                    id="edit-tx-wallet"
                    value={editWalletId}
                    onChange={(e) => setEditWalletId(e.target.value)}
                    className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 text-xs font-semibold outline-none focus-visible:border-[#111111]"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {getWalletName(w, language)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <p className="mb-1 text-xs font-semibold text-[#666666]">
                    {isId ? 'Lampiran Struk / Foto' : 'Receipt / Photo'}
                  </p>
                  {editReceipt ? (
                    <div className="relative overflow-hidden rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] p-2">
                      <img src={editReceipt} alt="Receipt" className="max-h-28 w-full rounded-lg object-contain" />
                      <button
                        type="button"
                        onClick={() => setEditReceipt(undefined)}
                        aria-label={t.deleteAria}
                        className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#111111]/80 text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#E5E5E0] bg-[#F7F7F5] px-3 text-xs font-semibold text-[#404040] hover:border-[#111111]">
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      <span>{isId ? 'Unggah foto struk' : 'Upload receipt photo'}</span>
                      <input type="file" accept="image/*" capture="environment" onChange={handleEditReceiptChange} className="hidden" />
                    </label>
                  )}
                </div>

                <label className="flex items-center justify-between rounded-xl border border-[#E5E5E0] px-3.5 py-2.5 text-xs font-semibold text-[#111111]">
                  <span>{t.repeatMonthlyTitle}</span>
                  <input
                    type="checkbox"
                    checked={editRepeat}
                    onChange={(e) => setEditRepeat(e.target.checked)}
                    className="h-4 w-4 accent-[#111111]"
                  />
                </label>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingTx(false)}
                    className="min-h-11 flex-1 rounded-full border border-[#E5E5E0] text-xs font-semibold text-[#666666]"
                  >
                    {t.cancelBtn}
                  </button>
                  <button
                    type="submit"
                    className="min-h-11 flex-1 rounded-full bg-[#111111] text-xs font-semibold text-white"
                  >
                    {t.saveBtn}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="mt-4 divide-y divide-[#E5E5E0] rounded-2xl border border-[#E5E5E0] text-sm">
                  <div className="flex justify-between px-4 py-3">
                    <span className="text-[#666666]">{t.amountLabel}</span>
                    <span className="font-bold tabular-nums">
                      {selectedTx.type === 'transfer' ? '⇄ ' : selectedTx.type === 'income' ? '+' : '-'}
                      {formatMoney(selectedTx.amount, currency, false, language)}
                    </span>
                  </div>
                  <div className="flex justify-between px-4 py-3">
                    <span className="text-[#666666]">{t.categoryLabel}</span>
                    <span className="font-semibold">
                      {selectedTx.type === 'transfer'
                        ? 'Transfer'
                        : getCategoryName(catMap[selectedTx.categoryId], language)}
                    </span>
                  </div>
                  <div className="flex justify-between px-4 py-3">
                    <span className="text-[#666666]">{isId ? 'Dompet' : 'Wallet'}</span>
                    <span className="font-semibold">
                      {selectedTx.type === 'transfer' && selectedTx.toWalletId
                        ? `${getWalletName(walletMap[selectedTx.walletId || 'cash'], language)} → ${getWalletName(
                            walletMap[selectedTx.toWalletId],
                            language
                          )}`
                        : getWalletName(walletMap[selectedTx.walletId || 'cash'], language)}
                    </span>
                  </div>
                  {selectedTx.member && (
                    <div className="flex justify-between px-4 py-3">
                      <span className="text-[#666666]">{isId ? 'Anggota' : 'Member'}</span>
                      <span className="font-semibold">{selectedTx.member}</span>
                    </div>
                  )}
                  <div className="flex justify-between px-4 py-3">
                    <span className="text-[#666666]">{t.dateLabel}</span>
                    <span className="font-semibold">
                      {formatFullDate(selectedTx.date, language)} · {selectedTx.time}
                    </span>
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

                {selectedTx.receiptImage && (
                  <div className="mt-3">
                    <p className="mb-1.5 text-xs font-semibold text-[#666666]">
                      {isId ? 'Lampiran Struk' : 'Receipt Attachment'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setFullReceiptUrl(selectedTx.receiptImage || null)}
                      className="block w-full overflow-hidden rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-2 hover:border-[#111111]"
                    >
                      <img
                        src={selectedTx.receiptImage}
                        alt="Transaction receipt"
                        className="max-h-40 w-full rounded-xl object-contain"
                      />
                    </button>
                  </div>
                )}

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
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => startEditTx(selectedTx)}
                        className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#111111] text-sm font-semibold text-white"
                      >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                        {t.editBtn}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#FEF3F2] text-sm font-semibold text-[#C4271B]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        {t.deleteTx}
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Fullscreen Receipt Lightbox */}
      {fullReceiptUrl && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setFullReceiptUrl(null)}
        >
          <div className="relative max-h-[85dvh] max-w-2xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setFullReceiptUrl(null)}
              aria-label={t.closeAria}
              className="absolute -right-2 -top-2 flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#111111] shadow"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <img src={fullReceiptUrl} alt="Full receipt" className="max-h-[82dvh] rounded-2xl object-contain" />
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
            className="inline-flex items-center gap-1 rounded-full bg-[#FACC15] px-3 py-1 text-xs font-semibold text-[#111111]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t.undoBtn}
          </button>
        </div>
      )}
    </div>
  );
}
