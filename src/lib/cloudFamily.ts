import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { firebaseAuth, firestoreDb } from './firebase';
import type {
  AppCurrency,
  PentyBill,
  PentyCategory,
  PentyGoal,
  PentyLedger,
  PentyTransaction,
  PentyWallet,
} from '../types/penty';
import type {
  CloudUserProfile,
  FamilyAlert,
  FamilyDoc,
  FamilyGoal,
  FamilyGoalDeposit,
  FamilyInvite,
  FamilyJoinRequest,
  FamilyMember,
  FamilyRole,
  FamilyTransaction,
  FamilyWallet,
  MoneyRequest,
  PendingFamilyJoin,
} from '../types/family';
import { getDefaultMonthlyBudget } from '../i18n/translations';
import { getTodayISO } from '../utils/format';

const PENDING_FAMILY_KEY = 'tallyo:pending-family:v1';
const PENDING_INVITE_CODE_KEY = 'tallyo:pending-invite-code:v1';

export function loadPendingFamilyJoin(): PendingFamilyJoin | null {
  try {
    const raw = localStorage.getItem(PENDING_FAMILY_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PendingFamilyJoin;
  } catch {
    return null;
  }
}

export function savePendingFamilyJoin(info: PendingFamilyJoin | null): void {
  try {
    if (!info) {
      localStorage.removeItem(PENDING_FAMILY_KEY);
    } else {
      localStorage.setItem(PENDING_FAMILY_KEY, JSON.stringify(info));
    }
  } catch {
    // ignore storage failures
  }
}

export function savePendingInviteCode(code: string | null): void {
  try {
    if (!code) {
      localStorage.removeItem(PENDING_INVITE_CODE_KEY);
    } else {
      localStorage.setItem(PENDING_INVITE_CODE_KEY, code.trim().toUpperCase());
    }
  } catch {
    // ignore
  }
}

export function loadPendingInviteCode(): string | null {
  try {
    return localStorage.getItem(PENDING_INVITE_CODE_KEY);
  } catch {
    return null;
  }
}

export function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'Email ini sudah terdaftar. Silakan masuk atau gunakan email lain.';
    case 'auth/invalid-email':
      return 'Format email tidak valid.';
    case 'auth/weak-password':
      return 'Kata sandi terlalu lemah (minimal 6 karakter).';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Email atau kata sandi salah.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan. Tunggu beberapa saat lalu coba lagi.';
    case 'auth/network-request-failed':
      return 'Koneksi internet tidak tersedia. Periksa jaringan Anda.';
    default:
      return (err as Error)?.message || 'Terjadi kesalahan autentikasi.';
  }
}

export function subscribeAuthState(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(firebaseAuth, cb);
}

export async function signUpCloudAccount(params: {
  email: string;
  password: string;
  fullName: string;
  username: string;
}): Promise<CloudUserProfile> {
  const cred = await createUserWithEmailAndPassword(
    firebaseAuth,
    params.email.trim(),
    params.password
  );
  const fullName = params.fullName.trim();
  await updateProfile(cred.user, { displayName: fullName });
  const parts = fullName.split(/\s+/).filter(Boolean);
  const profile: CloudUserProfile = {
    uid: cred.user.uid,
    email: params.email.trim().toLowerCase(),
    fullName,
    firstName: parts[0] || fullName,
    lastName: parts.slice(1).join(' '),
    username: params.username.trim().replace(/^@+/, '').replace(/\s+/g, '').toLowerCase(),
    familyId: null,
    updatedAt: Date.now(),
  };
  await setDoc(doc(firestoreDb, 'users', cred.user.uid), profile, { merge: true });
  return profile;
}

export async function signInCloudAccount(email: string, password: string): Promise<CloudUserProfile> {
  const cred = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
  const snap = await getDoc(doc(firestoreDb, 'users', cred.user.uid));
  if (snap.exists()) {
    return snap.data() as CloudUserProfile;
  }
  const fallback: CloudUserProfile = {
    uid: cred.user.uid,
    email: cred.user.email || email.trim().toLowerCase(),
    fullName: cred.user.displayName || email.split('@')[0],
    username: (cred.user.email || email).split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').toLowerCase(),
    familyId: null,
    updatedAt: Date.now(),
  };
  await setDoc(doc(firestoreDb, 'users', cred.user.uid), fallback, { merge: true });
  return fallback;
}

