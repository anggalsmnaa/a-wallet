import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUp,
  Camera,
  Check,
  Delete,
  EyeOff,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  AppCurrency,
  AppLanguage,
  PentyCategory,
  PentyTransaction,
  PentyUser,
  PentyWallet,
  TransactionType,
} from '../types/penty';
import type { BookScope, FamilyMember, FamilyRole } from '../types/family';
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
  user?: PentyUser | null;
  categories: PentyCategory[];
  wallets: PentyWallet[];
  transactions: PentyTransaction[];
  hasFamily?: boolean;
  familyName?: string;
  familyRole?: FamilyRole | null;
  defaultBookScope?: BookScope;
  initialType?: TransactionType;
  initialWalletId?: string;
  childMembers?: FamilyMember[];
  currentUid?: string;
  onSaveFamilyTx?: (tx: {
    bookType: 'family' | 'child';
    childUid: string | null;
    type: TransactionType;
    amount: number;
    categoryId: string;
    walletId: string;
    note: string;
    date: string;
  }) => Promise<void> | void;
  onSave: (tx: {
    type: TransactionType;
    amount: number;
    categoryId: string;
    walletId?: string;
    toWalletId?: string;
    member?: string;
    receiptImage?: string;
    note: string;
    date: string;
    repeatMonthly?: boolean;
  }) => void;
}

type FlowStep = 1 | 2 | 3 | 4;

function evaluateExpression(expr: string): number {
  const sanitized = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/[^0-9+\-*/.]/g, '');
  if (!sanitized) return 0;
  const clean = sanitized.replace(/[+\-*/.]+$/, '');
  if (!clean) return 0;
  const tokens = clean.match(/(\d+(?:\.\d+)?|[+\-*/])/g);
  if (!tokens || tokens.length === 0) return 0;
  const stack: (number | string)[] = [];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    if ((tok === '*' || tok === '/') && stack.length > 0 && i + 1 < tokens.length) {
      const prev = Number(stack.pop());
      const next = Number(tokens[i + 1]);
      if (tok === '*') stack.push(prev * next);
      else stack.push(next === 0 ? 0 : prev / next);
      i += 2;
    } else if (tok === '+' || tok === '-') {
      stack.push(tok);
      i += 1;
    } else {
      stack.push(Number(tok));
      i += 1;
    }
  }
  let result = Number(stack[0] ?? 0);
  for (let j = 1; j < stack.length; j += 2) {
    const op = stack[j];
    const rhs = Number(stack[j + 1] ?? 0);
    if (op === '+') result += rhs;
    else if (op === '-') result -= rhs;
  }
  if (!Number.isFinite(result)) return 0;
  return Math.max(0, Math.round(result));
}

