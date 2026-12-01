import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AppCurrency,
  AppLanguage,
  PentyBill,
  PentyCategory,
  PentyGoal,
  PentyLedger,
  PentySecuritySettings,
  PentyState,
  PentyTransaction,
  PentyUser,
  PentyWallet,
} from '../types/penty';
import { getTodayISO, getMonthKey } from '../utils/format';
import {
  getLockoutDurationMs,
  hashPin,
  hashRecoveryCode,
} from '../utils/security';
import { generateFamilyCode } from '../lib/supabase';
import type { PersonalCloudState } from '../lib/cloudFamily';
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

export const DEFAULT_LEDGERS: PentyLedger[] = [
  { id: 'default', name: 'Daily Book', nameId: 'Buku Harian', color: '#111111', isDefault: true },
];

export const DEFAULT_WALLETS: PentyWallet[] = [
  { id: 'cash', ledgerId: 'default', name: 'Cash', nameId: 'Tunai', type: 'cash', initialBalance: 0, color: '#111111', isDefault: true },
  { id: 'bank', ledgerId: 'default', name: 'Bank Account', nameId: 'Rekening Bank', type: 'bank', initialBalance: 0, color: '#2563EB' },
  { id: 'ewallet', ledgerId: 'default', name: 'E-Wallet', nameId: 'Dompet Digital', type: 'ewallet', initialBalance: 0, color: '#EAB308' },
];

export const DEFAULT_SECURITY: PentySecuritySettings = {
  pinLockEnabled: false,
  biometricEnabled: false,
  autoLock: 'immediate',
  hideBalanceWhenLocked: true,
  failedPinAttempts: 0,
};

