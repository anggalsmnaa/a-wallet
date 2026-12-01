import { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import type { AppCurrency, AppLanguage, PentyBill, PentyCategory, PentyWallet } from '../types/penty';
import { formatMoney, getCategoryName, getNumberLocale, useT } from '../i18n/translations';
import { formatFullDate, getMonthKey, getTodayISO } from '../utils/format';
import { getWalletName } from '../utils/exportData';

interface BillsModalProps {
  open: boolean;
  onClose: () => void;
  language: AppLanguage;
  currency: AppCurrency;
  bills: PentyBill[];
  categories: PentyCategory[];
  wallets: PentyWallet[];
  onAddBill: (bill: Omit<PentyBill, 'id'>) => void;
  onPayBill: (id: string) => void;
  onDeleteBill: (id: string) => void;
  onRestoreBill: (bill: PentyBill) => void;
}

export function BillsModal({
  open,
  onClose,
  language,
  currency,
  bills,
  categories,
  wallets,
  onAddBill,
  onPayBill,
  onDeleteBill,
  onRestoreBill,
}: BillsModalProps) {
  const t = useT(language);
  const isId = language === 'id';
  const numLocale = getNumberLocale(currency, language);

  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(getTodayISO);
  const [categoryId, setCategoryId] = useState('bills');
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? 'bank');
  const [repeatMonthly, setRepeatMonthly] = useState(true);
  const [undoBill, setUndoBill] = useState<PentyBill | null>(null);

  useEffect(() => {
    if (!undoBill) return;
    const timer = setTimeout(() => setUndoBill(null), 5000);
    return () => clearTimeout(timer);
  }, [undoBill]);

  if (!open) return null;

  const today = getTodayISO();
  const currentMonth = getMonthKey(today);
  const sortedBills = [...bills].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const expenseCategories = categories.filter((c) => c.type === 'expense' || c.type === 'both');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount.replace(/\D/g, ''));
    if (!name.trim() || amt <= 0) return;
    onAddBill({
      name: name.trim(),
      amount: amt,
      dueDate: dueDate || today,
      categoryId,
      walletId,
      repeatMonthly,
    });
    setName('');
    setAmount('');
    setDueDate(today);
    setAdding(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 pb-24 sm:items-center sm:pb-4">
      <div className="max-h-[82dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#111111]">
              {isId ? 'Pengingat Tagihan' : 'Bill Reminders'}
            </h2>
            <p className="text-xs text-[#666666]">
              {isId
                ? 'Pantau jatuh tempo & bayar langsung tercatat ke Riwayat'
                : 'Track due dates & pay directly into your transaction history'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setAdding(false);
              onClose();
            }}
            aria-label={t.closeAria}
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {adding ? (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={isId ? 'Nama tagihan (mis. Listrik PLN, WiFi)' : 'Bill name (e.g. Electricity, WiFi)'}
              className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111]"
            />
            <input
              type="text"
              inputMode="numeric"
              required
              value={amount ? new Intl.NumberFormat(numLocale).format(Number(amount)) : ''}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
              placeholder={isId ? `Nominal (${currency})` : `Amount (${currency})`}
              className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 font-bold outline-none focus-visible:border-[#111111]"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="bill-due" className="mb-1 block text-xs font-semibold text-[#666666]">
                  {isId ? 'Jatuh tempo' : 'Due date'}
                </label>
                <input
                  id="bill-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 text-xs outline-none focus-visible:border-[#111111]"
                />
              </div>
              <div>
                <label htmlFor="bill-cat" className="mb-1 block text-xs font-semibold text-[#666666]">
                  {t.categoryLabel}
                </label>
                <select
                  id="bill-cat"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 text-xs font-semibold outline-none focus-visible:border-[#111111]"
                >
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {getCategoryName(c, language)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="bill-wallet" className="mb-1 block text-xs font-semibold text-[#666666]">
                {isId ? 'Bayar dari dompet' : 'Pay from wallet'}
              </label>
              <select
                id="bill-wallet"
                value={walletId}
                onChange={(e) => setWalletId(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 text-xs font-semibold outline-none focus-visible:border-[#111111]"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {getWalletName(w, language)}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center justify-between rounded-xl border border-[#E5E5E0] px-3.5 py-2.5 text-xs font-semibold text-[#111111]">
              <span>{t.repeatMonthlyTitle}</span>
              <input
                type="checkbox"
                checked={repeatMonthly}
                onChange={(e) => setRepeatMonthly(e.target.checked)}
                className="h-4 w-4 accent-[#111111]"
              />
            </label>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAdding(false)}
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
          <div className="mt-4 space-y-3">
            {sortedBills.length === 0 ? (
              <div className="rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-6 text-center">
                <CalendarClock className="mx-auto h-7 w-7 text-[#666666]" aria-hidden="true" />
                <p className="mt-2 text-sm font-bold text-[#111111]">
                  {isId ? 'Belum ada pengingat tagihan' : 'No bill reminders yet'}
                </p>
                <p className="mt-0.5 text-xs text-[#666666]">
                  {isId
                    ? 'Tambahkan tagihan rutin seperti listrik, internet, atau cicilan'
                    : 'Add recurring bills like electricity, WiFi, or subscriptions'}
                </p>
              </div>
            ) : (
              sortedBills.map((bill) => {
                const isPaidThisMonth = bill.paidMonth === currentMonth;
                const isOverdue = !isPaidThisMonth && bill.dueDate < today;
                return (
                  <div
                    key={bill.id}
                    className="rounded-2xl border border-[#E5E5E0] bg-white p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#111111]">{bill.name}</p>
                        <p className="mt-0.5 text-xs text-[#666666]">
                          {isId ? 'Jatuh tempo' : 'Due'}: {formatFullDate(bill.dueDate, language)}
                          {bill.repeatMonthly ? (isId ? ' · Bulanan' : ' · Monthly') : ''}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold tabular-nums text-[#111111]">
                          {formatMoney(bill.amount, currency, false, language)}
                        </p>
                        <span
                          className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            isPaidThisMonth
                              ? 'bg-[#111111] text-[#FACC15]'
                              : isOverdue
                                ? 'bg-[#FEF3F2] text-[#C4271B]'
                                : 'bg-[#FEF9C3] text-[#111111]'
                          }`}
                        >
                          {isPaidThisMonth
                            ? isId
                              ? 'Lunas bulan ini'
                              : 'Paid this month'
                            : isOverdue
                              ? isId
                                ? 'Terlambat'
                                : 'Overdue'
                              : isId
                                ? 'Menunggu'
                                : 'Upcoming'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isPaidThisMonth}
                        onClick={() => onPayBill(bill.id)}
                        className="flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#111111] text-xs font-semibold text-white disabled:opacity-40"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {isPaidThisMonth
                          ? isId
                            ? 'Sudah dibayar'
                            : 'Paid'
                          : isId
                            ? 'Bayar sekarang'
                            : 'Pay now'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setUndoBill(bill);
                          onDeleteBill(bill.id);
                        }}
                        aria-label={t.deleteAria}
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E5E0] text-[#C4271B] hover:bg-[#FEF3F2]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}

            {undoBill && (
              <div className="flex items-center justify-between rounded-2xl bg-[#111111] px-4 py-2.5 text-white">
                <span className="text-xs font-medium">
                  {isId ? 'Tagihan dihapus' : 'Bill deleted'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onRestoreBill(undoBill);
                    setUndoBill(null);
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
              onClick={() => setAdding(true)}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FACC15] text-sm font-bold text-[#111111] hover:bg-[#EAB308]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {isId ? 'Tambah pengingat tagihan' : 'Add bill reminder'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
