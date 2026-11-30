import { useState, useEffect, useCallback, useMemo } from 'react';
import type {
  Category,
  FamilyProfile,
  Installment,
  Transaction,
  Wallet,
  WalletData,
} from '../types';
import { getTodayISO, getMonthKey } from '../utils/format';
import {
  generateFamilyCode,
  getSupabaseClient,
  getSupabaseConfig,
  saveSupabaseConfig,
} from '../lib/supabase';

const STORAGE_KEY = 'a-wallet:data:v1';
const PROFILE_KEY = 'a-wallet:profile:v1';

const DEFAULT_WALLETS: Wallet[] = [
  { id: 'w-cash', name: 'Tunai', type: 'cash', initialBalance: 0, color: '#111111' },
  { id: 'w-bank', name: 'Bank Utama', type: 'bank', initialBalance: 0, color: '#222222' },
  { id: 'w-ewallet', name: 'E-Wallet / QRIS', type: 'ewallet', initialBalance: 0, color: '#3D4A52' },
];

const DEFAULT_CATEGORIES: Category[] = [
  { id: 'c-food', name: 'Makan & Minum', type: 'expense', icon: 'utensils', color: '#CC6F2C', monthlyBudget: 1500000 },
  { id: 'c-transport', name: 'Transportasi', type: 'expense', icon: 'car', color: '#5C72AB', monthlyBudget: 500000 },
  { id: 'c-shop', name: 'Belanja', type: 'expense', icon: 'shopping-bag', color: '#EAB308', monthlyBudget: 750000 },
  { id: 'c-bills', name: 'Tagihan', type: 'expense', icon: 'zap', color: '#3D4A52', monthlyBudget: 1000000 },
  { id: 'c-fun', name: 'Hiburan', type: 'expense', icon: 'film', color: '#8A5A83', monthlyBudget: 400000 },
  { id: 'c-health', name: 'Kesehatan', type: 'expense', icon: 'heart-pulse', color: '#FACC15' },
  { id: 'c-other-exp', name: 'Lainnya', type: 'expense', icon: 'package', color: '#666666' },
  { id: 'c-salary', name: 'Gaji', type: 'income', icon: 'briefcase', color: '#111111' },
  { id: 'c-bonus', name: 'Bonus / Freelance', type: 'income', icon: 'trending-up', color: '#222222' },
  { id: 'c-other-inc', name: 'Lainnya', type: 'income', icon: 'coins', color: '#EAB308' },
];

const DEFAULT_DATA: WalletData = {
  wallets: DEFAULT_WALLETS,
  categories: DEFAULT_CATEGORIES,
  transactions: [],
  installments: [],
  hideBalances: false,
};

function loadInitialData(): { data: WalletData; error: string | null } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { data: DEFAULT_DATA, error: null };
    const parsed = JSON.parse(raw) as Partial<WalletData>;

    const categories =
      Array.isArray(parsed.categories) && parsed.categories.length > 0
        ? parsed.categories.map((c) => {
            const fallback = DEFAULT_CATEGORIES.find((dc) => dc.id === c.id);
            return {
              ...c,
              icon: c.icon ?? fallback?.icon ?? 'package',
              color: fallback?.color ?? c.color ?? '#111111',
            };
          })
        : DEFAULT_CATEGORIES;

    return {
      data: {
        wallets: Array.isArray(parsed.wallets) && parsed.wallets.length > 0 ? parsed.wallets : DEFAULT_WALLETS,
        categories,
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        installments: Array.isArray(parsed.installments) ? parsed.installments : [],
        hideBalances: Boolean(parsed.hideBalances),
      },
      error: null,
    };
  } catch {
    return {
      data: DEFAULT_DATA,
      error: 'Gagal membaca data tersimpan di browser. Menampilkan data bawaan.',
    };
  }
}

function loadLocalProfile(): FamilyProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as FamilyProfile;
  } catch {
    return null;
  }
}

