import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Gift,
  Laptop,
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
  useT,
} from '../i18n/translations';

interface GoalsScreenProps {
  language: AppLanguage;
  currency: AppCurrency;
  hideBalances: boolean;
  goals: PentyGoal[];
  onAddGoal: (goal: Omit<PentyGoal, 'id' | 'deposits'>) => void;
  onDeposit: (goalId: string, amount: number, note: string) => void;
  onDeleteGoal: (goalId: string) => void;
  onRestoreGoal: (goal: PentyGoal) => void;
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
  onDeposit,
  onDeleteGoal,
  onRestoreGoal,
}: GoalsScreenProps) {
  const t = useT(language);
  const numLocale = getNumberLocale(currency, language);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);
  const [celebrateGoal, setCelebrateGoal] = useState<PentyGoal | null>(null);
  const [confirmDeleteGoal, setConfirmDeleteGoal] = useState(false);
  const [undoGoal, setUndoGoal] = useState<PentyGoal | null>(null);

  useEffect(() => {
    if (!undoGoal) return;
    const timer = setTimeout(() => setUndoGoal(null), 5000);
    return () => clearTimeout(timer);
  }, [undoGoal]);

  // Create form state
  const [gName, setGName] = useState('');
  const [gTarget, setGTarget] = useState('');
  const [gSaved, setGSaved] = useState('');
  const [gDeadline, setGDeadline] = useState('Dec 2026');
  const [gIcon, setGIcon] = useState<PentyGoal['icon']>('plane');
  const [gColor, setGColor] = useState('#5C72AB');

  // Deposit form state
  const [depAmount, setDepAmount] = useState('');
  const [depNote, setDepNote] = useState('');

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

  // Goal Reached Celebration Screen (Penty)
  if (celebrateGoal) {
    return (
      <div className="flex min-h-[75dvh] flex-col items-center justify-center text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#111111] text-white">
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

  // Goal Detail View (Penty Circular Ring + 3 Stat Cards + Deposits)
  if (selectedGoal) {
    const pct = Math.min(100, Math.round((selectedGoal.savedAmount / selectedGoal.targetAmount) * 100));
    const left = Math.max(0, selectedGoal.targetAmount - selectedGoal.savedAmount);
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference - (pct / 100) * circumference;

    return (
      <div className="space-y-5 pb-4">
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
          <button
            type="button"
            onClick={() => setConfirmDeleteGoal((c) => !c)}
            aria-label={t.deleteAria}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#C4271B] hover:bg-[#FEF3F2]"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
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
          <span className="mt-2 inline-block rounded-full bg-[#FEF9C3] px-3 py-1 text-xs font-semibold text-[#111111]">
            ✓ {selectedGoal.deadline ? `${t.onTrack} · ${selectedGoal.deadline}` : t.activeGoalBadge}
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
              <p className="text-2xl font-bold text-[#111111]">{pct}%</p>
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

        {/* 3 Stat Cards */}
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-3">
            <p className="text-[11px] text-[#666666]">{t.leftLabel}</p>
            <p className="mt-1 text-xs font-bold tabular-nums text-[#111111]">
              {formatShortMoney(left, currency, hideBalances, language)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-3">
            <p className="text-[11px] text-[#666666]">{t.perMonthLabel}</p>
            <p className="mt-1 text-xs font-bold tabular-nums text-[#111111]">
              {formatShortMoney(Math.ceil(left / 6), currency, hideBalances, language)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-3">
            <p className="text-[11px] text-[#666666]">{t.deadlineLabel}</p>
            <p className="mt-1 text-xs font-bold text-[#111111]">{selectedGoal.deadline || '—'}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDepositOpen(true)}
          className="min-h-13 w-full rounded-full bg-[#111111] text-base font-semibold text-white hover:bg-[#222222]"
        >
          + {t.addMoney}
        </button>

        {/* Recent Deposits */}
        <div>
          <h2 className="mb-2.5 text-sm font-bold text-[#111111]">{t.recentDeposits}</h2>
          {selectedGoal.deposits.length === 0 ? (
            <p className="text-xs text-[#666666]">{t.noDepositsYet}</p>
          ) : (
            <div className="space-y-2">
              {selectedGoal.deposits.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-2xl border border-[#E5E5E0] bg-white p-3.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#111111]">{d.note}</p>
                    <p className="text-xs text-[#666666]">{d.date}</p>
                  </div>
                  <span className="font-bold tabular-nums text-[#111111]">
                    +{formatMoney(d.amount, currency, hideBalances, language)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Add Money Bottom Sheet */}
        {depositOpen && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4">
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
          onClick={() => setCreateOpen(true)}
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
          {goals.map((g) => {
            const pct = Math.min(100, Math.round((g.savedAmount / g.targetAmount) * 100));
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
                        {g.deadline ? `${t.byWord} ${g.deadline}` : t.noDeadline}
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-[#111111]">{pct}%</span>
                </div>

                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#F7F7F5]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: g.color }}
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
      )}

      {/* Create Goal Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4">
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
                type="text"
                value={gDeadline}
                onChange={(e) => setGDeadline(e.target.value)}
                placeholder="Dec 2026"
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
            className="inline-flex items-center gap-1 rounded-full bg-[#111111] px-3 py-1 text-xs font-semibold text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {t.undoBtn}
          </button>
        </div>
      )}
    </div>
  );
}