export async function sendCloudPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(firebaseAuth, email.trim());
}

export async function updateCloudAccountPassword(newPassword: string): Promise<void> {
  if (!firebaseAuth.currentUser) throw new Error('Not signed in');
  await updatePassword(firebaseAuth.currentUser, newPassword);
}

export async function signOutCloudAccount(): Promise<void> {
  await signOut(firebaseAuth);
}

const ALLOWED_USER_PROFILE_FIELDS = new Set([
  'uid',
  'displayName',
  'fullName',
  'firstName',
  'lastName',
  'username',
  'email',
  'phone',
  'avatarUrl',
  'language',
  'currency',
  'familyId',
  'familyIds',
  'activeBook',
  'monthlyBudget',
  'hideBalances',
  'notificationsEnabled',
  'biometricsEnabled',
  'onboardingDone',
  'memberSince',
  'createdAt',
  'updatedAt',
]);

export async function saveCloudUserProfile(
  uid: string,
  patch: Partial<CloudUserProfile>
): Promise<void> {
  const clean: Record<string, unknown> = { uid, updatedAt: Date.now() };
  for (const [k, v] of Object.entries(patch)) {
    if (ALLOWED_USER_PROFILE_FIELDS.has(k) && v !== undefined) {
      clean[k] = v;
    }
  }
  await setDoc(doc(firestoreDb, 'users', uid), clean, { merge: true });
}

export function subscribeUserProfile(
  uid: string,
  cb: (profile: CloudUserProfile | null) => void
): Unsubscribe {
  return onSnapshot(doc(firestoreDb, 'users', uid), (snap) => {
    cb(snap.exists() ? (snap.data() as CloudUserProfile) : null);
  });
}

// --- PERSONAL BOOK CLOUD SYNC (users/{uid}/private/state) ---
export interface PersonalCloudState {
  currency: AppCurrency;
  monthlyBudget: number;
  activeLedgerId: string;
  ledgers: PentyLedger[];
  categories: PentyCategory[];
  wallets: PentyWallet[];
  bills: PentyBill[];
  transactions: PentyTransaction[];
  goals: PentyGoal[];
  updatedAt: number;
}

export async function savePersonalStateToCloud(
  uid: string,
  payload: Omit<PersonalCloudState, 'updatedAt'>
): Promise<void> {
  // Firestore rejects `undefined` values — strip recursively via JSON roundtrip
  const clean = JSON.parse(JSON.stringify({ ...payload, updatedAt: Date.now() }));
  await setDoc(doc(firestoreDb, 'users', uid, 'private', 'state'), clean, { merge: true });
}

export function subscribePersonalState(
  uid: string,
  cb: (data: PersonalCloudState | null) => void
): Unsubscribe {
  return onSnapshot(doc(firestoreDb, 'users', uid, 'private', 'state'), (snap) => {
    cb(snap.exists() ? (snap.data() as PersonalCloudState) : null);
  });
}

// --- FAMILY SYSTEM ---
function randomInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let part = '';
  for (let i = 0; i < 6; i++) {
    part += chars[Math.floor(Math.random() * chars.length)];
  }
  return `TLYF-${part}`;
}

