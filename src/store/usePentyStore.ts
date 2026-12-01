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
import {
  getDefaultCurrencyForLanguage,
  getDefaultMonthlyBudget,
  LOCALE_MAP,
} from '../i18n/translations';

const STORAGE_KEY = 'a-wallet:penty:v1';

export const PENTY_CATEGORIES: PentyCategory[] = [
  { id: 'food', name: 'Food & Dining', nameId: 'Makan & Minum', type: 'expense', icon: 'utensils', color: '#CC6F2C', monthlyBudget: 1500000 },
  { id: 'shopping', name: 'Shopping', nameId: 'Belanja', type: 'expense', icon: 'shopping-bag', color: '#EAB308', monthlyBudget: 1000000 },
  { id: 'bills', name: 'Bills & Utilities', nameId: 'Tagihan & Utilitas', type: 'expense', icon: 'zap', color: '#3D4A52', monthlyBudget: 1200000 },
  { id: 'transport', name: 'Transport', nameId: 'Transportasi', type: 'expense', icon: 'car', color: '#5C72AB', monthlyBudget: 600000 },
  { id: 'health', name: 'Health', nameId: 'Kesehatan', type: 'expense', icon: 'heart-pulse', color: '#FACC15', monthlyBudget: 500000 },
  { id: 'entertainment', name: 'Entertainment', nameId: 'Hiburan', type: 'expense', icon: 'film', color: '#8A5A83', monthlyBudget: 400000 },
  { id: 'income', name: 'Salary', nameId: 'Gaji', type: 'income', icon: 'briefcase', color: '#111111' },
  { id: 'bonus', name: 'Bonus & Gift', nameId: 'Bonus & THR', type: 'income', icon: 'coins', color: '#EAB308' },
  { id: 'freelance', name: 'Freelance & Side Hustle', nameId: 'Freelance / Usaha', type: 'income', icon: 'zap', color: '#2563EB' },
  { id: 'investment', name: 'Investment & Dividends', nameId: 'Investasi & Dividen', type: 'income', icon: 'trending-up', color: '#7C3AED' },
  { id: 'savings', name: 'Savings / Goal', nameId: 'Tabungan / Target', type: 'both', icon: 'coins', color: '#111111' },
  { id: 'other', name: 'Other', nameId: 'Lainnya', type: 'both', icon: 'package', color: '#666666' },
];

function buildCategoriesForCurrency(currency: AppCurrency): PentyCategory[] {
  const ratio = getDefaultMonthlyBudget(currency) / 5_000_000;
  return PENTY_CATEGORIES.map((cat) => ({
    ...cat,
    monthlyBudget: cat.monthlyBudget ? Math.max(1, Math.round(cat.monthlyBudget * ratio)) : undefined,
  }));
}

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
    const language = parsed.language ?? INITIAL_STATE.language;
    const currency = parsed.currency ?? getDefaultCurrencyForLanguage(language);
    const transactions = Array.isArray(parsed.transactions) ? parsed.transactions : [];
    const goals = Array.isArray(parsed.goals) ? parsed.goals : [];

    let monthlyBudget = parsed.monthlyBudget ?? getDefaultMonthlyBudget(currency);
    let categories =
      Array.isArray(parsed.categories) && parsed.categories.length > 0
        ? parsed.categories
        : buildCategoriesForCurrency(currency);

    // Self-heal old saved state where non-IDR currency still had IDR 5,000,000 default budget
    if (transactions.length === 0 && currency !== 'IDR' && monthlyBudget === 5_000_000) {
      monthlyBudget = getDefaultMonthlyBudget(currency);
      categories = buildCategoriesForCurrency(currency);
    } else {
      // Ensure newly added default categories (bonus, freelance, investment, savings) exist for returning users
      const defaults = buildCategoriesForCurrency(currency);
      const existingIds = new Set(categories.map((c) => c.id));
      const missing = defaults.filter((d) => !existingIds.has(d.id));
      if (missing.length > 0) {
        const otherIdx = categories.findIndex((c) => c.id === 'other');
        if (otherIdx >= 0) {
          categories = [...categories.slice(0, otherIdx), ...missing, ...categories.slice(otherIdx)];
        } else {
          categories = [...categories, ...missing];
        }
      }
    }

    return {
      ...INITIAL_STATE,
      ...parsed,
      language,
      currency,
      monthlyBudget,
      categories,
      transactions,
      goals,
    };
  } catch {
    return INITIAL_STATE;
  }
}

