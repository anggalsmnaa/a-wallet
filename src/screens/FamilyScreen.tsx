import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Check,
  Clock,
  Cloud,
  Copy,
  Crown,
  Loader2,
  LogOut,
  Plus,
  QrCode,
  RefreshCw,
  Send,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { AppCurrency, AppLanguage, PentyCategory, PentyUser } from '../types/penty';
import type { FamilyGoal, FamilyInvite, FamilyRole } from '../types/family';
import type { CloudFamilyController } from '../store/useCloudFamily';
import { formatMoney, getCategoryName } from '../i18n/translations';
import { formatDateLabel, getMonthKey, getTodayISO } from '../utils/format';
import {
  loadPendingInviteCode,
  mapFirebaseAuthError,
  savePendingInviteCode,
} from '../lib/cloudFamily';
import { CategoryIcon } from '../components/CategoryIcon';

interface FamilyScreenProps {
  language: AppLanguage;
  currency: AppCurrency;
  localUser: PentyUser | null;
  categories: PentyCategory[];
  cloud: CloudFamilyController;
  onOpenAddTransaction: (book: 'family' | 'child') => void;
  onSyncLocalUserProfile: (patch: Partial<PentyUser>) => void;
}

type FamilyTab = 'family' | 'child' | 'members';

const ROLE_LABELS: Record<FamilyRole, { id: string; en: string; descId: string }> = {
  admin: {
    id: 'Admin / Orang Tua',
    en: 'Admin / Parent',
    descId: 'Akses penuh buku keluarga, anggaran, target, undangan & izin anak.',
  },
  adult: {
    id: 'Anggota Dewasa',
    en: 'Adult Member',
    descId: 'Bisa catat transaksi, target & anggaran keluarga, tidak bisa hapus Admin lain.',
  },
  child: {
    id: 'Anak',
    en: 'Child',
    descId: 'Hanya lihat buku anak & transaksi keluarga, catat dari uang saku sendiri.',
  },
};