export function useWalletStore() {
  const initial = useMemo(loadInitialData, []);
  const [data, setData] = useState<WalletData>(initial.data);
  const [storageError, setStorageError] = useState<string | null>(initial.error);
  const [profile, setProfile] = useState<FamilyProfile | null>(loadLocalProfile);
  const [cloudConfigured, setCloudConfigured] = useState<boolean>(() => Boolean(getSupabaseConfig()));
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      setStorageError('Penyimpanan browser penuh atau diblokir. Backup data Anda ke JSON.');
    }
  }, [data]);

  useEffect(() => {
    try {
      if (profile) {
        localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
      } else {
        localStorage.removeItem(PROFILE_KEY);
      }
    } catch {
      // Ignore profile storage error
    }
  }, [profile]);

  const clearStorageError = useCallback(() => setStorageError(null), []);

  // Fetch & sync from Supabase when logged in with a cloud profile
  const syncFromCloud = useCallback(async (familyId: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setSyncing(true);
    try {
      const [wRes, cRes, tRes, iRes, mRes] = await Promise.all([
        supabase.from('wallets').select('*').eq('family_id', familyId),
        supabase.from('categories').select('*').eq('family_id', familyId),
        supabase.from('transactions').select('*').eq('family_id', familyId).order('created_at', { ascending: false }),
        supabase.from('installments').select('*').eq('family_id', familyId),
        supabase.from('profiles').select('id, display_name, role').eq('family_id', familyId),
      ]);

      if (!wRes.error && wRes.data && wRes.data.length > 0) {
        setData((prev) => ({
          ...prev,
          wallets: wRes.data.map((w) => ({
            id: w.id,
            name: w.name,
            type: w.type,
            initialBalance: Number(w.initial_balance),
            color: w.color,
          })),
          categories:
            cRes.data && cRes.data.length > 0
              ? cRes.data.map((c) => ({
                  id: c.id,
                  name: c.name,
                  type: c.type,
                  icon: c.icon,
                  color: c.color,
                  monthlyBudget: c.monthly_budget ? Number(c.monthly_budget) : undefined,
                }))
              : prev.categories,
          transactions: (tRes.data ?? []).map((t) => ({
            id: t.id,
            type: t.type,
            amount: Number(t.amount),
            walletId: t.wallet_id,
            toWalletId: t.to_wallet_id ?? undefined,
            categoryId: t.category_id ?? undefined,
            note: t.note,
            date: t.date,
            createdAt: Number(t.created_at),
            recordedBy: t.recorded_by ?? undefined,
          })),
          installments: (iRes.data ?? []).map((i) => ({
            id: i.id,
            name: i.name,
            monthlyAmount: Number(i.monthly_amount),
            totalMonths: Number(i.total_months),
            paidMonths: Number(i.paid_months),
            dueDay: Number(i.due_day),
            principalAmount: i.principal_amount ? Number(i.principal_amount) : undefined,
            lastPaidMonth: i.last_paid_month ?? undefined,
          })),
        }));
      }

      if (!mRes.error && mRes.data) {
        setProfile((prev) =>
          prev
            ? {
                ...prev,
                members: mRes.data.map((m) => ({
                  id: m.id,
                  name: m.display_name,
                  role: m.role,
                })),
              }
            : prev
        );
      }
    } finally {
      setSyncing(false);
    }
  }, []);

  // Subscribe to Supabase Realtime for family sync
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !profile?.familyId || profile.familyId.startsWith('local-')) return;

    const channel = supabase
      .channel(`family-${profile.familyId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'transactions', filter: `family_id=eq.${profile.familyId}` },
        () => {
          void syncFromCloud(profile.familyId);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'wallets', filter: `family_id=eq.${profile.familyId}` },
        () => {
          void syncFromCloud(profile.familyId);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'installments', filter: `family_id=eq.${profile.familyId}` },
        () => {
          void syncFromCloud(profile.familyId);
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [profile?.familyId, syncFromCloud]);

  const configureSupabase = useCallback((url: string, anonKey: string) => {
    if (!url.trim() || !anonKey.trim()) {
      saveSupabaseConfig(null);
      setCloudConfigured(false);
      return;
    }
    saveSupabaseConfig({ url: url.trim(), anonKey: anonKey.trim() });
    setCloudConfigured(true);
  }, []);

  const createLocalAccount = useCallback((displayName: string) => {
    const clean = displayName.trim();
    if (!clean) return;
    setProfile({
      userId: `local-user-${Date.now()}`,
      displayName: clean,
      familyId: `local-fam-${Date.now()}`,
      familyCode: generateFamilyCode(),
      members: [{ id: 'owner', name: clean, role: 'owner' }],
    });
  }, []);

  const signUpCloud = useCallback(
    async (email: string, password: string, displayName: string): Promise<{ ok: boolean; error?: string }> => {
      const supabase = getSupabaseClient();
      if (!supabase) return { ok: false, error: 'Supabase belum dikonfigurasi.' };

      const { data: authData, error: authErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      if (authErr || !authData.user) {
        return { ok: false, error: authErr?.message ?? 'Gagal mendaftar.' };
      }

      const code = generateFamilyCode();
      const { data: fam, error: famErr } = await supabase
        .from('families')
        .insert({ family_code: code, name: `Keluarga ${displayName.trim()}` })
        .select()
        .single();

      if (famErr || !fam) {
        return { ok: false, error: famErr?.message ?? 'Gagal membuat Family ID.' };
      }

      const { error: profErr } = await supabase.from('profiles').insert({
        id: authData.user.id,
        display_name: displayName.trim(),
        family_id: fam.id,
        role: 'owner',
      });
      if (profErr) {
        return { ok: false, error: profErr.message };
      }

      // Seed default wallets & categories to cloud
      await Promise.all([
        supabase.from('wallets').insert(
          data.wallets.map((w) => ({
            id: `${fam.id.slice(0, 6)}-${w.id}`,
            family_id: fam.id,
            name: w.name,
            type: w.type,
            initial_balance: w.initialBalance,
            color: w.color,
          }))
        ),
        supabase.from('categories').insert(
          data.categories.map((c) => ({
            id: c.id,
            family_id: fam.id,
            name: c.name,
            type: c.type,
            icon: c.icon,
            color: c.color,
            monthly_budget: c.monthlyBudget ?? null,
          }))
        ),
      ]);

      const nextProfile: FamilyProfile = {
        userId: authData.user.id,
        displayName: displayName.trim(),
        email: email.trim(),
        familyId: fam.id,
        familyCode: fam.family_code,
        members: [{ id: authData.user.id, name: displayName.trim(), role: 'owner' }],
      };
      setProfile(nextProfile);
      await syncFromCloud(fam.id);
      return { ok: true };
    },
    [data.wallets, data.categories, syncFromCloud]
  );

  const signInCloud = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      const supabase = getSupabaseClient();
      if (!supabase) return { ok: false, error: 'Supabase belum dikonfigurasi.' };

      const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authErr || !authData.user) {
        return { ok: false, error: authErr?.message ?? 'Email atau password salah.' };
      }

      const { data: prof } = await supabase
        .from('profiles')
        .select('id, display_name, family_id, role, families(family_code)')
        .eq('id', authData.user.id)
        .single();

      if (!prof || !prof.family_id) {
        return { ok: false, error: 'Profil keluarga tidak ditemukan.' };
      }

      const famCode =
        (prof.families as unknown as { family_code?: string } | null)?.family_code ?? 'FAM-SYNC';

      setProfile({
        userId: authData.user.id,
        displayName: prof.display_name,
        email: email.trim(),
        familyId: prof.family_id,
        familyCode: famCode,
        members: [{ id: authData.user.id, name: prof.display_name, role: prof.role }],
      });

      await syncFromCloud(prof.family_id);
      return { ok: true };
    },
    [syncFromCloud]
  );

  const joinFamilyByCode = useCallback(
    async (code: string): Promise<{ ok: boolean; error?: string }> => {
      const cleanCode = code.trim().toUpperCase();
      if (!cleanCode) return { ok: false, error: 'Masukkan kode Family ID.' };

      const supabase = getSupabaseClient();
      if (!supabase || !profile || profile.familyId.startsWith('local-')) {
        return {
          ok: false,
          error: 'Hubungkan Supabase & login akun Cloud terlebih dahulu untuk bergabung ke keluarga.',
        };
      }

      const { data: fam, error: famErr } = await supabase
        .from('families')
        .select('id, family_code')
        .eq('family_code', cleanCode)
        .single();

      if (famErr || !fam) {
        return { ok: false, error: `Family ID "${cleanCode}" tidak ditemukan.` };
      }

      const { error: updErr } = await supabase
        .from('profiles')
        .update({ family_id: fam.id, role: 'member' })
        .eq('id', profile.userId);

      if (updErr) {
        return { ok: false, error: updErr.message };
      }

      setProfile((prev) =>
        prev
          ? {
              ...prev,
              familyId: fam.id,
              familyCode: fam.family_code,
            }
          : prev
      );
      await syncFromCloud(fam.id);
      return { ok: true };
    },
    [profile, syncFromCloud]
  );

  const signOut = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setProfile(null);
  }, []);

  const walletBalances = useMemo(() => {
    const map: Record<string, number> = {};
    for (const w of data.wallets) {
      map[w.id] = w.initialBalance;
    }
    for (const tx of data.transactions) {
      if (tx.type === 'income') {
        map[tx.walletId] = (map[tx.walletId] ?? 0) + tx.amount;
      } else if (tx.type === 'expense') {
        map[tx.walletId] = (map[tx.walletId] ?? 0) - tx.amount;
      } else if (tx.type === 'transfer') {
        map[tx.walletId] = (map[tx.walletId] ?? 0) - tx.amount;
        if (tx.toWalletId) {
          map[tx.toWalletId] = (map[tx.toWalletId] ?? 0) + tx.amount;
        }
      }
    }
    return map;
  }, [data.wallets, data.transactions]);

  const totalBalance = useMemo(
    () => Object.values(walletBalances).reduce((acc, v) => acc + v, 0),
    [walletBalances]
  );

  const addTransaction = useCallback(
    (tx: Omit<Transaction, 'id' | 'createdAt' | 'recordedBy'>) => {
      const item: Transaction = {
        ...tx,
        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: Date.now(),
        recordedBy: profile?.displayName,
      };
      setData((prev) => ({
        ...prev,
        transactions: [item, ...prev.transactions],
      }));

      const supabase = getSupabaseClient();
      if (supabase && profile && !profile.familyId.startsWith('local-')) {
        void supabase.from('transactions').insert({
          id: item.id,
          family_id: profile.familyId,
          type: item.type,
          amount: item.amount,
          wallet_id: item.walletId,
          to_wallet_id: item.toWalletId ?? null,
          category_id: item.categoryId ?? null,
          note: item.note,
          date: item.date,
          created_at: item.createdAt,
          recorded_by: item.recordedBy ?? null,
        });
      }
    },
    [profile]
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((t) => t.id !== id),
      }));
      const supabase = getSupabaseClient();
      if (supabase && profile && !profile.familyId.startsWith('local-')) {
        void supabase.from('transactions').delete().eq('id', id);
      }
    },
    [profile]
  );

  const addWallet = useCallback(
    (wallet: Omit<Wallet, 'id'>) => {
      const item: Wallet = {
        ...wallet,
        id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      setData((prev) => ({
        ...prev,
        wallets: [...prev.wallets, item],
      }));
      const supabase = getSupabaseClient();
      if (supabase && profile && !profile.familyId.startsWith('local-')) {
        void supabase.from('wallets').insert({
          id: item.id,
          family_id: profile.familyId,
          name: item.name,
          type: item.type,
          initial_balance: item.initialBalance,
          color: item.color,
        });
      }
    },
    [profile]
  );

  const deleteWallet = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        wallets: prev.wallets.filter((w) => w.id !== id),
      }));
      const supabase = getSupabaseClient();
      if (supabase && profile && !profile.familyId.startsWith('local-')) {
        void supabase.from('wallets').delete().eq('id', id);
      }
    },
    [profile]
  );

  const addInstallment = useCallback(
    (inst: Omit<Installment, 'id'>) => {
      const item: Installment = {
        ...inst,
        id: `inst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      setData((prev) => ({
        ...prev,
        installments: [item, ...prev.installments],
      }));
      const supabase = getSupabaseClient();
      if (supabase && profile && !profile.familyId.startsWith('local-')) {
        void supabase.from('installments').insert({
          id: item.id,
          family_id: profile.familyId,
          name: item.name,
          monthly_amount: item.monthlyAmount,
          total_months: item.totalMonths,
          paid_months: item.paidMonths,
          due_day: item.dueDay,
          principal_amount: item.principalAmount ?? null,
          last_paid_month: item.lastPaidMonth ?? null,
        });
      }
    },
    [profile]
  );

  const payInstallment = useCallback(
    (installmentId: string, walletId: string) => {
      const today = getTodayISO();
      const currentMonth = getMonthKey(today);

      setData((prev) => {
        const target = prev.installments.find((i) => i.id === installmentId);
        if (!target || target.paidMonths >= target.totalMonths) return prev;

        const nextPaid = target.paidMonths + 1;
        const newTx: Transaction = {
          id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          type: 'expense',
          amount: target.monthlyAmount,
          walletId,
          categoryId: 'c-bills',
          note: `Cicilan ${target.name} (${nextPaid}/${target.totalMonths})`,
          date: today,
          createdAt: Date.now(),
          recordedBy: profile?.displayName,
        };

        const supabase = getSupabaseClient();
        if (supabase && profile && !profile.familyId.startsWith('local-')) {
          void supabase.from('transactions').insert({
            id: newTx.id,
            family_id: profile.familyId,
            type: newTx.type,
            amount: newTx.amount,
            wallet_id: newTx.walletId,
            category_id: newTx.categoryId,
            note: newTx.note,
            date: newTx.date,
            created_at: newTx.createdAt,
            recorded_by: newTx.recordedBy ?? null,
          });
          void supabase
            .from('installments')
            .update({ paid_months: nextPaid, last_paid_month: currentMonth })
            .eq('id', installmentId);
        }

        return {
          ...prev,
          transactions: [newTx, ...prev.transactions],
          installments: prev.installments.map((i) =>
            i.id === installmentId
              ? { ...i, paidMonths: nextPaid, lastPaidMonth: currentMonth }
              : i
          ),
        };
      });
    },
    [profile]
  );

  const deleteInstallment = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        installments: prev.installments.filter((i) => i.id !== id),
      }));
      const supabase = getSupabaseClient();
      if (supabase && profile && !profile.familyId.startsWith('local-')) {
        void supabase.from('installments').delete().eq('id', id);
      }
    },
    [profile]
  );

  const updateCategoryBudget = useCallback(
    (id: string, monthlyBudget?: number) => {
      setData((prev) => ({
        ...prev,
        categories: prev.categories.map((c) =>
          c.id === id ? { ...c, monthlyBudget } : c
        ),
      }));
      const supabase = getSupabaseClient();
      if (supabase && profile && !profile.familyId.startsWith('local-')) {
        void supabase
          .from('categories')
          .update({ monthly_budget: monthlyBudget ?? null })
          .eq('family_id', profile.familyId)
          .eq('id', id);
      }
    },
    [profile]
  );

  const toggleHideBalances = useCallback(() => {
    setData((prev) => ({ ...prev, hideBalances: !prev.hideBalances }));
  }, []);

  const exportJSON = useCallback(() => {
    return JSON.stringify(data, null, 2);
  }, [data]);

  const importJSON = useCallback((raw: string): boolean => {
    try {
      const parsed = JSON.parse(raw) as Partial<WalletData>;
      if (!Array.isArray(parsed.wallets) || !Array.isArray(parsed.transactions)) {
        return false;
      }
      setData({
        wallets: parsed.wallets,
        categories: Array.isArray(parsed.categories) && parsed.categories.length > 0 ? parsed.categories : DEFAULT_CATEGORIES,
        transactions: parsed.transactions,
        installments: Array.isArray(parsed.installments) ? parsed.installments : [],
        hideBalances: Boolean(parsed.hideBalances),
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  const loadSampleData = useCallback(() => {
    const today = getTodayISO();
    const month = getMonthKey(today);
    const sampleTx: Transaction[] = [
      { id: 's1', type: 'income', amount: 8500000, walletId: 'w-bank', categoryId: 'c-salary', note: 'Gaji Bulanan', date: `${month}-01`, createdAt: Date.now() - 86400000 * 5, recordedBy: profile?.displayName },
      { id: 's2', type: 'transfer', amount: 1000000, walletId: 'w-bank', toWalletId: 'w-ewallet', note: 'Top up QRIS', date: `${month}-02`, createdAt: Date.now() - 86400000 * 4, recordedBy: profile?.displayName },
      { id: 's3', type: 'expense', amount: 45000, walletId: 'w-ewallet', categoryId: 'c-food', note: 'Kopi & makan siang', date: today, createdAt: Date.now() - 3600000 * 3, recordedBy: profile?.displayName },
      { id: 's4', type: 'expense', amount: 28000, walletId: 'w-ewallet', categoryId: 'c-transport', note: 'Ojek online', date: today, createdAt: Date.now() - 3600000 * 1, recordedBy: profile?.displayName },
      { id: 's5', type: 'expense', amount: 350000, walletId: 'w-bank', categoryId: 'c-bills', note: 'Internet & Listrik', date: `${month}-05`, createdAt: Date.now() - 86400000 * 2, recordedBy: profile?.displayName },
    ];
    const sampleInstallments: Installment[] = [
      {
        id: 'si-1',
        name: 'SPayLater Smartphone',
        monthlyAmount: 550000,
        totalMonths: 12,
        paidMonths: 3,
        dueDay: 5,
        principalAmount: 6000000,
      },
    ];
    setData({
      wallets: [
        { id: 'w-cash', name: 'Tunai', type: 'cash', initialBalance: 350000, color: '#111111' },
        { id: 'w-bank', name: 'Bank Utama', type: 'bank', initialBalance: 2500000, color: '#222222' },
        { id: 'w-ewallet', name: 'E-Wallet / QRIS', type: 'ewallet', initialBalance: 200000, color: '#3D4A52' },
      ],
      categories: DEFAULT_CATEGORIES,
      transactions: sampleTx,
      installments: sampleInstallments,
      hideBalances: false,
    });
  }, [profile?.displayName]);

  const resetAllData = useCallback(() => {
    setData(DEFAULT_DATA);
  }, []);

  return {
    data,
    profile,
    cloudConfigured,
    syncing,
    configureSupabase,
    createLocalAccount,
    signUpCloud,
    signInCloud,
    joinFamilyByCode,
    signOut,
    syncFromCloud,
    storageError,
    clearStorageError,
    walletBalances,
    totalBalance,
    addTransaction,
    deleteTransaction,
    addWallet,
    deleteWallet,
    addInstallment,
    payInstallment,
    deleteInstallment,
    updateCategoryBudget,
    toggleHideBalances,
    exportJSON,
    importJSON,
    loadSampleData,
    resetAllData,
  };
}
