import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  addFamilyGoal,
  addFamilyTransaction,
  approveFamilyJoinRequest,
  cancelPendingJoinRequest,
  checkPendingJoinApproval,
  createFamilyGroup,
  createFamilyInviteCode,
  deleteFamilyGoal,
  deleteFamilyTransaction,
  depositFamilyGoal,
  leaveFamilyGroup,
  loadPendingFamilyJoin,
  markFamilyAlertRead,
  rejectFamilyJoinRequest,
  removeFamilyMember,
  resolveChildMoneyRequest,
  saveCloudUserProfile,
  savePendingFamilyJoin,
  savePersonalStateToCloud,
  sendCloudPasswordReset,
  signInCloudAccount,
  signOutCloudAccount,
  signUpCloudAccount,
  submitChildMoneyRequest,
  submitFamilyJoinRequest,
  subscribeAuthState,
  subscribeFamilyRealtime,
  subscribeOwnMembership,
  subscribePersonalState,
  subscribeUserProfile,
  topUpChildAllowance,
  updateCloudAccountPassword,
  updateFamilyMemberRole,
  updateFamilySettings,
  type PersonalCloudState,
} from '../lib/cloudFamily';
import type { AppCurrency, PentyState } from '../types/penty';
import type {
  BookScope,
  CloudUserProfile,
  FamilyAlert,
  FamilyDoc,
  FamilyGoal,
  FamilyJoinRequest,
  FamilyMember,
  FamilyRole,
  FamilyTransaction,
  FamilyWallet,
  MoneyRequest,
  PendingFamilyJoin,
} from '../types/family';

