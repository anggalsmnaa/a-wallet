import { useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import type { Category, TransactionType, Wallet } from '../types';
import { getTodayISO } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  wallets: Wallet[];
  categories: Category[];
  onSave: (tx: {
    type: TransactionType;
    amount: number;
    walletId: string;
    toWalletId?: string;
    categoryId?: string;
    note: string;
    date: string;
  }) => void;
}

const QUICK_AMOUNTS = [15000, 25000, 50000, 100000, 250000];

export function TransactionModal({
  open,
  onClose,
  wallets,
  categories,
  onSave,
}: TransactionModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [type, setType] = useState<TransactionType>('expense');
  const [rawAmount, setRawAmount] = useState('');
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? '');
  const [toWalletId, setToWalletId] = useState(wallets[1]?.id ?? wallets[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(getTodayISO);
  const [error, setError] = useState('');

  const filteredCategories = categories.filter((c) => c.type === type);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setType('expense');
      setRawAmount('');
      setWalletId(wallets[0]?.id ?? '');
      setToWalletId(wallets[1]?.id ?? wallets[0]?.id ?? '');
      const firstExp = categories.find((c) => c.type === 'expense');
      setCategoryId(firstExp?.id ?? '');
      setNote('');
      setDate(getTodayISO());
      setError('');
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, wallets, categories]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [onClose]);

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    setError('');
    if (nextType !== 'transfer') {
      const first = categories.find((c) => c.type === nextType);
      setCategoryId(first?.id ?? '');
    }
  };

  const formattedDisplay = rawAmount
    ? new Intl.NumberFormat('id-ID').format(Number(rawAmount))
    : '';

  const handleAmountChange = (value: string) => {
    const digits = value.replace(/\D/g, '');
    setRawAmount(digits);
    if (error) setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(rawAmount);
    if (!amount || amount <= 0) {
      setError('Masukkan nominal lebih dari Rp 0.');
      return;
    }
    if (!walletId) {
      setError('Pilih dompet terlebih dahulu.');
      return;
    }
    if (type === 'transfer') {
      if (!toWalletId || toWalletId === walletId) {
        setError('Dompet tujuan harus berbeda dari dompet asal.');
        return;
      }
    } else if (!categoryId) {
      setError('Pilih kategori terlebih dahulu.');
      return;
    }

    onSave({
      type,
      amount,
      walletId,
      toWalletId: type === 'transfer' ? toWalletId : undefined,
      categoryId: type === 'transfer' ? undefined : categoryId,
      note: note.trim(),
      date,
    });
    dialogRef.current?.close();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="tx-modal-title"
      className="m-auto w-[min(100%-1.5rem,28rem)] rounded-3xl border border-[#E5E5E0] bg-white p-0 text-[#111111]"
    >
      <div className="flex items-center justify-between border-b border-[#E5E5E0] px-5 py-4">
        <h1 id="tx-modal-title" className="text-lg font-bold">
          Catat Transaksi
        </h1>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Tutup dialog"
          className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 p-5" noValidate>
        {/* Penty Segmented Pill Control */}
        <fieldset className="grid grid-cols-3 gap-1 rounded-full bg-[#F7F7F5] p-1">
          <legend className="sr-only">Jenis Transaksi</legend>
          {(
            [
              { id: 'expense', label: 'Keluar' },
              { id: 'income', label: 'Masuk' },
              { id: 'transfer', label: 'Transfer' },
            ] as const
          ).map((item) => {
            const active = type === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTypeChange(item.id)}
                className={`min-h-10 rounded-full text-sm font-semibold transition-colors ${
                  active
                    ? item.id === 'expense'
                      ? 'bg-[#111111] text-white'
                      : item.id === 'income'
                        ? 'bg-[#111111] text-white'
                        : 'bg-[#404040] text-white'
                    : 'text-[#666666] hover:text-[#111111]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </fieldset>

        {/* Amount (Amount comes first, Penty-style centered large display) */}
        <div>
          <label htmlFor="tx-amount" className="mb-1.5 block text-xs font-semibold text-[#666666]">
            Nominal (Rp)
          </label>
          <div className="relative flex items-center">
            <span className="pointer-events-none absolute left-4 text-lg font-bold text-[#666666]">
              Rp
            </span>
            <input
              id="tx-amount"
              name="amount"
              type="text"
              inputMode="numeric"
              enterKeyHint="next"
              autoFocus
              required
              value={formattedDisplay}
              onChange={(e) => handleAmountChange(e.target.value)}
              placeholder="0"
              aria-invalid={error ? 'true' : undefined}
              className="min-h-14 w-full rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] pl-12 pr-4 text-2xl font-bold tabular-nums outline-none focus-visible:border-[#111111] focus-visible:bg-white"
            />
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {QUICK_AMOUNTS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => handleAmountChange(String(amt))}
                className="rounded-full border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 py-1.5 text-xs font-semibold text-[#404040] transition-colors hover:border-[#111111] hover:bg-[#FEF9C3] hover:text-[#111111]"
              >
                +{amt / 1000}rb
              </button>
            ))}
          </div>
        </div>

        {/* Wallets */}
        <div className={type === 'transfer' ? 'grid grid-cols-2 gap-3' : ''}>
          <div>
            <label htmlFor="tx-wallet" className="mb-1.5 block text-xs font-semibold text-[#666666]">
              {type === 'transfer' ? 'Dari Dompet' : 'Dompet'}
            </label>
            <select
              id="tx-wallet"
              name="walletId"
              value={walletId}
              onChange={(e) => setWalletId(e.target.value)}
              className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 font-medium outline-none focus-visible:border-[#111111]"
            >
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>

          {type === 'transfer' && (
            <div>
              <label htmlFor="tx-to-wallet" className="mb-1.5 block text-xs font-semibold text-[#666666]">
                Ke Dompet
              </label>
              <select
                id="tx-to-wallet"
                name="toWalletId"
                value={toWalletId}
                onChange={(e) => setToWalletId(e.target.value)}
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 font-medium outline-none focus-visible:border-[#111111]"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Category Grid */}
        {type !== 'transfer' && (
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-[#666666]">
              Kategori
            </span>
            <div className="grid grid-cols-4 gap-2">
              {filteredCategories.map((cat) => {
                const selected = categoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`relative flex min-h-15 flex-col items-center justify-center rounded-2xl border p-1.5 text-center transition-colors ${
                      selected
                        ? 'border-[#111111] bg-[#FEF9C3] text-[#111111]'
                        : 'border-[#E5E5E0] bg-[#F7F7F5] text-[#404040] hover:border-[#111111]/40'
                    }`}
                  >
                    {selected && (
                      <Check className="absolute right-1.5 top-1.5 h-3 w-3 text-[#111111]" aria-hidden="true" />
                    )}
                    <CategoryIcon name={cat.icon} className="h-4 w-4" />
                    <span className="mt-1 line-clamp-1 text-[11px] font-semibold">{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Note & Date */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="tx-note" className="mb-1.5 block text-xs font-semibold text-[#666666]">
              Catatan (opsional)
            </label>
            <input
              id="tx-note"
              name="note"
              type="text"
              enterKeyHint="done"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Misal: Kopi susu"
              className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 outline-none focus-visible:border-[#111111] focus-visible:bg-white"
            />
          </div>
          <div>
            <label htmlFor="tx-date" className="mb-1.5 block text-xs font-semibold text-[#666666]">
              Tanggal
            </label>
            <input
              id="tx-date"
              name="date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 outline-none focus-visible:border-[#111111] focus-visible:bg-white"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-[#FEF3F2] px-3 py-2 text-xs font-semibold text-[#C4271B]">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="min-h-12 w-full rounded-full bg-[#111111] px-4 font-semibold text-white transition-colors hover:bg-[#222222]"
        >
          Simpan Transaksi
        </button>
      </form>
    </dialog>
  );
}
