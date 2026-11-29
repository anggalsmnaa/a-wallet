import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AppCurrency,
  AppLanguage,
  PentyCategory,
  PentyGoal,
  PentyState,
  PentyTransaction,
  PentyUser,
} from '../types/penty';
import { getTodayISO, getMonthKey } from '../utils/format';
import { generateFamilyCode } from '../lib/supabase';

const STORAGE_KEY = 'a-wallet:penty:v1';

export const PENTY_CATEGORIES: PentyCategory[] = [
  { id: 'food', name: 'Food & Dining', nameId: 'Makan & Minum', type: 'expense', icon: 'utensils', color: '#CC6F2C', monthlyBudget: 1500000 },
  { id: 'shopping', name: 'Shopping', nameId: 'Belanja', type: 'expense', icon: 'shopping-bag', color: '#6B7342', monthlyBudget: 1000000 },
  { id: 'bills', name: 'Bills & Utilities', nameId: 'Tagihan & Utilitas', type: 'expense', icon: 'zap', color: '#3D4A52', monthlyBudget: 1200000 },
  { id: 'transport', name: 'Transport', nameId: 'Transportasi', type: 'expense', icon: 'car', color: '#5C72AB', monthlyBudget: 600000 },
  { id: 'health', name: 'Health', nameId: 'Kesehatan', type: 'expense', icon: 'heart-pulse', color: '#DEB223', monthlyBudget: 500000 },
  { id: 'entertainment', name: 'Entertainment', nameId: 'Hiburan', type: 'expense', icon: 'film', color: '#8A5A83', monthlyBudget: 400000 },
  { id: 'income', name: 'Income', nameId: 'Pemasukan / Gaji', type: 'income', icon: 'trending-up', color: '#047857' },
  { id: 'other', name: 'Other', nameId: 'Lainnya', type: 'both', icon: 'package', color: '#5A665F' },
];

const INITIAL_STATE: PentyState = {
  onboardingDone: false,
  language: 'id',
  currency: 'IDR',
  user: null,
  monthlyBudget: 5000000,
  hideBalances: false,
  categories: PENTY_CATEGORIES,
  transactions: [],
  goals: [],
};

function loadState(): PentyState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as Partial<PentyState>;
    return {
      ...INITIAL_STATE,
      ...parsed,
      categories: Array.isArray(parsed.categories) && parsed.categories.length > 0 ? parsed.categories : PENTY_CATEGORIES,
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
    };
  } catch {
    return INITIAL_STATE;
  }
}

