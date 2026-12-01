import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppCurrency,
  AppLanguage,
  PentyCategory,
  PentyTransaction,
  PentyWallet,
  WalletType,
} from '../types/penty';
import {
  formatMoney,
  formatShortMoney,
  getCategoryName,
  getNumberLocale,
  useT,
} from '../i18n/translations';
import { formatDateLabel } from '../utils/format';
import { getWalletName } from '../utils/exportData';
import { WalletTypeIcon } from '../components/WalletsModal';

interface WalletsScreenProps {
  language: AppLanguage;
  currency: AppCurrency;
  hideBalances: boolean;
  totalBalance: number;
  wallets: PentyWallet[];
  walletBalances: Record<string, number>;
  transactions: PentyTransaction[];
  categories: PentyCategory[];
  autoOpenAdd?: boolean;
  onConsumeAutoOpenAdd?: () => void;
  onToggleHide: () => void;
  onTransferFromWallet: (walletId: string) => void;
  onAddWallet: (w: Omit<PentyWallet, 'id'>) => void;
  onUpdateWallet: (id: string, patch: Partial<Omit<PentyWallet, 'id'>>) => void;
  onDeleteWallet: (id: string) => void;
  onRestoreWallet: (w: PentyWallet) => void;
}

const WALLET_COLORS = ['#111111', '#2563EB', '#EAB308', '#7C3AED', '#CC6F2C', '#3D4A52'];

const WALLET_TYPE_LABELS: Record<WalletType, { id: string; en: string }> = {
  cash: { id: 'Tunai', en: 'Cash' },
  bank: { id: 'Rekening Bank', en: 'Bank Account' },
  ewallet: { id: 'Dompet Digital', en: 'E-Wallet' },
  credit: { id: 'Kartu Kredit', en: 'Credit Card' },
};

