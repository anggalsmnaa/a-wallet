import { useEffect, useState } from 'react';
import { Banknote, Building2, CreditCard, Pencil, Plus, RotateCcw, Smartphone, Trash2, X } from 'lucide-react';
import type { AppCurrency, AppLanguage, PentyWallet, WalletType } from '../types/penty';
import { formatMoney, getNumberLocale, useT } from '../i18n/translations';
import { getWalletName } from '../utils/exportData';

interface WalletsModalProps {
  open: boolean;
  onClose: () => void;
  language: AppLanguage;
  currency: AppCurrency;
  hideBalances: boolean;
  wallets: PentyWallet[];
  walletBalances: Record<string, number>;
  onAddWallet: (w: Omit<PentyWallet, 'id'>) => void;
  onUpdateWallet: (id: string, patch: Partial<Omit<PentyWallet, 'id'>>) => void;
  onDeleteWallet: (id: string) => void;
  onRestoreWallet: (w: PentyWallet) => void;
}

const WALLET_COLORS = ['#111111', '#2563EB', '#EAB308', '#7C3AED', '#CC6F2C', '#3D4A52'];

export function WalletTypeIcon({ type, className = 'h-4 w-4' }: { type: WalletType; className?: string }) {
  if (type === 'bank') return <Building2 className={className} aria-hidden="true" />;
  if (type === 'ewallet') return <Smartphone className={className} aria-hidden="true" />;
  if (type === 'credit') return <CreditCard className={className} aria-hidden="true" />;
  return <Banknote className={className} aria-hidden="true" />;
}

export function WalletsModal({
  open,
  onClose,
  language,
  currency,
  hideBalances,
  wallets,
  walletBalances,
  onAddWallet,
  onUpdateWallet,
  onDeleteWallet,
  onRestoreWallet,
}: WalletsModalProps) {
  const t = useT(language);
  const isId = language === 'id';
  const numLocale = getNumberLocale(currency, language);

  const [mode, setMode] = useState<'list' | 'form'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<WalletType>('bank');
  const [initialBalance, setInitialBalance] = useState('');
  const [color, setColor] = useState('#111111');
  const [undoWallet, setUndoWallet] = useState<PentyWallet | null>(null);

  useEffect(() => {
    if (!undoWallet) return;
    const timer = setTimeout(() => setUndoWallet(null), 5000);
    return () => clearTimeout(timer);
  }, [undoWallet]);

  if (!open) return null;

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setType('bank');
    setInitialBalance('');
    setColor('#2563EB');
    setMode('form');
  };

  const openEdit = (w: PentyWallet) => {
    setEditingId(w.id);
    setName(getWalletName(w, language));
    setType(w.type);
    setInitialBalance(String(w.initialBalance || 0));
    setColor(w.color);
    setMode('form');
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
    setMode('list');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 pb-24 sm:items-center sm:pb-4">
      <div className="max-h-[82dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#111111]">
            {mode === 'form'
              ? editingId
                ? isId
                  ? 'Edit Dompet'
                  : 'Edit Wallet'
                : isId
                  ? 'Tambah Dompet Baru'
                  : 'Add New Wallet'
              : isId
                ? 'Kelola Multi-Dompet'
                : 'Manage Wallets'}
          </h2>
          <button
            type="button"
            onClick={() => {
              setMode('list');
              onClose();
            }}
            aria-label={t.closeAria}
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {mode === 'list' ? (
          <div className="mt-4 space-y-3">
            {wallets.map((w) => {
              const bal = walletBalances[w.id] ?? w.initialBalance;
              return (
                <div
                  key={w.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#E5E5E0] bg-white p-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                      style={{ backgroundColor: w.color }}
                    >
                      <WalletTypeIcon type={w.type} className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#111111]">
                        {getWalletName(w, language)}
                      </p>
                      <p className="text-xs font-semibold tabular-nums text-[#666666]">
                        {formatMoney(bal, currency, hideBalances, language)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(w)}
                      aria-label={t.editBtn}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-[#111111] hover:bg-[#F7F7F5]"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    {wallets.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setUndoWallet(w);
                          onDeleteWallet(w.id);
                        }}
                        aria-label={t.deleteAria}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-[#C4271B] hover:bg-[#FEF3F2]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {undoWallet && (
              <div className="flex items-center justify-between rounded-2xl bg-[#111111] px-4 py-2.5 text-white">
                <span className="text-xs font-medium">
                  {isId ? 'Dompet dihapus' : 'Wallet deleted'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onRestoreWallet(undoWallet);
                    setUndoWallet(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-[#FACC15] px-3 py-1 text-xs font-bold text-[#111111]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.undoBtn}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={openCreate}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#111111] text-sm font-semibold text-white hover:bg-[#222222]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {isId ? 'Tambah dompet baru' : 'Add new wallet'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div>
              <label htmlFor="wallet-name" className="mb-1 block text-xs font-semibold text-[#666666]">
                {isId ? 'Nama dompet' : 'Wallet name'}
              </label>
              <input
                id="wallet-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isId ? 'mis. BCA, GoPay, Dompet Tunai' : 'e.g. BCA, GoPay, Cash'}
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111]"
              />
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#666666]">
                {isId ? 'Jenis dompet' : 'Wallet type'}
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    { id: 'cash', label: isId ? 'Tunai' : 'Cash' },
                    { id: 'bank', label: 'Bank' },
                    { id: 'ewallet', label: 'E-Wallet' },
                    { id: 'credit', label: isId ? 'Kartu Kredit' : 'Credit Card' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setType(item.id)}
                    className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold ${
                      type === item.id
                        ? 'border-[#111111] bg-[#111111] text-white'
                        : 'border-[#E5E5E0] bg-[#F7F7F5] text-[#404040]'
                    }`}
                  >
                    <WalletTypeIcon type={item.id} className="h-4 w-4" />
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="wallet-balance" className="mb-1 block text-xs font-semibold text-[#666666]">
                {isId ? `Saldo awal (${currency})` : `Initial balance (${currency})`}
              </label>
              <input
                id="wallet-balance"
                type="text"
                inputMode="numeric"
                value={initialBalance ? new Intl.NumberFormat(numLocale).format(Number(initialBalance)) : ''}
                onChange={(e) => setInitialBalance(e.target.value.replace(/\D/g, ''))}
                placeholder="0"
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 font-bold outline-none focus-visible:border-[#111111]"
              />
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#666666]">
                {isId ? 'Warna aksen' : 'Accent color'}
              </p>
              <div className="flex gap-2">
                {WALLET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-label={c}
                    className={`h-8 w-8 rounded-full border-2 ${
                      color === c ? 'border-[#FACC15] scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMode('list')}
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
        )}
      </div>
    </div>
  );
}
