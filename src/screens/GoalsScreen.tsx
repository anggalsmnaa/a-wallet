import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Gift,
  Laptop,
  Minus,
  Pencil,
  Plane,
  Plus,
  RotateCcw,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import type { AppCurrency, AppLanguage, PentyGoal } from '../types/penty';
import {
  formatMoney,
  formatShortMoney,
  getNumberLocale,
  LOCALE_MAP,
  useT,
} from '../i18n/translations';
import { formatFullDate } from '../utils/format';

interface GoalsScreenProps {
  language: AppLanguage;
  currency: AppCurrency;
  hideBalances: boolean;
  goals: PentyGoal[];
  onAddGoal: (goal: Omit<PentyGoal, 'id' | 'deposits'>) => void;
  onUpdateGoal: (goalId: string, patch: Partial<Omit<PentyGoal, 'id' | 'deposits'>>) => void;
  onDeposit: (goalId: string, amount: number, note: string) => void;
  onWithdraw: (goalId: string, amount: number, note: string) => void;
  onDeleteGoal: (goalId: string) => void;
  onRestoreGoal: (goal: PentyGoal) => void;
}

const MONTH_ALIASES: Record<string, number> = {
  jan: 0, january: 0, januari: 0, janvier: 0, januar: 0, enero: 0,
  feb: 1, february: 1, februari: 1, fev: 1, fevrier: 1, février: 1, februar: 1, febrero: 1,
  mar: 2, march: 2, maret: 2, mars: 2, mär: 2, märz: 2, marzo: 2,
  apr: 3, april: 3, avr: 3, avril: 3, abr: 3, abril: 3,
  may: 4, mei: 4, mai: 4, mayo: 4,
  jun: 5, june: 5, juni: 5, juin: 5, junio: 5,
  jul: 6, july: 6, juli: 6, juil: 6, juillet: 6, julio: 6,
  aug: 7, august: 7, agu: 7, agustus: 7, aout: 7, août: 7, ago: 7, agosto: 7,
  sep: 8, sept: 8, september: 8, septembre: 8, septiembre: 8,
  oct: 9, october: 9, okt: 9, oktober: 9, octobre: 9, octubre: 9,
  nov: 10, november: 10, novembre: 10, noviembre: 10,
  dec: 11, december: 11, des: 11, desember: 11, decembre: 11, décembre: 11, dez: 11, dezember: 11, dic: 11, diciembre: 11,
};

