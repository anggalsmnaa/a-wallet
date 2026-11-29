export type WalletType = 'cash' | 'bank' | 'ewallet' | 'credit';
export type TransactionType = 'expense' | 'income' | 'transfer';

export type CategoryIconName =
  | 'utensils'
  | 'car'
  | 'shopping-bag'
  | 'zap'
  | 'film'
  | 'heart-pulse'
  | 'package'
  | 'briefcase'
  | 'trending-up'
  | 'coins';

export interface Wallet {
  id: string;
  name: string;
  type: WalletType;
  initialBalance: number;
  color: string;
}

export interface Category {
  id: string;
  name: string;
  type: 'expense' | 'income';
  icon: CategoryIconName;
  color: string;
  monthlyBudget?: number;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  walletId: string;
  toWalletId?: string;
  categoryId?: string;
  note: string;
  date: string; // YYYY-MM-DD
  createdAt: number;
  recordedBy?: string; // Name of family member (e.g. "Andi" or "Siti")
}

export interface Installment {
  id: string;
  name: string;
  monthlyAmount: number;
  totalMonths: number;
  paidMonths: number;
  dueDay: number; // 1 - 31
  principalAmount?: number;
  lastPaidMonth?: string; // YYYY-MM
}

export interface FamilyMember {
  id: string;
  name: string;
  role: 'owner' | 'member';
}

export interface FamilyProfile {
  userId: string;
  displayName: string;
  email?: string;
  familyId: string;
  familyCode: string; // e.g. FAM-8821
  members: FamilyMember[];
}

export interface WalletData {
  wallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  installments: Installment[];
  hideBalances: boolean;
}
