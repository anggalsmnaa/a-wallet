import { AlertTriangle, BellOff, CalendarClock, Check, Sparkles, Target, Users, X } from 'lucide-react';
import type { AppCurrency, AppLanguage, PentyBill, PentyGoal } from '../types/penty';
import type { FamilyAlert } from '../types/family';
import { formatMoney, useT } from '../i18n/translations';
import { formatFullDate, getMonthKey, getTodayISO } from '../utils/format';

export interface NotificationItem {
  id: string;
  kind: 'warning' | 'danger' | 'success' | 'info';
  title: string;
  body: string;
}

interface NotificationsModalProps {
  open: boolean;
  onClose: () => void;
  language: AppLanguage;
  currency: AppCurrency;
  notificationsEnabled: boolean;
  monthlyBudget: number;
  monthExpense: number;
  goals: PentyGoal[];
  bills?: PentyBill[];
  familyAlerts?: FamilyAlert[];
  onMarkRead: () => void;
  onGoProfile: () => void;
}

export function buildNotifications(
  language: AppLanguage,
  currency: AppCurrency,
  monthlyBudget: number,
  monthExpense: number,
  goals: PentyGoal[],
  bills: PentyBill[] = [],
  familyAlerts: FamilyAlert[] = []
): NotificationItem[] {
  const t = useT(language);
  const isId = language === 'id';
  const items: NotificationItem[] = [];
  const today = getTodayISO();
  const currentMonth = getMonthKey(today);

  // Cloud Family Alerts (Big Expenses, Money Requests, Goal Deposits)
  for (const fa of familyAlerts.slice(0, 6)) {
    items.push({
      id: `fam-${fa.id}`,
      kind: fa.kind === 'big_expense' ? 'danger' : fa.kind === 'money_request' ? 'warning' : 'success',
      title: fa.title,
      body: fa.body,
    });
  }

  // Upcoming or overdue bills
  for (const bill of bills) {
    if (bill.paidMonth === currentMonth) continue;
    const diffDays = Math.ceil(
      (new Date(bill.dueDate).getTime() - new Date(today).getTime()) / 86400000
    );
    if (diffDays < 0) {
      items.push({
        id: `bill-overdue-${bill.id}`,
        kind: 'danger',
        title: isId ? `Tagihan terlambat: ${bill.name}` : `Overdue bill: ${bill.name}`,
        body: `${formatMoney(bill.amount, currency, false, language)} · ${formatFullDate(bill.dueDate, language)}`,
      });
    } else if (diffDays <= 5) {
      items.push({
        id: `bill-soon-${bill.id}`,
        kind: 'warning',
        title: isId ? `Tagihan segera jatuh tempo: ${bill.name}` : `Upcoming bill: ${bill.name}`,
        body: `${formatMoney(bill.amount, currency, false, language)} · ${formatFullDate(bill.dueDate, language)}`,
      });
    }
  }

  if (monthlyBudget > 0) {
    const pct = Math.round((monthExpense / monthlyBudget) * 100);
    if (pct >= 100) {
      items.push({
        id: `budget-over-${pct}`,
        kind: 'danger',
        title: t.budgetAlertTitle,
        body: `${t.budgetAlertOver} (${formatMoney(monthExpense, currency, false, language)} / ${formatMoney(monthlyBudget, currency, false, language)}).`,
      });
    } else if (pct >= 80) {
      items.push({
        id: `budget-near-${pct}`,
        kind: 'warning',
        title: t.budgetAlertTitle,
        body: `${t.budgetAlertNear}: ${pct}% (${formatMoney(monthExpense, currency, false, language)}).`,
      });
    }
  }

  for (const g of goals) {
    if (g.savedAmount >= g.targetAmount && g.targetAmount > 0) {
      items.push({
        id: `goal-done-${g.id}`,
        kind: 'success',
        title: t.goalReachedAlertTitle,
        body: `${g.name} · ${formatMoney(g.savedAmount, currency, false, language)}`,
      });
    }
  }

  if (items.length === 0) {
    items.push({
      id: 'welcome-info',
      kind: 'info',
      title: t.welcomeAlertTitle,
      body: t.welcomeAlertSub,
    });
  }

  return items;
}

export function NotificationsModal({
  open,
  onClose,
  language,
  currency,
  notificationsEnabled,
  monthlyBudget,
  monthExpense,
  goals,
  bills = [],
  familyAlerts = [],
  onMarkRead,
  onGoProfile,
}: NotificationsModalProps) {
  const t = useT(language);
  if (!open) return null;

  const items = buildNotifications(
    language,
    currency,
    monthlyBudget,
    monthExpense,
    goals,
    bills,
    familyAlerts
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 pb-24 sm:items-center sm:pb-4">
      <div className="w-full max-w-lg rounded-3xl bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#111111]">{t.notificationsTitle}</h2>
          <div className="flex items-center gap-2">
            {notificationsEnabled && items.length > 0 && (
              <button
                type="button"
                onClick={onMarkRead}
                className="rounded-full bg-[#FEF9C3] px-3 py-1 text-xs font-semibold text-[#111111]"
              >
                {t.markAllRead}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t.closeAria}
              className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {!notificationsEnabled ? (
          <div className="mt-4 rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-4 text-center">
            <BellOff className="mx-auto h-7 w-7 text-[#666666]" aria-hidden="true" />
            <p className="mt-2 text-xs text-[#666666]">{t.notificationsDisabledSub}</p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoProfile();
              }}
              className="mt-3 rounded-full bg-[#111111] px-4 py-2 text-xs font-semibold text-white"
            >
              {t.tabProfile}
            </button>
          </div>
        ) : (
          <div className="mt-4 max-h-80 space-y-2.5 overflow-y-auto">
            {items.map((item) => {
              const Icon =
                item.id.startsWith('fam-')
                  ? Users
                  : item.id.startsWith('bill-')
                    ? CalendarClock
                    : item.kind === 'danger' || item.kind === 'warning'
                      ? AlertTriangle
                      : item.kind === 'success'
                        ? Target
                        : Sparkles;
              const tone =
                item.kind === 'danger'
                  ? 'border-[#C4271B]/30 bg-[#FEF3F2] text-[#C4271B]'
                  : item.kind === 'warning'
                    ? 'border-[#FACC15]/50 bg-[#FEF9C3] text-[#CC6F2C]'
                    : item.kind === 'success'
                      ? 'border-[#111111]/30 bg-[#FEF9C3] text-[#111111]'
                      : 'border-[#E5E5E0] bg-[#F7F7F5] text-[#111111]';
              return (
                <div key={item.id} className={`flex items-start gap-3 rounded-2xl border p-3.5 ${tone}`}>
                  <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#111111]">{item.title}</p>
                    <p className="mt-0.5 text-xs text-[#404040]">{item.body}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            onMarkRead();
            onClose();
          }}
          className="mt-4 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full bg-[#111111] text-sm font-semibold text-white"
        >
          <Check className="h-4 w-4" aria-hidden="true" />
          {t.doneBtn}
        </button>
      </div>
    </div>
  );
}