export function AddTransactionFlow({
  open,
  onClose,
  language,
  currency,
  user,
  categories,
  wallets,
  transactions,
  hasFamily = false,
  familyName,
  familyRole = null,
  defaultBookScope = 'personal',
  initialType = 'expense',
  initialWalletId,
  childMembers = [],
  currentUid,
  onSaveFamilyTx,
  onSave,
}: AddTransactionFlowProps) {
  const t = useT(language);
  const isId = language === 'id';
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<FlowStep>(1);
  const [type, setType] = useState<TransactionType>('expense');
  const [expr, setExpr] = useState('');
  const [categoryId, setCategoryId] = useState('food');
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? 'cash');
  const [toWalletId, setToWalletId] = useState(wallets[1]?.id ?? wallets[0]?.id ?? 'cash');
  const [member, setMember] = useState('');
  const [receiptImage, setReceiptImage] = useState<string | undefined>(undefined);
  const [date, setDate] = useState(getTodayISO);
  const [note, setNote] = useState('');
  const [repeatMonthly, setRepeatMonthly] = useState(false);
  const [targetBook, setTargetBook] = useState<BookScope>(defaultBookScope);
  const [targetChildUid, setTargetChildUid] = useState<string | null>(
    familyRole === 'child' ? currentUid ?? null : childMembers[0]?.uid ?? null
  );
  const [hideFromFamily, setHideFromFamily] = useState(defaultBookScope === 'personal');
  const [error, setError] = useState('');

  const quickChips = getQuickAddChips(currency);
  const numLocale = getNumberLocale(currency, language);

  const resetForm = () => {
    const startWallet =
      initialWalletId && wallets.some((w) => w.id === initialWalletId)
        ? initialWalletId
        : wallets[0]?.id ?? 'cash';
    const otherWallet =
      wallets.find((w) => w.id !== startWallet)?.id ?? wallets[1]?.id ?? startWallet;

    setStep(1);
    setType(initialType);
    setExpr('');
    setCategoryId('food');
    setWalletId(startWallet);
    setToWalletId(otherWallet);
    setMember('');
    setReceiptImage(undefined);
    setDate(getTodayISO());
    setNote('');
    setRepeatMonthly(false);
    const initialBook: BookScope =
      !hasFamily
        ? 'personal'
        : familyRole === 'child' && defaultBookScope === 'family'
          ? 'child'
          : defaultBookScope;
    setTargetBook(initialBook);
    setHideFromFamily(initialBook === 'personal');
    setTargetChildUid(
      familyRole === 'child' ? currentUid ?? null : childMembers[0]?.uid ?? null
    );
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

  const numericAmount = useMemo(() => evaluateExpression(expr), [expr]);
  const hasOperator = /[+\-×÷*/]/.test(expr);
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
    setExpr((prev) => {
      if (prev.length >= 24) return prev;
      return prev === '0' ? d : prev + d;
    });
  };

  const appendOperator = (op: '+' | '-' | '×' | '÷') => {
    setError('');
    setExpr((prev) => {
      if (!prev) return '';
      if (/[+\-×÷]$/.test(prev)) {
        return prev.slice(0, -1) + op;
      }
      return prev + op;
    });
  };

  const applyEquals = () => {
    setError('');
    const result = evaluateExpression(expr);
    setExpr(result > 0 ? String(result) : '');
  };

  const addQuick = (val: number) => {
    setError('');
    setExpr(String(numericAmount + val));
  };

  const handleStep1Next = () => {
    const finalAmt = evaluateExpression(expr);
    if (finalAmt <= 0) {
      setError(t.errAmountZero);
      return;
    }
    setExpr(String(finalAmt));
    if (type === 'transfer') {
      if (wallets.length >= 2 && walletId === toWalletId) {
        const other = wallets.find((w) => w.id !== walletId);
        if (other) setToWalletId(other.id);
      }
      setStep(2);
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
    const resolvedNote =
      note.trim() ||
      (type === 'transfer'
        ? `${getWalletName(wallets.find((w) => w.id === walletId), language)} → ${getWalletName(
            wallets.find((w) => w.id === toWalletId),
            language
          )}`
        : '');

    const saveToFamilyCloud =
      hasFamily &&
      onSaveFamilyTx &&
      !hideFromFamily &&
      targetBook !== 'personal' &&
      type !== 'transfer';

    if (saveToFamilyCloud) {
      const resolvedBookType: 'family' | 'child' =
        familyRole === 'child' ? 'child' : targetBook === 'child' ? 'child' : 'family';
      const resolvedChildUid =
        resolvedBookType === 'child'
          ? familyRole === 'child'
            ? currentUid ?? null
            : targetChildUid ?? childMembers[0]?.uid ?? null
          : null;
      const resolvedType: TransactionType =
        familyRole === 'child' ? 'expense' : type;

      void onSaveFamilyTx({
        bookType: resolvedBookType,
        childUid: resolvedChildUid,
        type: resolvedType,
        amount: numericAmount,
        categoryId,
        walletId:
          resolvedBookType === 'child' && resolvedChildUid
            ? `child-${resolvedChildUid}`
            : 'fam-main',
        note: resolvedNote,
        date,
      });
      setStep(4);
      return;
    }

    onSave({
      type,
      amount: numericAmount,
      categoryId: type === 'transfer' ? 'other' : categoryId,
      walletId,
      toWalletId: type === 'transfer' ? toWalletId : undefined,
      member: member.trim() || undefined,
      receiptImage,
      note: resolvedNote,
      date,
      repeatMonthly: type === 'transfer' ? false : repeatMonthly,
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

            {/* Expense / Income / Transfer Toggle */}
            <div className="mt-4 grid grid-cols-3 gap-1 rounded-full bg-[#F7F7F5] p-1">
              <button
                type="button"
                onClick={() => setType('expense')}
                className={`flex min-h-10 items-center justify-center gap-1 rounded-full text-xs font-semibold transition-colors ${
                  type === 'expense' ? 'bg-[#111111] text-white' : 'text-[#666666]'
                }`}
              >
                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                {t.expenses}
              </button>
              <button
                type="button"
                onClick={() => setType('income')}
                className={`flex min-h-10 items-center justify-center gap-1 rounded-full text-xs font-semibold transition-colors ${
                  type === 'income' ? 'bg-[#111111] text-white' : 'text-[#666666]'
                }`}
              >
                <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                {t.income}
              </button>
              <button
                type="button"
                onClick={() => setType('transfer')}
                className={`flex min-h-10 items-center justify-center gap-1 rounded-full text-xs font-semibold transition-colors ${
                  type === 'transfer' ? 'bg-[#FACC15] text-[#111111]' : 'text-[#666666]'
                }`}
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                Transfer
              </button>
            </div>

            {/* Huge Underlined Amount Display + Calculator Expression */}
            <div className="mt-5 text-center">
              {hasOperator && (
                <p className="mb-1 text-xs font-semibold tracking-wide text-[#666666] tabular-nums">
                  {expr} =
                </p>
              )}
              <div
                className={`inline-block border-b-2 pb-2 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl ${
                  error ? 'border-[#C4271B] text-[#C4271B]' : 'border-[#111111] text-[#111111]'
                }`}
              >
                {formatMoney(numericAmount, currency, false, language)}
              </div>
              {error && <p className="mt-2 text-xs font-semibold text-[#C4271B]">{error}</p>}
            </div>

            {/* Quick Add Chips */}
            <div className="mt-4 flex justify-center gap-2">
              {quickChips.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => addQuick(val)}
                  className="rounded-full border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 py-1.5 text-xs font-semibold text-[#404040] hover:border-[#111111] hover:bg-[#FEF9C3] hover:text-[#111111]"
                >
                  +{new Intl.NumberFormat(numLocale).format(val)}
                </button>
              ))}
            </div>

            {/* Continue + Built-in Calculator Keypad (+ - × ÷ =) */}
            <div className="mt-auto space-y-3 pt-3">
              <button
                type="button"
                onClick={handleStep1Next}
                className="min-h-12 w-full rounded-full bg-[#111111] text-base font-semibold text-white hover:bg-[#222222]"
              >
                {t.continueBtn}
              </button>

              <div className="grid grid-cols-4 gap-2">
                {['7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => appendDigit(d)}
                    className="flex h-11 items-center justify-center rounded-2xl bg-[#F7F7F5] text-lg font-semibold text-[#111111] active:bg-[#FEF9C3]"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => appendOperator('÷')}
                  className="flex h-11 items-center justify-center rounded-2xl bg-[#FEF9C3] text-lg font-bold text-[#111111] active:bg-[#FACC15]"
                >
                  ÷
                </button>

                {['4', '5', '6'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => appendDigit(d)}
                    className="flex h-11 items-center justify-center rounded-2xl bg-[#F7F7F5] text-lg font-semibold text-[#111111] active:bg-[#FEF9C3]"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => appendOperator('×')}
                  className="flex h-11 items-center justify-center rounded-2xl bg-[#FEF9C3] text-lg font-bold text-[#111111] active:bg-[#FACC15]"
                >
                  ×
                </button>

                {['1', '2', '3'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => appendDigit(d)}
                    className="flex h-11 items-center justify-center rounded-2xl bg-[#F7F7F5] text-lg font-semibold text-[#111111] active:bg-[#FEF9C3]"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => appendOperator('-')}
                  className="flex h-11 items-center justify-center rounded-2xl bg-[#FEF9C3] text-lg font-bold text-[#111111] active:bg-[#FACC15]"
                >
                  -
                </button>

                <button
                  type="button"
                  onClick={() => appendDigit(currency === 'IDR' || currency === 'AMD' || currency === 'JPY' ? '000' : '00')}
                  className="flex h-11 items-center justify-center rounded-2xl bg-[#F7F7F5] text-sm font-semibold text-[#666666]"
                >
                  {currency === 'IDR' || currency === 'AMD' || currency === 'JPY' ? '000' : '00'}
                </button>
                <button
                  type="button"
                  onClick={() => appendDigit('0')}
                  className="flex h-11 items-center justify-center rounded-2xl bg-[#F7F7F5] text-lg font-semibold text-[#111111] active:bg-[#FEF9C3]"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={() => setExpr((p) => p.slice(0, -1))}
                  aria-label={t.deleteAria}
                  className="flex h-11 items-center justify-center rounded-2xl bg-[#F7F7F5] text-[#111111] active:bg-[#FEF3F2]"
                >
                  <Delete className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => (hasOperator ? applyEquals() : appendOperator('+'))}
                  className="flex h-11 items-center justify-center rounded-2xl bg-[#FACC15] text-lg font-bold text-[#111111] active:bg-[#EAB308]"
                >
                  {hasOperator ? '=' : '+'}
                </button>
              </div>
              {hasOperator && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => appendOperator('+')}
                    className="text-xs font-semibold text-[#666666] hover:text-[#111111]"
                  >
                    + {isId ? 'Tambah operasi' : 'Add operator'}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* STEP 2: CHOOSE CATEGORY OR TRANSFER WALLETS */}
        {step === 2 && type === 'transfer' && (
          <div className="flex flex-1 flex-col overflow-hidden">
            <h1 id="add-tx-title" className="text-2xl font-bold text-[#111111]">
              {isId ? 'Transfer Antar-Dompet' : 'Inter-Wallet Transfer'}
            </h1>
            <p className="mt-1 text-sm text-[#666666]">
              {isId
                ? 'Pindahkan dana antar dompet tanpa memengaruhi total pengeluaran'
                : 'Move funds between wallets without affecting expense totals'}
            </p>

            <div className="mt-5 flex-1 space-y-5 overflow-y-auto pb-4">
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#666666]">
                  {isId ? 'Dari Dompet' : 'From Wallet'}
                </p>
                <div className="space-y-2">
                  {wallets.map((w) => {
                    const selected = walletId === w.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setWalletId(w.id)}
                        className={`flex w-full items-center justify-between rounded-2xl border p-3.5 text-left ${
                          selected ? 'border-[#111111] bg-[#FEF9C3]/50' : 'border-[#E5E5E0] bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: w.color }} />
                          <span className="text-sm font-semibold text-[#111111]">
                            {getWalletName(w, language)}
                          </span>
                        </div>
                        {selected && <Check className="h-4 w-4 text-[#111111]" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[#666666]">
                  {isId ? 'Ke Dompet Tujuan' : 'To Wallet'}
                </p>
                <div className="space-y-2">
                  {wallets.map((w) => {
                    const selected = toWalletId === w.id;
                    const disabled = walletId === w.id && wallets.length > 1;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => setToWalletId(w.id)}
                        className={`flex w-full items-center justify-between rounded-2xl border p-3.5 text-left disabled:opacity-40 ${
                          selected ? 'border-[#111111] bg-[#FEF9C3]/50' : 'border-[#E5E5E0] bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: w.color }} />
                          <span className="text-sm font-semibold text-[#111111]">
                            {getWalletName(w, language)}
                          </span>
                        </div>
                        {selected && <Check className="h-4 w-4 text-[#111111]" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-3">
              <button
                type="button"
                disabled={wallets.length < 2 || walletId === toWalletId}
                onClick={() => setStep(3)}
                className="min-h-13 w-full rounded-full bg-[#111111] text-base font-semibold text-white hover:bg-[#222222] disabled:opacity-40"
              >
                {t.continueBtn}
              </button>
            </div>
          </div>
        )}

        {step === 2 && type !== 'transfer' && (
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
                    {type === 'expense' ? '-' : type === 'income' ? '+' : '⇄ '}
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

              {/* Category OR Transfer Route summary */}
              <button
                type="button"
                onClick={() => setStep(2)}
                className="flex w-full items-center justify-between rounded-2xl border border-[#E5E5E0] bg-white px-4 py-3.5 text-left"
              >
                <span className="text-xs font-medium text-[#666666]">
                  {type === 'transfer' ? (isId ? 'Rute Transfer' : 'Transfer Route') : t.categoryLabel}
                </span>
                <span className="text-sm font-semibold text-[#111111]">
                  {type === 'transfer'
                    ? `${getWalletName(wallets.find((w) => w.id === walletId), language)} → ${getWalletName(
                        wallets.find((w) => w.id === toWalletId),
                        language
                      )}`
                    : getCategoryName(selectedCategory, language)}{' '}
                  &rsaquo;
                </span>
              </button>

              {/* 3-Book Selector + "Sembunyikan dari keluarga" Privacy Toggle */}
              {hasFamily && type !== 'transfer' && (
                <div className="space-y-3 rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#111111]">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isId ? 'Buku Tujuan' : 'Destination Book'}</span>
                    </div>
                    {familyName && (
                      <span className="text-[11px] font-semibold text-[#666666]">{familyName}</span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTargetBook('personal');
                        setHideFromFamily(true);
                      }}
                      className={`min-h-9 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                        hideFromFamily || targetBook === 'personal'
                          ? 'bg-[#111111] text-white'
                          : 'border border-[#E5E5E0] bg-white text-[#404040]'
                      }`}
                    >
                      {isId ? 'Buku Pribadi' : 'Personal Book'}
                    </button>

                    {familyRole !== 'child' && (
                      <button
                        type="button"
                        onClick={() => {
                          setTargetBook('family');
                          setHideFromFamily(false);
                        }}
                        className={`min-h-9 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                          !hideFromFamily && targetBook === 'family'
                            ? 'bg-[#FACC15] text-[#111111]'
                            : 'border border-[#E5E5E0] bg-white text-[#404040]'
                        }`}
                      >
                        {isId ? 'Buku Keluarga' : 'Family Book'}
                      </button>
                    )}

                    {(familyRole === 'child' || childMembers.length > 0) &&
                      (familyRole !== 'child' || type === 'expense') && (
                        <button
                          type="button"
                          onClick={() => {
                            setTargetBook('child');
                            setHideFromFamily(false);
                          }}
                          className={`min-h-9 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                            !hideFromFamily && targetBook === 'child'
                              ? 'bg-[#FACC15] text-[#111111]'
                              : 'border border-[#E5E5E0] bg-white text-[#404040]'
                          }`}
                        >
                          {isId ? 'Buku Anak' : 'Child Book'}
                        </button>
                      )}
                  </div>

                  {!hideFromFamily && targetBook === 'child' && familyRole !== 'child' && childMembers.length > 1 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {childMembers.map((cm) => (
                        <button
                          key={cm.uid}
                          type="button"
                          onClick={() => setTargetChildUid(cm.uid)}
                          className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                            targetChildUid === cm.uid
                              ? 'bg-[#111111] text-white'
                              : 'border border-[#E5E5E0] bg-white text-[#404040]'
                          }`}
                        >
                          {cm.displayName}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Privacy Toggle: Sembunyikan dari keluarga */}
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#E5E5E0] bg-white px-3.5 py-2.5">
                    <div className="flex items-start gap-2.5">
                      <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-[#111111]" aria-hidden="true" />
                      <div>
                        <p className="text-xs font-bold text-[#111111]">
                          {isId ? 'Sembunyikan dari keluarga' : 'Hide from family'}
                        </p>
                        <p className="text-[11px] text-[#666666]">
                          {isId
                            ? 'Masuk ke Buku Pribadi saja, tidak terlihat anggota lain.'
                            : 'Saves only to Personal Book, invisible to family members.'}
                        </p>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={hideFromFamily}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setHideFromFamily(checked);
                        if (checked) {
                          setTargetBook('personal');
                        } else {
                          setTargetBook(familyRole === 'child' ? 'child' : 'family');
                        }
                      }}
                      className="h-5 w-5 shrink-0 accent-[#111111]"
                    />
                  </label>
                </div>
              )}

              {/* Wallet Selector (only for expense/income, since transfer already picked both) */}
              {type !== 'transfer' && (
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
              )}

              {/* Member / Who Tag */}
              <div>
                <p className="mb-1.5 text-xs font-semibold text-[#666666]">
                  {isId ? 'Anggota (opsional)' : 'Member (optional)'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {[
                    isId ? 'Saya' : 'Me',
                    isId ? 'Pasangan' : 'Partner',
                    isId ? 'Anak' : 'Kids',
                    ...(user?.joinedFamilyCode ? [`@${user.joinedFamilyCode.replace(/^@+/, '')}`] : []),
                  ].map((m) => {
                    const active = member === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMember(active ? '' : m)}
                        className={`min-h-8 rounded-full px-3 text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#FACC15] text-[#111111]'
                            : 'border border-[#E5E5E0] bg-[#F7F7F5] text-[#404040]'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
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
              {type === 'transfer'
                ? `${formatMoney(numericAmount, currency, false, language)} · ${getWalletName(
                    wallets.find((w) => w.id === walletId),
                    language
                  )} → ${getWalletName(wallets.find((w) => w.id === toWalletId), language)}`
                : `${formatMoney(numericAmount, currency, false, language)} ${t.addedToWord} ${getCategoryName(
                    selectedCategory,
                    language
                  )}.`}
            </p>

            <div className="mt-6 divide-y divide-[#E5E5E0] rounded-2xl border border-[#E5E5E0] bg-white text-left text-sm">
              <div className="flex justify-between px-4 py-3">
                <span className="text-[#666666]">{t.amountLabel}</span>
                <span className="font-bold tabular-nums">
                  {type === 'expense' ? '-' : type === 'income' ? '+' : '⇄ '}
                  {formatMoney(numericAmount, currency, false, language)}
                </span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-[#666666]">
                  {type === 'transfer' ? (isId ? 'Rute' : 'Route') : t.categoryLabel}
                </span>
                <span className="font-semibold">
                  {type === 'transfer'
                    ? `${getWalletName(wallets.find((w) => w.id === walletId), language)} → ${getWalletName(
                        wallets.find((w) => w.id === toWalletId),
                        language
                      )}`
                    : getCategoryName(selectedCategory, language)}
                </span>
              </div>
              {hasFamily && type !== 'transfer' && (
                <div className="flex justify-between px-4 py-3">
                  <span className="text-[#666666]">{isId ? 'Buku' : 'Book'}</span>
                  <span className="font-semibold">
                    {hideFromFamily || targetBook === 'personal'
                      ? isId
                        ? 'Buku Pribadi (Disembunyikan)'
                        : 'Personal Book (Private)'
                      : targetBook === 'child'
                        ? isId
                          ? 'Buku Anak'
                          : 'Child Book'
                        : isId
                          ? 'Buku Keluarga'
                          : 'Family Book'}
                  </span>
                </div>
              )}
              {member && (
                <div className="flex justify-between px-4 py-3">
                  <span className="text-[#666666]">{isId ? 'Anggota' : 'Member'}</span>
                  <span className="font-semibold">{member}</span>
                </div>
              )}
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