const DEMO_COPY: Record<
  AppLanguage,
  {
    salary: string;
    lunch: string;
    coffee: string;
    transport: string;
    shopping: string;
    bills: string;
    groceries: string;
    entertainment: string;
    goalHoliday: string;
    goalLaptop: string;
    goalEmergency: string;
    depSalary: string;
    depInitial: string;
    depBonus: string;
    depRoutine: string;
    initialDeposit: string;
    depositToGoalPrefix: string;
    withdrawFromGoalPrefix: string;
  }
> = {
  id: {
    salary: 'Gaji Bulanan',
    lunch: 'Makan siang tim',
    coffee: 'Kopi susu',
    transport: 'Ojek online',
    shopping: 'Belanja bulanan',
    bills: 'Listrik & Internet',
    groceries: 'Groceries & makan keluarga',
    entertainment: 'Bioskop & streaming',
    goalHoliday: 'Liburan Keluarga',
    goalLaptop: 'Laptop Baru',
    goalEmergency: 'Dana Darurat',
    depSalary: 'Dari gaji bulanan',
    depInitial: 'Tabungan awal',
    depBonus: 'Bonus proyek',
    depRoutine: 'Sisihan rutin',
    initialDeposit: 'Setoran awal',
    depositToGoalPrefix: 'Setor ke target',
    withdrawFromGoalPrefix: 'Tarik dari target',
  },
  en: {
    salary: 'Monthly Salary',
    lunch: 'Team lunch',
    coffee: 'Iced latte',
    transport: 'City ride',
    shopping: 'Monthly shopping',
    bills: 'Electricity & Fiber',
    groceries: 'Family groceries',
    entertainment: 'Cinema & streaming',
    goalHoliday: 'Family Vacation',
    goalLaptop: 'New Laptop',
    goalEmergency: 'Emergency Fund',
    depSalary: 'From monthly salary',
    depInitial: 'Initial savings',
    depBonus: 'Project bonus',
    depRoutine: 'Monthly transfer',
    initialDeposit: 'Initial deposit',
    depositToGoalPrefix: 'Deposit to goal',
    withdrawFromGoalPrefix: 'Withdraw from goal',
  },
  fr: {
    salary: 'Salaire mensuel',
    lunch: 'Déjeuner d’équipe',
    coffee: 'Café crème',
    transport: 'Métro & VTC',
    shopping: 'Achats du mois',
    bills: 'Électricité & Fibre',
    groceries: 'Courses familiales',
    entertainment: 'Cinéma & streaming',
    goalHoliday: 'Vacances en famille',
    goalLaptop: 'Nouvel ordinateur',
    goalEmergency: 'Fonds d’urgence',
    depSalary: 'Du salaire mensuel',
    depInitial: 'Épargne initiale',
    depBonus: 'Prime de projet',
    depRoutine: 'Virement mensuel',
    initialDeposit: 'Dépôt initial',
    depositToGoalPrefix: 'Versement objectif',
    withdrawFromGoalPrefix: 'Retrait objectif',
  },
  de: {
    salary: 'Monatsgehalt',
    lunch: 'Team-Mittagessen',
    coffee: 'Cappuccino',
    transport: 'Bahn & Fahrt',
    shopping: 'Monatseinkauf',
    bills: 'Strom & Internet',
    groceries: 'Familieneinkauf',
    entertainment: 'Kino & Streaming',
    goalHoliday: 'Familienurlaub',
    goalLaptop: 'Neuer Laptop',
    goalEmergency: 'Notgroschen',
    depSalary: 'Vom Monatsgehalt',
    depInitial: 'Startguthaben',
    depBonus: 'Projektbonus',
    depRoutine: 'Regelmäßige Sparrate',
    initialDeposit: 'Ersteinzahlung',
    depositToGoalPrefix: 'Einzahlung Sparziel',
    withdrawFromGoalPrefix: 'Abhebung Sparziel',
  },
  es: {
    salary: 'Salario mensual',
    lunch: 'Almuerzo de equipo',
    coffee: 'Café con leche',
    transport: 'Transporte urbano',
    shopping: 'Compras del mes',
    bills: 'Luz e Internet',
    groceries: 'Supermercado familiar',
    entertainment: 'Cine y streaming',
    goalHoliday: 'Vacaciones familiares',
    goalLaptop: 'Portátil nuevo',
    goalEmergency: 'Fondo de emergencia',
    depSalary: 'Del salario mensual',
    depInitial: 'Ahorro inicial',
    depBonus: 'Bono de proyecto',
    depRoutine: 'Ahorro mensual',
    initialDeposit: 'Depósito inicial',
    depositToGoalPrefix: 'Aporte a meta',
    withdrawFromGoalPrefix: 'Retiro de meta',
  },
};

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
    setState((prev) => {
      const nextCurrency = syncCurrency ? getDefaultCurrencyForLanguage(language) : prev.currency;
      const shouldResetDefaultBudget =
        nextCurrency !== prev.currency &&
        (!prev.onboardingDone ||
          (prev.transactions.length === 0 && prev.monthlyBudget === getDefaultMonthlyBudget(prev.currency)));

      return {
        ...prev,
        language,
        currency: nextCurrency,
        monthlyBudget: shouldResetDefaultBudget ? getDefaultMonthlyBudget(nextCurrency) : prev.monthlyBudget,
        categories: shouldResetDefaultBudget ? buildCategoriesForCurrency(nextCurrency) : prev.categories,
      };
    });
  }, []);

  const setCurrency = useCallback((currency: AppCurrency) => {
    setState((prev) => {
      const shouldResetDefaultBudget =
        currency !== prev.currency &&
        prev.transactions.length === 0 &&
        prev.monthlyBudget === getDefaultMonthlyBudget(prev.currency);
      return {
        ...prev,
        currency,
        monthlyBudget: shouldResetDefaultBudget ? getDefaultMonthlyBudget(currency) : prev.monthlyBudget,
        categories: shouldResetDefaultBudget ? buildCategoriesForCurrency(currency) : prev.categories,
      };
    });
  }, []);

  const completeOnboarding = useCallback((user: Omit<PentyUser, 'memberSince' | 'familyCode'>) => {
    setState((prev) => {
      const now = new Date();
      const memberSince = new Intl.DateTimeFormat(LOCALE_MAP[prev.language] ?? 'en-US', {
        month: 'short',
        year: 'numeric',
      }).format(now);
      return {
        ...prev,
        onboardingDone: true,
        user: {
          ...user,
          memberSince,
          familyCode: generateFamilyCode(),
        },
      };
    });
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

  const updateTransaction = useCallback(
    (id: string, patch: Partial<Omit<PentyTransaction, 'id' | 'createdAt'>>) => {
      setState((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      }));
    },
    []
  );

  const restoreTransaction = useCallback((tx: PentyTransaction) => {
    setState((prev) => {
      if (prev.transactions.some((item) => item.id === tx.id)) return prev;
      return {
        ...prev,
        transactions: [tx, ...prev.transactions].sort((a, b) => b.createdAt - a.createdAt),
      };
    });
  }, []);

  const addGoal = useCallback((goal: Omit<PentyGoal, 'id' | 'deposits'>) => {
    const today = getTodayISO();
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    setState((prev) => {
      const copy = DEMO_COPY[prev.language] ?? DEMO_COPY.en;
      const item: PentyGoal = {
        ...goal,
        id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        deposits:
          goal.savedAmount > 0
            ? [{ id: `d-${Date.now()}`, amount: goal.savedAmount, note: copy.initialDeposit, date: today }]
            : [],
      };
      const linkedTx: PentyTransaction[] =
        goal.savedAmount > 0
          ? [
              {
                id: `tx-goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                type: 'expense',
                amount: goal.savedAmount,
                categoryId: 'savings',
                note: `${copy.depositToGoalPrefix}: ${goal.name}`,
                date: today,
                time,
                createdAt: Date.now(),
              },
            ]
          : [];
      return {
        ...prev,
        goals: [item, ...prev.goals],
        transactions: [...linkedTx, ...prev.transactions],
      };
    });
  }, []);

  const depositToGoal = useCallback((goalId: string, amount: number, note: string) => {
    const today = getTodayISO();
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    setState((prev) => {
      const targetGoal = prev.goals.find((g) => g.id === goalId);
      if (!targetGoal || amount <= 0) return prev;
      const copy = DEMO_COPY[prev.language] ?? DEMO_COPY.en;
      const trimmedNote = note.trim();
      const txNote = trimmedNote
        ? `${copy.depositToGoalPrefix}: ${targetGoal.name} (${trimmedNote})`
        : `${copy.depositToGoalPrefix}: ${targetGoal.name}`;
      const linkedTx: PentyTransaction = {
        id: `tx-goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'expense',
        amount,
        categoryId: 'savings',
        note: txNote,
        date: today,
        time,
        createdAt: Date.now(),
      };
      return {
        ...prev,
        goals: prev.goals.map((g) => {
          if (g.id !== goalId) return g;
          return {
            ...g,
            savedAmount: g.savedAmount + amount,
            deposits: [
              { id: `d-${Date.now()}`, amount, note: trimmedNote || copy.depositToGoalPrefix, date: today },
              ...g.deposits,
            ],
          };
        }),
        transactions: [linkedTx, ...prev.transactions],
      };
    });
  }, []);

  const withdrawFromGoal = useCallback((goalId: string, amount: number, note: string) => {
    const today = getTodayISO();
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    setState((prev) => {
      const targetGoal = prev.goals.find((g) => g.id === goalId);
      if (!targetGoal) return prev;
      const actual = Math.min(targetGoal.savedAmount, Math.max(0, amount));
      if (actual <= 0) return prev;
      const copy = DEMO_COPY[prev.language] ?? DEMO_COPY.en;
      const trimmedNote = note.trim();
      const txNote = trimmedNote
        ? `${copy.withdrawFromGoalPrefix}: ${targetGoal.name} (${trimmedNote})`
        : `${copy.withdrawFromGoalPrefix}: ${targetGoal.name}`;
      const linkedTx: PentyTransaction = {
        id: `tx-goal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'income',
        amount: actual,
        categoryId: 'savings',
        note: txNote,
        date: today,
        time,
        createdAt: Date.now(),
      };
      return {
        ...prev,
        goals: prev.goals.map((g) => {
          if (g.id !== goalId) return g;
          return {
            ...g,
            savedAmount: g.savedAmount - actual,
            deposits: [
              { id: `w-${Date.now()}`, amount: -actual, note: trimmedNote || copy.withdrawFromGoalPrefix, date: today },
              ...g.deposits,
            ],
          };
        }),
        transactions: [linkedTx, ...prev.transactions],
      };
    });
  }, []);

  const updateGoal = useCallback(
    (goalId: string, patch: Partial<Omit<PentyGoal, 'id' | 'deposits'>>) => {
      setState((prev) => ({
        ...prev,
        goals: prev.goals.map((g) => (g.id === goalId ? { ...g, ...patch } : g)),
      }));
    },
    []
  );

  const deleteGoal = useCallback((goalId: string) => {
    setState((prev) => ({
      ...prev,
      goals: prev.goals.filter((g) => g.id !== goalId),
    }));
  }, []);

  const restoreGoal = useCallback((goal: PentyGoal) => {
    setState((prev) => {
      if (prev.goals.some((item) => item.id === goal.id)) return prev;
      return {
        ...prev,
        goals: [goal, ...prev.goals],
      };
    });
  }, []);

  const isDemoTransaction = (tx: PentyTransaction) => Boolean(tx.isDemo) || /^d[1-8]$/.test(tx.id);
  const isDemoGoal = (g: PentyGoal) => Boolean(g.isDemo) || /^dg[1-3]$/.test(g.id);

  const clearDemoData = useCallback(() => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((tx) => !isDemoTransaction(tx)),
      goals: prev.goals.filter((g) => !isDemoGoal(g)),
    }));
  }, []);

  const loadDemoData = useCallback(() => {
    const today = getTodayISO();
    const month = getMonthKey(today);
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yISO = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;

    setState((prev) => {
      const copy = DEMO_COPY[prev.language] ?? DEMO_COPY.en;
      const isIdr = prev.currency === 'IDR';
      const isAmd = prev.currency === 'AMD';
      const isJpy = prev.currency === 'JPY';

      const amt = isIdr
        ? { salary: 9500000, lunch: 85000, coffee: 32000, transport: 24000, shopping: 420000, bills: 650000, groceries: 1250000, entertainment: 185000, g1t: 10000000, g1d1: 2000000, g1d2: 4000000, g2t: 15000000, g2s: 5250000, g3t: 20000000, g3s: 4000000 }
        : isAmd
          ? { salary: 450000, lunch: 4500, coffee: 1800, transport: 1200, shopping: 22000, bills: 32000, groceries: 58000, entertainment: 9500, g1t: 600000, g1d1: 120000, g1d2: 240000, g2t: 800000, g2s: 280000, g3t: 1000000, g3s: 200000 }
          : isJpy
            ? { salary: 350000, lunch: 1200, coffee: 550, transport: 800, shopping: 15000, bills: 24000, groceries: 38000, entertainment: 4500, g1t: 300000, g1d1: 60000, g1d2: 120000, g2t: 220000, g2s: 80000, g3t: 600000, g3s: 150000 }
            : { salary: 3600, lunch: 18, coffee: 5, transport: 14, shopping: 115, bills: 165, groceries: 240, entertainment: 32, g1t: 2500, g1d1: 500, g1d2: 1000, g2t: 1800, g2s: 630, g3t: 5000, g3s: 1200 };

      const demoTx: PentyTransaction[] = [
        { id: 'd1', isDemo: true, type: 'income', amount: amt.salary, categoryId: 'income', note: copy.salary, date: `${month}-01`, time: '09:00', createdAt: Date.now() - 86400000 * 6 },
        { id: 'd2', isDemo: true, type: 'expense', amount: amt.lunch, categoryId: 'food', note: copy.lunch, date: today, time: '13:24', createdAt: Date.now() - 3600000 * 2 },
        { id: 'd3', isDemo: true, type: 'expense', amount: amt.coffee, categoryId: 'food', note: copy.coffee, date: today, time: '09:12', createdAt: Date.now() - 3600000 * 5 },
        { id: 'd4', isDemo: true, type: 'expense', amount: amt.transport, categoryId: 'transport', note: copy.transport, date: today, time: '08:40', createdAt: Date.now() - 3600000 * 6 },
        { id: 'd5', isDemo: true, type: 'expense', amount: amt.shopping, categoryId: 'shopping', note: copy.shopping, date: yISO, time: '19:05', createdAt: Date.now() - 86400000 },
        { id: 'd6', isDemo: true, type: 'expense', amount: amt.bills, categoryId: 'bills', note: copy.bills, date: `${month}-05`, time: '10:15', createdAt: Date.now() - 86400000 * 4 },
        { id: 'd7', isDemo: true, type: 'expense', amount: amt.groceries, categoryId: 'food', note: copy.groceries, date: `${month}-10`, time: '18:30', createdAt: Date.now() - 86400000 * 3 },
        { id: 'd8', isDemo: true, type: 'expense', amount: amt.entertainment, categoryId: 'entertainment', note: copy.entertainment, date: `${month}-12`, time: '20:10', createdAt: Date.now() - 86400000 * 2 },
      ];

      const demoGoals: PentyGoal[] = [
        {
          id: 'dg1',
          isDemo: true,
          name: copy.goalHoliday,
          targetAmount: amt.g1t,
          savedAmount: amt.g1d1 + amt.g1d2,
          deadline: '2026-12',
          color: '#5C72AB',
          icon: 'plane',
          deposits: [
            { id: 'dep1', amount: amt.g1d1, note: copy.depSalary, date: `${month}-01` },
            { id: 'dep2', amount: amt.g1d2, note: copy.depInitial, date: `${month}-01` },
          ],
        },
        {
          id: 'dg2',
          isDemo: true,
          name: copy.goalLaptop,
          targetAmount: amt.g2t,
          savedAmount: amt.g2s,
          deadline: '2027-03',
          color: '#EAB308',
          icon: 'laptop',
          deposits: [{ id: 'dep3', amount: amt.g2s, note: copy.depBonus, date: `${month}-02` }],
        },
        {
          id: 'dg3',
          isDemo: true,
          name: copy.goalEmergency,
          targetAmount: amt.g3t,
          savedAmount: amt.g3s,
          color: '#CC6F2C',
          icon: 'shield',
          deposits: [{ id: 'dep4', amount: amt.g3s, note: copy.depRoutine, date: `${month}-03` }],
        },
      ];

      // Merge demo items cleanly WITHOUT overwriting existing user transactions, goals, or custom budget
      const userTx = prev.transactions.filter((tx) => !isDemoTransaction(tx));
      const userGoals = prev.goals.filter((g) => !isDemoGoal(g));

      return {
        ...prev,
        monthlyBudget: prev.monthlyBudget > 0 ? prev.monthlyBudget : getDefaultMonthlyBudget(prev.currency),
        transactions: [...userTx, ...demoTx].sort((a, b) => b.createdAt - a.createdAt),
        goals: [...userGoals, ...demoGoals],
      };
    });
  }, []);

  const hasDemoData = useMemo(
    () => state.transactions.some(isDemoTransaction) || state.goals.some(isDemoGoal),
    [state.transactions, state.goals]
  );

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
    hasDemoData,
    setLanguage,
    setCurrency,
    completeOnboarding,
    updateUser,
    logout,
    toggleHideBalances,
    setMonthlyBudget,
    setCategoryBudget,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    restoreTransaction,
    addGoal,
    updateGoal,
    depositToGoal,
    withdrawFromGoal,
    deleteGoal,
    restoreGoal,
    loadDemoData,
    clearDemoData,
  };
}