export function WalletsScreen({
  language,
  currency,
  hideBalances,
  totalBalance,
  wallets,
  walletBalances,
  transactions,
  categories,
  autoOpenAdd = false,
  onConsumeAutoOpenAdd,
  onToggleHide,
  onTransferFromWallet,
  onAddWallet,
  onUpdateWallet,
  onDeleteWallet,
  onRestoreWallet,
}: WalletsScreenProps) {
  const t = useT(language);
  const isId = language === 'id';
  const numLocale = getNumberLocale(currency, language);

  const [manageMode, setManageMode] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<WalletType>('bank');
  const [initialBalance, setInitialBalance] = useState('');
  const [color, setColor] = useState('#111111');
  const [undoWallet, setUndoWallet] = useState<PentyWallet | null>(null);

  const openCreateForm = () => {
    setEditingId(null);
    setName('');
    setType('bank');
    setInitialBalance('');
    setColor('#2563EB');
    setFormOpen(true);
  };

  useEffect(() => {
    if (autoOpenAdd) {
      openCreateForm();
      onConsumeAutoOpenAdd?.();
    }
  }, [autoOpenAdd, onConsumeAutoOpenAdd]);

  useEffect(() => {
    if (!undoWallet) return;
    const timer = setTimeout(() => setUndoWallet(null), 5000);
    return () => clearTimeout(timer);
  }, [undoWallet]);

  const openEditForm = (w: PentyWallet) => {
    setEditingId(w.id);
    setName(getWalletName(w, language));
    setType(w.type);
    setInitialBalance(String(w.initialBalance || 0));
    setColor(w.color);
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const initBal = Number(initialBalance.replace(/\D/g, '') || '0');
    if (editingId) {
      onUpdateWallet(editingId, {
        name: name.trim(),
        nameId: name.trim(),
        type,
        initialBalance: initBal,
        color,
      });
    } else {
      onAddWallet({
        name: name.trim(),
        nameId: name.trim(),
        type,
        initialBalance: initBal,
        color,
      });
    }
    setFormOpen(false);
  };

  // Compute percentage denominator (sum of positive balances so percentages cleanly total 100%)
  const totalPositiveBalance = useMemo(() => {
    return wallets.reduce((acc, w) => {
      const bal = walletBalances[w.id] ?? w.initialBalance;
      return acc + Math.max(0, bal);
    }, 0);
  }, [wallets, walletBalances]);

  // Latest transaction per wallet (including incoming or outgoing transfers!)
  const latestTxByWallet = useMemo(() => {
    const defaultId = wallets[0]?.id ?? 'cash';
    const map: Record<string, PentyTransaction | undefined> = {};
    const sorted = [...transactions].sort((a, b) => b.createdAt - a.createdAt);
    for (const tx of sorted) {
      if (tx.type === 'transfer') {
        const fromId = tx.walletId || defaultId;
        const toId = tx.toWalletId;
        if (!map[fromId]) map[fromId] = tx;
        if (toId && !map[toId]) map[toId] = tx;
      } else {
        const wid = tx.walletId && walletBalances[tx.walletId] !== undefined ? tx.walletId : defaultId;
        if (!map[wid]) map[wid] = tx;
      }
    }
    return map;
  }, [transactions, wallets, walletBalances]);

  return (
    <div className="space-y-5 pb-6">
      {/* Header */}
      <header className="flex items-center justify-between pt-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111111]">
            {isId ? 'Dompet' : 'Wallets'}
          </h1>
          <p className="mt-0.5 text-xs text-[#666666]">
            {wallets.length} {isId ? 'dompet aktif' : 'active wallets'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setManageMode((m) => !m)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition-colors ${
              manageMode
                ? 'bg-[#111111] text-white'
                : 'border border-[#E5E5E0] bg-white text-[#111111] hover:border-[#111111]'
            }`}
          >
            {manageMode ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {isId ? 'Selesai' : 'Done'}
              </>
            ) : (
              <>
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                {isId ? 'Kelola' : 'Manage'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[#FACC15] px-3.5 text-xs font-bold text-[#111111] hover:bg-[#EAB308]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {isId ? 'Tambah Dompet' : 'Add Wallet'}
          </button>
        </div>
      </header>

      {/* Total Semua Dompet Hero Card */}
      <section className="relative overflow-hidden rounded-3xl bg-[#111111] p-5 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[#222222]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-3 top-6 h-14 w-14 rounded-full border-4 border-[#FACC15]/40"
        />

        <div className="relative flex items-center justify-between">
          <span className="text-xs font-medium text-white/75">
            {isId ? 'Total Semua Dompet' : 'Total All Wallets'}
          </span>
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

        <p className="relative mt-1.5 text-3xl font-extrabold tracking-tight tabular-nums">
          {formatMoney(totalBalance, currency, hideBalances, language)}
        </p>

        {/* Distribution Bar */}
        {totalPositiveBalance > 0 && (
          <div className="relative mt-4 space-y-2">
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/15">
              {wallets.map((w) => {
                const bal = Math.max(0, walletBalances[w.id] ?? w.initialBalance);
                const pct = (bal / totalPositiveBalance) * 100;
                if (pct <= 0) return null;
                return (
                  <div
                    key={w.id}
                    style={{
                      width: `${pct}%`,
                      backgroundColor: w.color === '#111111' ? '#FACC15' : w.color,
                    }}
                    className="h-full first:rounded-l-full last:rounded-r-full"
                  />
                );
              })}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/75">
              {wallets.map((w) => {
                const bal = Math.max(0, walletBalances[w.id] ?? w.initialBalance);
                const pct = totalPositiveBalance > 0 ? Math.round((bal / totalPositiveBalance) * 100) : 0;
                return (
                  <span key={w.id} className="inline-flex items-center gap-1">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: w.color === '#111111' ? '#FACC15' : w.color }}
                    />
                    {getWalletName(w, language)} {pct}%
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Undo Deleted Wallet Toast */}
      {undoWallet && (
        <div className="flex items-center justify-between rounded-2xl bg-[#111111] px-4 py-3 text-xs text-white">
          <span>
            {isId ? 'Dompet dihapus:' : 'Wallet deleted:'}{' '}
            <strong>{getWalletName(undoWallet, language)}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              onRestoreWallet(undoWallet);
              setUndoWallet(null);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-[#FACC15] px-3 py-1 font-bold text-[#111111]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {isId ? 'Urungkan' : 'Undo'}
          </button>
        </div>
      )}

      {/* Full Wallet List */}
      <section className="space-y-3">
        {wallets.map((w) => {
          const bal = walletBalances[w.id] ?? w.initialBalance;
          const pct =
            totalPositiveBalance > 0
              ? Math.round((Math.max(0, bal) / totalPositiveBalance) * 100)
              : 0;
          const lastTx = latestTxByWallet[w.id];
          const lastCat = lastTx ? categories.find((c) => c.id === lastTx.categoryId) : undefined;
          const isIncomingTransfer = lastTx?.type === 'transfer' && lastTx.toWalletId === w.id;

          return (
            <article
              key={w.id}
              className="rounded-2xl border border-[#E5E5E0] bg-white p-4 transition-colors hover:border-[#111111]/40"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white"
                    style={{ backgroundColor: w.color }}
                  >
                    <WalletTypeIcon type={w.type} className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-[15px] font-bold text-[#111111]">
                        {getWalletName(w, language)}
                      </h2>
                      <span className="rounded-full bg-[#FEF9C3] px-2 py-0.5 text-[10px] font-bold text-[#111111] tabular-nums">
                        {pct}%
                      </span>
                    </div>
                    <p className="text-xs text-[#666666]">
                      {isId ? WALLET_TYPE_LABELS[w.type].id : WALLET_TYPE_LABELS[w.type].en}
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="text-base font-extrabold tabular-nums text-[#111111]">
                    {formatMoney(bal, currency, hideBalances, language)}
                  </p>
                </div>
              </div>

              {/* Percentage Bar */}
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#F7F7F5]">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${Math.min(100, pct)}%`, backgroundColor: w.color }}
                />
              </div>

              {/* Footer: Latest Transaction + Transfer / Manage Controls */}
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#F0F0EC] pt-3">
                <div className="min-w-0 flex-1 text-xs">
                  {lastTx ? (
                    <p className="truncate text-[#666666]">
                      <span className="font-semibold text-[#111111]">
                        {lastTx.note || (lastCat ? getCategoryName(lastCat, language) : 'Transaksi')}
                      </span>{' '}
                      ·{' '}
                      <span
                        className={`font-bold tabular-nums ${
                          lastTx.type === 'income' || isIncomingTransfer
                            ? 'text-[#111111]'
                            : 'text-[#C4271B]'
                        }`}
                      >
                        {lastTx.type === 'income' || isIncomingTransfer ? '+' : '-'}
                        {formatShortMoney(lastTx.amount, currency, hideBalances, language)}
                      </span>{' '}
                      · {formatDateLabel(lastTx.date, language)}
                    </p>
                  ) : (
                    <p className="text-[#888888]">
                      {isId ? 'Belum ada transaksi' : 'No transactions yet'}
                    </p>
                  )}
                </div>

                {manageMode ? (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditForm(w)}
                      aria-label={isId ? `Edit ${getWalletName(w, language)}` : 'Edit wallet'}
                      className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E5E0] bg-[#F7F7F5] text-[#111111] hover:border-[#111111]"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    {wallets.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setUndoWallet(w);
                          onDeleteWallet(w.id);
                        }}
                        aria-label={isId ? `Hapus ${getWalletName(w, language)}` : 'Delete wallet'}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FEF3F2] text-[#C4271B]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={wallets.length < 2}
                    onClick={() => onTransferFromWallet(w.id)}
                    className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border border-[#111111] bg-white px-3 text-[11px] font-bold text-[#111111] hover:bg-[#FEF9C3] disabled:opacity-40"
                  >
                    <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                    Transfer
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </section>

      {/* Add / Edit Wallet Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 pb-24 sm:items-center sm:pb-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-lg space-y-4 rounded-3xl bg-white p-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#111111]">
                {editingId
                  ? isId
                    ? 'Edit Dompet'
                    : 'Edit Wallet'
                  : isId
                    ? 'Tambah Dompet Baru'
                    : 'Add New Wallet'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label={t.closeAria}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#666666]">
                {isId ? 'Nama Dompet' : 'Wallet Name'}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isId ? 'cth. BCA, GoPay, Dana Darurat' : 'e.g. BCA, Cash, Wallet'}
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-sm outline-none focus-visible:border-[#111111] focus-visible:bg-white"
              />
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#666666]">
                {isId ? 'Jenis Dompet' : 'Wallet Type'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(['cash', 'bank', 'ewallet', 'credit'] as WalletType[]).map((wt) => (
                  <button
                    key={wt}
                    type="button"
                    onClick={() => setType(wt)}
                    className={`flex min-h-10 items-center gap-2 rounded-xl border px-3 text-xs font-semibold ${
                      type === wt
                        ? 'border-[#111111] bg-[#FEF9C3] text-[#111111]'
                        : 'border-[#E5E5E0] bg-white text-[#404040]'
                    }`}
                  >
                    <WalletTypeIcon type={wt} className="h-4 w-4" />
                    {isId ? WALLET_TYPE_LABELS[wt].id : WALLET_TYPE_LABELS[wt].en}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#666666]">
                {isId ? `Saldo Awal (${currency})` : `Initial Balance (${currency})`}
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={
                  initialBalance
                    ? new Intl.NumberFormat(numLocale).format(Number(initialBalance))
                    : ''
                }
                onChange={(e) => setInitialBalance(e.target.value.replace(/\D/g, ''))}
                placeholder="0"
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-base font-bold outline-none focus-visible:border-[#111111] focus-visible:bg-white"
              />
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#666666]">
                {isId ? 'Warna Dompet' : 'Color'}
              </p>
              <div className="flex gap-2.5">
                {WALLET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-label={c}
                    className={`h-8 w-8 rounded-full transition-transform ${
                      color === c ? 'scale-110 ring-2 ring-[#111111] ring-offset-2' : ''
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="min-h-12 w-full rounded-full bg-[#111111] text-sm font-bold text-white hover:bg-[#222222]"
            >
              {editingId
                ? isId
                  ? 'Simpan Perubahan'
                  : 'Save Changes'
                : isId
                  ? 'Simpan Dompet'
                  : 'Save Wallet'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
