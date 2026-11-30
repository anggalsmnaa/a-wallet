import { AlertTriangle, BellOff, Check, Sparkles, Target, X } from 'lucide-react';
import type { AppCurrency, AppLanguage, PentyGoal } from '../types/penty';
import { formatMoney, useT } from '../i18n/translations';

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
  onMarkRead: () => void;
  onGoProfile: () => void;
}

export function buildNotifications(
  language: AppLanguage,
  currency: AppCurrency,
  monthlyBudget: number,
  monthExpense: number,
  goals: PentyGoal[]
): NotificationItem[] {
  const t = useT(language);
  const items: NotificationItem[] = [];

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
  onMarkRead,
  onGoProfile,
}: NotificationsModalProps) {
  const t = useT(language);
  if (!open) return null;

  const items = buildNotifications(language, currency, monthlyBudget, monthExpense, goals);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 sm:items-center">
      <div className="w-full max-w-lg rounded-3xl bg-white p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#1C1B1B]">{t.notificationsTitle}</h2>
          <div className="flex items-center gap-2">
            {notificationsEnabled && items.length > 0 && (
              <button
                type="button"
                onClick={onMarkRead}
                className="rounded-full bg-[#E8F5EF] px-3 py-1 text-xs font-semibold text-[#047857]"
              >
                {t.markAllRead}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={t.closeAria}
              className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F5F7F6]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {!notificationsEnabled ? (
          <div className="mt-4 rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-4 text-center">
            <BellOff className="mx-auto h-7 w-7 text-[#5A665F]" aria-hidden="true" />
            <p className="mt-2 text-xs text-[#5A665F]">{t.notificationsDisabledSub}</p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoProfile();
              }}
              className="mt-3 rounded-full bg-[#047857] px-4 py-2 text-xs font-semibold text-white"
            >
              {t.tabProfile}
            </button>
          </div>
        ) : (
          <div className="mt-4 max-h-80 space-y-2.5 overflow-y-auto">
            {items.map((item) => {
              const Icon =
                item.kind === 'danger' || item.kind === 'warning'
                  ? AlertTriangle
                  : item.kind === 'success'
                    ? Target
                    : Sparkles;
              const tone =
                item.kind === 'danger'
                  ? 'border-[#C4271B]/30 bg-[#FEF3F2] text-[#C4271B]'
                  : item.kind === 'warning'
                    ? 'border-[#DEB223]/50 bg-[#FCF4DA] text-[#CC6F2C]'
                    : item.kind === 'success'
                      ? 'border-[#047857]/30 bg-[#E8F5EF] text-[#047857]'
                      : 'border-[#E3E8E5] bg-[#F5F7F6] text-[#047857]';
              return (
                <div key={item.id} className={`flex items-start gap-3 rounded-2xl border p-3.5 ${tone}`}>
                  <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#1C1B1B]">{item.title}</p>
                    <p className="mt-0.5 text-xs text-[#3E4943]">{item.body}</p>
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
          className="mt-4 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full bg-[#047857] text-sm font-semibold text-white"
        >
          <Check className="h-4 w-4" aria-hidden="true" />
          {t.doneBtn}
        </button>
      </div>
    </div>
  );
}
