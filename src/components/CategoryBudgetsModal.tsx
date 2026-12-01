import { useState } from 'react';
import { Check, Pencil, X } from 'lucide-react';
import type { AppCurrency, AppLanguage, PentyCategory, PentyTransaction } from '../types/penty';
import { formatMoney, getCategoryName, getNumberLocale, useT } from '../i18n/translations';
import { getMonthKey, getTodayISO } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface CategoryBudgetsModalProps {
  open: boolean;
  onClose: () => void;
  language: AppLanguage;
  currency: AppCurrency;
  categories: PentyCategory[];
  transactions: PentyTransaction[];
  onSetCategoryBudget: (categoryId: string, monthlyBudget?: number) => void;
}

export function CategoryBudgetsModal({
  open,
  onClose,
  language,
  currency,
  categories,
  transactions,
  onSetCategoryBudget,
}: CategoryBudgetsModalProps) {
  const t = useT(language);
  const isId = language === 'id';
  const numLocale = getNumberLocale(currency, language);

  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  if (!open) return null;

  const currentMonth = getMonthKey(getTodayISO());
  const expenseCategories = categories.filter((c) => c.type === 'expense');

  const handleSave = (catId: string) => {
    const val = Number(draft.replace(/\D/g, '') || '0');
    onSetCategoryBudget(catId, val > 0 ? val : undefined);
    setEditingCatId(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 pb-24 sm:items-center sm:pb-4">
      <div className="max-h-[82dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#111111]">
              {isId ? 'Anggaran per Kategori' : 'Category Budgets'}
            </h2>
            <p className="text-xs text-[#666666]">
              {isId
                ? 'Atur batas bulanan tiap kategori pengeluaran'
                : 'Set monthly limits for each expense category'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.closeAria}
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {expenseCategories.map((cat) => {
            const spent = transactions
              .filter(
                (tx) =>
                  tx.type === 'expense' &&
                  tx.categoryId === cat.id &&
                  getMonthKey(tx.date) === currentMonth
              )
              .reduce((a, b) => a + b.amount, 0);
            const limit = cat.monthlyBudget ?? 0;
            const pct = limit > 0 ? Math.min(100, Math.round((spent / limit) * 100)) : 0;
            const isOver = limit > 0 && spent > limit;
            const isEditing = editingCatId === cat.id;

            return (
              <div
                key={cat.id}
                className="rounded-2xl border border-[#E5E5E0] bg-white p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                      style={{ backgroundColor: cat.color }}
                    >
                      <CategoryIcon name={cat.icon} className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#111111]">
                        {getCategoryName(cat, language)}
                      </p>
                      <p className="text-xs tabular-nums text-[#666666]">
                        {formatMoney(spent, currency, false, language)}{' '}
                        {limit > 0
                          ? `/ ${formatMoney(limit, currency, false, language)}`
                          : isId
                            ? '· Tanpa batas'
                            : '· No limit'}
                      </p>
                    </div>
                  </div>

                  {!isEditing && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCatId(cat.id);
                        setDraft(limit > 0 ? String(limit) : '');
                      }}
                      className="inline-flex h-8 items-center gap-1 rounded-full bg-[#FEF9C3] px-3 text-xs font-semibold text-[#111111]"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                      {t.editBtn}
                    </button>
                  )}
                </div>

                {limit > 0 && (
                  <div className="mt-2.5">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F7F7F5]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isOver ? 'bg-[#C4271B]' : pct >= 80 ? 'bg-[#FACC15]' : 'bg-[#111111]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[11px]">
                      <span className={isOver ? 'font-bold text-[#C4271B]' : 'text-[#666666]'}>
                        {isOver
                          ? isId
                            ? 'Melebihi anggaran!'
                            : 'Over budget!'
                          : `${pct}%`}
                      </span>
                      <span className="tabular-nums text-[#666666]">
                        {isId ? 'Sisa' : 'Left'}:{' '}
                        {formatMoney(Math.max(0, limit - spent), currency, false, language)}
                      </span>
                    </div>
                  </div>
                )}

                {isEditing && (
                  <div className="mt-3 flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={draft ? new Intl.NumberFormat(numLocale).format(Number(draft)) : ''}
                      onChange={(e) => setDraft(e.target.value.replace(/\D/g, ''))}
                      placeholder={isId ? `Batas (${currency}), 0 = tanpa batas` : `Limit (${currency}), 0 = none`}
                      className="min-h-10 flex-1 rounded-xl border border-[#111111] bg-[#F7F7F5] px-3 text-xs font-bold outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleSave(cat.id)}
                      aria-label={t.saveBtn}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#111111] text-white"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingCatId(null)}
                      aria-label={t.cancelBtn}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5E5E0] text-[#666666]"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
