import { useState } from 'react';
import { BookOpen, Check, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { AppLanguage, PentyLedger } from '../types/penty';
import { useT } from '../i18n/translations';

interface LedgersModalProps {
  open: boolean;
  onClose: () => void;
  language: AppLanguage;
  ledgers: PentyLedger[];
  activeLedgerId: string;
  onSelectLedger: (id: string) => void;
  onAddLedger: (ledger: Omit<PentyLedger, 'id'>) => void;
  onUpdateLedger: (id: string, patch: Partial<Omit<PentyLedger, 'id'>>) => void;
  onDeleteLedger: (id: string) => void;
}

const LEDGER_COLORS = ['#111111', '#EAB308', '#2563EB', '#7C3AED', '#CC6F2C', '#3D4A52'];

export function getLedgerName(ledger: PentyLedger | undefined, language: AppLanguage): string {
  if (!ledger) return language === 'id' ? 'Buku Harian' : 'Daily Book';
  return language === 'id' ? ledger.nameId || ledger.name : ledger.name;
}

export function LedgersModal({
  open,
  onClose,
  language,
  ledgers,
  activeLedgerId,
  onSelectLedger,
  onAddLedger,
  onUpdateLedger,
  onDeleteLedger,
}: LedgersModalProps) {
  const t = useT(language);
  const isId = language === 'id';

  const [mode, setMode] = useState<'list' | 'form'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState('#111111');

  if (!open) return null;

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setColor('#2563EB');
    setMode('form');
  };

  const openEdit = (l: PentyLedger) => {
    setEditingId(l.id);
    setName(getLedgerName(l, language));
    setColor(l.color);
    setMode('form');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (editingId) {
      onUpdateLedger(editingId, {
        name: name.trim(),
        nameId: name.trim(),
        color,
      });
    } else {
      onAddLedger({
        name: name.trim(),
        nameId: name.trim(),
        color,
      });
    }
    setMode('list');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 pb-24 sm:items-center sm:pb-4">
      <div className="max-h-[82dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-[#111111]">
              {mode === 'form'
                ? editingId
                  ? isId
                    ? 'Edit Buku Keuangan'
                    : 'Edit Ledger'
                  : isId
                    ? 'Buat Buku Baru'
                    : 'Create New Ledger'
                : isId
                  ? 'Multi-Buku Keuangan'
                  : 'Financial Ledgers'}
            </h2>
            <p className="text-xs text-[#666666]">
              {isId
                ? 'Pisahkan catatan pribadi, bisnis, atau liburan dalam buku terpisah'
                : 'Separate personal, business, or travel finances into independent books'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setMode('list');
              onClose();
            }}
            aria-label={t.closeAria}
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F7F7F5]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {mode === 'list' ? (
          <div className="mt-4 space-y-2.5">
            {ledgers.map((l) => {
              const active = l.id === activeLedgerId;
              return (
                <div
                  key={l.id}
                  className={`flex items-center justify-between gap-2 rounded-2xl border p-3.5 ${
                    active ? 'border-[#111111] bg-[#FEF9C3]/50' : 'border-[#E5E5E0] bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectLedger(l.id);
                      onClose();
                    }}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                      style={{ backgroundColor: l.color }}
                    >
                      <BookOpen className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#111111]">
                        {getLedgerName(l, language)}
                      </p>
                      <p className="text-[11px] text-[#666666]">
                        {active ? (isId ? 'Buku aktif saat ini' : 'Currently active') : isId ? 'Ketuk untuk beralih' : 'Tap to switch'}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1">
                    {active && (
                      <span className="mr-1 flex h-6 w-6 items-center justify-center rounded-full bg-[#111111] text-[#FACC15]">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(l)}
                      aria-label={t.editBtn}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-[#111111] hover:bg-[#F7F7F5]"
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                    {ledgers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteLedger(l.id)}
                        aria-label={t.deleteAria}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-[#C4271B] hover:bg-[#FEF3F2]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={openCreate}
              className="mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#111111] text-sm font-semibold text-white hover:bg-[#222222]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {isId ? 'Buat buku baru' : 'Create new ledger'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div>
              <label htmlFor="ledger-name" className="mb-1 block text-xs font-semibold text-[#666666]">
                {isId ? 'Nama buku' : 'Ledger name'}
              </label>
              <input
                id="ledger-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isId ? 'mis. Bisnis, Liburan Jepang, Keluarga' : 'e.g. Business, Japan Trip, Family'}
                className="min-h-12 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 outline-none focus-visible:border-[#111111]"
              />
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#666666]">
                {isId ? 'Warna buku' : 'Ledger color'}
              </p>
              <div className="flex gap-2">
                {LEDGER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-label={c}
                    className={`h-8 w-8 rounded-full border-2 ${
                      color === c ? 'border-[#FACC15] scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMode('list')}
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
        )}
      </div>
    </div>
  );
}
