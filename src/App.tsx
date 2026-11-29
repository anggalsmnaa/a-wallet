import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Home,
  PieChart,
  Plus,
  PlusCircle,
  Receipt,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  Users,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import { useWalletStore } from './store/useWalletStore';
import {
  formatCompactIDR,
  formatDateLabel,
  formatIDR,
  formatMonthTitle,
  getMonthKey,
  getTodayISO,
} from './utils/format';
import { TransactionModal } from './components/TransactionModal';
import { WalletModal } from './components/WalletModal';
import { InstallmentModal } from './components/InstallmentModal';
import { FamilyModal } from './components/FamilyModal';
import { CategoryIcon } from './components/CategoryIcon';
import { WalletIcon as WalletTypeIcon } from './components/WalletIcon';
import type { Transaction } from './types';

type Tab = 'home' | 'transactions' | 'budget' | 'wallets';
type WalletSubTab = 'wallets' | 'installments';

export function App() {
  const {
    data,
    profile,
    cloudConfigured,
    syncing,
    configureSupabase,
    createLocalAccount,
    signUpCloud,
    signInCloud,
    joinFamilyByCode,
    signOut,
    syncFromCloud,
    storageError,
    clearStorageError,
    walletBalances,
    totalBalance,
    addTransaction,
    deleteTransaction,
    addWallet,
    deleteWallet,
    addInstallment,
    payInstallment,
    deleteInstallment,
    updateCategoryBudget,
    toggleHideBalances,
    exportJSON,
    importJSON,
    loadSampleData,
    resetAllData,
  } = useWalletStore();

  const [tab, setTab] = useState<Tab>('home');
  const [walletSubTab, setWalletSubTab] = useState<WalletSubTab>('wallets');
  const [selectedWalletCardId, setSelectedWalletCardId] = useState<string | null>(null);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [installmentModalOpen, setInstallmentModalOpen] = useState(false);
  const [familyModalOpen, setFamilyModalOpen] = useState(false);
  const [payWalletByInst, setPayWalletByInst] = useState<Record<string, string>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income' | 'transfer'>('all');
  const [selectedMonth, setSelectedMonth] = useState(() => getMonthKey(getTodayISO()));
  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null);
  const [budgetDraft, setBudgetDraft] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentMonthKey = getMonthKey(getTodayISO());

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true);

  const walletMap = useMemo(
    () => Object.fromEntries(data.wallets.map((w) => [w.id, w])),
    [data.wallets]
  );
  const categoryMap = useMemo(
    () => Object.fromEntries(data.categories.map((c) => [c.id, c])),
    [data.categories]
  );

  const monthSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    const byCategory: Record<string, number> = {};

    for (const tx of data.transactions) {
      if (getMonthKey(tx.date) !== selectedMonth) continue;
      if (tx.type === 'income') income += tx.amount;
      if (tx.type === 'expense') {
        expense += tx.amount;
        if (tx.categoryId) {
          byCategory[tx.categoryId] = (byCategory[tx.categoryId] ?? 0) + tx.amount;
        }
      }
    }
    return { income, expense, net: income - expense, byCategory };
  }, [data.transactions, selectedMonth]);

  const budgetOverview = useMemo(() => {
    let totalBudget = 0;
    let totalSpentInBudget = 0;
    let topWarning: { name: string; pct: number } | null = null;

    for (const cat of data.categories) {
      if (cat.type !== 'expense' || !cat.monthlyBudget || cat.monthlyBudget <= 0) continue;
      const spent = monthSummary.byCategory[cat.id] ?? 0;
      totalBudget += cat.monthlyBudget;
      totalSpentInBudget += spent;
      const pct = Math.round((spent / cat.monthlyBudget) * 100);
      if (pct >= 80 && (!topWarning || pct > topWarning.pct)) {
        topWarning = { name: cat.name, pct };
      }
    }
    const overallPct = totalBudget > 0 ? Math.min(100, Math.round((totalSpentInBudget / totalBudget) * 100)) : 0;
    return { totalBudget, totalSpentInBudget, overallPct, topWarning };
  }, [data.categories, monthSummary.byCategory]);

  const installmentSummary = useMemo(() => {
    const active = data.installments.filter((i) => i.paidMonths < i.totalMonths);
    const completed = data.installments.filter((i) => i.paidMonths >= i.totalMonths);
    let totalRemainingDebt = 0;
    let dueThisMonth = 0;
    let unpaidThisMonthCount = 0;

    for (const inst of active) {
      const remMonths = inst.totalMonths - inst.paidMonths;
      totalRemainingDebt += remMonths * inst.monthlyAmount;
      if (inst.lastPaidMonth !== currentMonthKey) {
        dueThisMonth += inst.monthlyAmount;
        unpaidThisMonthCount += 1;
      }
    }

    return {
      active,
      completed,
      totalRemainingDebt,
      dueThisMonth,
      unpaidThisMonthCount,
    };
  }, [data.installments, currentMonthKey]);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return data.transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (!q) return true;
      const cat = tx.categoryId ? categoryMap[tx.categoryId]?.name.toLowerCase() ?? '' : '';
      const wal = walletMap[tx.walletId]?.name.toLowerCase() ?? '';
      const rec = tx.recordedBy?.toLowerCase() ?? '';
      return tx.note.toLowerCase().includes(q) || cat.includes(q) || wal.includes(q) || rec.includes(q);
    });
  }, [data.transactions, typeFilter, searchQuery, categoryMap, walletMap]);

  const groupedTransactions = useMemo(() => {
    const groups: Record<string, { items: Transaction[]; dayExpense: number }> = {};
    for (const tx of filteredTransactions) {
      if (!groups[tx.date]) groups[tx.date] = { items: [], dayExpense: 0 };
      groups[tx.date].items.push(tx);
      if (tx.type === 'expense') groups[tx.date].dayExpense += tx.amount;
    }
    return Object.entries(groups).sort(([a], [b]) => b.localeCompare(a));
  }, [filteredTransactions]);

  const showToast = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(''), 3000);
  };

  const handleExportJSON = () => {
    const blob = new Blob([exportJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `a-wallet-backup-${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON berhasil diunduh.');
  };

  const handleExportCSV = () => {
    const header = 'Tanggal,Tipe,Dompet,Dompet Tujuan,Kategori,Nominal,Pencatat,Catatan';
    const rows = data.transactions.map((tx) => {
      const w = walletMap[tx.walletId]?.name ?? '';
      const tw = tx.toWalletId ? walletMap[tx.toWalletId]?.name ?? '' : '';
      const c = tx.categoryId ? categoryMap[tx.categoryId]?.name ?? '' : '';
      const rec = tx.recordedBy ?? '';
      const safeNote = `"${tx.note.replace(/"/g, '""')}"`;
      return `${tx.date},${tx.type},"${w}","${tw}","${c}",${tx.amount},"${rec}",${safeNote}`;
    });
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `a-wallet-transaksi-${getTodayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('File CSV berhasil diunduh.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const ok = importJSON(text);
    showToast(ok ? 'Data berhasil dipulihkan!' : 'Format file backup tidak valid.');
    e.target.value = '';
  };

  const initials = profile?.displayName
    ? profile.displayName
        .split(' ')
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'AW';

  const renderTxRow = (tx: Transaction) => {
    const cat = tx.categoryId ? categoryMap[tx.categoryId] : undefined;
    const wal = walletMap[tx.walletId];
    const toWal = tx.toWalletId ? walletMap[tx.toWalletId] : undefined;

    const title =
      tx.type === 'transfer'
        ? `Transfer: ${wal?.name ?? '?'} → ${toWal?.name ?? '?'}`
        : tx.note || cat?.name || 'Transaksi';

    const subtitleParts = [
      tx.type === 'transfer' ? tx.note || 'Pindah saldo' : `${cat?.name ?? 'Umum'} • ${wal?.name ?? 'Dompet'}`,
    ];
    if (tx.recordedBy) subtitleParts.push(`oleh ${tx.recordedBy}`);

    const amountColor =
      tx.type === 'income'
        ? 'text-[#047857]'
        : tx.type === 'expense'
          ? 'text-[#1C1B1B]'
          : 'text-[#5A665F]';

    const prefix = tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : '';

    return (
      <div
        key={tx.id}
        className="flex items-center justify-between gap-3 rounded-2xl border border-[#E3E8E5] bg-white p-3.5"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
            style={{ backgroundColor: tx.type === 'transfer' ? '#3D4A52' : cat?.color ?? '#047857' }}
          >
            {tx.type === 'transfer' ? (
              <ArrowLeftRight className="h-5 w-5" aria-hidden="true" />
            ) : (
              <CategoryIcon name={cat?.icon} className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold leading-tight text-[#1C1B1B]">{title}</p>
            <p className="mt-0.5 truncate text-xs text-[#5A665F]">{subtitleParts.join(' • ')}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className={`font-bold tabular-nums ${amountColor}`}>
            {prefix}
            {formatIDR(tx.amount, data.hideBalances)}
          </span>
          {tab === 'transactions' && (
            <button
              type="button"
              onClick={() => deleteTransaction(tx.id)}
              aria-label={`Hapus transaksi ${title}`}
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#C4271B] hover:bg-[#FEF3F2]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-white pb-28 text-[#1C1B1B]">
      {/* Penty Clean Top Bar */}
      <header className="safe-top sticky top-0 z-20 flex items-center justify-between border-b border-[#E3E8E5] bg-white px-4 pb-3">
        <button
          type="button"
          onClick={() => setFamilyModalOpen(true)}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F5EF] text-sm font-extrabold text-[#047857]">
            {initials}
          </div>
          <div>
            <h1 className="text-base font-bold leading-none text-[#1C1B1B]">
              {profile ? `Halo, ${profile.displayName}` : 'A-wallet'}
            </h1>
            <p className="mt-1 text-xs font-medium text-[#5A665F]">
              {profile ? `${profile.familyCode} • ${formatMonthTitle(selectedMonth)}` : formatMonthTitle(selectedMonth)}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5">
          <input
            type="month"
            aria-label="Pilih bulan"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="h-10 rounded-full border border-[#E3E8E5] bg-[#F5F7F6] px-3 text-xs font-semibold text-[#3E4943] outline-none focus-visible:border-[#047857]"
          />
          <button
            type="button"
            onClick={() => setFamilyModalOpen(true)}
            aria-label="Pengaturan akun dan keluarga"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E3E8E5] bg-[#F5F7F6] text-[#3E4943] hover:border-[#047857]"
          >
            <Users className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Toast */}
      {statusMessage && (
        <div
          role="status"
          className="fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-full bg-[#1C1B1B] px-4 py-2 text-xs font-semibold text-white"
        >
          {statusMessage}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 space-y-5 px-4 pt-4">
        {/* Storage Error */}
        {storageError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-2xl border border-[#C4271B]/25 bg-[#FEF3F2] px-4 py-3 text-xs font-medium text-[#C4271B]"
          >
            <span>{storageError}</span>
            <button
              type="button"
              onClick={clearStorageError}
              aria-label="Tutup pesan error"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full hover:bg-[#C4271B]/10"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* iOS Install Hint */}
        {!isStandalone && tab === 'home' && (
          <div className="rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] px-4 py-3 text-xs text-[#3E4943]">
            <strong className="font-semibold text-[#1C1B1B]">Pasang di iPhone:</strong> Tap{' '}
            <strong>Share</strong> di Safari lalu pilih <strong>Add to Home Screen</strong>.
          </div>
        )}

        {/* TAB: HOME */}
        {tab === 'home' && (
          <>
            {/* Penty Hero Balance Card */}
            <section className="relative overflow-hidden rounded-3xl bg-[#047857] p-5 text-white">
              {/* Subtle geometric corner accents (Penty-inspired) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-[#065F46]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-5 top-5 h-3 w-3 rounded-full bg-[#DEB223]"
              />

              <div className="relative flex items-center justify-between">
                <p className="text-xs font-medium text-white/80">Total Saldo Bersih</p>
                <button
                  type="button"
                  onClick={toggleHideBalances}
                  aria-label={data.hideBalances ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  {data.hideBalances ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              <p className="relative mt-1 text-3xl font-bold tracking-tight tabular-nums">
                {formatIDR(totalBalance, data.hideBalances)}
              </p>

              <div className="relative mt-5 grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-[#065F46]/90 p-3">
                  <div className="flex items-center gap-1.5 text-xs text-white/80">
                    <ArrowDownLeft className="h-3.5 w-3.5 text-[#E8F5EF]" aria-hidden="true" />
                    <span>Pemasukan</span>
                  </div>
                  <p className="mt-1 text-sm font-bold tabular-nums">
                    +{formatCompactIDR(monthSummary.income, data.hideBalances)}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#065F46]/90 p-3">
                  <div className="flex items-center gap-1.5 text-xs text-white/80">
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#FCF4DA]" aria-hidden="true" />
                    <span>Pengeluaran</span>
                  </div>
                  <p className="mt-1 text-sm font-bold tabular-nums">
                    -{formatCompactIDR(monthSummary.expense, data.hideBalances)}
                  </p>
                </div>
              </div>
            </section>

            {/* Penty Quick Actions Row */}
            <section aria-label="Aksi cepat" className="grid grid-cols-4 gap-2 text-center">
              <button
                type="button"
                onClick={() => setTxModalOpen(true)}
                className="flex flex-col items-center gap-1.5"
              >
                <span className="flex h-13 w-13 items-center justify-center rounded-full bg-[#047857] text-white transition-colors hover:bg-[#065F46]">
                  <Plus className="h-6 w-6" aria-hidden="true" />
                </span>
                <span className="text-xs font-semibold text-[#1C1B1B]">Catat</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setWalletSubTab('installments');
                  setTab('wallets');
                }}
                className="flex flex-col items-center gap-1.5"
              >
                <span className="flex h-13 w-13 items-center justify-center rounded-full border border-[#E3E8E5] bg-[#F5F7F6] text-[#1C1B1B] hover:border-[#047857]">
                  <CalendarClock className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-xs font-semibold text-[#3E4943]">Cicilan</span>
              </button>

              <button
                type="button"
                onClick={() => setTab('budget')}
                className="flex flex-col items-center gap-1.5"
              >
                <span className="flex h-13 w-13 items-center justify-center rounded-full border border-[#E3E8E5] bg-[#F5F7F6] text-[#1C1B1B] hover:border-[#047857]">
                  <PieChart className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-xs font-semibold text-[#3E4943]">Anggaran</span>
              </button>

              <button
                type="button"
                onClick={() => setFamilyModalOpen(true)}
                className="flex flex-col items-center gap-1.5"
              >
                <span className="flex h-13 w-13 items-center justify-center rounded-full bg-[#E8F5EF] text-[#047857] hover:bg-[#047857] hover:text-white">
                  <Users className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="text-xs font-semibold text-[#3E4943]">Keluarga</span>
              </button>
            </section>

            {/* Gentle Budget Warning Banner (Penty "Nudge, don't judge") */}
            {budgetOverview.topWarning && (
              <button
                type="button"
                onClick={() => setTab('budget')}
                className="flex w-full items-center gap-3 rounded-2xl border border-[#DEB223]/50 bg-[#FCF4DA] px-4 py-3 text-left"
              >
                <AlertTriangle className="h-5 w-5 shrink-0 text-[#CC6F2C]" aria-hidden="true" />
                <p className="text-xs font-medium text-[#3E4943]">
                  <strong className="font-bold text-[#1C1B1B]">
                    {budgetOverview.topWarning.pct}% anggaran {budgetOverview.topWarning.name}
                  </strong>{' '}
                  sudah terpakai bulan ini. Tap untuk cek detail.
                </p>
              </button>
            )}

            {/* Penty Budget Summary Card */}
            {budgetOverview.totalBudget > 0 && (
              <section className="rounded-2xl border border-[#E3E8E5] bg-white p-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#1C1B1B]">
                    Anggaran {formatMonthTitle(selectedMonth)}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('budget')}
                    className="text-xs font-semibold text-[#047857]"
                  >
                    Detail
                  </button>
                </div>
                <p className="mt-2 text-sm font-bold tabular-nums text-[#1C1B1B]">
                  {formatIDR(budgetOverview.totalSpentInBudget, data.hideBalances)}{' '}
                  <span className="font-normal text-[#5A665F]">
                    dari {formatIDR(budgetOverview.totalBudget, data.hideBalances)}
                  </span>
                </p>
                <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#F5F7F6]">
                  <div
                    className={`h-full rounded-full transition-all ${
                      budgetOverview.overallPct >= 100
                        ? 'bg-[#C4271B]'
                        : budgetOverview.overallPct >= 80
                          ? 'bg-[#DEB223]'
                          : 'bg-[#047857]'
                    }`}
                    style={{ width: `${budgetOverview.overallPct}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-[#5A665F]">
                  {budgetOverview.overallPct}% terpakai • Sisa{' '}
                  {formatCompactIDR(
                    Math.max(0, budgetOverview.totalBudget - budgetOverview.totalSpentInBudget),
                    data.hideBalances
                  )}
                </p>
              </section>
            )}

            {/* Quick Wallets */}
            <section>
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#1C1B1B]">Dompet Saya</h2>
                <button
                  type="button"
                  onClick={() => {
                    setWalletSubTab('wallets');
                    setTab('wallets');
                  }}
                  className="text-xs font-semibold text-[#047857]"
                >
                  Kelola
                </button>
              </div>
              <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
                {data.wallets.map((w) => (
                  <div
                    key={w.id}
                    className="min-w-[9.5rem] shrink-0 rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-3.5"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white"
                        style={{ backgroundColor: w.color }}
                      >
                        <WalletTypeIcon type={w.type} className="h-3.5 w-3.5" />
                      </span>
                      <span className="truncate text-xs font-semibold text-[#3E4943]">{w.name}</span>
                    </div>
                    <p className="mt-2 font-bold tabular-nums text-[#1C1B1B]">
                      {formatCompactIDR(walletBalances[w.id] ?? 0, data.hideBalances)}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Installment Reminder Card */}
            {installmentSummary.active.length > 0 && (
              <section>
                <button
                  type="button"
                  onClick={() => {
                    setWalletSubTab('installments');
                    setTab('wallets');
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#E3E8E5] bg-white p-4 text-left hover:border-[#047857]"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F5EF] text-[#047857]">
                      <CalendarClock className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[#5A665F]">Tagihan Cicilan Bulan Ini</p>
                      <p className="mt-0.5 text-base font-bold tabular-nums text-[#1C1B1B]">
                        {installmentSummary.unpaidThisMonthCount > 0
                          ? formatIDR(installmentSummary.dueThisMonth, data.hideBalances)
                          : 'Semua terbayar bulan ini'}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-[#E8F5EF] px-3 py-1 text-xs font-semibold text-[#047857]">
                    {installmentSummary.active.length} aktif
                  </span>
                </button>
              </section>
            )}

            {/* Recent Transactions */}
            <section>
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#1C1B1B]">Transaksi Terbaru</h2>
                <button
                  type="button"
                  onClick={() => setTab('transactions')}
                  className="text-xs font-semibold text-[#047857]"
                >
                  Lihat semua
                </button>
              </div>

              {data.transactions.length === 0 ? (
                <div className="rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-6 text-center">
                  <p className="text-sm font-bold text-[#1C1B1B]">Belum ada transaksi tercatat</p>
                  <p className="mt-1 text-xs text-[#5A665F]">
                    Tap tombol <strong>Catat</strong> di atas untuk mencatat pengeluaran atau pemasukan pertamamu.
                  </p>
                  <button
                    type="button"
                    onClick={loadSampleData}
                    className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#E8F5EF] px-4 text-xs font-semibold text-[#047857]"
                  >
                    <PlusCircle className="h-4 w-4" aria-hidden="true" />
                    Isi Data Contoh
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">{data.transactions.slice(0, 6).map(renderTxRow)}</div>
              )}
            </section>
          </>
        )}

        {/* TAB: TRANSACTIONS */}
        {tab === 'transactions' && (
          <section className="space-y-4">
            <h2 className="text-base font-bold text-[#1C1B1B]">Riwayat Transaksi</h2>

            <search>
              <form onSubmit={(e) => e.preventDefault()} className="relative">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A665F]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Cari transaksi"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari catatan, kategori, dompet, atau pencatat..."
                  className="min-h-12 w-full rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] pl-10 pr-4 outline-none focus-visible:border-[#047857] focus-visible:bg-white"
                />
              </form>
            </search>

            {/* Penty Filter Pills */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'expense', label: 'Pengeluaran' },
                  { id: 'income', label: 'Pemasukan' },
                  { id: 'transfer', label: 'Transfer' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setTypeFilter(f.id)}
                  className={`min-h-10 shrink-0 rounded-full px-4 text-xs font-semibold transition-colors ${
                    typeFilter === f.id
                      ? 'bg-[#047857] text-white'
                      : 'border border-[#E3E8E5] bg-[#F5F7F6] text-[#3E4943]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {groupedTransactions.length === 0 ? (
              <div className="rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-6 text-center">
                <p className="text-sm font-bold text-[#1C1B1B]">Tidak ada transaksi ditemukan</p>
                <p className="mt-1 text-xs text-[#5A665F]">
                  Ubah kata kunci pencarian atau filter tipe transaksi.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {groupedTransactions.map(([date, group]) => (
                  <div key={date} className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#5A665F]">
                        {formatDateLabel(date)}
                      </h3>
                      {group.dayExpense > 0 && (
                        <span className="text-xs font-semibold tabular-nums text-[#5A665F]">
                          -{formatCompactIDR(group.dayExpense, data.hideBalances)}
                        </span>
                      )}
                    </div>
                    <div className="space-y-2">{group.items.map(renderTxRow)}</div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB: BUDGET */}
        {tab === 'budget' && (
          <section className="space-y-4">
            <div className="rounded-3xl bg-[#047857] p-5 text-white">
              <h2 className="text-xs font-medium text-white/80">
                Cashflow {formatMonthTitle(selectedMonth)}
              </h2>
              <p className="mt-1 text-2xl font-bold tabular-nums">
                {monthSummary.net >= 0 ? '+' : ''}
                {formatIDR(monthSummary.net, data.hideBalances)}
              </p>
              <p className="mt-1.5 text-xs text-white/80">
                Tap nominal anggaran di bawah untuk mengubah batas bulanan tiap kategori.
              </p>
            </div>

            <div className="space-y-3">
              {data.categories
                .filter((c) => c.type === 'expense')
                .map((cat) => {
                  const spent = monthSummary.byCategory[cat.id] ?? 0;
                  const budget = cat.monthlyBudget ?? 0;
                  const pct = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
                  const over = budget > 0 && spent > budget;

                  return (
                    <div
                      key={cat.id}
                      className="rounded-2xl border border-[#E3E8E5] bg-white p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                            style={{ backgroundColor: cat.color }}
                          >
                            <CategoryIcon name={cat.icon} className="h-4 w-4" />
                          </div>
                          <span className="font-semibold text-[#1C1B1B]">{cat.name}</span>
                        </div>
                        {editingBudgetId === cat.id ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const val = Number(budgetDraft.replace(/\D/g, ''));
                              updateCategoryBudget(cat.id, val > 0 ? val : undefined);
                              setEditingBudgetId(null);
                            }}
                            className="flex items-center gap-1.5"
                          >
                            <input
                              type="text"
                              inputMode="numeric"
                              aria-label={`Limit anggaran ${cat.name}`}
                              autoFocus
                              value={budgetDraft}
                              onChange={(e) => setBudgetDraft(e.target.value.replace(/\D/g, ''))}
                              placeholder="Limit Rp"
                              className="h-9 w-28 rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] px-2 text-right text-sm outline-none focus-visible:border-[#047857]"
                            />
                            <button
                              type="submit"
                              className="h-9 rounded-full bg-[#047857] px-3 text-xs font-semibold text-white"
                            >
                              OK
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBudgetId(cat.id);
                              setBudgetDraft(budget ? String(budget) : '');
                            }}
                            className="min-h-9 px-1.5 text-right text-xs font-semibold tabular-nums"
                          >
                            <span className={over ? 'text-[#C4271B]' : 'text-[#1C1B1B]'}>
                              {formatCompactIDR(spent, data.hideBalances)}
                            </span>
                            <span className="text-[#5A665F]">
                              {' '}
                              / {budget > 0 ? formatCompactIDR(budget, data.hideBalances) : 'Set Limit'}
                            </span>
                          </button>
                        )}
                      </div>

                      {budget > 0 && (
                        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#F5F7F6]">
                          <div
                            className={`h-full rounded-full transition-all ${
                              over
                                ? 'bg-[#C4271B]'
                                : pct >= 80
                                  ? 'bg-[#DEB223]'
                                  : 'bg-[#047857]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </section>
        )}

        {/* TAB: WALLETS & INSTALLMENTS */}
        {tab === 'wallets' && (
          <section className="space-y-5">
            {/* Penty Segmented Pill Switcher */}
            <div className="grid grid-cols-2 gap-1 rounded-full bg-[#F5F7F6] p-1">
              <button
                type="button"
                onClick={() => setWalletSubTab('wallets')}
                className={`min-h-10 rounded-full text-xs font-semibold transition-colors ${
                  walletSubTab === 'wallets' ? 'bg-[#047857] text-white' : 'text-[#5A665F]'
                }`}
              >
                Dompet ({data.wallets.length})
              </button>
              <button
                type="button"
                onClick={() => setWalletSubTab('installments')}
                className={`min-h-10 rounded-full text-xs font-semibold transition-colors ${
                  walletSubTab === 'installments' ? 'bg-[#047857] text-white' : 'text-[#5A665F]'
                }`}
              >
                Cicilan ({installmentSummary.active.length})
              </button>
            </div>

            {walletSubTab === 'wallets' ? (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#1C1B1B]">Daftar Dompet</h2>
                  <button
                    type="button"
                    onClick={() => setWalletModalOpen(true)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#047857] px-4 text-xs font-semibold text-white hover:bg-[#065F46]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Tambah Dompet
                  </button>
                </div>

                {/* Apple Wallet Stacked Cards */}
                <div className="pt-1">
                  {data.wallets.map((w, idx) => {
                    const activeId = selectedWalletCardId ?? data.wallets[data.wallets.length - 1]?.id;
                    const isExpanded = w.id === activeId;
                    const isFirst = idx === 0;
                    const typeLabel =
                      w.type === 'bank'
                        ? 'Rekening Bank'
                        : w.type === 'ewallet'
                          ? 'E-Wallet / QRIS'
                          : w.type === 'cash'
                            ? 'Uang Tunai'
                            : 'Kartu Kredit';

                    return (
                      <div
                        key={w.id}
                        style={{ backgroundColor: w.color }}
                        className={`relative overflow-hidden rounded-3xl border border-white/25 text-white transition-all duration-300 ${
                          isFirst ? '' : '-mt-16'
                        } ${isExpanded ? 'mb-3 pb-5 pt-4 shadow-lg' : 'pb-20 pt-4'}`}
                      >
                        {/* Subtle card chip & geometric accent */}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/10"
                        />

                        {/* Card Top Strip (always visible in stack) */}
                        <button
                          type="button"
                          onClick={() => setSelectedWalletCardId(w.id)}
                          aria-expanded={isExpanded}
                          className="relative flex w-full items-center justify-between px-5 text-left"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20">
                              <WalletTypeIcon type={w.type} className="h-4 w-4" />
                            </span>
                            <div>
                              <p className="text-sm font-bold leading-tight">{w.name}</p>
                              <p className="text-[11px] text-white/75">{typeLabel}</p>
                            </div>
                          </div>
                          <span className="text-sm font-bold tabular-nums">
                            {formatCompactIDR(walletBalances[w.id] ?? 0, data.hideBalances)}
                          </span>
                        </button>

                        {/* Expanded Card Body */}
                        {isExpanded && (
                          <div className="relative mt-6 px-5">
                            <p className="text-[11px] font-medium uppercase tracking-wider text-white/75">
                              Saldo Tersedia
                            </p>
                            <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums">
                              {formatIDR(walletBalances[w.id] ?? 0, data.hideBalances)}
                            </p>

                            <div className="mt-5 flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => setTxModalOpen(true)}
                                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white/20 px-3.5 text-xs font-semibold text-white hover:bg-white/30"
                              >
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                Catat Transaksi
                              </button>
                              {data.wallets.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    deleteWallet(w.id);
                                    setSelectedWalletCardId(null);
                                  }}
                                  aria-label={`Hapus dompet ${w.name}`}
                                  className="inline-flex min-h-9 items-center gap-1 rounded-full bg-black/20 px-3 text-xs font-semibold text-white/90 hover:bg-black/35"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  Hapus
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Family Sync Quick Card */}
                <div className="rounded-2xl border border-[#E3E8E5] bg-[#E8F5EF] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-bold text-[#047857]">Sinkronisasi Keluarga</h2>
                      <p className="mt-0.5 text-xs text-[#3E4943]">
                        {profile
                          ? `Terhubung sebagai ${profile.displayName} (${profile.familyCode})`
                          : 'Buat akun & Family ID agar suami-istri bisa saling pantau.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFamilyModalOpen(true)}
                      className="min-h-10 shrink-0 rounded-full bg-[#047857] px-4 text-xs font-semibold text-white"
                    >
                      {profile ? 'Kelola' : 'Atur Akun'}
                    </button>
                  </div>
                </div>

                {/* Backup & Data */}
                <div className="space-y-3 rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-4">
                  <h2 className="text-sm font-bold text-[#1C1B1B]">Cadangkan & Kelola Data</h2>
                  <p className="text-xs text-[#5A665F]">
                    Unduh backup JSON atau export ke Excel/CSV kapan saja.
                  </p>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleExportJSON}
                      className="flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#E3E8E5] bg-white text-xs font-semibold text-[#1C1B1B]"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      Backup JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#E3E8E5] bg-white text-xs font-semibold text-[#1C1B1B]"
                    >
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      Restore JSON
                    </button>
                    <button
                      type="button"
                      onClick={handleExportCSV}
                      className="flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#E3E8E5] bg-white text-xs font-semibold text-[#1C1B1B]"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      Export CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('Reset semua transaksi, dompet, dan cicilan ke awal?')) {
                          resetAllData();
                          showToast('Data berhasil di-reset.');
                        }
                      }}
                      className="flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#C4271B]/25 bg-[#FEF3F2] text-xs font-semibold text-[#C4271B]"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      Reset Data
                    </button>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json"
                    onChange={handleImportFile}
                    className="hidden"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-xs font-medium text-[#5A665F]">Total Sisa Cicilan</p>
                      <p className="mt-1 text-lg font-extrabold tabular-nums text-[#C4271B]">
                        {formatCompactIDR(installmentSummary.totalRemainingDebt, data.hideBalances)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[#5A665F]">Belum Dibayar Bulan Ini</p>
                      <p className="mt-1 text-lg font-extrabold tabular-nums text-[#1C1B1B]">
                        {formatCompactIDR(installmentSummary.dueThisMonth, data.hideBalances)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#1C1B1B]">Cicilan Aktif</h2>
                  <button
                    type="button"
                    onClick={() => setInstallmentModalOpen(true)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#047857] px-4 text-xs font-semibold text-white hover:bg-[#065F46]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Tambah Cicilan
                  </button>
                </div>

                {installmentSummary.active.length === 0 ? (
                  <div className="rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-6 text-center">
                    <p className="text-sm font-bold text-[#1C1B1B]">Belum ada cicilan aktif</p>
                    <p className="mt-1 text-xs text-[#5A665F]">
                      Catat tagihan paylater, kredit, atau pinjaman dengan nominal tetap bulanan agar mudah dipantau.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {installmentSummary.active.map((inst) => {
                      const remMonths = inst.totalMonths - inst.paidMonths;
                      const remAmount = remMonths * inst.monthlyAmount;
                      const pct = Math.min(100, Math.round((inst.paidMonths / inst.totalMonths) * 100));
                      const paidThisMonth = inst.lastPaidMonth === currentMonthKey;
                      const selectedWalletId =
                        payWalletByInst[inst.id] ?? data.wallets[1]?.id ?? data.wallets[0]?.id ?? '';

                      const interestInfo =
                        inst.principalAmount && inst.principalAmount > 0
                          ? {
                              amount: inst.monthlyAmount * inst.totalMonths - inst.principalAmount,
                              pct: (
                                ((inst.monthlyAmount * inst.totalMonths - inst.principalAmount) /
                                  inst.principalAmount) *
                                100
                              ).toFixed(1),
                            }
                          : null;

                      return (
                        <div
                          key={inst.id}
                          className="space-y-3 rounded-2xl border border-[#E3E8E5] bg-white p-4"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-bold text-[#1C1B1B]">{inst.name}</p>
                              <p className="mt-0.5 text-xs text-[#5A665F]">
                                Jatuh tempo tgl {inst.dueDay} • {inst.paidMonths}/{inst.totalMonths} bulan
                              </p>
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="font-bold tabular-nums text-[#1C1B1B]">
                                {formatIDR(inst.monthlyAmount, data.hideBalances)}
                                <span className="text-xs font-normal text-[#5A665F]">/bln</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => deleteInstallment(inst.id)}
                                aria-label={`Hapus cicilan ${inst.name}`}
                                className="flex h-9 w-9 items-center justify-center rounded-full text-[#C4271B] hover:bg-[#FEF3F2]"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          <div className="h-2 w-full overflow-hidden rounded-full bg-[#F5F7F6]">
                            <div
                              className="h-full rounded-full bg-[#047857] transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="text-[#5A665F]">
                              Sisa: <strong className="text-[#1C1B1B]">{formatIDR(remAmount, data.hideBalances)}</strong> ({remMonths} bln)
                            </span>
                            {interestInfo && interestInfo.amount > 0 && (
                              <span className="font-medium tabular-nums text-[#C4271B]">
                                Bunga: {formatCompactIDR(interestInfo.amount, data.hideBalances)} ({interestInfo.pct}%)
                              </span>
                            )}
                          </div>

                          {paidThisMonth ? (
                            <div className="flex items-center gap-1.5 rounded-full bg-[#E8F5EF] px-3.5 py-2 text-xs font-semibold text-[#047857]">
                              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                              Sudah dibayar bulan ini
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 pt-1">
                              <select
                                aria-label={`Pilih dompet untuk bayar ${inst.name}`}
                                value={selectedWalletId}
                                onChange={(e) =>
                                  setPayWalletByInst((prev) => ({
                                    ...prev,
                                    [inst.id]: e.target.value,
                                  }))
                                }
                                className="min-h-11 flex-1 rounded-full border border-[#E3E8E5] bg-[#F5F7F6] px-3 text-xs font-medium outline-none focus-visible:border-[#047857]"
                              >
                                {data.wallets.map((w) => (
                                  <option key={w.id} value={w.id}>
                                    {w.name}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!selectedWalletId) return;
                                  payInstallment(inst.id, selectedWalletId);
                                  showToast(`Cicilan ${inst.name} bulan ini tercatat!`);
                                }}
                                className="min-h-11 shrink-0 rounded-full bg-[#047857] px-4 text-xs font-semibold text-white hover:bg-[#065F46]"
                              >
                                Bayar Bulan Ini
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {installmentSummary.completed.length > 0 && (
                  <div className="space-y-2.5 pt-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#5A665F]">Lunas</h3>
                    {installmentSummary.completed.map((inst) => (
                      <div
                        key={inst.id}
                        className="flex items-center justify-between rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-3.5"
                      >
                        <div>
                          <p className="font-semibold text-[#1C1B1B]">{inst.name}</p>
                          <p className="text-xs font-medium text-[#047857]">
                            Lunas ({inst.totalMonths}/{inst.totalMonths} bln)
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => deleteInstallment(inst.id)}
                          aria-label={`Hapus riwayat cicilan ${inst.name}`}
                          className="flex h-10 w-10 items-center justify-center rounded-full text-[#C4271B] hover:bg-[#FEF3F2]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </main>

      {/* Penty Bottom Navigation with Active Pill Indicator */}
      <nav
        aria-label="Navigasi utama"
        className="safe-bottom fixed bottom-0 left-0 right-0 z-30 border-t border-[#E3E8E5] bg-white/95 backdrop-blur-md"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 items-center px-2 pt-1.5">
          <button
            type="button"
            onClick={() => setTab('home')}
            className={`flex min-h-12 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              tab === 'home' ? 'text-[#047857]' : 'text-[#5A665F]'
            }`}
          >
            <span
              className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${
                tab === 'home' ? 'bg-[#E8F5EF]' : ''
              }`}
            >
              <Home className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>Beranda</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('transactions')}
            className={`flex min-h-12 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              tab === 'transactions' ? 'text-[#047857]' : 'text-[#5A665F]'
            }`}
          >
            <span
              className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${
                tab === 'transactions' ? 'bg-[#E8F5EF]' : ''
              }`}
            >
              <Receipt className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>Transaksi</span>
          </button>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setTxModalOpen(true)}
              aria-label="Catat transaksi baru"
              className="flex h-12 w-12 items-center justify-center rounded-full bg-[#047857] text-white transition-colors hover:bg-[#065F46]"
            >
              <Plus className="h-6 w-6" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setTab('budget')}
            className={`flex min-h-12 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              tab === 'budget' ? 'text-[#047857]' : 'text-[#5A665F]'
            }`}
          >
            <span
              className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${
                tab === 'budget' ? 'bg-[#E8F5EF]' : ''
              }`}
            >
              <PieChart className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>Anggaran</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('wallets')}
            className={`flex min-h-12 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              tab === 'wallets' ? 'text-[#047857]' : 'text-[#5A665F]'
            }`}
          >
            <span
              className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${
                tab === 'wallets' ? 'bg-[#E8F5EF]' : ''
              }`}
            >
              <WalletIcon className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>Dompet</span>
          </button>
        </div>
      </nav>

      {/* Modals */}
      <TransactionModal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        wallets={data.wallets}
        categories={data.categories}
        onSave={(tx) => {
          addTransaction(tx);
          showToast('Transaksi tersimpan!');
        }}
      />

      <WalletModal
        open={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        onSave={(w) => {
          addWallet(w);
          showToast(`Dompet "${w.name}" ditambahkan!`);
        }}
      />

      <InstallmentModal
        open={installmentModalOpen}
        onClose={() => setInstallmentModalOpen(false)}
        onSave={(inst) => {
          addInstallment(inst);
          showToast(`Cicilan "${inst.name}" ditambahkan!`);
        }}
      />

      <FamilyModal
        open={familyModalOpen}
        onClose={() => setFamilyModalOpen(false)}
        profile={profile}
        cloudConfigured={cloudConfigured}
        syncing={syncing}
        onConfigureSupabase={(url, key) => {
          configureSupabase(url, key);
          showToast('Konfigurasi Supabase disimpan!');
        }}
        onCreateLocal={(name) => {
          createLocalAccount(name);
          showToast(`Profil "${name}" & Family ID dibuat!`);
        }}
        onSignUpCloud={signUpCloud}
        onSignInCloud={signInCloud}
        onJoinFamily={joinFamilyByCode}
        onSyncNow={() => {
          if (profile?.familyId) {
            void syncFromCloud(profile.familyId);
            showToast('Data keluarga disinkronkan!');
          }
        }}
        onSignOut={() => {
          void signOut();
          showToast('Keluar dari akun.');
        }}
      />
    </div>
  );
}

export default App;