function parseDeadlineMonth(deadline?: string): { year: number; month: number } | null {
  if (!deadline) return null;
  const trimmed = deadline.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    if (month >= 0 && month <= 11) return { year, month };
  }
  const parts = trimmed.toLowerCase().replace(/[^a-zà-ÿ0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  let monthIdx: number | null = null;
  let yearNum: number | null = null;
  for (const p of parts) {
    if (MONTH_ALIASES[p] !== undefined) monthIdx = MONTH_ALIASES[p];
    else if (/^\d{4}$/.test(p)) yearNum = Number(p);
  }
  if (monthIdx !== null && yearNum !== null) return { year: yearNum, month: monthIdx };
  return null;
}

function toMonthInputValue(deadline?: string): string {
  const parsed = parseDeadlineMonth(deadline);
  if (!parsed) return '';
  return `${parsed.year}-${String(parsed.month + 1).padStart(2, '0')}`;
}

function formatDeadlineDisplay(deadline: string | undefined, language: AppLanguage): string {
  const parsed = parseDeadlineMonth(deadline);
  if (!parsed) return deadline || '—';
  return new Intl.DateTimeFormat(LOCALE_MAP[language] ?? 'id-ID', {
    month: 'short',
    year: 'numeric',
  }).format(new Date(parsed.year, parsed.month, 1));
}

function computeGoalSchedule(goal: PentyGoal) {
  const pct = goal.targetAmount > 0 ? Math.min(100, Math.round((goal.savedAmount / goal.targetAmount) * 100)) : 0;
  const left = Math.max(0, goal.targetAmount - goal.savedAmount);
  const parsed = parseDeadlineMonth(goal.deadline);

  if (pct >= 100) {
    return { pct, left: 0, monthsLeft: 0, perMonth: 0, status: 'completed' as const };
  }
  if (!parsed) {
    return { pct, left, monthsLeft: null, perMonth: null, status: 'active' as const };
  }

  const now = new Date();
  const diffMonths = (parsed.year - now.getFullYear()) * 12 + (parsed.month - now.getMonth());

  if (diffMonths < 0) {
    return { pct, left, monthsLeft: 0, perMonth: left, status: 'overdue' as const };
  }

  const monthsLeft = Math.max(1, diffMonths);
  const perMonth = Math.ceil(left / monthsLeft);
  const isBehind = (monthsLeft <= 1 && pct < 80) || (monthsLeft <= 2 && pct < 50);

  return {
    pct,
    left,
    monthsLeft,
    perMonth,
    status: isBehind ? ('behind' as const) : ('onTrack' as const),
  };
}

const POPULAR_IDEAS: {
  names: Record<AppLanguage, string>;
  icon: PentyGoal['icon'];
  color: string;
}[] = [
  {
    names: {
      id: 'Dana darurat',
      en: 'Emergency fund',
      fr: 'Fonds d’urgence',
      de: 'Notgroschen',
      es: 'Fondo de emergencia',
    },
    icon: 'shield',
    color: '#CC6F2C',
  },
  {
    names: {
      id: 'Liburan',
      en: 'Travel',
      fr: 'Voyage',
      de: 'Reise',
      es: 'Viaje',
    },
    icon: 'plane',
    color: '#5C72AB',
  },
  {
    names: {
      id: 'Laptop baru',
      en: 'New laptop',
      fr: 'Nouvel ordinateur',
      de: 'Neuer Laptop',
      es: 'Portátil nuevo',
    },
    icon: 'laptop',
    color: '#EAB308',
  },
  {
    names: {
      id: 'Hadiah',
      en: 'Gift',
      fr: 'Cadeau',
      de: 'Geschenk',
      es: 'Regalo',
    },
    icon: 'gift',
    color: '#8A5A83',
  },
];

function GoalIcon({ icon, className = 'h-5 w-5' }: { icon: PentyGoal['icon']; className?: string }) {
  switch (icon) {
    case 'plane':
      return <Plane className={className} aria-hidden="true" />;
    case 'laptop':
      return <Laptop className={className} aria-hidden="true" />;
    case 'gift':
      return <Gift className={className} aria-hidden="true" />;
    case 'shield':
    default:
      return <Shield className={className} aria-hidden="true" />;
  }
}

export function GoalsScreen({
  language,
  currency,
  hideBalances,
  goals,
  onAddGoal,
  onUpdateGoal,
  onDeposit,
  onWithdraw,
  onDeleteGoal,
  onRestoreGoal,
}: GoalsScreenProps) {
  const t = useT(language);
  const numLocale = getNumberLocale(currency, language);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editGoalOpen, setEditGoalOpen] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [celebrateGoal, setCelebrateGoal] = useState<PentyGoal | null>(null);
  const [confirmDeleteGoal, setConfirmDeleteGoal] = useState(false);
  const [undoGoal, setUndoGoal] = useState<PentyGoal | null>(null);

  useEffect(() => {
    if (!undoGoal) return;
    const timer = setTimeout(() => setUndoGoal(null), 5000);
    return () => clearTimeout(timer);
  }, [undoGoal]);

  // Create / Edit form state
  const [gName, setGName] = useState('');
  const [gTarget, setGTarget] = useState('');
  const [gSaved, setGSaved] = useState('');
  const [gDeadline, setGDeadline] = useState('2026-12');
  const [gIcon, setGIcon] = useState<PentyGoal['icon']>('plane');
  const [gColor, setGColor] = useState('#5C72AB');

  // Deposit / Withdraw form state
  const [depAmount, setDepAmount] = useState('');
  const [depNote, setDepNote] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawNote, setWithdrawNote] = useState('');
  const [withdrawError, setWithdrawError] = useState('');

  const selectedGoal = goals.find((g) => g.id === selectedId) ?? null;

  const totalSaved = goals.reduce((a, b) => a + b.savedAmount, 0);
  const totalTarget = goals.reduce((a, b) => a + b.targetAmount, 0);
  const overallPct = totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 100)) : 0;

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(gTarget.replace(/\D/g, ''));
    const saved = Number(gSaved.replace(/\D/g, '') || '0');
    if (!gName.trim() || target <= 0) return;
    onAddGoal({
      name: gName.trim(),
      targetAmount: target,
      savedAmount: saved,
      deadline: gDeadline.trim() || undefined,
      color: gColor,
      icon: gIcon,
    });
    setGName('');
    setGTarget('');
    setGSaved('');
    setCreateOpen(false);
  };

  const openEditModal = (goal: PentyGoal) => {
    setGName(goal.name);
    setGTarget(String(goal.targetAmount));
    setGDeadline(toMonthInputValue(goal.deadline) || '');
    setGIcon(goal.icon);
    setGColor(goal.color);
    setEditGoalOpen(true);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGoal) return;
    const target = Number(gTarget.replace(/\D/g, ''));
    if (!gName.trim() || target <= 0) return;
    onUpdateGoal(selectedGoal.id, {
      name: gName.trim(),
      targetAmount: target,
      deadline: gDeadline.trim() || undefined,
      icon: gIcon,
      color: gColor,
    });
    setEditGoalOpen(false);
  };

  const handleDepositSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGoal) return;
    const amt = Number(depAmount.replace(/\D/g, ''));
    if (amt <= 0) return;
    const willReach = selectedGoal.savedAmount + amt >= selectedGoal.targetAmount;
    onDeposit(selectedGoal.id, amt, depNote);
    setDepAmount('');
    setDepNote('');
    setDepositOpen(false);
    if (willReach) {
      setCelebrateGoal({ ...selectedGoal, savedAmount: selectedGoal.savedAmount + amt });
    }
  };

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGoal) return;
    const amt = Number(withdrawAmount.replace(/\D/g, ''));
    if (amt <= 0) return;
    if (amt > selectedGoal.savedAmount) {
      setWithdrawError(t.errWithdrawExceeds);
      return;
    }
    onWithdraw(selectedGoal.id, amt, withdrawNote);
    setWithdrawAmount('');
    setWithdrawNote('');
    setWithdrawError('');
    setWithdrawOpen(false);
  };

  // Goal Reached Celebration Screen
  if (celebrateGoal) {
    return (
      <div className="flex min-h-[75dvh] flex-col items-center justify-center text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#111111] text-[#FACC15]">
          <Check className="h-10 w-10" aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-[28px] font-bold text-[#111111]">
          {t.goalReachedTitle}
        </h1>
        <p className="mt-2 max-w-xs text-sm text-[#666666]">
          {celebrateGoal.name} · {formatMoney(celebrateGoal.savedAmount, currency, false, language)}
        </p>

        <div className="mt-6 w-full divide-y divide-[#E5E5E0] rounded-2xl border border-[#E5E5E0] bg-white text-left text-sm">
          <div className="flex justify-between px-4 py-3">
            <span className="text-[#666666]">{t.goalLabel}</span>
            <span className="font-semibold">{celebrateGoal.name}</span>
          </div>
          <div className="flex justify-between px-4 py-3">
            <span className="text-[#666666]">{t.savedLabel}</span>
            <span className="font-bold text-[#111111]">
              {formatMoney(celebrateGoal.savedAmount, currency, false, language)}
            </span>
          </div>
          <div className="flex justify-between px-4 py-3">
            <span className="text-[#666666]">{t.depositsLabel}</span>
            <span className="font-semibold">{celebrateGoal.deposits.length + 1}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCelebrateGoal(null)}
          className="mt-6 min-h-13 w-full rounded-full bg-[#111111] text-base font-semibold text-white"
        >
          {t.doneBtn}
        </button>
      </div>
    );
  }

  // Goal Detail View (Circular Ring + Real Deadline Per-Month Calculation + Edit + Deposit/Withdraw)
  if (selectedGoal) {
    const schedule = computeGoalSchedule(selectedGoal);
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference - (schedule.pct / 100) * circumference;

    const statusBadge =
      schedule.status === 'completed'
        ? { label: `✓ ${t.goalCompletedBadge}`, cls: 'bg-[#111111] text-[#FACC15]' }
        : schedule.status === 'overdue'
          ? { label: `! ${t.goalOverdue}`, cls: 'bg-[#FEF3F2] text-[#C4271B]' }
          : schedule.status === 'behind'
            ? {
                label: `! ${t.goalBehindSchedule}${schedule.monthsLeft ? ` · ${schedule.monthsLeft} ${t.monthsLeftSuffix}` : ''}`,
                cls: 'bg-[#FEF9C3] text-[#854D0E]',
              }
            : schedule.status === 'onTrack'
              ? {
                  label: `✓ ${t.onTrack} · ${schedule.monthsLeft} ${t.monthsLeftSuffix}`,
                  cls: 'bg-[#FEF9C3] text-[#111111]',
                }
              : { label: t.activeGoalBadge, cls: 'bg-[#F7F7F5] text-[#404040]' };

    return (
      <div className="mx-auto max-w-2xl space-y-5 pb-4">
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => {
              setConfirmDeleteGoal(false);
              setSelectedId(null);
            }}
            aria-label={t.backAria}
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openEditModal(selectedGoal)}
              aria-label={t.editGoalTitle}
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#111111] hover:bg-[#F7F7F5]"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteGoal((c) => !c)}
              aria-label={t.deleteAria}
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#C4271B] hover:bg-[#FEF3F2]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {confirmDeleteGoal && (
          <div className="space-y-2.5 rounded-2xl border border-[#C4271B]/25 bg-[#FEF3F2] p-3.5">
            <p className="text-center text-xs font-semibold text-[#C4271B]">
              {t.confirmDeleteGoal}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteGoal(false)}
                className="min-h-10 flex-1 rounded-full border border-[#E5E5E0] bg-white text-xs font-semibold text-[#666666]"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  const deleted = selectedGoal;
                  onDeleteGoal(deleted.id);
                  setConfirmDeleteGoal(false);
                  setSelectedId(null);
                  setUndoGoal(deleted);
                }}
                className="min-h-10 flex-1 rounded-full bg-[#C4271B] text-xs font-semibold text-white"
              >
                {t.confirmDeleteBtn}
              </button>
            </div>
          </div>
        )}

        <div className="text-center">
          <div
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-white"
            style={{ backgroundColor: selectedGoal.color }}
          >
            <GoalIcon icon={selectedGoal.icon} className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-2xl font-bold text-[#111111]">{selectedGoal.name}</h1>
          <span className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-semibold ${statusBadge.cls}`}>
            {statusBadge.label}
          </span>

          {/* Circular Progress Ring */}
          <div className="relative mx-auto mt-5 flex h-36 w-36 items-center justify-center">
            <svg className="h-36 w-36 -rotate-90" viewBox="0 0 140 140">
              <circle cx="70" cy="70" r={radius} fill="none" stroke="#F7F7F5" strokeWidth="12" />
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={selectedGoal.color}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <div className="absolute text-center">
              <p className="text-2xl font-bold text-[#111111]">{schedule.pct}%</p>
              <p className="text-[11px] text-[#666666]">{t.savedSuffix}</p>
            </div>
          </div>

          <p className="mt-3 text-lg font-bold tabular-nums text-[#111111]">
            {formatMoney(selectedGoal.savedAmount, currency, hideBalances, language)}{' '}
            <span className="text-sm font-normal text-[#666666]">
              {t.ofWord} {formatMoney(selectedGoal.targetAmount, currency, hideBalances, language)}
            </span>
          </p>
        </div>

        {/* 3 Stat Cards with REAL Deadline-Based Per-Month Math */}
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-3">
            <p className="text-[11px] text-[#666666]">{t.leftLabel}</p>
            <p className="mt-1 text-xs font-bold tabular-nums text-[#111111]">
              {formatShortMoney(schedule.left, currency, hideBalances, language)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-3">
            <p className="text-[11px] text-[#666666]">{t.perMonthLabel}</p>
            <p className="mt-1 text-xs font-bold tabular-nums text-[#111111]">
              {schedule.perMonth === null
                ? '—'
                : formatShortMoney(schedule.perMonth, currency, hideBalances, language)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-3">
            <p className="text-[11px] text-[#666666]">{t.deadlineLabel}</p>
            <p className="mt-1 text-xs font-bold text-[#111111]">
              {formatDeadlineDisplay(selectedGoal.deadline, language)}
            </p>
          </div>
        </div>

        {/* Deposit & Withdraw Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setDepositOpen(true)}
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-full bg-[#111111] text-sm font-semibold text-white hover:bg-[#222222]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t.addMoney}
          </button>
          <button
            type="button"
            disabled={selectedGoal.savedAmount <= 0}
            onClick={() => {
              setWithdrawError('');
              setWithdrawAmount('');
              setWithdrawNote('');
              setWithdrawOpen(true);
            }}
            className="flex min-h-12 items-center justify-center gap-1.5 rounded-full border border-[#E5E5E0] bg-white text-sm font-semibold text-[#111111] hover:border-[#111111] disabled:opacity-40"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
            {t.withdrawMoney}
          </button>
        </div>

        {/* Recent Deposits & Withdrawals */}
        <div>
          <h2 className="mb-2.5 text-sm font-bold text-[#111111]">{t.recentDeposits}</h2>
          {selectedGoal.deposits.length === 0 ? (
            <p className="text-xs text-[#666666]">{t.noDepositsYet}</p>
          ) : (
            <div className="space-y-2">
              {selectedGoal.deposits.map((d) => {
                const isWithdraw = d.amount < 0;
                return (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded-2xl border border-[#E5E5E0] bg-white p-3.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#111111]">{d.note}</p>
                      <p className="text-xs text-[#666666]">{formatFullDate(d.date, language)}</p>
                    </div>
                    <span
                      className={`font-bold tabular-nums ${
                        isWithdraw ? 'text-[#C4271B]' : 'text-[#111111]'
                      }`}
                    >
                      {isWithdraw ? '' : '+'}
                      {formatMoney(d.amount, currency, hideBalances, language)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Add Money Bottom Sheet */}
        {depositOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 pb-24 sm:items-center sm:pb-4">
            <form onSubmit={handleDepositSubmit} className="w-full max-w-lg space-y-4 rounded-3xl bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">{t.addMoney}</h2>
                <button
                  type="button"
                  onClick={() => setDepositOpen(false)}
                  aria-label={t.closeAria}
                  className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                required
                value={depAmount ? new Intl.NumberFormat(numLocale).format(Number(depAmount)) : ''}
                onChange={(e) => setDepAmount(e.target.value.replace(/\D/g, ''))}
                placeholder={t.depositAmountPlaceholder}
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 font-bold outline-none focus-visible:border-[#111111]"
              />
              <input
                type="text"
                value={depNote}
                onChange={(e) => setDepNote(e.target.value)}
                placeholder={t.depositNotePlaceholder}
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111]"
              />
              <button
                type="submit"
                className="min-h-12 w-full rounded-full bg-[#111111] font-semibold text-white"
              >
                {t.saveDeposit}
              </button>
            </form>
          </div>
        )}

        {/* Withdraw Money Bottom Sheet */}
        {withdrawOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 pb-24 sm:items-center sm:pb-4">
            <form onSubmit={handleWithdrawSubmit} className="w-full max-w-lg space-y-4 rounded-3xl bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">{t.withdrawMoney}</h2>
                <button
                  type="button"
                  onClick={() => setWithdrawOpen(false)}
                  aria-label={t.closeAria}
                  className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <p className="text-xs text-[#666666]">
                {t.savedLabel}: <strong className="text-[#111111]">{formatMoney(selectedGoal.savedAmount, currency, false, language)}</strong>
              </p>
              <input
                type="text"
                inputMode="numeric"
                required
                value={withdrawAmount ? new Intl.NumberFormat(numLocale).format(Number(withdrawAmount)) : ''}
                onChange={(e) => {
                  setWithdrawError('');
                  setWithdrawAmount(e.target.value.replace(/\D/g, ''));
                }}
                placeholder={t.withdrawAmountPlaceholder}
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 font-bold outline-none focus-visible:border-[#111111]"
              />
              <input
                type="text"
                value={withdrawNote}
                onChange={(e) => setWithdrawNote(e.target.value)}
                placeholder={t.withdrawNotePlaceholder}
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111]"
              />
              {withdrawError && (
                <p role="alert" className="rounded-xl bg-[#FEF3F2] px-3 py-2 text-xs font-semibold text-[#C4271B]">
                  {withdrawError}
                </p>
              )}
              <button
                type="submit"
                className="min-h-12 w-full rounded-full bg-[#111111] font-semibold text-white"
              >
                {t.saveWithdraw}
              </button>
            </form>
          </div>
        )}

        {/* Edit Goal Modal */}
        {editGoalOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 pb-24 sm:items-center sm:pb-4">
            <form onSubmit={handleEditSubmit} className="w-full max-w-lg space-y-3.5 rounded-3xl bg-white p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">{t.editGoalTitle}</h2>
                <button
                  type="button"
                  onClick={() => setEditGoalOpen(false)}
                  aria-label={t.closeAria}
                  className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <input
                type="text"
                required
                value={gName}
                onChange={(e) => setGName(e.target.value)}
                placeholder={t.goalNamePlaceholder}
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111]"
              />
              <input
                type="text"
                inputMode="numeric"
                required
                value={gTarget ? new Intl.NumberFormat(numLocale).format(Number(gTarget)) : ''}
                onChange={(e) => setGTarget(e.target.value.replace(/\D/g, ''))}
                placeholder={t.targetAmountPlaceholder}
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 font-bold outline-none focus-visible:border-[#111111]"
              />
              <div>
                <label htmlFor="edit-goal-deadline" className="mb-1 block text-xs font-semibold text-[#666666]">
                  {t.deadlineLabel}
                </label>
                <input
                  id="edit-goal-deadline"
                  type="month"
                  value={gDeadline}
                  onChange={(e) => setGDeadline(e.target.value)}
                  className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111]"
                />
              </div>
              <button
                type="submit"
                className="min-h-12 w-full rounded-full bg-[#111111] font-semibold text-white"
              >
                {t.saveBtn}
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-4">
      <header className="flex items-center justify-between pt-2">
        <div>
          <h1 className="text-2xl font-bold text-[#111111]">{t.goalsTitle}</h1>
          <p className="text-xs text-[#666666]">{t.goalsSub}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setGName('');
            setGTarget('');
            setGSaved('');
            setGDeadline('2026-12');
            setCreateOpen(true);
          }}
          aria-label={t.createGoalBtn}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[#111111] text-white hover:bg-[#222222]"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>

      {/* Total Saved Hero Card */}
      {goals.length > 0 && (
        <section className="rounded-3xl bg-[#111111] p-5 text-white">
          <p className="text-xs font-medium text-white/80">{t.totalSaved}</p>
          <p className="mt-1 text-[26px] font-bold tabular-nums">
            {formatMoney(totalSaved, currency, hideBalances, language)}
          </p>
          <p className="mt-1 text-xs text-white/80">
            {t.ofWord} {formatMoney(totalTarget, currency, hideBalances, language)} · {goals.length}{' '}
            {t.targetsWord}
          </p>
          <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-white/25">
            <div className="h-full rounded-full bg-[#FACC15] transition-all" style={{ width: `${overallPct}%` }} />
          </div>
        </section>
      )}

      {/* Goals List OR Empty State with Popular Ideas */}
      {goals.length === 0 ? (
        <div className="rounded-3xl border border-[#E5E5E0] bg-[#F7F7F5] p-6 text-center">
          <h2 className="text-base font-bold text-[#111111]">{t.startFirstGoal}</h2>
          <p className="mt-1 text-xs text-[#666666]">{t.startFirstGoalSub}</p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="mt-4 min-h-11 rounded-full bg-[#111111] px-6 text-sm font-semibold text-white"
          >
            {t.createGoalBtn}
          </button>

          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {POPULAR_IDEAS.map((idea) => {
              const label = idea.names[language] ?? idea.names.en;
              return (
                <button
                  key={idea.icon}
                  type="button"
                  onClick={() => {
                    setGName(label);
                    setGIcon(idea.icon);
                    setGColor(idea.color);
                    setCreateOpen(true);
                  }}
                  className="rounded-full border border-[#E5E5E0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#404040] hover:border-[#111111]"
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-[#111111]">{t.activeGoals}</h2>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {goals.map((g) => {
            const sched = computeGoalSchedule(g);
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedId(g.id)}
                className="w-full rounded-2xl border border-[#E5E5E0] bg-white p-4 text-left hover:border-[#111111]"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                      style={{ backgroundColor: g.color }}
                    >
                      <GoalIcon icon={g.icon} className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="font-bold text-[#111111]">{g.name}</p>
                      <p className="text-xs text-[#666666]">
                        {g.deadline ? `${t.byWord} ${formatDeadlineDisplay(g.deadline, language)}` : t.noDeadline}
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-[#111111]">{sched.pct}%</span>
                </div>

                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#F7F7F5]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${sched.pct}%`, backgroundColor: g.color }}
                  />
                </div>

                <div className="mt-2 flex justify-between text-xs">
                  <span className="font-semibold tabular-nums text-[#111111]">
                    {formatShortMoney(g.savedAmount, currency, hideBalances, language)} {t.savedSuffix}
                  </span>
                  <span className="tabular-nums text-[#666666]">
                    {t.ofWord} {formatShortMoney(g.targetAmount, currency, hideBalances, language)}
                  </span>
                </div>
              </button>
            );
          })}
          </div>
        </div>
      )}

      {/* Create Goal Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 pb-24 sm:items-center sm:pb-4">
          <form onSubmit={handleCreateSubmit} className="w-full max-w-lg space-y-3.5 rounded-3xl bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{t.createNewGoalTitle}</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label={t.closeAria}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <input
              type="text"
              required
              value={gName}
              onChange={(e) => setGName(e.target.value)}
              placeholder={t.goalNamePlaceholder}
              className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111]"
            />
            <input
              type="text"
              inputMode="numeric"
              required
              value={gTarget ? new Intl.NumberFormat(numLocale).format(Number(gTarget)) : ''}
              onChange={(e) => setGTarget(e.target.value.replace(/\D/g, ''))}
              placeholder={t.targetAmountPlaceholder}
              className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 font-bold outline-none focus-visible:border-[#111111]"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                inputMode="numeric"
                value={gSaved ? new Intl.NumberFormat(numLocale).format(Number(gSaved)) : ''}
                onChange={(e) => setGSaved(e.target.value.replace(/\D/g, ''))}
                placeholder={t.initialSavedPlaceholder}
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111]"
              />
              <input
                type="month"
                value={gDeadline}
                onChange={(e) => setGDeadline(e.target.value)}
                aria-label={t.deadlineLabel}
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111]"
              />
            </div>
            <button
              type="submit"
              className="min-h-12 w-full rounded-full bg-[#111111] font-semibold text-white"
            >
              {t.saveGoalBtn}
            </button>
          </form>
        </div>
      )}

      {/* 5-second Undo Toast for deleted goal */}
      {undoGoal && (
        <div className="fixed bottom-20 left-4 right-4 z-40 mx-auto flex max-w-lg items-center justify-between rounded-2xl bg-[#111111] px-4 py-3 text-white shadow-lg">
          <span className="text-xs font-medium">{t.goalDeletedToast}</span>
          <button
            type="button"
            onClick={() => {
              onRestoreGoal(undoGoal);
              setUndoGoal(null);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-[#FACC15] px-3 py-1 text-xs font-semibold text-[#111111]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t.undoBtn}
          </button>
        </div>
      )}
    </div>
  );
}
