export type AppLanguage = 'id' | 'en' | 'fr' | 'de' | 'es';
export type AppCurrency = 'IDR' | 'USD' | 'EUR' | 'SGD' | 'JPY' | 'GBP' | 'AMD';
export type TransactionType = 'expense' | 'income' | 'transfer';

export type CategoryIconKey =
  | 'utensils'
  | 'shopping-bag'
  | 'zap'
  | 'car'
  | 'heart-pulse'
  | 'film'
  | 'briefcase'
  | 'coins'
  | 'trending-up'
  | 'package';

export type AutoLockDelay = 'immediate' | '1m' | '5m';

export interface PentySecuritySettings {
  pinLockEnabled: boolean;
  pinHash?: string; // salted SHA-256 hash — plaintext PIN is never persisted
  recoveryCodeHash?: string; // salted SHA-256 hash of recovery code
  biometricEnabled: boolean;
  biometricCredentialId?: string;
  autoLock: AutoLockDelay;
  hideBalanceWhenLocked: boolean;
  failedPinAttempts: number;
  lockoutUntil?: number;
}

export interface PentyUser {
  username?: string;
  password?: string;
  fullName: string;
  firstName?: string;
  lastName?: string;
  avatarUrl?: string;
  email?: string;
  phone?: string;
  pin?: string; // legacy only, automatically migrated & cleared into security.pinHash
  biometricsEnabled: boolean;
  notificationsEnabled: boolean;
  memberSince: string; // e.g. "Nov 2026"
  familyCode: string;
  joinedFamilyCode?: string;
}

export type WalletType = 'cash' | 'bank' | 'ewallet' | 'credit';

export interface PentyLedger {
  id: string;
  name: string;
  nameId: string;
  color: string;
  isDefault?: boolean;
}

export interface PentyWallet {
  id: string;
  ledgerId?: string;
  name: string;
  nameId: string;
  type: WalletType;
  initialBalance: number;
  color: string;
  isDefault?: boolean;
}

export interface PentyBill {
  id: string;
  ledgerId?: string;
  name: string;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  categoryId: string;
  walletId?: string;
  repeatMonthly: boolean;
  paidMonth?: string; // YYYY-MM
  isDemo?: boolean;
}

export interface PentyCategory {
  id: string;
  name: string;
  nameId: string;
  type: 'expense' | 'income' | 'both';
  icon: CategoryIconKey;
  color: string;
  monthlyBudget?: number;
}

export interface PentyTransaction {
  id: string;
  ledgerId?: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  walletId?: string;
  toWalletId?: string; // For inter-account transfers
  member?: string; // Optional family/member tag
  receiptImage?: string; // compressed JPEG data URL
  note: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  repeatMonthly?: boolean;
  isDemo?: boolean;
  createdAt: number;
}

export interface GoalDeposit {
  id: string;
  amount: number;
  note: string;
  date: string;
}

export interface PentyGoal {
  id: string;
  ledgerId?: string;
  name: string;
  targetAmount: number;
  savedAmount: number;
  deadline?: string; // e.g. "Dec 2026"
  color: string;
  icon: 'plane' | 'laptop' | 'shield' | 'gift';
  isDemo?: boolean;
  deposits: GoalDeposit[];
}

export interface PentyState {
  onboardingDone: boolean;
  language: AppLanguage;
  currency: AppCurrency;
  user: PentyUser | null;
  monthlyBudget: number;
  hideBalances: boolean;
  security: PentySecuritySettings;
  activeLedgerId: string;
  ledgers: PentyLedger[];
  categories: PentyCategory[];
  wallets: PentyWallet[];
  bills: PentyBill[];
  transactions: PentyTransaction[];
  goals: PentyGoal[];
}