export function FamilyScreen({
  language,
  currency,
  localUser,
  categories,
  cloud,
  onOpenAddTransaction,
  onSyncLocalUserProfile,
}: FamilyScreenProps) {
  const isId = language === 'id';
  const [subTab, setSubTab] = useState<FamilyTab>('family');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Guest -> Cloud Auth inline form
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup');
  const [authFullName, setAuthFullName] = useState(
    localUser?.username && localUser.username !== 'guest' ? localUser.fullName : ''
  );
  const [authUsername, setAuthUsername] = useState(
    localUser?.username && localUser.username !== 'guest' ? localUser.username : ''
  );
  const [authEmail, setAuthEmail] = useState(localUser?.email || '');
  const [authPassword, setAuthPassword] = useState('');

  // Create Family form
  const [newFamName, setNewFamName] = useState('');
  const [newFamBudget, setNewFamBudget] = useState(currency === 'IDR' ? '5000000' : '2500');
  const [newFamThreshold, setNewFamThreshold] = useState(currency === 'IDR' ? '500000' : '250');

  // Join Family form
  const [inviteInput, setInviteInput] = useState(() => loadPendingInviteCode() || '');

  // Invite generator (Admin)
  const [inviteRole, setInviteRole] = useState<FamilyRole>('admin');
  const [activeInvite, setActiveInvite] = useState<FamilyInvite | null>(null);
  const [copiedKey, setCopiedKey] = useState('');

  // Pending join request role selections (Admin)
  const [approvalRoles, setApprovalRoles] = useState<Record<string, FamilyRole>>({});

  // Family settings editor
  const [editSettingsOpen, setEditSettingsOpen] = useState(false);
  const [editFamName, setEditFamName] = useState('');
  const [editFamBudget, setEditFamBudget] = useState('');
  const [editFamThreshold, setEditFamThreshold] = useState('');

  // Shared Goal forms
  const [addGoalOpen, setAddGoalOpen] = useState(false);
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalSaved, setGoalSaved] = useState('0');
  const [goalIcon, setGoalIcon] = useState<'plane' | 'laptop' | 'shield' | 'gift'>('plane');
  const [depositGoal, setDepositGoal] = useState<FamilyGoal | null>(null);
  const [depositAmt, setDepositAmt] = useState('');
  const [depositNote, setDepositNote] = useState('');

  // Child Money Request & Top Up forms
  const [reqAmount, setReqAmount] = useState('');
  const [reqReason, setReqReason] = useState('');
  const [childExpenseAmt, setChildExpenseAmt] = useState('');
  const [childExpenseNote, setChildExpenseNote] = useState('');
  const [childExpenseCat, setChildExpenseCat] = useState('food');
  const [topUpAmt, setTopUpAmt] = useState('');
  const [topUpNote, setTopUpNote] = useState('');
  const [limitEditUid, setLimitEditUid] = useState<string | null>(null);
  const [limitInput, setLimitInput] = useState('');

  const {
    authUser,
    cloudProfile,
    syncStatus,
    pendingFamily,
    family,
    members,
    childMembers,
    joinRequests,
    familyTransactions,
    familyGoals,
    moneyRequests,
    familyAlerts,
    activeRole,
    selectedChildUid,
    setSelectedChildUid,
    familyBalance,
    childBalances,
  } = cloud;

  const isAdmin = activeRole === 'admin';
  const isAdultOrAdmin = activeRole === 'admin' || activeRole === 'adult';
  const isChild = activeRole === 'child';
  const famCurrency = family?.currency ?? currency;

  useEffect(() => {
    const savedCode = loadPendingInviteCode();
    if (savedCode && !inviteInput) {
      setInviteInput(savedCode);
    }
  }, [inviteInput]);

  useEffect(() => {
    if (notice || error) {
      const t = setTimeout(() => {
        setNotice('');
        setError('');
      }, 4500);
      return () => clearTimeout(t);
    }
  }, [notice, error]);

  const activeMonthKey = getMonthKey(getTodayISO());

  const familyOnlyTxs = useMemo(
    () => familyTransactions.filter((t) => t.bookType === 'family'),
    [familyTransactions]
  );

  const familyMonthSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of familyOnlyTxs) {
      if (getMonthKey(tx.date) !== activeMonthKey) continue;
      if (tx.type === 'income') income += tx.amount;
      else if (tx.type === 'expense') expense += tx.amount;
    }
    return { income, expense };
  }, [familyOnlyTxs, activeMonthKey]);

  const sharedGoals = useMemo(
    () => familyGoals.filter((g) => g.bookType === 'family'),
    [familyGoals]
  );

  const activeChildUid = isChild ? authUser?.uid ?? null : selectedChildUid ?? childMembers[0]?.uid ?? null;
  const activeChildMember = members.find((m) => m.uid === activeChildUid) ?? null;

  const activeChildTxs = useMemo(
    () =>
      familyTransactions.filter(
        (t) => t.bookType === 'child' && activeChildUid && t.childUid === activeChildUid
      ),
    [familyTransactions, activeChildUid]
  );

  const activeChildMonthSpent = useMemo(
    () =>
      activeChildTxs
        .filter((t) => t.type === 'expense' && getMonthKey(t.date) === activeMonthKey)
        .reduce((acc, t) => acc + t.amount, 0),
    [activeChildTxs, activeMonthKey]
  );

  const unreadAlerts = useMemo(
    () => (authUser ? familyAlerts.filter((a) => !a.readBy?.includes(authUser.uid)) : []),
    [familyAlerts, authUser]
  );

  const pendingMoneyRequests = useMemo(
    () => moneyRequests.filter((r) => r.status === 'pending'),
    [moneyRequests]
  );

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      setError('Gagal menyalin teks.');
    }
  };

  // --- INLINE CLOUD AUTH FOR GUESTS ---
  const handleInlineAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!authEmail.trim() || !authPassword || authPassword.length < 6) {
      setError('Masukkan email valid dan kata sandi minimal 6 karakter.');
      return;
    }
    setBusy(true);
    try {
      if (authMode === 'signup') {
        if (!authFullName.trim() || authUsername.trim().length < 3) {
          setError('Isi nama lengkap dan username (min. 3 karakter).');
          setBusy(false);
          return;
        }
        const prof = await cloud.signUpCloudAccount({
          email: authEmail.trim(),
          password: authPassword,
          fullName: authFullName.trim(),
          username: authUsername.trim(),
        });
        onSyncLocalUserProfile({
          fullName: prof.fullName,
          firstName: prof.firstName,
          lastName: prof.lastName,
          username: prof.username,
          email: prof.email,
        });
        setNotice('Akun Cloud aktif! Data pribadi Anda otomatis tersinkron.');
      } else {
        const prof = await cloud.signInCloudAccount(authEmail.trim(), authPassword);
        onSyncLocalUserProfile({
          fullName: prof.fullName,
          firstName: prof.firstName,
          lastName: prof.lastName,
          username: prof.username,
          email: prof.email,
        });
        setNotice('Berhasil masuk ke Akun Cloud!');
      }
      setAuthPassword('');
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCreateFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const budget = Math.max(0, Number(newFamBudget.replace(/\D/g, '')) || 0);
    const threshold = Math.max(0, Number(newFamThreshold.replace(/\D/g, '')) || 0);
    setBusy(true);
    try {
      await cloud.createFamily(newFamName.trim() || 'Keluarga Saya', currency, budget, threshold);
      setNotice('Keluarga berhasil dibuat! Anda sekarang Admin (Orang Tua).');
    } catch (err) {
      setError((err as Error).message || 'Gagal membuat keluarga.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await cloud.requestJoinFamily(inviteInput);
      if (!res.ok) {
        setError(res.error || 'Gagal mengirim permintaan gabung.');
      } else {
        setNotice(`Permintaan gabung dikirim ke ${res.pending?.familyName}. Menunggu persetujuan Admin.`);
        setInviteInput('');
        savePendingInviteCode(null);
      }
    } catch (err) {
      setError((err as Error).message || 'Gagal mengirim permintaan.');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateInvite = async () => {
    setError('');
    setBusy(true);
    try {
      const inv = await cloud.createInvite(inviteRole);
      setActiveInvite(inv);
      setNotice('Kode undangan 24 jam berhasil dibuat.');
    } catch (err) {
      setError((err as Error).message || 'Gagal membuat kode undangan.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!family) return;
    setBusy(true);
    try {
      const patch: { name?: string; familyMonthlyBudget?: number; bigExpenseThreshold?: number } = {
        familyMonthlyBudget: Math.max(0, Number(editFamBudget.replace(/\D/g, '')) || 0),
        bigExpenseThreshold: Math.max(0, Number(editFamThreshold.replace(/\D/g, '')) || 0),
      };
      if (isAdmin && editFamName.trim()) {
        patch.name = editFamName.trim();
      }
      await cloud.updateFamilySettings(family.id, patch);
      setEditSettingsOpen(false);
      setNotice('Pengaturan keluarga diperbarui.');
    } catch (err) {
      setError((err as Error).message || 'Gagal menyimpan pengaturan.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!family || !authUser) return;
    const targetAmt = Number(goalTarget.replace(/\D/g, '')) || 0;
    const savedAmt = Number(goalSaved.replace(/\D/g, '')) || 0;
    if (!goalName.trim() || targetAmt <= 0) {
      setError('Masukkan nama target dan nominal target yang valid.');
      return;
    }
    setBusy(true);
    try {
      await cloud.addFamilyGoal(
        family.id,
        {
          bookType: 'family',
          childUid: null,
          name: goalName.trim(),
          targetAmount: targetAmt,
          savedAmount: savedAmt,
          color: '#111111',
          icon: goalIcon,
        },
        authUser.uid,
        cloudProfile?.fullName || localUser?.fullName || 'Anggota'
      );
      setGoalName('');
      setGoalTarget('');
      setGoalSaved('0');
      setAddGoalOpen(false);
      setNotice('Target bersama berhasil ditambahkan!');
    } catch (err) {
      setError((err as Error).message || 'Gagal menambah target.');
    } finally {
      setBusy(false);
    }
  };

  const handleDepositGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!family || !authUser || !depositGoal) return;
    const amt = Number(depositAmt.replace(/\D/g, '')) || 0;
    if (amt <= 0) return;
    setBusy(true);
    try {
      await cloud.depositFamilyGoal({
        familyId: family.id,
        goal: depositGoal,
        amount: amt,
        note: depositNote,
        actorUid: authUser.uid,
        actorName: cloudProfile?.fullName || localUser?.fullName || 'Anggota',
      });
      setDepositGoal(null);
      setDepositAmt('');
      setDepositNote('');
      setNotice('Setoran target tercatat dengan nama penyetor!');
    } catch (err) {
      setError((err as Error).message || 'Gagal menyetor ke target.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitMoneyRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!family || !authUser) return;
    const amt = Number(reqAmount.replace(/\D/g, '')) || 0;
    if (amt <= 0 || !reqReason.trim()) {
      setError('Isi nominal dan alasan permintaan uang.');
      return;
    }
    setBusy(true);
    try {
      await cloud.submitChildMoneyRequest({
        familyId: family.id,
        childUid: authUser.uid,
        childName: cloudProfile?.fullName || localUser?.fullName || 'Anak',
        amount: amt,
        reason: reqReason.trim(),
      });
      setReqAmount('');
      setReqReason('');
      setNotice('Permintaan uang terkirim ke orang tua!');
    } catch (err) {
      setError((err as Error).message || 'Gagal mengirim permintaan.');
    } finally {
      setBusy(false);
    }
  };

  const handleChildQuickExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!family || !authUser) return;
    const amt = Number(childExpenseAmt.replace(/\D/g, '')) || 0;
    if (amt <= 0) {
      setError('Masukkan nominal pengeluaran yang valid.');
      return;
    }
    setBusy(true);
    try {
      await cloud.addFamilyTransaction({
        familyId: family.id,
        familyDoc: family,
        tx: {
          bookType: 'child',
          childUid: authUser.uid,
          type: 'expense',
          amount: amt,
          categoryId: childExpenseCat,
          walletId: `child-${authUser.uid}`,
          note: childExpenseNote.trim() || 'Jajan uang saku',
          date: getTodayISO(),
          createdByUid: authUser.uid,
          createdByName: cloudProfile?.fullName || localUser?.fullName || 'Anak',
        },
      });
      setChildExpenseAmt('');
      setChildExpenseNote('');
      setNotice('Pengeluaran uang saku tercatat!');
    } catch (err) {
      setError((err as Error).message || 'Gagal mencatat pengeluaran.');
    } finally {
      setBusy(false);
    }
  };

  const handleTopUpChild = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!family || !authUser || !activeChildMember) return;
    const amt = Number(topUpAmt.replace(/\D/g, '')) || 0;
    if (amt <= 0) return;
    setBusy(true);
    try {
      await cloud.topUpChildAllowance({
        familyId: family.id,
        childUid: activeChildMember.uid,
        childName: activeChildMember.displayName,
        amount: amt,
        note: topUpNote,
        parentUid: authUser.uid,
        parentName: cloudProfile?.fullName || localUser?.fullName || 'Orang Tua',
      });
      setTopUpAmt('');
      setTopUpNote('');
      setNotice(`Uang saku ${activeChildMember.displayName} berhasil diisi!`);
    } catch (err) {
      setError((err as Error).message || 'Gagal mengisi uang saku.');
    } finally {
      setBusy(false);
    }
  };

  // =========================================================================
  // VIEW 1: NOT SIGNED IN TO CLOUD ACCOUNT (GUEST / LOCAL MODE)
  // =========================================================================
  if (!authUser) {
    return (
      <div className="space-y-5 pb-28">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111111]">
            {isId ? 'Keluarga & Sinkronisasi Cloud' : 'Family & Cloud Sync'}
          </h1>
          <p className="mt-1 text-sm text-[#666666]">
            {isId
              ? 'Hubungkan suami, istri, dan anak di HP berbeda secara real-time dengan 3 buku terpisah.'
              : 'Connect parents and children across devices in real time with 3 separate books.'}
          </p>
        </div>

        {/* Feature Overview Card */}
        <div className="rounded-3xl bg-[#111111] p-5 text-white">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FACC15] px-3 py-1 text-[11px] font-bold text-[#111111]">
            <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
            Wajib Akun Cloud Masing-Masing
          </div>
          <h2 className="mt-3 text-lg font-bold">
            Satu Keluarga, Akun & PIN Tetap Sendiri-Sendiri
          </h2>
          <ul className="mt-3 space-y-2 text-xs text-white/80">
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FACC15]" aria-hidden="true" />
              <span>
                <strong className="text-white">3 Buku Terpisah:</strong> Buku Pribadi (rahasia), Buku Keluarga (bersama), dan Buku Anak (uang saku).
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FACC15]" aria-hidden="true" />
              <span>
                <strong className="text-white">Peran Berbeda:</strong> Admin/Orang Tua, Anggota Dewasa, dan Anak dengan izin terbatas.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FACC15]" aria-hidden="true" />
              <span>
                <strong className="text-white">Undangan Aman 24 Jam + Persetujuan Admin:</strong> Kode/QR kedaluwarsa otomatis dan wajib disetujui Admin.
              </span>
            </li>
          </ul>
        </div>

        {/* Inline Cloud Sign Up / Sign In Card */}
        <form
          onSubmit={handleInlineAuth}
          className="space-y-4 rounded-3xl border border-[#E5E5E0] bg-white p-5"
        >
          <div className="grid grid-cols-2 gap-1 rounded-full bg-[#F7F7F5] p-1">
            <button
              type="button"
              onClick={() => {
                setAuthMode('signup');
                setError('');
              }}
              className={`min-h-10 rounded-full text-xs font-bold transition-colors ${
                authMode === 'signup' ? 'bg-[#111111] text-white' : 'text-[#666666]'
              }`}
            >
              Buat Akun Cloud
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setError('');
              }}
              className={`min-h-10 rounded-full text-xs font-bold transition-colors ${
                authMode === 'login' ? 'bg-[#111111] text-white' : 'text-[#666666]'
              }`}
            >
              Masuk Akun
            </button>
          </div>

          {authMode === 'signup' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#404040]">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={authFullName}
                  onChange={(e) => setAuthFullName(e.target.value)}
                  placeholder="cth. Windi Pratama"
                  className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-sm outline-none focus-visible:border-[#111111] focus-visible:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#404040]">Username</label>
                <input
                  type="text"
                  required
                  value={authUsername}
                  onChange={(e) => setAuthUsername(e.target.value)}
                  placeholder="cth. windi"
                  className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-sm outline-none focus-visible:border-[#111111] focus-visible:bg-white"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#404040]">Email</label>
            <input
              type="email"
              required
              value={authEmail}
              onChange={(e) => setAuthEmail(e.target.value)}
              placeholder="nama@email.com"
              className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-sm outline-none focus-visible:border-[#111111] focus-visible:bg-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#404040]">
              Kata Sandi Akun (min. 6 karakter)
            </label>
            <input
              type="password"
              required
              value={authPassword}
              onChange={(e) => setAuthPassword(e.target.value)}
              placeholder="••••••••"
              className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-sm outline-none focus-visible:border-[#111111] focus-visible:bg-white"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-[#FEF3F2] px-3.5 py-2.5 text-xs font-semibold text-[#C4271B]">
              {error}
            </p>
          )}
          {notice && (
            <p className="rounded-xl bg-[#FEF9C3] px-3.5 py-2.5 text-xs font-semibold text-[#111111]">
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#111111] text-sm font-semibold text-white hover:bg-[#222222] disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {authMode === 'signup' ? 'Aktifkan Akun Cloud & Lanjut' : 'Masuk ke Akun Cloud'}
          </button>
        </form>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: SIGNED IN TO CLOUD, WAITING FOR ADMIN APPROVAL
  // =========================================================================
  if (!family && pendingFamily) {
    return (
      <div className="space-y-5 pb-28">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111111]">Keluarga</h1>
          <p className="mt-1 text-sm text-[#666666]">Status permintaan bergabung Anda</p>
        </div>

        <div className="rounded-3xl border border-[#E5E5E0] bg-white p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FEF9C3] text-[#111111]">
            <Clock className="h-7 w-7" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[#111111]">Menunggu Persetujuan Admin</h2>
          <p className="mt-1.5 text-sm text-[#666666]">
            Permintaan Anda untuk bergabung ke{' '}
            <strong className="text-[#111111]">{pendingFamily.familyName}</strong> (kode{' '}
            <span className="font-mono font-bold">{pendingFamily.inviteCode}</span>) sedang menunggu
            persetujuan Admin keluarga.
          </p>
          <p className="mt-2 text-xs text-[#666666]">
            Halaman ini otomatis masuk begitu Admin menekan tombol Setujui.
          </p>

          {notice && (
            <p className="mt-4 rounded-xl bg-[#FEF9C3] px-3 py-2 text-xs font-semibold text-[#111111]">
              {notice}
            </p>
          )}

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={async () => {
                setBusy(true);
                const status = await cloud.refreshPendingApproval();
                setBusy(false);
                if (status === 'pending') setNotice('Masih menunggu persetujuan Admin.');
                else if (status === 'rejected') setError('Permintaan gabung ditolak Admin.');
              }}
              disabled={busy}
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#111111] px-4 text-xs font-semibold text-white hover:bg-[#222222]"
            >
              <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
              Cek Status Sekarang
            </button>
            <button
              type="button"
              onClick={() => void cloud.cancelPendingJoin()}
              className="min-h-11 flex-1 rounded-full border border-[#E5E5E0] bg-white px-4 text-xs font-semibold text-[#666666] hover:bg-[#F7F7F5]"
            >
              Batalkan Permintaan
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 3: SIGNED IN TO CLOUD, NOT IN A FAMILY YET (CREATE OR JOIN)
  // =========================================================================
  if (!family) {
    return (
      <div className="space-y-5 pb-28">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#111111]">Keluarga</h1>
            <p className="mt-1 text-sm text-[#666666]">
              Buat grup keluarga baru atau gabung memakai kode undangan 24 jam.
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#FEF9C3] px-3 py-1 text-[11px] font-bold text-[#111111]">
            <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
            {syncStatus === 'synced' ? 'Cloud Aktif' : syncStatus === 'syncing' ? 'Menyinkron...' : 'Cloud'}
          </span>
        </div>

        {error && (
          <p className="rounded-2xl bg-[#FEF3F2] px-4 py-3 text-xs font-semibold text-[#C4271B]">
            {error}
          </p>
        )}
        {notice && (
          <p className="rounded-2xl bg-[#FEF9C3] px-4 py-3 text-xs font-semibold text-[#111111]">
            {notice}
          </p>
        )}

        {/* Card 1: Create Family */}
        <form
          onSubmit={handleCreateFamily}
          className="space-y-4 rounded-3xl border border-[#E5E5E0] bg-white p-5"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#111111] text-[#FACC15]">
              <Crown className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#111111]">Buat Keluarga Baru</h2>
              <p className="text-xs text-[#666666]">
                Anda otomatis menjadi Admin (Orang Tua) dan dapat mengundang pasangan & anak.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#404040]">
                Nama Keluarga
              </label>
              <input
                type="text"
                required
                value={newFamName}
                onChange={(e) => setNewFamName(e.target.value)}
                placeholder="cth. Keluarga Pratama"
                className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-sm outline-none focus-visible:border-[#111111] focus-visible:bg-white"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#404040]">
                  Anggaran Bulanan Keluarga ({currency})
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={newFamBudget}
                  onChange={(e) => setNewFamBudget(e.target.value.replace(/\D/g, ''))}
                  className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-sm outline-none focus-visible:border-[#111111] focus-visible:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#404040]">
                  Peringatan Belanja Besar ({currency})
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={newFamThreshold}
                  onChange={(e) => setNewFamThreshold(e.target.value.replace(/\D/g, ''))}
                  className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 text-sm outline-none focus-visible:border-[#111111] focus-visible:bg-white"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#111111] text-sm font-semibold text-white hover:bg-[#222222] disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Buat Keluarga & Jadi Admin
          </button>
        </form>

        {/* Card 2: Join Family via 24h Invite Code */}
        <form
          onSubmit={handleJoinFamily}
          className="space-y-4 rounded-3xl border border-[#E5E5E0] bg-white p-5"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FEF9C3] text-[#111111]">
              <UserPlus className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-bold text-[#111111]">Gabung ke Keluarga</h2>
              <p className="text-xs text-[#666666]">
                Masukkan kode undangan 24 jam dari Admin (pasangan atau orang tua).
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#404040]">
              Kode Undangan
            </label>
            <input
              type="text"
              required
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
              placeholder="TLYF-XXXXXX"
              className="min-h-11 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3.5 font-mono text-sm font-bold uppercase tracking-wider outline-none focus-visible:border-[#111111] focus-visible:bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={busy || !inviteInput.trim()}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full border-2 border-[#111111] bg-white text-sm font-bold text-[#111111] hover:bg-[#FEF9C3] disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Kirim Permintaan Gabung
          </button>
        </form>
      </div>
    );
  }

  // =========================================================================
  // VIEW 4: ACTIVE FAMILY HUB (3 TABS: BUKU KELUARGA, BUKU ANAK, ANGGOTA)
  // =========================================================================
  const famBudgetPct =
    family.familyMonthlyBudget > 0
      ? Math.round((familyMonthSummary.expense / family.familyMonthlyBudget) * 100)
      : 0;

  const inviteShareUrl = activeInvite
    ? `${window.location.origin}/?invite=${encodeURIComponent(activeInvite.code)}`
    : '';

  return (
    <div className="space-y-5 pb-28">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[#111111]">{family.name}</h1>
            {activeRole && (
              <span className="rounded-full bg-[#FEF9C3] px-2.5 py-0.5 text-[11px] font-bold text-[#111111]">
                {ROLE_LABELS[activeRole].id}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[#666666]">
            {members.length} anggota · Peringatan belanja besar{' '}
            <strong className="text-[#111111]">
              {formatMoney(family.bigExpenseThreshold, famCurrency, false, language)}
            </strong>
          </p>
        </div>

        {isAdultOrAdmin && (
          <button
            type="button"
            onClick={() => {
              setEditFamName(family.name);
              setEditFamBudget(String(family.familyMonthlyBudget));
              setEditFamThreshold(String(family.bigExpenseThreshold));
              setEditSettingsOpen((o) => !o);
            }}
            aria-label="Pengaturan Keluarga"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E5E5E0] bg-white text-[#111111] hover:bg-[#FEF9C3]"
          >
            <Settings className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Inline Family Settings Drawer */}
      {editSettingsOpen && isAdultOrAdmin && (
        <form
          onSubmit={handleSaveSettings}
          className="space-y-3 rounded-3xl border border-[#111111] bg-[#FEF9C3]/40 p-4"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-[#111111]">Pengaturan Anggaran & Peringatan</p>
            <button
              type="button"
              onClick={() => setEditSettingsOpen(false)}
              className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {isAdmin && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#404040]">
                Nama Keluarga
              </label>
              <input
                type="text"
                value={editFamName}
                onChange={(e) => setEditFamName(e.target.value)}
                className="min-h-10 w-full rounded-xl border border-[#E5E5E0] bg-white px-3 text-sm"
              />
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#404040]">
                Anggaran Bulanan Keluarga
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={editFamBudget}
                onChange={(e) => setEditFamBudget(e.target.value.replace(/\D/g, ''))}
                className="min-h-10 w-full rounded-xl border border-[#E5E5E0] bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#404040]">
                Batas Peringatan Belanja Besar
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={editFamThreshold}
                onChange={(e) => setEditFamThreshold(e.target.value.replace(/\D/g, ''))}
                className="min-h-10 w-full rounded-xl border border-[#E5E5E0] bg-white px-3 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-10 w-full rounded-full bg-[#111111] text-xs font-bold text-white hover:bg-[#222222]"
          >
            Simpan Pengaturan
          </button>
        </form>
      )}

      {/* Alerts & Feedback Banners */}
      {error && (
        <p className="rounded-2xl bg-[#FEF3F2] px-4 py-3 text-xs font-semibold text-[#C4271B]">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-2xl bg-[#FEF9C3] px-4 py-3 text-xs font-semibold text-[#111111]">
          {notice}
        </p>
      )}

      {unreadAlerts.length > 0 && (
        <div className="space-y-2 rounded-2xl border border-[#FACC15] bg-[#FEF9C3] p-3.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[#111111]">
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              Notifikasi Keluarga ({unreadAlerts.length})
            </span>
          </div>
          {unreadAlerts.slice(0, 3).map((al) => (
            <div
              key={al.id}
              className="flex items-start justify-between gap-2 rounded-xl bg-white/90 px-3 py-2 text-xs"
            >
              <div>
                <p className="font-bold text-[#111111]">{al.title}</p>
                <p className="text-[#404040]">{al.body}</p>
              </div>
              <button
                type="button"
                onClick={() => void cloud.markFamilyAlertRead(family.id, al.id, authUser.uid)}
                className="shrink-0 rounded-full bg-[#111111] px-2.5 py-1 text-[10px] font-bold text-white"
              >
                OK
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 3 Sub-Tabs */}
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-[#F7F7F5] p-1">
        <button
          type="button"
          onClick={() => setSubTab('family')}
          className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
            subTab === 'family' ? 'bg-[#111111] text-white' : 'text-[#666666]'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          Buku Keluarga
        </button>
        <button
          type="button"
          onClick={() => setSubTab('child')}
          className={`relative flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
            subTab === 'child' ? 'bg-[#111111] text-white' : 'text-[#666666]'
          }`}
        >
          <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
          Buku Anak
          {isAdultOrAdmin && pendingMoneyRequests.length > 0 && (
            <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#FACC15] px-1 text-[10px] font-extrabold text-[#111111]">
              {pendingMoneyRequests.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('members')}
          className={`relative flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
            subTab === 'members' ? 'bg-[#111111] text-white' : 'text-[#666666]'
          }`}
        >
          <Users className="h-3.5 w-3.5" aria-hidden="true" />
          Anggota
          {isAdmin && joinRequests.length > 0 && (
            <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C4271B] px-1 text-[10px] font-extrabold text-white">
              {joinRequests.length}
            </span>
          )}
        </button>
      </div>

      {/* =================================================================== */}
      {/* TAB 1: BUKU KELUARGA (SHARED BOOK + SHARED GOALS)                   */}
      {/* =================================================================== */}
      {subTab === 'family' && (
        <div className="space-y-5">
          {/* Hero Balance Card (Hidden for Child role!) */}
          {isAdultOrAdmin ? (
            <div className="rounded-3xl bg-[#111111] p-5 text-white">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-white/70">Saldo Buku Keluarga</p>
                  <p className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums">
                    {formatMoney(familyBalance ?? 0, famCurrency, false, language)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenAddTransaction('family')}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[#FACC15] px-3.5 text-xs font-bold text-[#111111] hover:bg-[#EAB308]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Catat
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-white/10 p-3 text-xs">
                <div>
                  <p className="text-white/65">Masuk Bulan Ini</p>
                  <p className="mt-0.5 font-bold text-[#FACC15] tabular-nums">
                    +{formatMoney(familyMonthSummary.income, famCurrency, false, language)}
                  </p>
                </div>
                <div>
                  <p className="text-white/65">Keluar Bulan Ini</p>
                  <p className="mt-0.5 font-bold text-white tabular-nums">
                    -{formatMoney(familyMonthSummary.expense, famCurrency, false, language)}
                  </p>
                </div>
              </div>

              {/* Family Monthly Budget Progress */}
              {family.familyMonthlyBudget > 0 && (
                <div className="mt-4">
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="text-white/75">Anggaran Bulanan Keluarga</span>
                    <span className="font-bold tabular-nums">
                      {famBudgetPct}% ·{' '}
                      {formatMoney(family.familyMonthlyBudget, famCurrency, false, language)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/15">
                    <div
                      className={`h-full rounded-full transition-all ${
                        famBudgetPct > 100 ? 'bg-[#EF4444]' : 'bg-[#FACC15]'
                      }`}
                      style={{ width: `${Math.min(100, famBudgetPct)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-start gap-3 rounded-2xl border border-[#E5E5E0] bg-[#F7F7F5] p-4">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#111111]" aria-hidden="true" />
              <div className="text-xs text-[#404040]">
                <p className="font-bold text-[#111111]">Mode Anak — Saldo Orang Tua Disembunyikan</p>
                <p className="mt-0.5">
                  Kamu dapat melihat transaksi keluarga dan progres target bersama, namun total
                  saldo & pengaturan anggaran hanya bisa dilihat orang tua.
                </p>
              </div>
            </div>
          )}

          {/* Target Bersama (Shared Goals) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#111111]">
                <Target className="h-4 w-4" aria-hidden="true" />
                Target Bersama
              </h2>
              {isAdultOrAdmin && (
                <button
                  type="button"
                  onClick={() => setAddGoalOpen((o) => !o)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#111111] px-3 py-1 text-xs font-bold text-[#111111] hover:bg-[#FEF9C3]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Target Baru
                </button>
              )}
            </div>

            {addGoalOpen && isAdultOrAdmin && (
              <form
                onSubmit={handleCreateGoal}
                className="space-y-3 rounded-2xl border border-[#111111] bg-white p-4"
              >
                <div className="flex flex-wrap gap-1.5">
                  {['Liburan Keluarga', 'Dana Darurat', 'Dana Pendidikan Anak'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setGoalName(preset)}
                      className="rounded-full bg-[#FEF9C3] px-3 py-1 text-[11px] font-bold text-[#111111]"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  value={goalName}
                  onChange={(e) => setGoalName(e.target.value)}
                  placeholder="Nama target bersama"
                  className="min-h-10 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 text-sm"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={goalTarget}
                    onChange={(e) => setGoalTarget(e.target.value.replace(/\D/g, ''))}
                    placeholder="Target nominal"
                    className="min-h-10 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 text-sm"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    value={goalSaved}
                    onChange={(e) => setGoalSaved(e.target.value.replace(/\D/g, ''))}
                    placeholder="Setoran awal"
                    className="min-h-10 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 text-sm"
                  />
                </div>
                <div className="flex gap-2">
                  {(['plane', 'shield', 'laptop', 'gift'] as const).map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setGoalIcon(ic)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        goalIcon === ic ? 'bg-[#111111] text-white' : 'bg-[#F7F7F5] text-[#404040]'
                      }`}
                    >
                      {ic === 'plane'
                        ? 'Liburan'
                        : ic === 'shield'
                          ? 'Darurat'
                          : ic === 'laptop'
                            ? 'Pendidikan'
                            : 'Lainnya'}
                    </button>
                  ))}
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-10 w-full rounded-full bg-[#111111] text-xs font-bold text-white"
                >
                  Simpan Target Bersama
                </button>
              </form>
            )}

            {sharedGoals.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E5E5E0] bg-white p-4 text-center text-xs text-[#666666]">
                Belum ada target bersama (mis. Liburan Keluarga, Dana Darurat, Dana Pendidikan Anak).
              </div>
            ) : (
              <div className="space-y-3">
                {sharedGoals.map((g) => {
                  const pct = Math.min(100, Math.round((g.savedAmount / Math.max(1, g.targetAmount)) * 100));
                  return (
                    <div
                      key={g.id}
                      className="rounded-2xl border border-[#E5E5E0] bg-white p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-[#111111]">{g.name}</p>
                          <p className="text-xs text-[#666666] tabular-nums">
                            {formatMoney(g.savedAmount, famCurrency, false, language)} /{' '}
                            {formatMoney(g.targetAmount, famCurrency, false, language)} ({pct}%)
                          </p>
                        </div>
                        {isAdultOrAdmin && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setDepositGoal(g);
                                setDepositAmt('');
                                setDepositNote('');
                              }}
                              className="rounded-full bg-[#FACC15] px-3 py-1 text-xs font-bold text-[#111111]"
                            >
                              + Setor
                            </button>
                            <button
                              type="button"
                              onClick={() => void cloud.deleteFamilyGoal(family.id, g.id)}
                              aria-label="Hapus target"
                              className="flex h-7 w-7 items-center justify-center rounded-full text-[#666666] hover:bg-[#FEF3F2] hover:text-[#C4271B]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-[#F7F7F5]">
                        <div
                          className="h-full rounded-full bg-[#111111]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      {/* Inline deposit form if selected */}
                      {depositGoal?.id === g.id && (
                        <form
                          onSubmit={handleDepositGoal}
                          className="flex flex-col gap-2 rounded-xl bg-[#F7F7F5] p-3 sm:flex-row"
                        >
                          <input
                            type="text"
                            inputMode="numeric"
                            required
                            value={depositAmt}
                            onChange={(e) => setDepositAmt(e.target.value.replace(/\D/g, ''))}
                            placeholder="Nominal setor"
                            className="min-h-9 flex-1 rounded-lg border border-[#E5E5E0] bg-white px-2.5 text-xs"
                          />
                          <input
                            type="text"
                            value={depositNote}
                            onChange={(e) => setDepositNote(e.target.value)}
                            placeholder="Catatan (opsional)"
                            className="min-h-9 flex-1 rounded-lg border border-[#E5E5E0] bg-white px-2.5 text-xs"
                          />
                          <button
                            type="submit"
                            className="min-h-9 rounded-lg bg-[#111111] px-3.5 text-xs font-bold text-white"
                          >
                            Simpan
                          </button>
                        </form>
                      )}

                      {/* Recent depositors attribution */}
                      {g.deposits.length > 0 && (
                        <div className="space-y-1 border-t border-[#E5E5E0] pt-2">
                          <p className="text-[11px] font-semibold text-[#666666]">Riwayat Setoran:</p>
                          {g.deposits.slice(0, 3).map((d) => (
                            <div
                              key={d.id}
                              className="flex items-center justify-between text-[11px] text-[#404040]"
                            >
                              <span>
                                <strong className="text-[#111111]">{d.depositedByName}</strong> ·{' '}
                                {d.note}
                              </span>
                              <span className="font-bold text-[#111111] tabular-nums">
                                +{formatMoney(d.amount, famCurrency, false, language)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Family Book Transactions with Creator Attribution */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#111111]">
                Transaksi Buku Keluarga ({familyOnlyTxs.length})
              </h2>
              {isAdultOrAdmin && (
                <button
                  type="button"
                  onClick={() => onOpenAddTransaction('family')}
                  className="text-xs font-bold text-[#111111] underline underline-offset-4"
                >
                  + Catat Transaksi
                </button>
              )}
            </div>

            {familyOnlyTxs.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E5E5E0] bg-white p-5 text-center text-xs text-[#666666]">
                Belum ada transaksi di Buku Keluarga. Setiap transaksi otomatis mencantumkan nama
                pencatatnya.
              </div>
            ) : (
              <div className="divide-y divide-[#E5E5E0] overflow-hidden rounded-2xl border border-[#E5E5E0] bg-white">
                {familyOnlyTxs.map((tx) => {
                  const cat = categories.find((c) => c.id === tx.categoryId);
                  return (
                    <div key={tx.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                          style={{ backgroundColor: cat?.color || '#111111' }}
                        >
                          <CategoryIcon name={cat?.icon || 'package'} className="h-4.5 w-4.5" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#111111]">
                            <span className="rounded bg-[#FEF9C3] px-1.5 py-0.5 text-xs font-bold text-[#111111]">
                              {tx.createdByName}
                            </span>{' '}
                            {tx.note || (cat ? getCategoryName(cat, language) : tx.categoryId)}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#666666]">
                            {formatDateLabel(tx.date, language)} · {tx.time}
                            {family.bigExpenseThreshold > 0 &&
                              tx.type === 'expense' &&
                              tx.amount >= family.bigExpenseThreshold && (
                                <span className="ml-1.5 inline-flex items-center gap-0.5 font-bold text-[#C4271B]">
                                  <AlertTriangle className="h-3 w-3" /> Belanja Besar
                                </span>
                              )}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`text-sm font-bold tabular-nums ${
                            tx.type === 'income' ? 'text-[#111111]' : 'text-[#C4271B]'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : '-'}
                          {formatMoney(tx.amount, famCurrency, false, language)}
                        </span>
                        {isAdultOrAdmin && (
                          <button
                            type="button"
                            onClick={() => void cloud.deleteFamilyTransaction(family.id, tx.id)}
                            aria-label="Hapus transaksi"
                            className="flex h-8 w-8 items-center justify-center rounded-full text-[#666666] hover:bg-[#FEF3F2] hover:text-[#C4271B]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: BUKU ANAK (ALLOWANCE + MONEY REQUESTS APPROVAL)              */}
      {/* =================================================================== */}
      {subTab === 'child' && (
        <div className="space-y-5">
          {/* Pending Child Money Requests (Parents View) */}
          {isAdultOrAdmin && pendingMoneyRequests.length > 0 && (
            <section className="space-y-2.5 rounded-3xl border-2 border-[#111111] bg-[#FEF9C3] p-4">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#111111]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Permintaan Uang Anak ({pendingMoneyRequests.length})
              </h2>
              {pendingMoneyRequests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-2xl border border-[#E5E5E0] bg-white p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#111111]">{req.childName}</p>
                      <p className="text-xs text-[#404040]">{req.reason}</p>
                    </div>
                    <span className="text-sm font-extrabold text-[#111111] tabular-nums">
                      {formatMoney(req.amount, famCurrency, false, language)}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        await cloud.resolveChildMoneyRequest({
                          familyId: family.id,
                          request: req,
                          approve: true,
                          resolverUid: authUser.uid,
                          resolverName: cloudProfile?.fullName || localUser?.fullName || 'Orang Tua',
                        });
                        setBusy(false);
                        setNotice(`Disetujui! Uang saku ${req.childName} otomatis bertambah.`);
                      }}
                      className="min-h-9 flex-1 rounded-full bg-[#111111] text-xs font-bold text-white hover:bg-[#222222]"
                    >
                      Setujui & Kirim
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        await cloud.resolveChildMoneyRequest({
                          familyId: family.id,
                          request: req,
                          approve: false,
                          resolverUid: authUser.uid,
                          resolverName: cloudProfile?.fullName || localUser?.fullName || 'Orang Tua',
                        });
                        setBusy(false);
                        setNotice(`Permintaan ${req.childName} ditolak.`);
                      }}
                      className="min-h-9 flex-1 rounded-full border border-[#E5E5E0] bg-white text-xs font-bold text-[#C4271B] hover:bg-[#FEF3F2]"
                    >
                      Tolak
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Parent selecting which Child Book to view */}
          {isAdultOrAdmin && childMembers.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#E5E5E0] bg-white p-6 text-center">
              <p className="text-sm font-bold text-[#111111]">Belum ada akun Anak</p>
              <p className="mt-1 text-xs text-[#666666]">
                Buka tab <strong>Anggota</strong> untuk membuat kode undangan dengan peran{' '}
                <strong>Anak</strong> agar buku uang saku anak otomatis aktif.
              </p>
              <button
                type="button"
                onClick={() => setSubTab('members')}
                className="mt-4 min-h-10 rounded-full bg-[#111111] px-5 text-xs font-bold text-white"
              >
                Undang Anak Sekarang
              </button>
            </div>
          ) : (
            <>
              {isAdultOrAdmin && childMembers.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {childMembers.map((cm) => (
                    <button
                      key={cm.uid}
                      type="button"
                      onClick={() => setSelectedChildUid(cm.uid)}
                      className={`min-h-9 rounded-full px-4 text-xs font-bold ${
                        activeChildUid === cm.uid
                          ? 'bg-[#111111] text-white'
                          : 'border border-[#E5E5E0] bg-white text-[#404040]'
                      }`}
                    >
                      {cm.displayName}
                    </button>
                  ))}
                </div>
              )}

              {/* Child Pocket Money Hero Card */}
              {activeChildUid && (
                <div className="rounded-3xl bg-[#FACC15] p-5 text-[#111111]">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#111111]/75">
                    {isChild
                      ? 'Saldo Uang Saku Saya'
                      : `Buku Anak · ${activeChildMember?.displayName || 'Anak'}`}
                  </p>
                  <p className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums">
                    {formatMoney(childBalances[activeChildUid] ?? 0, famCurrency, false, language)}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-[#111111]/80">
                    Terpakai bulan ini:{' '}
                    {formatMoney(activeChildMonthSpent, famCurrency, false, language)}
                    {activeChildMember?.allowanceLimit
                      ? ` / Batas ${formatMoney(activeChildMember.allowanceLimit, famCurrency, false, language)}`
                      : ''}
                  </p>
                </div>
              )}

              {/* Parent Top-Up Form */}
              {isAdultOrAdmin && activeChildMember && (
                <form
                  onSubmit={handleTopUpChild}
                  className="space-y-3 rounded-2xl border border-[#E5E5E0] bg-white p-4"
                >
                  <p className="text-xs font-bold text-[#111111]">
                    Isi Uang Saku {activeChildMember.displayName}
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={topUpAmt}
                      onChange={(e) => setTopUpAmt(e.target.value.replace(/\D/g, ''))}
                      placeholder="Nominal (cth. 100000)"
                      className="min-h-10 rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 text-sm"
                    />
                    <input
                      type="text"
                      value={topUpNote}
                      onChange={(e) => setTopUpNote(e.target.value)}
                      placeholder="Catatan (cth. Uang saku mingguan)"
                      className="min-h-10 rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-10 w-full rounded-full bg-[#111111] text-xs font-bold text-white"
                  >
                    Kirim Uang Saku
                  </button>
                </form>
              )}

              {/* Child Quick Actions: Record Own Expense + Request Money */}
              {isChild && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {/* Record own allowance expense */}
                  <form
                    onSubmit={handleChildQuickExpense}
                    className="space-y-3 rounded-2xl border border-[#E5E5E0] bg-white p-4"
                  >
                    <p className="text-sm font-bold text-[#111111]">Catat Pengeluaran Uang Saku</p>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={childExpenseAmt}
                      onChange={(e) => setChildExpenseAmt(e.target.value.replace(/\D/g, ''))}
                      placeholder="Nominal (cth. 15000)"
                      className="min-h-10 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 text-sm"
                    />
                    <input
                      type="text"
                      value={childExpenseNote}
                      onChange={(e) => setChildExpenseNote(e.target.value)}
                      placeholder="Buat apa? (cth. Jajan kantin)"
                      className="min-h-10 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 text-sm"
                    />
                    <select
                      value={childExpenseCat}
                      onChange={(e) => setChildExpenseCat(e.target.value)}
                      className="min-h-10 w-full rounded-xl border border-[#E5E5E0] bg-[#F7F7F5] px-3 text-sm"
                    >
                      {categories
                        .filter((c) => c.type === 'expense' || c.type === 'both')
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {getCategoryName(c, language)}
                          </option>
                        ))}
                    </select>
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-10 w-full rounded-full bg-[#111111] text-xs font-bold text-white"
                    >
                      Simpan Pengeluaran
                    </button>
                  </form>

                  {/* Request money from parents */}
                  <form
                    onSubmit={handleSubmitMoneyRequest}
                    className="space-y-3 rounded-2xl border border-[#111111] bg-[#FEF9C3]/40 p-4"
                  >
                    <p className="flex items-center gap-1.5 text-sm font-bold text-[#111111]">
                      <Send className="h-4 w-4" aria-hidden="true" />
                      Minta Uang ke Orang Tua
                    </p>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={reqAmount}
                      onChange={(e) => setReqAmount(e.target.value.replace(/\D/g, ''))}
                      placeholder="Nominal (cth. 50000)"
                      className="min-h-10 w-full rounded-xl border border-[#E5E5E0] bg-white px-3 text-sm"
                    />
                    <input
                      type="text"
                      required
                      value={reqReason}
                      onChange={(e) => setReqReason(e.target.value)}
                      placeholder="Alasan (cth. Beli buku paket sekolah)"
                      className="min-h-10 w-full rounded-xl border border-[#E5E5E0] bg-white px-3 text-sm"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-10 w-full rounded-full bg-[#111111] text-xs font-bold text-white"
                    >
                      Kirim Permintaan Persetujuan
                    </button>
                  </form>
                </div>
              )}

              {/* History of Money Requests */}
              {moneyRequests.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#666666]">
                    Riwayat Permintaan Uang
                  </h3>
                  <div className="divide-y divide-[#E5E5E0] overflow-hidden rounded-2xl border border-[#E5E5E0] bg-white">
                    {moneyRequests.slice(0, 8).map((r) => (
                      <div key={r.id} className="flex items-center justify-between gap-2 px-4 py-3 text-xs">
                        <div>
                          <p className="font-bold text-[#111111]">
                            {r.childName} · {r.reason}
                          </p>
                          <p className="text-[#666666]">
                            {r.status === 'pending'
                              ? 'Menunggu persetujuan orang tua'
                              : r.status === 'approved'
                                ? `Disetujui oleh ${r.resolvedByName || 'Orang Tua'}`
                                : `Ditolak oleh ${r.resolvedByName || 'Orang Tua'}`}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-[#111111] tabular-nums">
                            {formatMoney(r.amount, famCurrency, false, language)}
                          </p>
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              r.status === 'approved'
                                ? 'bg-[#FEF9C3] text-[#111111]'
                                : r.status === 'rejected'
                                  ? 'bg-[#FEF3F2] text-[#C4271B]'
                                  : 'bg-[#F7F7F5] text-[#666666]'
                            }`}
                          >
                            {r.status === 'approved'
                              ? 'Disetujui'
                              : r.status === 'rejected'
                                ? 'Ditolak'
                                : 'Menunggu'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Child Book Transactions */}
              <section className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#666666]">
                  Riwayat Buku Anak ({activeChildTxs.length})
                </h3>
                {activeChildTxs.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#E5E5E0] bg-white p-4 text-center text-xs text-[#666666]">
                    Belum ada transaksi uang saku.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E5E5E0] overflow-hidden rounded-2xl border border-[#E5E5E0] bg-white">
                    {activeChildTxs.map((tx) => (
                      <div key={tx.id} className="flex items-center justify-between gap-2 px-4 py-3 text-xs">
                        <div>
                          <p className="font-semibold text-[#111111]">
                            <span className="rounded bg-[#F7F7F5] px-1.5 py-0.5 text-[11px] font-bold">
                              {tx.createdByName}
                            </span>{' '}
                            {tx.note}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#666666]">
                            {formatDateLabel(tx.date, language)} · {tx.time}
                          </p>
                        </div>
                        <span
                          className={`font-bold tabular-nums ${
                            tx.type === 'income' ? 'text-[#111111]' : 'text-[#C4271B]'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : '-'}
                          {formatMoney(tx.amount, famCurrency, false, language)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: ANGGOTA & UNDANGAN 24 JAM (ADMIN APPROVALS + QR)             */}
      {/* =================================================================== */}
      {subTab === 'members' && (
        <div className="space-y-5">
          {/* Pending Join Requests (Admin Only) */}
          {isAdmin && joinRequests.length > 0 && (
            <section className="space-y-2.5 rounded-3xl border-2 border-[#111111] bg-[#FEF9C3] p-4">
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#111111]">
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                Permintaan Gabung ({joinRequests.length})
              </h2>
              {joinRequests.map((jr) => {
                const chosenRole = approvalRoles[jr.uid] ?? jr.requestedRole;
                return (
                  <div
                    key={jr.uid}
                    className="space-y-3 rounded-2xl border border-[#E5E5E0] bg-white p-3.5"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#111111]">{jr.displayName}</p>
                      <p className="text-xs text-[#666666]">
                        @{jr.username} · {jr.email}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['admin', 'adult', 'child'] as FamilyRole[]).map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setApprovalRoles((prev) => ({ ...prev, [jr.uid]: r }))}
                          className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                            chosenRole === r
                              ? 'bg-[#111111] text-white'
                              : 'border border-[#E5E5E0] bg-[#F7F7F5] text-[#404040]'
                          }`}
                        >
                          {ROLE_LABELS[r].id}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          await cloud.approveJoinRequest({
                            familyId: family.id,
                            request: jr,
                            role: chosenRole,
                            approverUid: authUser.uid,
                          });
                          setBusy(false);
                          setNotice(`${jr.displayName} disetujui sebagai ${ROLE_LABELS[chosenRole].id}!`);
                        }}
                        className="min-h-9 flex-1 rounded-full bg-[#111111] text-xs font-bold text-white"
                      >
                        Setujui Masuk
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          await cloud.rejectJoinRequest(family.id, jr.uid);
                          setBusy(false);
                          setNotice(`Permintaan ${jr.displayName} ditolak.`);
                        }}
                        className="min-h-9 flex-1 rounded-full border border-[#E5E5E0] text-xs font-bold text-[#C4271B]"
                      >
                        Tolak
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* 24-Hour Invite Code + Share Link + QR Code Generator (Admin Only) */}
          {isAdmin && (
            <section className="space-y-3 rounded-3xl border border-[#E5E5E0] bg-white p-5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#111111] text-[#FACC15]">
                  <QrCode className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#111111]">
                    Undang Anggota (Berlaku 24 Jam)
                  </h2>
                  <p className="text-xs text-[#666666]">
                    Kode kedaluwarsa otomatis setelah 24 jam & tetap wajib disetujui Admin.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['admin', 'adult', 'child'] as FamilyRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setInviteRole(r)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold ${
                      inviteRole === r
                        ? 'bg-[#FACC15] text-[#111111]'
                        : 'border border-[#E5E5E0] bg-[#F7F7F5] text-[#404040]'
                    }`}
                  >
                    {r === 'admin'
                      ? 'Admin (Pasangan)'
                      : r === 'adult'
                        ? 'Anggota Dewasa'
                        : 'Anak'}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-[#666666]">{ROLE_LABELS[inviteRole].descId}</p>

              <button
                type="button"
                disabled={busy}
                onClick={handleGenerateInvite}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#111111] text-xs font-bold text-white hover:bg-[#222222]"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Buat Kode & QR Undangan 24 Jam
              </button>

              {activeInvite && (
                <div className="space-y-3 rounded-2xl border-2 border-[#111111] bg-[#FEF9C3]/40 p-4 text-center">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#666666]">
                    Kode Undangan ({ROLE_LABELS[activeInvite.defaultRole].id})
                  </p>
                  <p className="font-mono text-2xl font-extrabold tracking-widest text-[#111111]">
                    {activeInvite.code}
                  </p>
                  <p className="text-[11px] text-[#404040]">
                    Berlaku hingga{' '}
                    {new Date(activeInvite.expiresAt).toLocaleString('id-ID', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </p>

                  {/* Scannable QR Code */}
                  <div className="mx-auto inline-block rounded-2xl border border-[#E5E5E0] bg-white p-3">
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                        inviteShareUrl
                      )}`}
                      alt={`QR Undangan ${activeInvite.code}`}
                      className="h-40 w-40 rounded-lg"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy(activeInvite.code, 'code')}
                      className="flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-[#111111] text-xs font-bold text-white"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {copiedKey === 'code' ? 'Tersalin!' : 'Salin Kode'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy(inviteShareUrl, 'link')}
                      className="flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-[#111111] bg-white text-xs font-bold text-[#111111]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {copiedKey === 'link' ? 'Link Tersalin!' : 'Salin Link'}
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Member Roster */}
          <section className="space-y-2.5">
            <h2 className="text-sm font-bold text-[#111111]">
              Anggota Keluarga ({members.length})
            </h2>
            <div className="divide-y divide-[#E5E5E0] overflow-hidden rounded-2xl border border-[#E5E5E0] bg-white">
              {members.map((m) => {
                const isMe = m.uid === authUser.uid;
                return (
                  <div key={m.uid} className="space-y-2.5 px-4 py-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FEF9C3] text-sm font-extrabold text-[#111111]">
                          {m.displayName.charAt(0).toUpperCase()}
                        </span>
                        <div>
                          <p className="text-sm font-bold text-[#111111]">
                            {m.displayName}{' '}
                            {isMe && <span className="text-xs font-normal text-[#666666]">(Anda)</span>}
                          </p>
                          <p className="text-xs text-[#666666]">
                            @{m.username} · {ROLE_LABELS[m.role].id}
                          </p>
                        </div>
                      </div>

                      {isAdmin && !isMe && (
                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label={`Ubah peran ${m.displayName}`}
                            value={m.role}
                            onChange={(e) =>
                              void cloud.updateMemberRole(
                                family.id,
                                m.uid,
                                e.target.value as FamilyRole,
                                m.allowanceLimit,
                                m.displayName
                              )
                            }
                            className="min-h-8 rounded-full border border-[#E5E5E0] bg-[#F7F7F5] px-2.5 text-[11px] font-bold text-[#111111]"
                          >
                            <option value="admin">Admin</option>
                            <option value="adult">Dewasa</option>
                            <option value="child">Anak</option>
                          </select>
                          {m.role !== 'admin' && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Keluarkan ${m.displayName} dari keluarga?`)) {
                                  void cloud.removeMember(family.id, m.uid);
                                }
                              }}
                              aria-label={`Keluarkan ${m.displayName}`}
                              className="flex h-8 w-8 items-center justify-center rounded-full text-[#C4271B] hover:bg-[#FEF3F2]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Allowance Limit Control for Child Members (Admin Only) */}
                    {isAdmin && m.role === 'child' && (
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F7F7F5] px-3 py-2 text-xs">
                        <span>
                          Batas Uang Saku Bulanan:{' '}
                          <strong>
                            {m.allowanceLimit
                              ? formatMoney(m.allowanceLimit, famCurrency, false, language)
                              : 'Belum diatur'}
                          </strong>
                        </span>
                        {limitEditUid === m.uid ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              inputMode="numeric"
                              value={limitInput}
                              onChange={(e) => setLimitInput(e.target.value.replace(/\D/g, ''))}
                              placeholder="500000"
                              className="w-24 rounded-lg border border-[#E5E5E0] bg-white px-2 py-1 text-xs"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await cloud.updateMemberRole(
                                  family.id,
                                  m.uid,
                                  'child',
                                  Number(limitInput) || 0,
                                  m.displayName
                                );
                                setLimitEditUid(null);
                                setNotice('Batas uang saku anak diperbarui.');
                              }}
                              className="rounded-lg bg-[#111111] px-2.5 py-1 text-[11px] font-bold text-white"
                            >
                              Simpan
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setLimitEditUid(m.uid);
                              setLimitInput(String(m.allowanceLimit || ''));
                            }}
                            className="font-bold text-[#111111] underline underline-offset-2"
                          >
                            Atur Batas
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Leave Family */}
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Yakin ingin keluar dari keluarga ini? Buku Pribadi Anda tetap aman.')) {
                void cloud.leaveFamily(family.id, authUser.uid);
              }
            }}
            className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-[#E5E5E0] bg-white text-xs font-bold text-[#C4271B] hover:bg-[#FEF3F2]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Keluar dari Keluarga
          </button>
        </div>
      )}
    </div>
  );
}
