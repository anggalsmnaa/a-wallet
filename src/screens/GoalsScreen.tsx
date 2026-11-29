import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Gift,
  Laptop,
  Plane,
  Plus,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import type { AppCurrency, AppLanguage, PentyGoal } from '../types/penty';
import { formatMoney, formatShortMoney, useT } from '../i18n/translations';

interface GoalsScreenProps {
  language: AppLanguage;
  currency: AppCurrency;
  hideBalances: boolean;
  goals: PentyGoal[];
  onAddGoal: (goal: Omit<PentyGoal, 'id' | 'deposits'>) => void;
  onDeposit: (goalId: string, amount: number, note: string) => void;
  onDeleteGoal: (goalId: string) => void;
}

const POPULAR_IDEAS = [
  { name: 'Emergency fund', nameId: 'Dana darurat', icon: 'shield' as const, color: '#CC6F2C' },
  { name: 'Travel', nameId: 'Liburan', icon: 'plane' as const, color: '#5C72AB' },
  { name: 'New laptop', nameId: 'Laptop baru', icon: 'laptop' as const, color: '#6B7342' },
  { name: 'Gift', nameId: 'Hadiah', icon: 'gift' as const, color: '#8A5A83' },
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
}: GoalsScreenProps) {
  const t = useT(language);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);
  const [celebrateGoal, setCelebrateGoal] = useState<PentyGoal | null>(null);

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
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-[#047857] text-white">
          <Check className="h-10 w-10" aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-[28px] font-bold text-[#1C1B1B]">
          {t.isId ? 'Target tercapai!' : 'Goal reached!'}
        </h1>
        <p className="mt-2 max-w-xs text-sm text-[#5A665F]">
          {t.isId
            ? `Kamu berhasil mengumpulkan ${formatMoney(celebrateGoal.savedAmount, currency)} untuk ${celebrateGoal.name}. Selamat!`
            : `You saved ${formatMoney(celebrateGoal.savedAmount, currency)} for your ${celebrateGoal.name}. Enjoy it!`}
        </p>

        <div className="mt-6 w-full divide-y divide-[#E3E8E5] rounded-2xl border border-[#E3E8E5] bg-white text-left text-sm">
          <div className="flex justify-between px-4 py-3">
            <span className="text-[#5A665F]">{t.isId ? 'Target' : 'Goal'}</span>
            <span className="font-semibold">{celebrateGoal.name}</span>
          </div>
          <div className="flex justify-between px-4 py-3">
            <span className="text-[#5A665F]">{t.isId ? 'Terkumpul' : 'Saved'}</span>
            <span className="font-bold text-[#047857]">{formatMoney(celebrateGoal.savedAmount, currency)}</span>
          </div>
          <div className="flex justify-between px-4 py-3">
            <span className="text-[#5A665F]">{t.isId ? 'Setoran' : 'Deposits'}</span>
            <span className="font-semibold">{celebrateGoal.deposits.length + 1}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCelebrateGoal(null)}
          className="mt-6 min-h-13 w-full rounded-full bg-[#047857] text-base font-semibold text-white"
        >
          {t.isId ? 'Selesai' : 'Done'}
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
            onClick={() => setSelectedId(null)}
            aria-label="Back"
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#F5F7F6]"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              onDeleteGoal(selectedGoal.id);
              setSelectedId(null);
            }}
            aria-label="Hapus target"
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#C4271B] hover:bg-[#FEF3F2]"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="text-center">
          <div
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-white"
            style={{ backgroundColor: selectedGoal.color }}
          >
            <GoalIcon icon={selectedGoal.icon} className="h-6 w-6" />
          </div>
          <h1 className="mt-3 text-2xl font-bold text-[#1C1B1B]">{selectedGoal.name}</h1>
          <span className="mt-2 inline-block rounded-full bg-[#E8F5EF] px-3 py-1 text-xs font-semibold text-[#047857]">
            ✓ {selectedGoal.deadline ? `On track · ${selectedGoal.deadline}` : 'Active goal'}
          </span>

          {/* Circular Progress Ring */}
          <div className="relative mx-auto mt-5 flex h-36 w-36 items-center justify-center">
            <svg className="h-36 w-36 -rotate-90" viewBox="0 0 140 140">
              <circle cx="70" cy="70" r={radius} fill="none" stroke="#F5F7F6" strokeWidth="12" />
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
              <p className="text-2xl font-bold text-[#1C1B1B]">{pct}%</p>
              <p className="text-[11px] text-[#5A665F]">{t.isId ? 'terkumpul' : 'saved'}</p>
            </div>
          </div>

          <p className="mt-3 text-lg font-bold tabular-nums text-[#1C1B1B]">
            {formatMoney(selectedGoal.savedAmount, currency, hideBalances)}{' '}
            <span className="text-sm font-normal text-[#5A665F]">
              {t.isId ? 'dari' : 'of'} {formatMoney(selectedGoal.targetAmount, currency, hideBalances)}
            </span>
          </p>
        </div>

        {/* 3 Stat Cards */}
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-3">
            <p className="text-[11px] text-[#5A665F]">{t.isId ? 'Sisa' : 'Left'}</p>
            <p className="mt-1 text-xs font-bold tabular-nums text-[#1C1B1B]">
              {formatShortMoney(left, currency, hideBalances)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-3">
            <p className="text-[11px] text-[#5A665F]">{t.isId ? 'Per bulan' : 'Per month'}</p>
            <p className="mt-1 text-xs font-bold tabular-nums text-[#1C1B1B]">
              {formatShortMoney(Math.ceil(left / 6), currency, hideBalances)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E3E8E5] bg-[#F5F7F6] p-3">
            <p className="text-[11px] text-[#5A665F]">Deadline</p>
            <p className="mt-1 text-xs font-bold text-[#1C1B1B]">{selectedGoal.deadline || '—'}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDepositOpen(true)}
          className="min-h-13 w-full rounded-full bg-[#047857] text-base font-semibold text-white hover:bg-[#065F46]"
        >
          + {t.addMoney}
        </button>

        {/* Recent Deposits */}
        <div>
          <h2 className="mb-2.5 text-sm font-bold text-[#1C1B1B]">
            {t.isId ? 'Setoran terbaru' : 'Recent deposits'}
          </h2>
          {selectedGoal.deposits.length === 0 ? (
            <p className="text-xs text-[#5A665F]">{t.isId ? 'Belum ada setoran.' : 'No deposits yet.'}</p>
          ) : (
            <div className="space-y-2">
              {selectedGoal.deposits.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-2xl border border-[#E3E8E5] bg-white p-3.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-[#1C1B1B]">{d.note}</p>
                    <p className="text-xs text-[#5A665F]">{d.date}</p>
                  </div>
                  <span className="font-bold tabular-nums text-[#047857]">
                    +{formatMoney(d.amount, currency, hideBalances)}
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
                  aria-label="Close"
                  className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F5F7F6]"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                required
                value={depAmount ? new Intl.NumberFormat('id-ID').format(Number(depAmount)) : ''}
                onChange={(e) => setDepAmount(e.target.value.replace(/\D/g, ''))}
                placeholder={t.isId ? 'Nominal tabungan' : 'Amount to add'}
                className="min-h-12 w-full rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] px-3.5 font-bold outline-none focus-visible:border-[#047857]"
              />
              <input
                type="text"
                value={depNote}
                onChange={(e) => setDepNote(e.target.value)}
                placeholder={t.isId ? 'Catatan (misal: Dari gaji)' : 'Note (e.g. From salary)'}
                className="min-h-12 w-full rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] px-3.5 outline-none focus-visible:border-[#047857]"
              />
              <button
                type="submit"
                className="min-h-12 w-full rounded-full bg-[#047857] font-semibold text-white"
              >
                {t.isId ? 'Simpan setoran' : 'Save deposit'}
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
          <h1 className="text-2xl font-bold text-[#1C1B1B]">{t.goalsTitle}</h1>
          <p className="text-xs text-[#5A665F]">{t.goalsSub}</p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          aria-label="Tambah target"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[#047857] text-white hover:bg-[#065F46]"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
        </button>
      </header>

      {/* Total Saved Hero Card */}
      {goals.length > 0 && (
        <section className="rounded-3xl bg-[#047857] p-5 text-white">
          <p className="text-xs font-medium text-white/80">{t.totalSaved}</p>
          <p className="mt-1 text-[26px] font-bold tabular-nums">
            {formatMoney(totalSaved, currency, hideBalances)}
          </p>
          <p className="mt-1 text-xs text-white/80">
            {t.isId ? 'dari' : 'of'} {formatMoney(totalTarget, currency, hideBalances)} · {goals.length}{' '}
            {t.isId ? 'target' : 'goals'}
          </p>
          <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-white/25">
            <div className="h-full rounded-full bg-white transition-all" style={{ width: `${overallPct}%` }} />
          </div>
        </section>
      )}

      {/* Goals List OR Empty State with Popular Ideas */}
      {goals.length === 0 ? (
        <div className="rounded-3xl border border-[#E3E8E5] bg-[#F5F7F6] p-6 text-center">
          <h2 className="text-base font-bold text-[#1C1B1B]">
            {t.isId ? 'Mulai target tabungan pertamamu' : 'Start your first goal'}
          </h2>
          <p className="mt-1 text-xs text-[#5A665F]">
            {t.isId ? 'Pilih ide populer di bawah atau buat target sendiri.' : 'Pick a popular idea below or create your own.'}
          </p>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="mt-4 min-h-11 rounded-full bg-[#047857] px-6 text-sm font-semibold text-white"
          >
            {t.isId ? 'Buat target' : 'Create goal'}
          </button>

          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {POPULAR_IDEAS.map((idea) => (
              <button
                key={idea.name}
                type="button"
                onClick={() => {
                  setGName(t.isId ? idea.nameId : idea.name);
                  setGIcon(idea.icon);
                  setGColor(idea.color);
                  setCreateOpen(true);
                }}
                className="rounded-full border border-[#E3E8E5] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#3E4943] hover:border-[#047857]"
              >
                {t.isId ? idea.nameId : idea.name}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-[#1C1B1B]">{t.activeGoals}</h2>
          {goals.map((g) => {
            const pct = Math.min(100, Math.round((g.savedAmount / g.targetAmount) * 100));
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedId(g.id)}
                className="w-full rounded-2xl border border-[#E3E8E5] bg-white p-4 text-left hover:border-[#047857]"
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
                      <p className="font-bold text-[#1C1B1B]">{g.name}</p>
                      <p className="text-xs text-[#5A665F]">
                        {g.deadline ? `By ${g.deadline}` : t.isId ? 'Tanpa batas waktu' : 'No deadline'}
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-[#1C1B1B]">{pct}%</span>
                </div>

                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#F5F7F6]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${pct}%`, backgroundColor: g.color }}
                  />
                </div>

                <div className="mt-2 flex justify-between text-xs">
                  <span className="font-semibold tabular-nums text-[#1C1B1B]">
                    {formatShortMoney(g.savedAmount, currency, hideBalances)} {t.isId ? 'terkumpul' : 'saved'}
                  </span>
                  <span className="tabular-nums text-[#5A665F]">
                    {t.isId ? 'dari' : 'of'} {formatShortMoney(g.targetAmount, currency, hideBalances)}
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
              <h2 className="text-lg font-bold">{t.isId ? 'Buat target baru' : 'Create new goal'}</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close"
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F5F7F6]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <input
              type="text"
              required
              value={gName}
              onChange={(e) => setGName(e.target.value)}
              placeholder={t.isId ? 'Nama target (misal: Liburan Bali)' : 'Goal name (e.g. Trip to Georgia)'}
              className="min-h-12 w-full rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] px-3.5 outline-none focus-visible:border-[#047857]"
            />
            <input
              type="text"
              inputMode="numeric"
              required
              value={gTarget ? new Intl.NumberFormat('id-ID').format(Number(gTarget)) : ''}
              onChange={(e) => setGTarget(e.target.value.replace(/\D/g, ''))}
              placeholder={t.isId ? 'Target nominal' : 'Target amount'}
              className="min-h-12 w-full rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] px-3.5 font-bold outline-none focus-visible:border-[#047857]"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                inputMode="numeric"
                value={gSaved ? new Intl.NumberFormat('id-ID').format(Number(gSaved)) : ''}
                onChange={(e) => setGSaved(e.target.value.replace(/\D/g, ''))}
                placeholder={t.isId ? 'Saldo awal (opsional)' : 'Initial saved'}
                className="min-h-12 w-full rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] px-3.5 outline-none focus-visible:border-[#047857]"
              />
              <input
                type="text"
                value={gDeadline}
                onChange={(e) => setGDeadline(e.target.value)}
                placeholder="Dec 2026"
                className="min-h-12 w-full rounded-xl border border-[#E3E8E5] bg-[#F5F7F6] px-3.5 outline-none focus-visible:border-[#047857]"
              />
            </div>
            <button
              type="submit"
              className="min-h-12 w-full rounded-full bg-[#047857] font-semibold text-white"
            >
              {t.isId ? 'Simpan target' : 'Save goal'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