export async function createFamilyGroup(params: {
  user: CloudUserProfile;
  name: string;
  currency: AppCurrency;
  familyMonthlyBudget?: number;
  bigExpenseThreshold?: number;
}): Promise<string> {
  const familyId = `fam-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const defaultBudget = params.familyMonthlyBudget ?? getDefaultMonthlyBudget(params.currency);
  const defaultThreshold =
    params.bigExpenseThreshold ?? (params.currency === 'IDR' ? 500_000 : Math.round(defaultBudget * 0.1));

  const famDoc: Omit<FamilyDoc, 'id'> = {
    name: params.name.trim() || 'Keluarga Saya',
    createdBy: params.user.uid,
    createdAt: Date.now(),
    currency: params.currency,
    familyMonthlyBudget: defaultBudget,
    bigExpenseThreshold: defaultThreshold,
  };

  await setDoc(doc(firestoreDb, 'families', familyId), famDoc);

  const adminMember: FamilyMember = {
    uid: params.user.uid,
    displayName: params.user.fullName,
    username: params.user.username,
    email: params.user.email,
    ...(params.user.avatarUrl ? { avatarUrl: params.user.avatarUrl } : {}),
    role: 'admin',
    status: 'active',
    joinedAt: Date.now(),
    approvedBy: params.user.uid,
  };
  await setDoc(doc(firestoreDb, 'families', familyId, 'members', params.user.uid), adminMember);

  // Seed default shared Family Wallet (no `id` inside doc body per Firestore rules!)
  const famWalletBody: Omit<FamilyWallet, 'id'> & { createdAt: number } = {
    bookType: 'family',
    childUid: null,
    name: 'Kas Keluarga',
    type: 'bank',
    initialBalance: 0,
    color: '#111111',
    createdAt: Date.now(),
  };
  await setDoc(doc(firestoreDb, 'families', familyId, 'wallets', 'fam-main'), famWalletBody);

  // Link user profile to this family
  savePendingFamilyJoin(null);
  await saveCloudUserProfile(params.user.uid, {
    familyId,
  });

  return familyId;
}

export async function createFamilyInviteCode(params: {
  familyId: string;
  familyName: string;
  createdBy: string;
  defaultRole: FamilyRole;
}): Promise<FamilyInvite> {
  const code = randomInviteCode();
  const now = Date.now();
  const invite: FamilyInvite = {
    code,
    familyId: params.familyId,
    familyName: params.familyName,
    defaultRole: params.defaultRole,
    createdBy: params.createdBy,
    createdAt: now,
    expiresAt: now + 24 * 60 * 60 * 1000, // 24 hours expiry
    active: true,
  };
  await setDoc(doc(firestoreDb, 'familyInvites', code), invite);
  return invite;
}

export async function lookupFamilyInvite(codeInput: string): Promise<{
  invite?: FamilyInvite;
  error?: string;
}> {
  const code = codeInput.trim().toUpperCase();
  if (!code) return { error: 'Masukkan kode undangan.' };
  const snap = await getDoc(doc(firestoreDb, 'familyInvites', code));
  if (!snap.exists()) {
    return { error: 'Kode undangan tidak ditemukan.' };
  }
  const invite = snap.data() as FamilyInvite;
  if (!invite.active || invite.expiresAt <= Date.now()) {
    return { error: 'Kode undangan sudah kedaluwarsa (lebih dari 24 jam) atau tidak aktif.' };
  }
  return { invite };
}

export async function submitFamilyJoinRequest(params: {
  user: CloudUserProfile;
  inviteCode: string;
}): Promise<{ ok: boolean; pending?: PendingFamilyJoin; error?: string }> {
  const lookup = await lookupFamilyInvite(params.inviteCode);
  if (!lookup.invite) {
    return { ok: false, error: lookup.error };
  }
  const inv = lookup.invite;
  const reqDoc: FamilyJoinRequest = {
    uid: params.user.uid,
    displayName: params.user.fullName,
    username: params.user.username,
    email: params.user.email,
    inviteCode: inv.code,
    requestedRole: inv.defaultRole,
    status: 'pending',
    createdAt: Date.now(),
  };
  await setDoc(doc(firestoreDb, 'families', inv.familyId, 'joinRequests', params.user.uid), reqDoc);
  const pending: PendingFamilyJoin = {
    familyId: inv.familyId,
    familyName: inv.familyName,
    inviteCode: inv.code,
    createdAt: Date.now(),
  };
  savePendingFamilyJoin(pending);
  savePendingInviteCode(null);
  return { ok: true, pending };
}

export async function cancelPendingJoinRequest(
  familyId: string,
  requesterUid: string
): Promise<void> {
  try {
    await deleteDoc(doc(firestoreDb, 'families', familyId, 'joinRequests', requesterUid));
  } catch {
    // ignore if already resolved or deleted
  }
  savePendingFamilyJoin(null);
}

export async function checkPendingJoinApproval(
  uid: string,
  pendingFamilyId: string
): Promise<'approved' | 'rejected' | 'pending'> {
  try {
    const memberSnap = await getDoc(doc(firestoreDb, 'families', pendingFamilyId, 'members', uid));
    if (memberSnap.exists()) {
      savePendingFamilyJoin(null);
      await saveCloudUserProfile(uid, { familyId: pendingFamilyId });
      return 'approved';
    }
    const reqSnap = await getDoc(
      doc(firestoreDb, 'families', pendingFamilyId, 'joinRequests', uid)
    );
    if (!reqSnap.exists() || (reqSnap.data() as FamilyJoinRequest).status === 'rejected') {
      savePendingFamilyJoin(null);
      return 'rejected';
    }
  } catch {
    // ignore transient permission errors
  }
  return 'pending';
}

export function subscribeOwnMembership(
  familyId: string,
  uid: string,
  cb: (member: FamilyMember | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(firestoreDb, 'families', familyId, 'members', uid),
    (snap) => {
      cb(snap.exists() ? (snap.data() as FamilyMember) : null);
    },
    () => {
      cb(null);
    }
  );
}

export async function approveFamilyJoinRequest(params: {
  familyId: string;
  request: FamilyJoinRequest;
  role: FamilyRole;
  approverUid: string;
  allowanceLimit?: number;
}): Promise<void> {
  const member: FamilyMember = {
    uid: params.request.uid,
    displayName: params.request.displayName,
    username: params.request.username,
    email: params.request.email,
    role: params.role,
    status: 'active',
    joinedAt: Date.now(),
    approvedBy: params.approverUid,
    ...(params.allowanceLimit ? { allowanceLimit: params.allowanceLimit } : {}),
  };
  await setDoc(
    doc(firestoreDb, 'families', params.familyId, 'members', params.request.uid),
    member
  );
  await updateDoc(
    doc(firestoreDb, 'families', params.familyId, 'joinRequests', params.request.uid),
    { status: 'approved', requestedRole: params.role }
  );

  // Automatically create a dedicated Child Allowance Wallet if approved as 'child'
  if (params.role === 'child') {
    const childWalletBody: Omit<FamilyWallet, 'id'> & { createdAt: number } = {
      bookType: 'child',
      childUid: params.request.uid,
      name: `Uang Saku ${params.request.displayName.split(' ')[0]}`,
      type: 'cash',
      initialBalance: 0,
      color: '#EAB308',
      createdAt: Date.now(),
    };
    await setDoc(
      doc(firestoreDb, 'families', params.familyId, 'wallets', `child-${params.request.uid}`),
      childWalletBody,
      { merge: true }
    );
  }
}

export async function rejectFamilyJoinRequest(familyId: string, requesterUid: string): Promise<void> {
  await updateDoc(doc(firestoreDb, 'families', familyId, 'joinRequests', requesterUid), {
    status: 'rejected',
  });
}

export async function updateFamilyMemberRole(
  familyId: string,
  memberUid: string,
  role: FamilyRole,
  allowanceLimit?: number,
  memberDisplayName?: string
): Promise<void> {
  const patch: Record<string, unknown> = { role };
  if (allowanceLimit !== undefined) patch.allowanceLimit = allowanceLimit;
  await updateDoc(doc(firestoreDb, 'families', familyId, 'members', memberUid), patch);

  if (role === 'child') {
    const walletRef = doc(firestoreDb, 'families', familyId, 'wallets', `child-${memberUid}`);
    const existing = await getDoc(walletRef);
    if (!existing.exists()) {
      await setDoc(walletRef, {
        bookType: 'child',
        childUid: memberUid,
        name: `Uang Saku ${(memberDisplayName || 'Anak').split(' ')[0]}`,
        type: 'cash',
        initialBalance: 0,
        color: '#EAB308',
        createdAt: Date.now(),
      });
    }
  }
}

export async function removeFamilyMember(familyId: string, memberUid: string): Promise<void> {
  await deleteDoc(doc(firestoreDb, 'families', familyId, 'members', memberUid));
}

export async function leaveFamilyGroup(familyId: string, uid: string): Promise<void> {
  try {
    await deleteDoc(doc(firestoreDb, 'families', familyId, 'members', uid));
  } catch {
    // ignore if already removed by admin
  }
  savePendingFamilyJoin(null);
  await saveCloudUserProfile(uid, { familyId: null });
}

export async function updateFamilySettings(
  familyId: string,
  patch: Partial<Pick<FamilyDoc, 'name' | 'familyMonthlyBudget' | 'bigExpenseThreshold'>>
): Promise<void> {
  await updateDoc(doc(firestoreDb, 'families', familyId), patch);
}

// --- FAMILY & CHILD TRANSACTIONS, GOALS, MONEY REQUESTS, ALERTS ---
export async function addFamilyTransaction(params: {
  familyId: string;
  familyDoc: FamilyDoc;
  tx: Omit<FamilyTransaction, 'id' | 'createdAt' | 'time'>;
}): Promise<FamilyTransaction> {
  const now = new Date();
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const id = `ftx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const createdAt = Date.now();

  // Strictly match firestore.rules isValidTransaction (NO `id`, NO `receiptImage`)
  const body: Record<string, unknown> = {
    bookType: params.tx.bookType,
    childUid: params.tx.bookType === 'child' ? params.tx.childUid : null,
    type: params.tx.type,
    amount: params.tx.amount,
    categoryId: params.tx.categoryId,
    walletId: params.tx.walletId,
    note: params.tx.note || '',
    date: params.tx.date,
    time,
    createdAt,
    createdByUid: params.tx.createdByUid,
    createdByName: params.tx.createdByName,
  };
  if (params.tx.type === 'transfer' && params.tx.toWalletId) {
    body.toWalletId = params.tx.toWalletId;
  }

  await setDoc(doc(firestoreDb, 'families', params.familyId, 'transactions', id), body);

  // Trigger Big Expense Alert for family expenses above threshold
  if (
    params.tx.bookType === 'family' &&
    params.tx.type === 'expense' &&
    params.familyDoc.bigExpenseThreshold > 0 &&
    params.tx.amount >= params.familyDoc.bigExpenseThreshold
  ) {
    const alertId = `alert-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const alertBody: Omit<FamilyAlert, 'id'> = {
      kind: 'big_expense',
      title: `Belanja Besar: ${params.tx.createdByName}`,
      body: `${params.tx.note || params.tx.categoryId} sebesar ${params.tx.amount.toLocaleString('id-ID')}`,
      amount: params.tx.amount,
      actorUid: params.tx.createdByUid,
      actorName: params.tx.createdByName,
      targetUid: null,
      createdAt: Date.now(),
      readBy: [params.tx.createdByUid],
    };
    await setDoc(doc(firestoreDb, 'families', params.familyId, 'alerts', alertId), alertBody);
  }

  return {
    ...params.tx,
    id,
    time,
    createdAt,
  };
}

export async function deleteFamilyTransaction(familyId: string, txId: string): Promise<void> {
  await deleteDoc(doc(firestoreDb, 'families', familyId, 'transactions', txId));
}

export async function addFamilyGoal(
  familyId: string,
  goal: Omit<FamilyGoal, 'id' | 'deposits'>,
  actorUid: string,
  actorName: string
): Promise<void> {
  const id = `fg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const deposits: FamilyGoalDeposit[] =
    goal.savedAmount > 0
      ? [
          {
            id: `dep-${Date.now()}`,
            amount: goal.savedAmount,
            note: 'Setoran awal',
            date: getTodayISO(),
            depositedByUid: actorUid,
            depositedByName: actorName,
          },
        ]
      : [];

  // Strictly match firestore.rules isValidGoal (NO `id` inside doc body)
  const body: Record<string, unknown> = {
    bookType: goal.bookType,
    childUid: goal.bookType === 'child' ? goal.childUid : null,
    name: goal.name.trim(),
    targetAmount: goal.targetAmount,
    savedAmount: goal.savedAmount,
    color: goal.color,
    icon: goal.icon,
    deposits,
    createdAt: Date.now(),
  };
  if (goal.deadline) {
    body.deadline = goal.deadline;
  }

  await setDoc(doc(firestoreDb, 'families', familyId, 'goals', id), body);
}

export async function depositFamilyGoal(params: {
  familyId: string;
  goal: FamilyGoal;
  amount: number;
  note: string;
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const deposit: FamilyGoalDeposit = {
    id: `dep-${Date.now()}`,
    amount: params.amount,
    note: params.note.trim() || 'Setoran target',
    date: getTodayISO(),
    depositedByUid: params.actorUid,
    depositedByName: params.actorName,
  };
  await updateDoc(doc(firestoreDb, 'families', params.familyId, 'goals', params.goal.id), {
    savedAmount: params.goal.savedAmount + params.amount,
    deposits: [deposit, ...params.goal.deposits].slice(0, 200),
  });

  // Notify family of goal deposit
  const alertId = `alert-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const alertBody: Omit<FamilyAlert, 'id'> = {
    kind: 'goal_deposit',
    title: `Setoran Target: ${params.goal.name}`,
    body: `${params.actorName} menyetor ${params.amount.toLocaleString('id-ID')}`,
    amount: params.amount,
    actorUid: params.actorUid,
    actorName: params.actorName,
    targetUid: null,
    createdAt: Date.now(),
    readBy: [params.actorUid],
  };
  await setDoc(doc(firestoreDb, 'families', params.familyId, 'alerts', alertId), alertBody);
}

export async function deleteFamilyGoal(familyId: string, goalId: string): Promise<void> {
  await deleteDoc(doc(firestoreDb, 'families', familyId, 'goals', goalId));
}

export async function submitChildMoneyRequest(params: {
  familyId: string;
  childUid: string;
  childName: string;
  amount: number;
  reason: string;
}): Promise<void> {
  const id = `mreq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  // Strictly match firestore.rules isValidMoneyRequest (NO `id`)
  const reqBody: Omit<MoneyRequest, 'id'> = {
    childUid: params.childUid,
    childName: params.childName,
    amount: params.amount,
    reason: params.reason.trim(),
    status: 'pending',
    createdAt: Date.now(),
  };
  await setDoc(doc(firestoreDb, 'families', params.familyId, 'moneyRequests', id), reqBody);

  // Notify parents
  const alertId = `alert-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const alertBody: Omit<FamilyAlert, 'id'> = {
    kind: 'money_request',
    title: `Permintaan Uang dari ${params.childName}`,
    body: `${params.reason.trim()} (${params.amount.toLocaleString('id-ID')})`,
    amount: params.amount,
    actorUid: params.childUid,
    actorName: params.childName,
    targetUid: null,
    createdAt: Date.now(),
    readBy: [params.childUid],
  };
  await setDoc(doc(firestoreDb, 'families', params.familyId, 'alerts', alertId), alertBody);
}

export async function resolveChildMoneyRequest(params: {
  familyId: string;
  request: MoneyRequest;
  approve: boolean;
  resolverUid: string;
  resolverName: string;
}): Promise<void> {
  await updateDoc(
    doc(firestoreDb, 'families', params.familyId, 'moneyRequests', params.request.id),
    {
      status: params.approve ? 'approved' : 'rejected',
      resolvedByUid: params.resolverUid,
      resolvedByName: params.resolverName,
      resolvedAt: Date.now(),
    }
  );

  // If approved, automatically credit the child's allowance book!
  if (params.approve) {
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const txId = `ftx-allow-${Date.now()}`;
    const childIncomeBody: Omit<FamilyTransaction, 'id'> = {
      bookType: 'child',
      childUid: params.request.childUid,
      type: 'income',
      amount: params.request.amount,
      categoryId: 'bonus',
      walletId: `child-${params.request.childUid}`,
      note: `Disetujui ${params.resolverName}: ${params.request.reason}`,
      date: getTodayISO(),
      time,
      createdAt: Date.now(),
      createdByUid: params.resolverUid,
      createdByName: params.resolverName,
    };
    await setDoc(doc(firestoreDb, 'families', params.familyId, 'transactions', txId), childIncomeBody);
  }

  // Notify child of parent's decision
  const alertId = `alert-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const alertBody: Omit<FamilyAlert, 'id'> = {
    kind: 'money_request',
    title: params.approve ? 'Permintaan Uang Disetujui!' : 'Permintaan Uang Ditolak',
    body: `${params.resolverName}: ${params.request.reason} (${params.request.amount.toLocaleString('id-ID')})`,
    amount: params.request.amount,
    actorUid: params.resolverUid,
    actorName: params.resolverName,
    targetUid: params.request.childUid,
    createdAt: Date.now(),
    readBy: [params.resolverUid],
  };
  await setDoc(doc(firestoreDb, 'families', params.familyId, 'alerts', alertId), alertBody);
}

export async function topUpChildAllowance(params: {
  familyId: string;
  childUid: string;
  childName: string;
  amount: number;
  note: string;
  parentUid: string;
  parentName: string;
}): Promise<void> {
  const now = new Date();
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const txId = `ftx-topup-${Date.now()}`;
  const txBody: Omit<FamilyTransaction, 'id'> = {
    bookType: 'child',
    childUid: params.childUid,
    type: 'income',
    amount: params.amount,
    categoryId: 'bonus',
    walletId: `child-${params.childUid}`,
    note: params.note.trim() || `Uang saku dari ${params.parentName}`,
    date: getTodayISO(),
    time,
    createdAt: Date.now(),
    createdByUid: params.parentUid,
    createdByName: params.parentName,
  };
  await setDoc(doc(firestoreDb, 'families', params.familyId, 'transactions', txId), txBody);
}

export async function markFamilyAlertRead(
  familyId: string,
  alertId: string,
  uid: string
): Promise<void> {
  await updateDoc(doc(firestoreDb, 'families', familyId, 'alerts', alertId), {
    readBy: arrayUnion(uid),
  });
}

// --- REAL-TIME ROLE-AWARE SUBSCRIPTIONS ---
export interface FamilyRealtimeCallbacks {
  onFamily: (fam: FamilyDoc | null) => void;
  onMembers: (members: FamilyMember[]) => void;
  onJoinRequests: (reqs: FamilyJoinRequest[]) => void;
  onWallets: (wallets: FamilyWallet[]) => void;
  onTransactions: (txs: FamilyTransaction[]) => void;
  onGoals: (goals: FamilyGoal[]) => void;
  onMoneyRequests: (reqs: MoneyRequest[]) => void;
  onAlerts: (alerts: FamilyAlert[]) => void;
}

export function subscribeFamilyRealtime(
  familyId: string,
  role: FamilyRole,
  uid: string,
  cb: FamilyRealtimeCallbacks
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];
  const isChild = role === 'child';

  unsubs.push(
    onSnapshot(doc(firestoreDb, 'families', familyId), (snap) => {
      cb.onFamily(snap.exists() ? { id: snap.id, ...(snap.data() as Omit<FamilyDoc, 'id'>) } : null);
    })
  );

  unsubs.push(
    onSnapshot(collection(firestoreDb, 'families', familyId, 'members'), (snap) => {
      cb.onMembers(snap.docs.map((d) => d.data() as FamilyMember));
    })
  );

  if (role === 'admin') {
    unsubs.push(
      onSnapshot(
        query(
          collection(firestoreDb, 'families', familyId, 'joinRequests'),
          where('status', '==', 'pending')
        ),
        (snap) => cb.onJoinRequests(snap.docs.map((d) => d.data() as FamilyJoinRequest))
      )
    );
  } else {
    cb.onJoinRequests([]);
  }

  // Wallets: child ONLY subscribes to own child wallet (cannot see parents' family wallet totals!)
  const walletsQuery = isChild
    ? query(
        collection(firestoreDb, 'families', familyId, 'wallets'),
        where('bookType', '==', 'child'),
        where('childUid', '==', uid)
      )
    : collection(firestoreDb, 'families', familyId, 'wallets');
  unsubs.push(
    onSnapshot(walletsQuery, (snap) => {
      cb.onWallets(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FamilyWallet, 'id'>) })));
    })
  );

  // Transactions: admin/adult read all; child reads 'family' + own 'child' via 2 queries merged!
  if (!isChild) {
    unsubs.push(
      onSnapshot(collection(firestoreDb, 'families', familyId, 'transactions'), (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<FamilyTransaction, 'id'>) }))
          .sort((a, b) => b.createdAt - a.createdAt);
        cb.onTransactions(list);
      })
    );
  } else {
    let famTx: FamilyTransaction[] = [];
    let childTx: FamilyTransaction[] = [];
    const emit = () => {
      const merged = [...famTx, ...childTx].sort((a, b) => b.createdAt - a.createdAt);
      cb.onTransactions(merged);
    };
    unsubs.push(
      onSnapshot(
        query(
          collection(firestoreDb, 'families', familyId, 'transactions'),
          where('bookType', '==', 'family')
        ),
        (snap) => {
          famTx = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FamilyTransaction, 'id'>) }));
          emit();
        }
      )
    );
    unsubs.push(
      onSnapshot(
        query(
          collection(firestoreDb, 'families', familyId, 'transactions'),
          where('bookType', '==', 'child'),
          where('childUid', '==', uid)
        ),
        (snap) => {
          childTx = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FamilyTransaction, 'id'>) }));
          emit();
        }
      )
    );
  }

  // Goals: admin/adult read all; child reads 'family' + own 'child'
  if (!isChild) {
    unsubs.push(
      onSnapshot(collection(firestoreDb, 'families', familyId, 'goals'), (snap) => {
        cb.onGoals(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FamilyGoal, 'id'>) })));
      })
    );
  } else {
    let famGoals: FamilyGoal[] = [];
    let childGoals: FamilyGoal[] = [];
    const emitGoals = () => cb.onGoals([...famGoals, ...childGoals]);
    unsubs.push(
      onSnapshot(
        query(collection(firestoreDb, 'families', familyId, 'goals'), where('bookType', '==', 'family')),
        (snap) => {
          famGoals = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FamilyGoal, 'id'>) }));
          emitGoals();
        }
      )
    );
    unsubs.push(
      onSnapshot(
        query(
          collection(firestoreDb, 'families', familyId, 'goals'),
          where('bookType', '==', 'child'),
          where('childUid', '==', uid)
        ),
        (snap) => {
          childGoals = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FamilyGoal, 'id'>) }));
          emitGoals();
        }
      )
    );
  }

  // Money requests: admin/adult read all; child reads own
  const mReqQuery = isChild
    ? query(
        collection(firestoreDb, 'families', familyId, 'moneyRequests'),
        where('childUid', '==', uid)
      )
    : collection(firestoreDb, 'families', familyId, 'moneyRequests');
  unsubs.push(
    onSnapshot(mReqQuery, (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<MoneyRequest, 'id'>) }))
        .sort((a, b) => b.createdAt - a.createdAt);
      cb.onMoneyRequests(list);
    })
  );

  // Alerts: admin/adult read all; child reads alerts targeted to them
  const alertsQuery = isChild
    ? query(
        collection(firestoreDb, 'families', familyId, 'alerts'),
        where('targetUid', '==', uid)
      )
    : collection(firestoreDb, 'families', familyId, 'alerts');
  unsubs.push(
    onSnapshot(alertsQuery, (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<FamilyAlert, 'id'>) }))
        .sort((a, b) => b.createdAt - a.createdAt);
      cb.onAlerts(list);
    })
  );

  return () => {
    for (const u of unsubs) u();
  };
}
