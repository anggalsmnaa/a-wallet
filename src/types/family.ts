import type { AppCurrency, TransactionType, WalletType } from './penty';

export type FamilyRole = 'admin' | 'adult' | 'child';
export type BookScope = 'personal' | 'family' | 'child';

export interface CloudUserProfile {
  uid: string;
  email: string;
  fullName: string;
  firstName?: string;
  lastName?: string;
  username: string;
  avatarUrl?: string;
  familyId?: string | null;
  updatedAt: number;
}

export interface PendingFamilyJoin {
  familyId: string;
  familyName: string;
  inviteCode: string;
  createdAt: number;
}

export interface FamilyDoc {
  id: string;
  name: string;
  createdBy: string;
  createdAt: number;
  currency: AppCurrency;
  familyMonthlyBudget: number;
  bigExpenseThreshold: number;
}

export interface FamilyMember {
  uid: string;
  displayName: string;
  username: string;
  email: string;
  avatarUrl?: string;
  role: FamilyRole;
  status: 'active';
  joinedAt: number;
  approvedBy: string;
  allowanceLimit?: number;
}

export interface FamilyInvite {
  code: string;
  familyId: string;
  familyName: string;
  defaultRole: FamilyRole;
  createdBy: string;
  createdAt: number;
  expiresAt: number; // 24 hours from createdAt
  active: boolean;
}

export interface FamilyJoinRequest {
  uid: string;
  displayName: string;
  username: string;
  email: string;
  inviteCode: string;
  requestedRole: FamilyRole;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
}

export interface FamilyWallet {
  id: string;
  bookType: 'family' | 'child';
  childUid: string | null;
  name: string;
  type: WalletType;
  initialBalance: number;
  color: string;
}

export interface FamilyTransaction {
  id: string;
  bookType: 'family' | 'child';
  childUid: string | null;
  type: TransactionType;
  amount: number;
  categoryId: string;
  walletId: string;
  toWalletId?: string;
  note: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  createdAt: number;
  createdByUid: string;
  createdByName: string;
  receiptImage?: string;
}

export interface FamilyGoalDeposit {
  id: string;
  amount: number;
  note: string;
  date: string;
  depositedByUid: string;
  depositedByName: string;
}

export interface FamilyGoal {
  id: string;
  bookType: 'family' | 'child';
  childUid: string | null;
  name: string;
  targetAmount: number;
  savedAmount: number;
  deadline?: string;
  color: string;
  icon: 'plane' | 'laptop' | 'shield' | 'gift';
  deposits: FamilyGoalDeposit[];
}

export interface MoneyRequest {
  id: string;
  childUid: string;
  childName: string;
  amount: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: number;
  resolvedByUid?: string;
  resolvedByName?: string;
  resolvedAt?: number;
}

export interface FamilyAlert {
  id: string;
  kind: 'big_expense' | 'money_request' | 'join_request' | 'goal_deposit';
  title: string;
  body: string;
  amount?: number;
  actorUid: string;
  actorName: string;
  targetUid?: string | null;
  createdAt: number;
  readBy: string[];
}