const INITIAL_STATE: PentyState = {
  onboardingDone: false,
  language: 'id',
  currency: 'IDR',
  user: null,
  monthlyBudget: 5000000,
  hideBalances: false,
  security: DEFAULT_SECURITY,
  activeLedgerId: 'default',
  ledgers: DEFAULT_LEDGERS,
  categories: PENTY_CATEGORIES,
  wallets: DEFAULT_WALLETS,
  bills: [],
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
    const ledgers =
      Array.isArray(parsed.ledgers) && parsed.ledgers.length > 0 ? parsed.ledgers : DEFAULT_LEDGERS;
    const activeLedgerId =
      parsed.activeLedgerId && ledgers.some((l) => l.id === parsed.activeLedgerId)
        ? parsed.activeLedgerId
        : ledgers[0].id;
    const wallets =
      Array.isArray(parsed.wallets) && parsed.wallets.length > 0 ? parsed.wallets : DEFAULT_WALLETS;
    const bills = Array.isArray(parsed.bills) ? parsed.bills : [];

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

    // Migrate any legacy plaintext user.pin into salted SHA-256 security.pinHash and erase plaintext
    let migratedUser = parsed.user ?? null;
    let security: PentySecuritySettings = {
      ...DEFAULT_SECURITY,
      ...(parsed.security ?? {}),
    };
    if (migratedUser && migratedUser.pin) {
      const legacyPin = migratedUser.pin;
      const isGuestDefault = migratedUser.username === 'guest' && legacyPin === '123456';
      if (!security.pinHash && !isGuestDefault && /^\d{6}$/.test(legacyPin)) {
        security = {
          ...security,
          pinHash: hashPin(legacyPin),
          pinLockEnabled: true,
        };
      }
      const { pin: _removedPin, ...cleanUser } = migratedUser;
      void _removedPin;
      migratedUser = cleanUser;
    }

    return {
      ...INITIAL_STATE,
      ...parsed,
      user: migratedUser,
      security,
      language,
      currency,
      monthlyBudget,
      activeLedgerId,
      ledgers,
      categories,
      wallets,
      bills,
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

  const completeOnboarding = useCallback(
    (
      user: Omit<PentyUser, 'memberSince' | 'familyCode'>,
      pinOptions?: { pin?: string; recoveryCode?: string }
    ) => {
      setState((prev) => {
        const now = new Date();
        const memberSince = new Intl.DateTimeFormat(LOCALE_MAP[prev.language] ?? 'en-US', {
          month: 'short',
          year: 'numeric',
        }).format(now);
        const { pin: legacyPin, ...cleanUser } = user;
        const incomingPin = pinOptions?.pin || legacyPin;
        const shouldEnablePin =
          Boolean(incomingPin && /^\d{6}$/.test(incomingPin)) && cleanUser.username !== 'guest';
        const nextSecurity: PentySecuritySettings = shouldEnablePin && incomingPin
          ? {
              ...prev.security,
              pinLockEnabled: true,
              pinHash: hashPin(incomingPin),
              recoveryCodeHash: pinOptions?.recoveryCode
                ? hashRecoveryCode(pinOptions.recoveryCode)
                : prev.security.recoveryCodeHash,
              failedPinAttempts: 0,
              lockoutUntil: undefined,
            }
          : prev.security;

        return {
          ...prev,
          onboardingDone: true,
          security: nextSecurity,
          user: {
            ...cleanUser,
            memberSince,
            familyCode: generateFamilyCode(),
          },
        };
      });
    },
    []
  );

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

  const joinFamily = useCallback((usernameInput: string) => {
    const clean = usernameInput.trim().replace(/^@+/, '').replace(/\s+/g, '').toLowerCase();
    if (!clean) return;
    setState((prev) => ({
      ...prev,
      user: prev.user ? { ...prev.user, joinedFamilyCode: clean } : prev.user,
    }));
  }, []);

  const leaveFamily = useCallback(() => {
    setState((prev) => ({
      ...prev,
      user: prev.user ? { ...prev.user, joinedFamilyCode: undefined } : prev.user,
    }));
  }, []);

  const resetCredentials = useCallback((newPassword: string, newPin?: string) => {
    setState((prev) => ({
      ...prev,
      user: prev.user ? { ...prev.user, password: newPassword } : prev.user,
      security:
        newPin && /^\d{6}$/.test(newPin)
          ? {
              ...prev.security,
              pinHash: hashPin(newPin),
              pinLockEnabled: true,
              failedPinAttempts: 0,
              lockoutUntil: undefined,
            }
          : prev.security,
    }));
  }, []);

  const updateSecurity = useCallback((patch: Partial<PentySecuritySettings>) => {
    setState((prev) => ({
      ...prev,
      security: { ...prev.security, ...patch },
    }));
  }, []);

  const setDevicePin = useCallback((newPin: string, recoveryCode?: string) => {
    if (!/^\d{6}$/.test(newPin)) return;
    setState((prev) => ({
      ...prev,
      security: {
        ...prev.security,
        pinHash: hashPin(newPin),
        pinLockEnabled: true,
        recoveryCodeHash: recoveryCode
          ? hashRecoveryCode(recoveryCode)
          : prev.security.recoveryCodeHash,
        failedPinAttempts: 0,
        lockoutUntil: undefined,
      },
    }));
  }, []);

  const setRecoveryCode = useCallback((recoveryCode: string) => {
    setState((prev) => ({
      ...prev,
      security: {
        ...prev.security,
        recoveryCodeHash: hashRecoveryCode(recoveryCode),
      },
    }));
  }, []);

  const recordPinFailure = useCallback(() => {
    setState((prev) => {
      const nextAttempts = (prev.security.failedPinAttempts || 0) + 1;
      const lockMs = getLockoutDurationMs(nextAttempts);
      return {
        ...prev,
        security: {
          ...prev.security,
          failedPinAttempts: nextAttempts,
          lockoutUntil: lockMs > 0 ? Date.now() + lockMs : prev.security.lockoutUntil,
        },
      };
    });
  }, []);

  const resetPinFailures = useCallback(() => {
    setState((prev) => ({
      ...prev,
      security: {
        ...prev.security,
        failedPinAttempts: 0,
        lockoutUntil: undefined,
      },
    }));
  }, []);

  const deleteAccount = useCallback(() => {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem('tallyo:active-tab:v1');
      localStorage.removeItem('tallyo:onboarding-step:v1');
    } catch {
      // Ignore storage errors
    }
    setState(INITIAL_STATE);
  }, []);

  const importBackup = useCallback((jsonText: string): { ok: boolean; error?: string } => {
    try {
      const parsed = JSON.parse(jsonText);
      const data: Partial<PentyState> = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
      if (!data || !Array.isArray(data.transactions) || !Array.isArray(data.goals)) {
        return { ok: false, error: 'Invalid Tallyo backup file' };
      }
      const nextLanguage = data.language ?? INITIAL_STATE.language;
      const nextCurrency = data.currency ?? INITIAL_STATE.currency;
      setState((prev) => ({
        ...INITIAL_STATE,
        ...data,
        onboardingDone: true,
        language: nextLanguage,
        currency: nextCurrency,
        user: data.user ?? prev.user,
        wallets: Array.isArray(data.wallets) && data.wallets.length > 0 ? data.wallets : DEFAULT_WALLETS,
        bills: Array.isArray(data.bills) ? data.bills : [],
        categories:
          Array.isArray(data.categories) && data.categories.length > 0
            ? data.categories
            : buildCategoriesForCurrency(nextCurrency),
        transactions: data.transactions ?? [],
        goals: data.goals ?? [],
      }));
      return { ok: true };
    } catch {
      return { ok: false, error: 'Invalid JSON format' };
    }
  }, []);

  const hydrateFromCloud = useCallback((remote: PersonalCloudState) => {
    setState((prev) => {
      const nextLedgers =
        Array.isArray(remote.ledgers) && remote.ledgers.length > 0 ? remote.ledgers : prev.ledgers;
      const nextActiveLedger =
        remote.activeLedgerId && nextLedgers.some((l) => l.id === remote.activeLedgerId)
          ? remote.activeLedgerId
          : nextLedgers[0].id;
      return {
        ...prev,
        currency: remote.currency ?? prev.currency,
        monthlyBudget:
          typeof remote.monthlyBudget === 'number' ? remote.monthlyBudget : prev.monthlyBudget,
        activeLedgerId: nextActiveLedger,
        ledgers: nextLedgers,
        categories:
          Array.isArray(remote.categories) && remote.categories.length > 0
            ? remote.categories
            : prev.categories,
        wallets:
          Array.isArray(remote.wallets) && remote.wallets.length > 0
            ? remote.wallets
            : prev.wallets,
        bills: Array.isArray(remote.bills) ? remote.bills : prev.bills,
        transactions: Array.isArray(remote.transactions) ? remote.transactions : prev.transactions,
        goals: Array.isArray(remote.goals) ? remote.goals : prev.goals,
      };
    });
  }, []);

  const setActiveLedger = useCallback((ledgerId: string) => {
    setState((prev) => ({ ...prev, activeLedgerId: ledgerId }));
  }, []);

  const addLedger = useCallback((ledger: Omit<PentyLedger, 'id'>) => {
    const id = `ledger-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const item: PentyLedger = { ...ledger, id };
    const defaultWallet: PentyWallet = {
      id: `w-${Date.now()}-cash`,
      ledgerId: id,
      name: 'Cash',
      nameId: 'Tunai',
      type: 'cash',
      initialBalance: 0,
      color: ledger.color || '#111111',
      isDefault: true,
    };
    setState((prev) => ({
      ...prev,
      ledgers: [...prev.ledgers, item],
      wallets: [...prev.wallets, defaultWallet],
      activeLedgerId: id,
    }));
    return item;
  }, []);

  const updateLedger = useCallback((id: string, patch: Partial<Omit<PentyLedger, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      ledgers: prev.ledgers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  }, []);

  const deleteLedger = useCallback((id: string) => {
    setState((prev) => {
      if (prev.ledgers.length <= 1) return prev;
      const remaining = prev.ledgers.filter((l) => l.id !== id);
      const nextActive = prev.activeLedgerId === id ? remaining[0].id : prev.activeLedgerId;
      return {
        ...prev,
        ledgers: remaining,
        activeLedgerId: nextActive,
        wallets: prev.wallets.filter((w) => (w.ledgerId || 'default') !== id),
        bills: prev.bills.filter((b) => (b.ledgerId || 'default') !== id),
        transactions: prev.transactions.filter((tx) => (tx.ledgerId || 'default') !== id),
        goals: prev.goals.filter((g) => (g.ledgerId || 'default') !== id),
      };
    });
  }, []);

  const addWallet = useCallback((wallet: Omit<PentyWallet, 'id'>) => {
    setState((prev) => {
      const item: PentyWallet = {
        ...wallet,
        ledgerId: wallet.ledgerId ?? prev.activeLedgerId,
        id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      return {
        ...prev,
        wallets: [...prev.wallets, item],
      };
    });
  }, []);

  const updateWallet = useCallback((id: string, patch: Partial<Omit<PentyWallet, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      wallets: prev.wallets.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    }));
  }, []);

  const deleteWallet = useCallback((id: string) => {
    setState((prev) => {
      if (prev.wallets.length <= 1) return prev;
      const remaining = prev.wallets.filter((w) => w.id !== id);
      const fallbackId = remaining[0]?.id ?? 'cash';
      return {
        ...prev,
        wallets: remaining,
        transactions: prev.transactions.map((tx) =>
          tx.walletId === id ? { ...tx, walletId: fallbackId } : tx
        ),
      };
    });
  }, []);

  const restoreWallet = useCallback((wallet: PentyWallet) => {
    setState((prev) => {
      if (prev.wallets.some((w) => w.id === wallet.id)) return prev;
      return { ...prev, wallets: [...prev.wallets, wallet] };
    });
  }, []);

  const addBill = useCallback((bill: Omit<PentyBill, 'id'>) => {
    setState((prev) => {
      const item: PentyBill = {
        ...bill,
        ledgerId: bill.ledgerId ?? prev.activeLedgerId,
        id: `bill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      return {
        ...prev,
        bills: [item, ...prev.bills],
      };
    });
  }, []);

  const updateBill = useCallback((id: string, patch: Partial<Omit<PentyBill, 'id'>>) => {
    setState((prev) => ({
      ...prev,
      bills: prev.bills.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
  }, []);

  const payBill = useCallback((id: string) => {
    const today = getTodayISO();
    const currentMonth = getMonthKey(today);
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    setState((prev) => {
      const target = prev.bills.find((b) => b.id === id);
      if (!target) return prev;
      const linkedTx: PentyTransaction = {
        id: `tx-bill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        type: 'expense',
        amount: target.amount,
        categoryId: target.categoryId || 'bills',
        walletId: target.walletId || 'bank',
        note: target.name,
        date: today,
        time,
        repeatMonthly: target.repeatMonthly,
        createdAt: Date.now(),
      };
      // Advance dueDate by 1 month if recurring
      let nextDueDate = target.dueDate;
      if (target.repeatMonthly && /^\d{4}-\d{2}-\d{2}$/.test(target.dueDate)) {
        const [y, m, d] = target.dueDate.split('-').map(Number);
        const next = new Date(y, m, Math.min(d, 28));
        nextDueDate = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
      }
      return {
        ...prev,
        bills: prev.bills.map((b) =>
          b.id === id ? { ...b, paidMonth: currentMonth, dueDate: nextDueDate } : b
        ),
        transactions: [linkedTx, ...prev.transactions],
      };
    });
  }, []);

  const deleteBill = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      bills: prev.bills.filter((b) => b.id !== id),
    }));
  }, []);

  const restoreBill = useCallback((bill: PentyBill) => {
    setState((prev) => {
      if (prev.bills.some((b) => b.id === bill.id)) return prev;
      return { ...prev, bills: [bill, ...prev.bills] };
    });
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
    setState((prev) => {
      const item: PentyTransaction = {
        ...tx,
        ledgerId: tx.ledgerId ?? prev.activeLedgerId,
        id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        time,
        createdAt: Date.now(),
      };
      return {
        ...prev,
        transactions: [item, ...prev.transactions],
      };
    });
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
        ledgerId: goal.ledgerId ?? prev.activeLedgerId,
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
                ledgerId: goal.ledgerId ?? prev.activeLedgerId,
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
        ledgerId: targetGoal.ledgerId ?? prev.activeLedgerId,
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
        ledgerId: targetGoal.ledgerId ?? prev.activeLedgerId,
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
  const isDemoBill = (b: PentyBill) => Boolean(b.isDemo) || /^db[1-2]$/.test(b.id);

  const clearDemoData = useCallback(() => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.filter((tx) => !isDemoTransaction(tx)),
      goals: prev.goals.filter((g) => !isDemoGoal(g)),
      bills: prev.bills.filter((b) => !isDemoBill(b)),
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
        { id: 'd1', isDemo: true, type: 'income', amount: amt.salary, categoryId: 'income', walletId: 'bank', note: copy.salary, date: `${month}-01`, time: '09:00', createdAt: Date.now() - 86400000 * 6 },
        { id: 'd2', isDemo: true, type: 'expense', amount: amt.lunch, categoryId: 'food', walletId: 'ewallet', note: copy.lunch, date: today, time: '13:24', createdAt: Date.now() - 3600000 * 2 },
        { id: 'd3', isDemo: true, type: 'expense', amount: amt.coffee, categoryId: 'food', walletId: 'cash', note: copy.coffee, date: today, time: '09:12', createdAt: Date.now() - 3600000 * 5 },
        { id: 'd4', isDemo: true, type: 'expense', amount: amt.transport, categoryId: 'transport', walletId: 'ewallet', note: copy.transport, date: today, time: '08:40', createdAt: Date.now() - 3600000 * 6 },
        { id: 'd5', isDemo: true, type: 'expense', amount: amt.shopping, categoryId: 'shopping', walletId: 'bank', note: copy.shopping, date: yISO, time: '19:05', createdAt: Date.now() - 86400000 },
        { id: 'd6', isDemo: true, type: 'expense', amount: amt.bills, categoryId: 'bills', walletId: 'bank', note: copy.bills, date: `${month}-05`, time: '10:15', createdAt: Date.now() - 86400000 * 4 },
        { id: 'd7', isDemo: true, type: 'expense', amount: amt.groceries, categoryId: 'food', walletId: 'bank', note: copy.groceries, date: `${month}-10`, time: '18:30', createdAt: Date.now() - 86400000 * 3 },
        { id: 'd8', isDemo: true, type: 'expense', amount: amt.entertainment, categoryId: 'entertainment', walletId: 'ewallet', note: copy.entertainment, date: `${month}-12`, time: '20:10', createdAt: Date.now() - 86400000 * 2 },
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

      const inThreeDays = new Date();
      inThreeDays.setDate(inThreeDays.getDate() + 3);
      const due1 = `${inThreeDays.getFullYear()}-${String(inThreeDays.getMonth() + 1).padStart(2, '0')}-${String(inThreeDays.getDate()).padStart(2, '0')}`;
      const inTenDays = new Date();
      inTenDays.setDate(inTenDays.getDate() + 10);
      const due2 = `${inTenDays.getFullYear()}-${String(inTenDays.getMonth() + 1).padStart(2, '0')}-${String(inTenDays.getDate()).padStart(2, '0')}`;

      const demoBills: PentyBill[] = [
        {
          id: 'db1',
          isDemo: true,
          name: copy.bills,
          amount: amt.bills,
          dueDate: due1,
          categoryId: 'bills',
          walletId: 'bank',
          repeatMonthly: true,
        },
        {
          id: 'db2',
          isDemo: true,
          name: copy.entertainment,
          amount: amt.entertainment,
          dueDate: due2,
          categoryId: 'entertainment',
          walletId: 'ewallet',
          repeatMonthly: true,
        },
      ];

      // Merge demo items cleanly WITHOUT overwriting existing user transactions, goals, bills, or custom budget
      const userTx = prev.transactions.filter((tx) => !isDemoTransaction(tx));
      const userGoals = prev.goals.filter((g) => !isDemoGoal(g));
      const userBills = prev.bills.filter((b) => !isDemoBill(b));

      return {
        ...prev,
        monthlyBudget: prev.monthlyBudget > 0 ? prev.monthlyBudget : getDefaultMonthlyBudget(prev.currency),
        transactions: [...userTx, ...demoTx].sort((a, b) => b.createdAt - a.createdAt),
        goals: [...userGoals, ...demoGoals],
        bills: [...userBills, ...demoBills],
      };
    });
  }, []);

  const hasDemoData = useMemo(
    () =>
      state.transactions.some(isDemoTransaction) ||
      state.goals.some(isDemoGoal) ||
      state.bills.some(isDemoBill),
    [state.transactions, state.goals, state.bills]
  );

  const activeWallets = useMemo(
    () => state.wallets.filter((w) => (w.ledgerId || 'default') === state.activeLedgerId),
    [state.wallets, state.activeLedgerId]
  );

  const activeTransactions = useMemo(
    () => state.transactions.filter((tx) => (tx.ledgerId || 'default') === state.activeLedgerId),
    [state.transactions, state.activeLedgerId]
  );

  const activeGoals = useMemo(
    () => state.goals.filter((g) => (g.ledgerId || 'default') === state.activeLedgerId),
    [state.goals, state.activeLedgerId]
  );

  const activeBills = useMemo(
    () => state.bills.filter((b) => (b.ledgerId || 'default') === state.activeLedgerId),
    [state.bills, state.activeLedgerId]
  );

  const walletBalances = useMemo(() => {
    const map: Record<string, number> = {};
    for (const w of activeWallets) {
      map[w.id] = w.initialBalance;
    }
    const defaultId = activeWallets[0]?.id ?? 'cash';
    for (const tx of activeTransactions) {
      if (tx.type === 'transfer') {
        const fromId = tx.walletId && map[tx.walletId] !== undefined ? tx.walletId : defaultId;
        const toId = tx.toWalletId && map[tx.toWalletId] !== undefined ? tx.toWalletId : defaultId;
        if (fromId !== toId) {
          map[fromId] = (map[fromId] ?? 0) - tx.amount;
          map[toId] = (map[toId] ?? 0) + tx.amount;
        }
        continue;
      }
      const wid = tx.walletId && map[tx.walletId] !== undefined ? tx.walletId : defaultId;
      map[wid] = (map[wid] ?? 0) + (tx.type === 'income' ? tx.amount : -tx.amount);
    }
    return map;
  }, [activeWallets, activeTransactions]);

  const totals = useMemo(() => {
    let totalIncome = 0;
    let totalExpense = 0;
    for (const tx of activeTransactions) {
      if (tx.type === 'transfer') continue;
      if (tx.type === 'income') totalIncome += tx.amount;
      else totalExpense += tx.amount;
    }
    const initialSum = activeWallets.reduce((acc, w) => acc + w.initialBalance, 0);
    return {
      balance: initialSum + totalIncome - totalExpense,
      totalIncome,
      totalExpense,
    };
  }, [activeTransactions, activeWallets]);

  return {
    state,
    activeWallets,
    activeTransactions,
    activeGoals,
    activeBills,
    totals,
    walletBalances,
    hasDemoData,
    setLanguage,
    setCurrency,
    completeOnboarding,
    updateUser,
    logout,
    joinFamily,
    leaveFamily,
    resetCredentials,
    updateSecurity,
    setDevicePin,
    setRecoveryCode,
    recordPinFailure,
    resetPinFailures,
    deleteAccount,
    importBackup,
    hydrateFromCloud,
    toggleHideBalances,
    setMonthlyBudget,
    setCategoryBudget,
    setActiveLedger,
    addLedger,
    updateLedger,
    deleteLedger,
    addWallet,
    updateWallet,
    deleteWallet,
    restoreWallet,
    addBill,
    updateBill,
    payBill,
    deleteBill,
    restoreBill,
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
