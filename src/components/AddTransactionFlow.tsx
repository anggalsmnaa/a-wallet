import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Camera,
  Check,
  Delete,
  Trash2,
  X,
} from 'lucide-react';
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
  getCategoryName,
  getNumberLocale,
  getQuickAddChips,
  useT,
} from '../i18n/translations';
import { formatFullDate, getTodayISO, getMonthKey } from '../utils/format';
import { compressReceiptImage, getWalletName } from '../utils/exportData';
import { CategoryIcon } from './CategoryIcon';

interface AddTransactionFlowProps {
  open: boolean;
  onClose: () => void;
  language: AppLanguage;
  currency: AppCurrency;
  categories: PentyCategory[];
  wallets: PentyWallet[];
  transactions: PentyTransaction[];
  onSave: (tx: {
    type: TransactionType;
    amount: number;
    categoryId: string;
    walletId?: string;
    receiptImage?: string;
    note: string;
    date: string;
    repeatMonthly?: boolean;
  }) => void;
}

type FlowStep = 1 | 2 | 3 | 4;

export function AddTransactionFlow({
  open,
  onClose,
  language,
  currency,
  categories,
  wallets,
  transactions,
  onSave,
}: AddTransactionFlowProps) {
  const t = useT(language);
  const isId = language === 'id';
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<FlowStep>(1);
  const [type, setType] = useState<TransactionType>('expense');
  const [rawAmount, setRawAmount] = useState('');
  const [categoryId, setCategoryId] = useState('food');
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? 'cash');
  const [receiptImage, setReceiptImage] = useState<string | undefined>(undefined);
  const [date, setDate] = useState(getTodayISO);
  const [note, setNote] = useState('');
  const [repeatMonthly, setRepeatMonthly] = useState(false);
  const [error, setError] = useState('');

  const quickChips = getQuickAddChips(currency);
  const numLocale = getNumberLocale(currency, language);

  const resetForm = () => {
    setStep(1);
    setType('expense');
    setRawAmount('');
    setCategoryId('food');
    setWalletId(wallets[0]?.id ?? 'cash');
    setReceiptImage(undefined);
    setDate(getTodayISO());
    setNote('');
    setRepeatMonthly(false);
    setError('');
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      resetForm();
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  const numericAmount = Number(rawAmount || '0');
  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === type || c.type === 'both'),
    [categories, type]
  );
  const selectedCategory =
    filteredCategories.find((c) => c.id === categoryId) ??
    categories.find((c) => c.id === categoryId) ??
    filteredCategories[0] ??
    categories[0];

  const budgetWarning = useMemo(() => {
    if (type !== 'expense' || !selectedCategory?.monthlyBudget) return null;
    const monthKey = getMonthKey(date);
    const existingSpent = transactions
      .filter((tx) => tx.type === 'expense' && tx.categoryId === selectedCategory.id && getMonthKey(tx.date) === monthKey)
      .reduce((acc, tx) => acc + tx.amount, 0);
    const totalAfter = existingSpent; // already saved when step 4 renders
    const pct = Math.round((totalAfter / selectedCategory.monthlyBudget) * 100);
    if (pct < 80) return null;
    return {
      pct,
      left: Math.max(0, selectedCategory.monthlyBudget - totalAfter),
      catName: getCategoryName(selectedCategory, language),
    };
  }, [type, selectedCategory, date, transactions, language]);

  const appendDigit = (d: string) => {
    setError('');
    setRawAmount((prev) => {
      if (prev.length >= 10) return prev;
      return prev === '0' ? d : prev + d;
    });
  };

  const addQuick = (val: number) => {
    setError('');
    setRawAmount(String(numericAmount + val));
  };

  const handleStep1Next = () => {
    if (numericAmount <= 0) {
      setError(t.errAmountZero);
      return;
    }
    const isValidForType = filteredCategories.some((c) => c.id === categoryId);
    if (!isValidForType) {
      setCategoryId(type === 'income' ? 'income' : 'food');
    }
    setStep(2);
  };

  const handleReceiptChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressReceiptImage(file);
      setReceiptImage(compressed);
    } catch {
      // Ignore invalid image files
    }
    e.target.value = '';
  };

  const handleSave = () => {
    onSave({
      type,
      amount: numericAmount,
      categoryId,
      walletId,
      receiptImage,
      note: note.trim(),
      date,
      repeatMonthly,
    });
    setStep(4);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="add-tx-title"
      className="m-0 h-dvh max-h-dvh w-full max-w-none border-0 bg-white p-0 text-[#111111]"
    >
      <div className="mx-auto flex h-full max-w-lg flex-col px-5 pb-6 safe-top">
        {/* Top Bar */}
        <div className="flex items-center justify-between py-2">
          {step > 1 && step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s - 1) as FlowStep)}
              aria-label={t.backAria}
              className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : (
            <div className="h-10 w-10" />
          )}
          <span className="text-xs font-semibold text-[#666666]">
            {step < 4 ? `${step} / 3` : ''}
          </span>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label={t.closeAria}
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* STEP 1: ENTER AMOUNT + CUSTOM KEYPAD */}
        {step === 1 && (
          <div className="flex flex-1 flex-col">
            <h1 id="add-tx-title" className="text-2xl font-bold text-[#111111]">
              {t.enterAmountTitle}
            </h1>
            <p className="mt-1 text-sm text-[#666666]">{t.enterAmountSub}</p>

            {/* Expense / Income Toggle */}
            <div className="mt-5 grid grid-cols-2 gap-1.5 rounded-full bg-[#F7F7F5] p-1">
              <button
                type="button"
                onClick={() => setType('expense')}
                className={`flex min-h-11 items-center justify-center gap-1.5 rounded-full text-sm font-semibold transition-colors ${
                  type === 'expense' ? 'bg-[#111111] text-white' : 'text-[#666666]'
                }`}
              >
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
                {t.expenses}
              </button>
              <button
                type="button"
                onClick={() => setType('income')}
                className={`flex min-h-11 items-center justify-center gap-1.5 rounded-full text-sm font-semibold transition-colors ${
                  type === 'income' ? 'bg-[#111111] text-white' : 'text-[#666666]'
                }`}
              >
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
                {t.income}
              </button>
            </div>

            {/* Huge Underlined Amount Display */}
            <div className="mt-7 text-center">
              <div
                className={`inline-block border-b-2 pb-2 text-4xl font-bold tracking-tight tabular-nums ${
                  error ? 'border-[#C4271B] text-[#C4271B]' : 'border-[#111111] text-[#111111]'
                }`}
              >
                {formatMoney(numericAmount, currency, false, language)}
              </div>
              {error && <p className="mt-2 text-xs font-semibold text-[#C4271B]">{error}</p>}
            </div>

            {/* Quick Add Chips */}
            <div className="mt-5 flex justify-center gap-2">
              {quickChips.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => addQuick(val)}
                  className="rounded-full border border-[#E5E5E0] bg-[#F7F7F5] px-4 py-2 text-xs font-semibold text-[#404040] hover:border-[#111111] hover:bg-[#FEF9C3] hover:text-[#111111]"
                >
                  +{new Intl.NumberFormat(numLocale).format(val)}
                </button>
              ))}
            </div>

            {/* Continue + Custom Keypad */}
            <div className="mt-auto space-y-4 pt-4">
              <button
                type="button"
                onClick={handleStep1Next}
                className="min-h-13 w-full rounded-full bg-[#111111] text-base font-semibold text-white hover:bg-[#222222]"
              >
                {t.continueBtn}
              </button>

              <div className="grid grid-cols-3 gap-2">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => appendDigit(d)}
                    className="flex h-12 items-center justify-center rounded-2xl bg-[#F7F7F5] text-xl font-semibold text-[#111111] active:bg-[#FEF9C3]"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => appendDigit(currency === 'IDR' || currency === 'AMD' || currency === 'JPY' ? '000' : '00')}
                  className="flex h-12 items-center justify-center rounded-2xl bg-[#F7F7F5] text-base font-semibold text-[#666666]"
                >
                  {currency === 'IDR' || currency === 'AMD' || currency === 'JPY' ? '000' : '00'}
                </button>
                <button
                  type="button"
                  onClick={() => appendDigit('0')}
                  className="flex h-12 items-center justify-center rounded-2xl bg-[#F7F7F5] text-xl font-semibold text-[#111111] active:bg-[#FEF9C3]"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={() => setRawAmount((p) => p.slice(0, -1))}
                  aria-label={t.deleteAria}
                  className="flex h-12 items-center justify-center rounded-2xl bg-[#F7F7F5] text-[#111111] active:bg-[#FEF3F2]"
                >
                  <Delete className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: CHOOSE CATEGORY */}
        {step === 2 && (
          <div className="flex flex-1 flex-col overflow-hidden">
            <h1 id="add-tx-title" className="text-2xl font-bold text-[#111111]">
              {t.chooseCategoryTitle}
            </h1>
            <p className="mt-1 text-sm text-[#666666]">{t.chooseCategorySub}</p>

            <div className="mt-5 flex-1 space-y-2 overflow-y-auto pb-4">
              {filteredCategories.map((cat) => {
                const selected = categoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className={`flex w-full items-center justify-between rounded-2xl border p-3.5 text-left transition-colors ${
                      selected
                        ? 'border-[#111111] bg-[#FEF9C3]/50'
                        : 'border-[#E5E5E0] bg-white hover:border-[#111111]/40'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: cat.color }}
                      >
                        <CategoryIcon name={cat.icon} className="h-5 w-5" />
                      </span>
                      <span className="text-[15px] font-semibold text-[#111111]">
                        {getCategoryName(cat, language)}
                      </span>
                    </div>
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                        selected ? 'border-[#111111] bg-[#111111] text-white' : 'border-[#E5E5E0]'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="pt-3">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="min-h-13 w-full rounded-full bg-[#111111] text-base font-semibold text-white hover:bg-[#222222]"
              >
                {t.continueBtn}
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: ADD DETAILS */}
        {step === 3 && (
          <div className="flex flex-1 flex-col overflow-hidden">
            <h1 id="add-tx-title" className="text-2xl font-bold text-[#111111]">
              {t.addDetailsTitle}
            </h1>
            <p className="mt-1 text-sm text-[#666666]">{t.addDetailsSub}</p>

            <div className="mt-5 flex-1 space-y-4 overflow-y-auto pb-4">
              {/* Amount summary + Change */}
              <div className="flex items-center justify-between rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] px-4 py-3.5">
                <div>
                  <p className="text-xs text-[#666666]">{t.amountLabel}</p>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-[#111111]">
                    {type === 'expense' ? '-' : '+'}
                    {formatMoney(numericAmount, currency, false, language)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-xs font-semibold text-[#111111]"
                >
                  {t.changeBtn}
                </button>
              </div>

              {/* Category summary */}
              <button
                type="button"
                onClick={() => setStep(2)}
                className="flex w-full items-center justify-between rounded-2xl border border-[#E5E5E0] bg-white px-4 py-3.5 text-left"
              >
                <span className="text-xs font-medium text-[#666666]">
                  {t.categoryLabel}
                </span>
                <span className="text-sm font-semibold text-[#111111]">
                  {getCategoryName(selectedCategory, language)} &rsaquo;
                </span>
              </button>

              {/* Wallet Selector */}
              <div>
                <p className="mb-1.5 text-xs font-semibold text-[#666666]">
                  {isId ? 'Dompet / Sumber Dana' : 'Wallet'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {wallets.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setWalletId(w.id)}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                        walletId === w.id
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

              {/* Date */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label htmlFor="penty-date" className="text-xs font-semibold text-[#666666]">
                    {t.dateLabel}
                  </label>
                  <span className="text-xs font-semibold text-[#111111]">
                    {formatFullDate(date, language)}
                  </span>
                </div>
                <input
                  id="penty-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111]"
                />
              </div>

              {/* Note */}
              <div>
                <label htmlFor="penty-note" className="mb-1.5 block text-xs font-semibold text-[#666666]">
                  {t.noteOptionalLabel}
                </label>
                <input
                  id="penty-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t.notePlaceholder}
                  className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111] focus-visible:bg-white"
                />
              </div>

              {/* Receipt / Photo Attachment */}
              <div>
                <p className="mb-1.5 text-xs font-semibold text-[#666666]">
                  {isId ? 'Lampiran Struk / Foto (opsional)' : 'Receipt / Photo (optional)'}
                </p>
                {receiptImage ? (
                  <div className="relative overflow-hidden rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-2">
                    <img
                      src={receiptImage}
                      alt="Receipt preview"
                      className="max-h-36 w-full rounded-xl object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => setReceiptImage(undefined)}
                      aria-label={t.deleteAria}
                      className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-[#111111]/80 text-white"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-xs font-semibold text-[#404040] hover:border-[#111111]">
                    <Camera className="h-4 w-4 text-[#111111]" aria-hidden="true" />
                    <span>{isId ? 'Foto atau unggah struk' : 'Take or upload receipt photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleReceiptChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {/* Repeat monthly toggle */}
              <label className="flex items-center justify-between rounded-2xl border border-[#E5E5E0] bg-white px-4 py-3.5">
                <div>
                  <p className="text-sm font-semibold text-[#111111]">
                    {t.repeatMonthlyTitle}
                  </p>
                  <p className="text-xs text-[#666666]">
                    {t.repeatMonthlySub}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={repeatMonthly}
                  onChange={(e) => setRepeatMonthly(e.target.checked)}
                  className="h-5 w-5 accent-[#111111]"
                />
              </label>
            </div>

            <div className="mt-auto pt-6">
              <button
                type="button"
                onClick={handleSave}
                className="min-h-13 w-full rounded-full bg-[#111111] text-base font-semibold text-white hover:bg-[#222222]"
              >
                {t.saveTxBtn}
              </button>
            </div>
          </div>
        )}

        {/* STEP 4: TRANSACTION SAVED + GENTLE BUDGET WARNING */}
        {step === 4 && (
          <div className="flex flex-1 flex-col pt-4 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#111111] text-white">
              <Check className="h-10 w-10" aria-hidden="true" />
            </div>
            <h1 id="add-tx-title" className="mt-5 text-2xl font-bold text-[#111111]">
              {t.txSavedTitle}
            </h1>
            <p className="mt-1.5 text-sm text-[#666666]">
              {formatMoney(numericAmount, currency, false, language)} {t.addedToWord}{' '}
              {getCategoryName(selectedCategory, language)}.
            </p>

            <div className="mt-6 divide-y divide-[#E5E5E0] rounded-2xl border border-[#E5E5E0] bg-white text-left text-sm">
              <div className="flex justify-between px-4 py-3">
                <span className="text-[#666666]">{t.amountLabel}</span>
                <span className="font-bold tabular-nums">
                  {type === 'expense' ? '-' : '+'}
                  {formatMoney(numericAmount, currency, false, language)}
                </span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-[#666666]">{t.categoryLabel}</span>
                <span className="font-semibold">{getCategoryName(selectedCategory, language)}</span>
              </div>
              {note && (
                <div className="flex justify-between px-4 py-3">
                  <span className="text-[#666666]">{t.noteLabel}</span>
                  <span className="font-semibold">{note}</span>
                </div>
              )}
              <div className="flex justify-between px-4 py-3">
                <span className="text-[#666666]">{t.dateLabel}</span>
                <span className="font-semibold">{formatFullDate(date, language)}</span>
              </div>
            </div>

            {budgetWarning && (
              <div className="mt-4 flex items-start gap-3 rounded-2xl border border-[#FACC15]/50 bg-[#FEF9C3] p-4 text-left">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#CC6F2C]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-bold text-[#111111]">
                    {budgetWarning.pct}% · {budgetWarning.catName}
                  </p>
                  <p className="mt-0.5 text-xs text-[#404040]">
                    {formatMoney(budgetWarning.left, currency, false, language)} {t.leftWord}
                  </p>
                </div>
              </div>
            )}

            <div className="mt-auto space-y-3 pt-6">
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="min-h-13 w-full rounded-full bg-[#111111] text-base font-semibold text-white hover:bg-[#222222]"
              >
                {t.doneBtn}
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="min-h-10 w-full text-sm font-semibold text-[#111111]"
              >
                {t.addAnotherTx}
              </button>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