export function usePentyStore() {
  const [state, setState] = useState<PentyState>(loadState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  const setLanguage = useCallback((language: AppLanguage, syncCurrency = false) => {
    setState((prev) => ({
      ...prev,
      language,
      currency: syncCurrency ? (language === 'id' ? 'IDR' : language === 'en' ? 'USD' : 'EUR') : prev.currency,
    }));
  }, []);

  const setCurrency = useCallback((currency: AppCurrency) => {
    setState((prev) => ({ ...prev, currency }));
  }, []);

  const completeOnboarding = useCallback((user: Omit<PentyUser, 'memberSince' | 'familyCode'>) => {
    const now = new Date();
    const memberSince = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' }).format(now);
    setState((prev) => ({
      ...prev,
      onboardingDone: true,
      user: {
        ...user,
        memberSince,
        familyCode: generateFamilyCode(),
      },
    }));
  }, []);

  const updateUser = useCallback((patch: Partial<PentyUser>) => {
    setState((prev) => ({
      ...prev,
      user: prev.user ? { ...prev.user, ...patch } : prev.user,
    }));
  }, []);

  const logout = useCallback(() => {
    setState((prev) => ({
      ...prev,
      onboardingDone: false,
    }));
  }, []);

  const toggleHideBalances = useCallback(() => {
    setState((prev) => ({ ...prev, hideBalances: !prev.hideBalances }));
  }, []);

  const setMonthlyBudget = useCallback((monthlyBudget: number) => {
    setState((prev) => ({ ...prev, monthlyBudget }));
  }, []);

  const setCategoryBudget = useCallback((categoryId: string, monthlyBudget?: number) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) => (c.id === categoryId ? { ...c, monthlyBudget } : c)),
    }));
  }, []);

  const addTransaction = useCallback((tx: Omit<PentyTransaction, 'id' | 'createdAt' | 'time'>) => {
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const item: PentyTransaction = {
      ...tx,
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      time,
      createdAt: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      transactions: [item, ...prev.transactions],
    }));
    return item;
  }, []);

  const deleteTransaction = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((t) => t.id !== id),
    }));
  }, []);

  const addGoal = useCallback((goal: Omit<PentyGoal, 'id' | 'deposits'>) => {
    const item: PentyGoal = {
      ...goal,
      id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      deposits:
        goal.savedAmount > 0
          ? [{ id: `d-${Date.now()}`, amount: goal.savedAmount, note: 'Initial deposit', date: getTodayISO() }]
          : [],
    };
    setState((prev) => ({
      ...prev,
      goals: [item, ...prev.goals],
    }));
  }, []);

  const depositToGoal = useCallback((goalId: string, amount: number, note: string) => {
    const today = getTodayISO();
    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => {
        if (g.id !== goalId) return g;
        return {
          ...g,
          savedAmount: g.savedAmount + amount,
          deposits: [
            { id: `d-${Date.now()}`, amount, note: note.trim() || 'Deposit', date: today },
            ...g.deposits,
          ],
        };
      }),
    }));
  }, []);

  const deleteGoal = useCallback((goalId: string) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== goalId),
    }));
  }, []);

  const loadDemoData = useCallback(() => {
    const today = getTodayISO();
    const month = getMonthKey(today);
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yISO = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;

    const demoTx: PentyTransaction[] = [
      { id: 'd1', type: 'income', amount: 9500000, categoryId: 'income', note: 'Gaji Bulanan', date: `${month}-01`, time: '09:00', createdAt: Date.now() - 86400000 * 6 },
      { id: 'd2', type: 'expense', amount: 85000, categoryId: 'food', note: 'Makan siang tim', date: today, time: '13:24', createdAt: Date.now() - 3600000 * 2 },
      { id: 'd3', type: 'expense', amount: 32000, categoryId: 'food', note: 'Kopi susu', date: today, time: '09:12', createdAt: Date.now() - 3600000 * 5 },
      { id: 'd4', type: 'expense', amount: 24000, categoryId: 'transport', note: 'Ojek online', date: today, time: '08:40', createdAt: Date.now() - 3600000 * 6 },
      { id: 'd5', type: 'expense', amount: 420000, categoryId: 'shopping', note: 'Belanja bulanan', date: yISO, time: '19:05', createdAt: Date.now() - 86400000 },
      { id: 'd6', type: 'expense', amount: 650000, categoryId: 'bills', note: 'Listrik & Internet', date: `${month}-05`, time: '10:15', createdAt: Date.now() - 86400000 * 4 },
      { id: 'd7', type: 'expense', amount: 1250000, categoryId: 'food', note: 'Groceries & makan keluarga', date: `${month}-10`, time: '18:30', createdAt: Date.now() - 86400000 * 3 },
      { id: 'd8', type: 'expense', amount: 185000, categoryId: 'entertainment', note: 'Bioskop & streaming', date: `${month}-12`, time: '20:10', createdAt: Date.now() - 86400000 * 2 },
    ];

    const demoGoals: PentyGoal[] = [
      {
        id: 'dg1',
        name: 'Liburan Keluarga',
        targetAmount: 10000000,
        savedAmount: 6000000,
        deadline: 'Dec 2026',
        color: '#5C72AB',
        icon: 'plane',
        deposits: [
          { id: 'dep1', amount: 2000000, note: 'Dari gaji bulanan', date: `${month}-01` },
          { id: 'dep2', amount: 4000000, note: 'Tabungan awal', date: `${month}-01` },
        ],
      },
      {
        id: 'dg2',
        name: 'Laptop Baru',
        targetAmount: 15000000,
        savedAmount: 5250000,
        deadline: 'Mar 2027',
        color: '#6B7342',
        icon: 'laptop',
        deposits: [{ id: 'dep3', amount: 5250000, note: 'Bonus proyek', date: `${month}-02` }],
      },
      {
        id: 'dg3',
        name: 'Dana Darurat',
        targetAmount: 20000000,
        savedAmount: 4000000,
        color: '#CC6F2C',
        icon: 'shield',
        deposits: [{ id: 'dep4', amount: 4000000, note: 'Sisihan rutin', date: `${month}-03` }],
      },
    ];

    setState((prev) => ({
      ...prev,
      monthlyBudget: 5000000,
      transactions: demoTx,
      goals: demoGoals,
    }));
  }, []);

  const totals = useMemo(() => {
    let totalIncome = 0;
    let totalExpense = 0;
    for (const tx of state.transactions) {
      if (tx.type === 'income') totalIncome += tx.amount;
      else totalExpense += tx.amount;
    }
    return {
      balance: totalIncome - totalExpense,
      totalIncome,
      totalExpense,
    };
  }, [state.transactions]);

  return {
    state,
    totals,
    setLanguage,
    setCurrency,
    completeOnboarding,
    updateUser,
    logout,
    toggleHideBalances,
    setMonthlyBudget,
    setCategoryBudget,
    addTransaction,
    deleteTransaction,
    addGoal,
    depositToGoal,
    deleteGoal,
    loadDemoData,
  };
}