export function useCloudFamily(
  localState: PentyState,
  onHydratePersonalFromCloud: (data: PersonalCloudState) => void
) {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudProfile, setCloudProfile] = useState<CloudUserProfile | null>(null);
  const [syncStatus, setSyncStatus] = useState<'offline' | 'syncing' | 'synced'>('offline');
  const [pendingFamily, setPendingFamily] = useState<PendingFamilyJoin | null>(() =>
    loadPendingFamilyJoin()
  );

  // Real-time own membership (gives authoritative `activeRole` & detects admin removal/approval)
  const [myMember, setMyMember] = useState<FamilyMember | null>(null);

  // Family real-time state
  const [family, setFamily] = useState<FamilyDoc | null>(null);
  const [members, setMembers] = useState<FamilyMember[]>([]);
  const [joinRequests, setJoinRequests] = useState<FamilyJoinRequest[]>([]);
  const [familyWallets, setFamilyWallets] = useState<FamilyWallet[]>([]);
  const [familyTransactions, setFamilyTransactions] = useState<FamilyTransaction[]>([]);
  const [familyGoals, setFamilyGoals] = useState<FamilyGoal[]>([]);
  const [moneyRequests, setMoneyRequests] = useState<MoneyRequest[]>([]);
  const [familyAlerts, setFamilyAlerts] = useState<FamilyAlert[]>([]);

  // Active 3-Book selector ('personal' | 'family' | 'child')
  const [bookScope, setBookScope] = useState<BookScope>('personal');
  const [selectedChildUid, setSelectedChildUid] = useState<string | null>(null);

  const lastCloudWriteRef = useRef<number>(0);
  const hydratedOnceRef = useRef<boolean>(false);

  // 1. Subscribe Firebase Auth state
  useEffect(() => {
    const unsub = subscribeAuthState((u) => {
      setAuthUser(u);
      setAuthReady(true);
      if (!u) {
        setCloudProfile(null);
        setMyMember(null);
        setFamily(null);
        setMembers([]);
        setJoinRequests([]);
        setFamilyWallets([]);
        setFamilyTransactions([]);
        setFamilyGoals([]);
        setMoneyRequests([]);
        setFamilyAlerts([]);
        setBookScope('personal');
        setSyncStatus('offline');
        hydratedOnceRef.current = false;
      }
    });
    return unsub;
  }, []);

  // 2. Subscribe User Profile & Personal Book Cloud Sync
  useEffect(() => {
    if (!authUser) return;
    const unsubProfile = subscribeUserProfile(authUser.uid, (prof) => {
      setCloudProfile(prof);
      if (prof?.familyId) {
        savePendingFamilyJoin(null);
        setPendingFamily(null);
      }
    });

    const unsubPersonal = subscribePersonalState(authUser.uid, (remote) => {
      if (!remote) return;
      if (remote.updatedAt && Math.abs(remote.updatedAt - lastCloudWriteRef.current) < 1500) {
        setSyncStatus('synced');
        return;
      }
      if (!hydratedOnceRef.current || remote.updatedAt > lastCloudWriteRef.current) {
        hydratedOnceRef.current = true;
        onHydratePersonalFromCloud(remote);
        setSyncStatus('synced');
      }
    });

    return () => {
      unsubProfile();
      unsubPersonal();
    };
  }, [authUser, onHydratePersonalFromCloud]);

  // 2b. Real-time watch for pending join request approval!
  useEffect(() => {
    if (!authUser || cloudProfile?.familyId || !pendingFamily) return;
    const unsub = subscribeOwnMembership(pendingFamily.familyId, authUser.uid, (member) => {
      if (member && member.status === 'active') {
        savePendingFamilyJoin(null);
        setPendingFamily(null);
        void saveCloudUserProfile(authUser.uid, { familyId: pendingFamily.familyId });
      }
    });
    return unsub;
  }, [authUser, cloudProfile?.familyId, pendingFamily]);

  // 3. Debounced auto-push of Personal Book state to Firestore (users/{uid}/private/state)
  useEffect(() => {
    if (!authUser || !localState.onboardingDone) return;
    setSyncStatus('syncing');
    const timer = setTimeout(() => {
      lastCloudWriteRef.current = Date.now();
      void savePersonalStateToCloud(authUser.uid, {
        currency: localState.currency,
        monthlyBudget: localState.monthlyBudget,
        activeLedgerId: localState.activeLedgerId,
        ledgers: localState.ledgers,
        categories: localState.categories,
        wallets: localState.wallets,
        bills: localState.bills,
        transactions: localState.transactions,
        goals: localState.goals,
      })
        .then(() => setSyncStatus('synced'))
        .catch(() => setSyncStatus('offline'));
    }, 900);
    return () => clearTimeout(timer);
  }, [
    authUser,
    localState.onboardingDone,
    localState.currency,
    localState.monthlyBudget,
    localState.activeLedgerId,
    localState.ledgers,
    localState.categories,
    localState.wallets,
    localState.bills,
    localState.transactions,
    localState.goals,
  ]);

  // 4. Subscribe Own Membership Doc when user has a familyId
  const activeFamilyId = cloudProfile?.familyId || null;
  useEffect(() => {
    if (!authUser || !activeFamilyId) {
      setMyMember(null);
      return;
    }
    const unsub = subscribeOwnMembership(activeFamilyId, authUser.uid, (member) => {
      setMyMember(member);
    });
    return unsub;
  }, [authUser, activeFamilyId]);

  const activeRole: FamilyRole | null = myMember?.role ?? null;

  // 5. Subscribe Family Real-Time Data once activeRole is known
  useEffect(() => {
    if (!authUser || !activeFamilyId || !activeRole) {
      setFamily(null);
      setMembers([]);
      setJoinRequests([]);
      setFamilyWallets([]);
      setFamilyTransactions([]);
      setFamilyGoals([]);
      setMoneyRequests([]);
      setFamilyAlerts([]);
      return;
    }

    const unsub = subscribeFamilyRealtime(activeFamilyId, activeRole, authUser.uid, {
      onFamily: setFamily,
      onMembers: setMembers,
      onJoinRequests: setJoinRequests,
      onWallets: setFamilyWallets,
      onTransactions: setFamilyTransactions,
      onGoals: setFamilyGoals,
      onMoneyRequests: setMoneyRequests,
      onAlerts: setFamilyAlerts,
    });
    return unsub;
  }, [authUser, activeFamilyId, activeRole]);

  // Default selected child UID when viewing Child Book
  const childMembers = useMemo(() => members.filter((m) => m.role === 'child'), [members]);
  useEffect(() => {
    if (activeRole === 'child' && authUser) {
      setSelectedChildUid(authUser.uid);
    } else if (!selectedChildUid && childMembers.length > 0) {
      setSelectedChildUid(childMembers[0].uid);
    }
  }, [activeRole, authUser, childMembers, selectedChildUid]);

  // Computed family & child balances
  const familyBalance = useMemo(() => {
    if (activeRole === 'child') return null; // Children CANNOT see parents' total balance!
    const famWallets = familyWallets.filter((w) => w.bookType === 'family');
    const initSum = famWallets.reduce((a, w) => a + w.initialBalance, 0);
    const txNet = familyTransactions
      .filter((t) => t.bookType === 'family' && t.type !== 'transfer')
      .reduce((acc, t) => acc + (t.type === 'income' ? t.amount : -t.amount), 0);
    return initSum + txNet;
  }, [activeRole, familyWallets, familyTransactions]);

  const childBalances = useMemo(() => {
    const map: Record<string, number> = {};
    for (const w of familyWallets) {
      if (w.bookType === 'child' && w.childUid) {
        map[w.childUid] = (map[w.childUid] ?? 0) + w.initialBalance;
      }
    }
    for (const t of familyTransactions) {
      if (t.bookType === 'child' && t.childUid && t.type !== 'transfer') {
        map[t.childUid] =
          (map[t.childUid] ?? 0) + (t.type === 'income' ? t.amount : -t.amount);
      }
    }
    return map;
  }, [familyWallets, familyTransactions]);

  const unreadAlertsCount = useMemo(() => {
    if (!authUser) return 0;
    return (
      familyAlerts.filter((a) => !a.readBy?.includes(authUser.uid)).length +
      (activeRole === 'admin' ? joinRequests.length : 0) +
      (activeRole !== 'child'
        ? moneyRequests.filter((r) => r.status === 'pending').length
        : 0)
    );
  }, [authUser, familyAlerts, activeRole, joinRequests.length, moneyRequests]);

  // Bound actions
  const createFamily = useCallback(
    async (
      name: string,
      currency: AppCurrency,
      monthlyBudget?: number,
      bigExpenseThreshold?: number
    ) => {
      if (!cloudProfile) throw new Error('Login akun cloud terlebih dahulu.');
      const fid = await createFamilyGroup({
        user: cloudProfile,
        name,
        currency,
        familyMonthlyBudget: monthlyBudget,
        bigExpenseThreshold,
      });
      setPendingFamily(null);
      return fid;
    },
    [cloudProfile]
  );

  const createInvite = useCallback(
    async (defaultRole: FamilyRole) => {
      if (!family || !authUser) throw new Error('Belum terhubung ke keluarga.');
      return createFamilyInviteCode({
        familyId: family.id,
        familyName: family.name,
        createdBy: authUser.uid,
        defaultRole,
      });
    },
    [family, authUser]
  );

  const requestJoinFamily = useCallback(
    async (inviteCode: string) => {
      if (!cloudProfile) return { ok: false, error: 'Login akun cloud terlebih dahulu.' };
      const res = await submitFamilyJoinRequest({ user: cloudProfile, inviteCode });
      if (res.ok && res.pending) {
        setPendingFamily(res.pending);
      }
      return res;
    },
    [cloudProfile]
  );

  const refreshPendingApproval = useCallback(async () => {
    if (!authUser || !pendingFamily) return 'pending' as const;
    const status = await checkPendingJoinApproval(authUser.uid, pendingFamily.familyId);
    if (status !== 'pending') {
      setPendingFamily(null);
    }
    return status;
  }, [authUser, pendingFamily]);

  const cancelPendingJoin = useCallback(async () => {
    if (!authUser || !pendingFamily) return;
    await cancelPendingJoinRequest(pendingFamily.familyId, authUser.uid);
    setPendingFamily(null);
  }, [authUser, pendingFamily]);

  return {
    authUser,
    authReady,
    cloudProfile,
    syncStatus,
    pendingFamily,
    myMember,
    family,
    members,
    childMembers,
    joinRequests,
    familyWallets,
    familyTransactions,
    familyGoals,
    moneyRequests,
    familyAlerts,
    activeRole,
    bookScope,
    setBookScope,
    selectedChildUid,
    setSelectedChildUid,
    familyBalance,
    childBalances,
    unreadAlertsCount,
    // Auth
    signUpCloudAccount,
    signInCloudAccount,
    sendCloudPasswordReset,
    updateCloudAccountPassword,
    signOutCloudAccount,
    saveCloudUserProfile,
    // Family actions
    createFamily,
    createInvite,
    requestJoinFamily,
    refreshPendingApproval,
    cancelPendingJoin,
    approveJoinRequest: approveFamilyJoinRequest,
    rejectJoinRequest: rejectFamilyJoinRequest,
    updateMemberRole: updateFamilyMemberRole,
    removeMember: removeFamilyMember,
    leaveFamily: leaveFamilyGroup,
    updateFamilySettings,
    addFamilyTransaction,
    deleteFamilyTransaction,
    addFamilyGoal,
    depositFamilyGoal,
    deleteFamilyGoal,
    submitChildMoneyRequest,
    resolveChildMoneyRequest,
    topUpChildAllowance,
    markFamilyAlertRead,
  };
}

export type CloudFamilyController = ReturnType<typeof useCloudFamily>;
