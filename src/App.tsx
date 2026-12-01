import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  ArrowLeft,
  Clock,
  Home,
  PieChart,
  Plus,
  Target,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { usePentyStore } from './store/usePentyStore';
import { useCloudFamily } from './store/useCloudFamily';
import { savePendingInviteCode } from './lib/cloudFamily';
import { useT } from './i18n/translations';
import { exportBackupJSON, exportReportPDF, exportTransactionsCSV } from './utils/exportData';
import type { TransactionType } from './types/penty';
import type { BookScope } from './types/family';
import { TallyoLogo } from './components/TallyoLogo';
import { PublicDownloadGate } from './components/PublicDownloadGate';
import { AppLockScreen } from './components/AppLockScreen';
import { OnboardingFlow } from './components/OnboardingFlow';
import { AddTransactionFlow } from './components/AddTransactionFlow';
import { HomeScreen, type HomeNavTab } from './screens/HomeScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { WalletsScreen } from './screens/WalletsScreen';
import { FamilyScreen } from './screens/FamilyScreen';
import { GoalsScreen } from './screens/GoalsScreen';
import { InsightsScreen } from './screens/InsightsScreen';
import { ProfileScreen } from './screens/ProfileScreen';

type PentyTab = HomeNavTab;
const TAB_STORAGE_KEY = 'tallyo:active-tab:v1';
const VALID_TABS: PentyTab[] = [
  'home',
  'history',
  'wallets',
  'goals',
  'insights',
  'family',
  'profile',
];

function loadSavedTab(): PentyTab {
  try {
    const saved = localStorage.getItem(TAB_STORAGE_KEY) as PentyTab | null;
    if (saved && VALID_TABS.includes(saved)) return saved;
  } catch {
    // Ignore storage errors
  }
  return 'home';
}

export function App() {
  const {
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
  } = usePentyStore();

  const cloud = useCloudFamily(state, hydrateFromCloud);
  const t = useT(state.language);
  const isId = state.language === 'id';
  const [tab, setTab] = useState<PentyTab>(loadSavedTab);
  const [addOpen, setAddOpen] = useState(false);
  const [addDefaultBook, setAddDefaultBook] = useState<BookScope>('personal');
  const [addInitialType, setAddInitialType] = useState<TransactionType>('expense');
  const [addInitialWalletId, setAddInitialWalletId] = useState<string | undefined>(undefined);
  const [autoOpenAddWallet, setAutoOpenAddWallet] = useState(false);

  const [ownerUnlocked, setOwnerUnlocked] = useState(() => {
    if (Capacitor.isNativePlatform()) return true;
    try {
      if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
        return true;
      }
      return localStorage.getItem('tallyo:owner-access:v1') === '1';
    } catch {
      return false;
    }
  });

  // Capture ?invite=TLYF-XXXXXX from shared links
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const invite = params.get('invite');
      if (invite && invite.trim()) {
        savePendingInviteCode(invite.trim().toUpperCase());
        setTab('family');
        params.delete('invite');
        const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // ignore URL parsing errors
    }
  }, []);

  // App Lock & Auto-Lock state
  const [appLocked, setAppLocked] = useState(
    () => Boolean(state.onboardingDone && state.security.pinLockEnabled && state.security.pinHash)
  );
  const [isBackgrounded, setIsBackgrounded] = useState(false);
  const hiddenAtRef = useRef<number | null>(null);

  useEffect(() => {
    const handleVisibility = () => {
      if (!state.onboardingDone || !state.security.pinLockEnabled || !state.security.pinHash) {
        return;
      }
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
        setIsBackgrounded(true);
        if (state.security.autoLock === 'immediate') {
          setAppLocked(true);
        }
      } else if (document.visibilityState === 'visible') {
        setIsBackgrounded(false);
        const hiddenAt = hiddenAtRef.current;
        hiddenAtRef.current = null;
        if (hiddenAt !== null) {
          const elapsed = Date.now() - hiddenAt;
          const threshold =
            state.security.autoLock === 'immediate'
              ? 0
              : state.security.autoLock === '1m'
                ? 60_000
                : 5 * 60_000;
          if (elapsed >= threshold) {
            setAppLocked(true);
          }
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [
    state.onboardingDone,
    state.security.pinLockEnabled,
    state.security.pinHash,
    state.security.autoLock,
  ]);

  const effectiveHideBalances =
    state.hideBalances ||
    ((appLocked || isBackgrounded) && state.security.hideBalanceWhenLocked);

  useEffect(() => {
    document.documentElement.lang = state.language;
  }, [state.language]);

  useEffect(() => {
    try {
      localStorage.setItem(TAB_STORAGE_KEY, tab);
    } catch {
      // Ignore storage errors
    }
  }, [tab]);

  if (!ownerUnlocked) {
    return <PublicDownloadGate onUnlockOwner={() => setOwnerUnlocked(true)} />;
  }

  if (!state.onboardingDone) {
    return (
      <OnboardingFlow
        language={state.language}
        existingUser={state.user}
        security={state.security}
        onSelectLanguage={setLanguage}
        onComplete={(u, opts) => {
          setAppLocked(false);
          completeOnboarding(u, opts);
        }}
        onResetCredentials={resetCredentials}
        onRecordPinFailure={recordPinFailure}
        onResetPinFailures={resetPinFailures}
      />
    );
  }

  const desktopNavItems = [
    { id: 'home', label: t.tabHome, Icon: Home, badge: 0 },
    { id: 'history', label: t.tabHistory, Icon: Clock, badge: 0 },
    { id: 'wallets', label: isId ? 'Dompet' : 'Wallets', Icon: Wallet, badge: 0 },
    { id: 'goals', label: t.tabGoals, Icon: Target, badge: 0 },
    { id: 'insights', label: t.tabInsights, Icon: PieChart, badge: 0 },
    { id: 'family', label: isId ? 'Keluarga' : 'Family', Icon: Users, badge: cloud.unreadAlertsCount },
    { id: 'profile', label: t.tabProfile, Icon: User, badge: 0 },
  ] as const;

  const openAddFlow = (opts?: {
    scope?: BookScope;
    type?: TransactionType;
    walletId?: string;
  }) => {
    setAddDefaultBook(opts?.scope ?? 'personal');
    setAddInitialType(opts?.type ?? 'expense');
    setAddInitialWalletId(opts?.walletId);
    setAddOpen(true);
  };

  const isSecondaryMobileView = tab === 'goals' || tab === 'insights' || tab === 'family';

  return (
    <div className="min-h-dvh bg-[#F7F7F5] text-[#111111] lg:flex">
      {/* Desktop Left Sidebar Navigation */}
      <aside
        aria-label="Desktop navigation"
        className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-[#E5E5E0] lg:bg-white lg:p-5"
      >
        <div className="flex items-center gap-2.5 px-2 pb-6">
          <TallyoLogo className="h-9 w-9" />
          <span className="text-xl font-extrabold tracking-tight text-[#111111]">Tallyo</span>
        </div>

        <button
          type="button"
          onClick={() => openAddFlow({ scope: 'personal', type: 'expense' })}
          className="mb-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FACC15] text-sm font-bold text-[#111111] transition-colors hover:bg-[#EAB308]"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
          {t.add}
        </button>

        <nav className="space-y-1">
          {desktopNavItems.map(({ id, label, Icon, badge }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex min-h-11 w-full items-center justify-between rounded-2xl px-3.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#FEF9C3] text-[#111111]'
                    : 'text-[#666666] hover:bg-[#F7F7F5] hover:text-[#111111]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </span>
                {badge > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#C4271B] px-1.5 text-[10px] font-bold text-white">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Container (Mobile full-width / Desktop wide max-w-5xl) */}
      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-1 flex-col bg-white lg:max-w-5xl lg:bg-transparent">
        <main className="safe-top flex-1 px-4 pb-28 lg:px-8 lg:py-6 lg:pb-10">
          {/* Mobile Back Pill when viewing Target / Analisis / Keluarga */}
          {isSecondaryMobileView && (
            <div className="pb-1 pt-2 lg:hidden">
              <button
                type="button"
                onClick={() => setTab(tab === 'family' ? 'profile' : 'home')}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#E5E5E0] bg-[#F7F7F5] px-3 text-xs font-bold text-[#111111]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                {tab === 'family'
                  ? isId
                    ? 'Kembali ke Profil'
                    : 'Back to Profile'
                  : isId
                    ? 'Kembali ke Beranda'
                    : 'Back to Home'}
              </button>
            </div>
          )}

          {tab === 'home' && (
            <HomeScreen
              language={state.language}
              currency={state.currency}
              user={state.user}
              balance={totals.balance}
              monthlyBudget={state.monthlyBudget}
              hideBalances={effectiveHideBalances}
              hasDemoData={hasDemoData}
              ledgers={state.ledgers}
              activeLedgerId={state.activeLedgerId}
              categories={state.categories}
              wallets={activeWallets}
              walletBalances={walletBalances}
              bills={activeBills}
              transactions={activeTransactions}
              goals={activeGoals}
              familyAlerts={cloud.familyAlerts}
              onToggleHide={toggleHideBalances}
              onOpenAdd={() => openAddFlow({ scope: 'personal', type: 'expense' })}
              onOpenTransfer={() => openAddFlow({ scope: 'personal', type: 'transfer' })}
              onOpenAddWallet={() => {
                setAutoOpenAddWallet(true);
                setTab('wallets');
              }}
              onGoTab={setTab}
              onSelectLedger={setActiveLedger}
              onAddLedger={addLedger}
              onUpdateLedger={updateLedger}
              onDeleteLedger={deleteLedger}
              onSetBudget={setMonthlyBudget}
              onSetCategoryBudget={setCategoryBudget}
              onLoadDemo={loadDemoData}
            />
          )}

          {tab === 'history' && (
            <HistoryScreen
              language={state.language}
              currency={state.currency}
              hideBalances={effectiveHideBalances}
              categories={state.categories}
              wallets={activeWallets}
              transactions={activeTransactions}
              onUpdateTransaction={updateTransaction}
              onDeleteTransaction={deleteTransaction}
              onRestoreTransaction={restoreTransaction}
            />
          )}

          {tab === 'wallets' && (
            <WalletsScreen
              language={state.language}
              currency={state.currency}
              hideBalances={effectiveHideBalances}
              totalBalance={totals.balance}
              wallets={activeWallets}
              walletBalances={walletBalances}
              transactions={activeTransactions}
              categories={state.categories}
              autoOpenAdd={autoOpenAddWallet}
              onConsumeAutoOpenAdd={() => setAutoOpenAddWallet(false)}
              onToggleHide={toggleHideBalances}
              onTransferFromWallet={(walletId) =>
                openAddFlow({ scope: 'personal', type: 'transfer', walletId })
              }
              onAddWallet={addWallet}
              onUpdateWallet={updateWallet}
              onDeleteWallet={deleteWallet}
              onRestoreWallet={restoreWallet}
            />
          )}

          {tab === 'family' && (
            <FamilyScreen
              language={state.language}
              currency={state.currency}
              localUser={state.user}
              categories={state.categories}
              cloud={cloud}
              onOpenAddTransaction={(book) => openAddFlow({ scope: book, type: 'expense' })}
              onSyncLocalUserProfile={updateUser}
            />
          )}

          {tab === 'goals' && (
            <GoalsScreen
              language={state.language}
              currency={state.currency}
              hideBalances={effectiveHideBalances}
              goals={activeGoals}
              onAddGoal={addGoal}
              onUpdateGoal={updateGoal}
              onDeposit={depositToGoal}
              onWithdraw={withdrawFromGoal}
              onDeleteGoal={deleteGoal}
              onRestoreGoal={restoreGoal}
            />
          )}

          {tab === 'insights' && (
            <InsightsScreen
              language={state.language}
              currency={state.currency}
              hideBalances={effectiveHideBalances}
              categories={state.categories}
              wallets={activeWallets}
              goals={activeGoals}
              transactions={activeTransactions}
            />
          )}

          {tab === 'profile' && (
            <ProfileScreen
              language={state.language}
              currency={state.currency}
              user={state.user}
              security={state.security}
              monthlyBudget={state.monthlyBudget}
              transactionCount={activeTransactions.length}
              goalCount={activeGoals.length}
              hasDemoData={hasDemoData}
              cloudFamilyName={cloud.family?.name ?? null}
              cloudFamilyRole={cloud.activeRole}
              cloudSignedIn={Boolean(cloud.authUser)}
              onOpenFamily={() => setTab('family')}
              onUpdateUser={(patch) => {
                updateUser(patch);
                if (cloud.authUser) {
                  void cloud.saveCloudUserProfile(cloud.authUser.uid, {
                    ...(patch.fullName !== undefined ? { fullName: patch.fullName } : {}),
                    ...(patch.firstName !== undefined ? { firstName: patch.firstName } : {}),
                    ...(patch.lastName !== undefined ? { lastName: patch.lastName } : {}),
                    ...(patch.username !== undefined ? { username: patch.username } : {}),
                    ...(patch.avatarUrl !== undefined ? { avatarUrl: patch.avatarUrl } : {}),
                  });
                }
              }}
              onUpdateSecurity={updateSecurity}
              onSetDevicePin={setDevicePin}
              onSetRecoveryCode={setRecoveryCode}
              onRecordPinFailure={recordPinFailure}
              onResetPinFailures={resetPinFailures}
              onChangeLanguage={(lang) => setLanguage(lang, state.transactions.length === 0)}
              onChangeCurrency={setCurrency}
              onSetBudget={setMonthlyBudget}
              onJoinFamily={joinFamily}
              onLeaveFamily={leaveFamily}
              onExportCSV={() =>
                exportTransactionsCSV(
                  activeTransactions,
                  state.categories,
                  activeWallets,
                  state.language,
                  state.currency
                )
              }
              onExportPDF={() =>
                exportReportPDF(
                  { ...state, transactions: activeTransactions, wallets: activeWallets },
                  totals,
                  walletBalances
                )
              }
              onExportBackup={() => exportBackupJSON(state)}
              onImportBackup={importBackup}
              onClearDemo={clearDemoData}
              onLogout={() => {
                if (cloud.authUser) {
                  void cloud.signOutCloudAccount();
                }
                logout();
              }}
              onDeleteAccount={() => {
                if (cloud.authUser) {
                  void cloud.signOutCloudAccount();
                }
                setAppLocked(false);
                deleteAccount();
              }}
            />
          )}
        </main>
      </div>

      {/* BOLD Mobile 5-Slot Bottom Navigation: Beranda | Riwayat | (+) Catat | Dompet | Profil */}
      <nav
        aria-label="Main navigation"
        className="safe-bottom fixed bottom-0 left-0 right-0 z-30 border-t border-[#E5E5E0] bg-white/95 backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 items-end px-2 pb-1.5 pt-1.5">
          {/* 1. Beranda */}
          <button
            type="button"
            onClick={() => setTab('home')}
            className={`flex min-h-12 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              tab === 'home' || tab === 'goals' || tab === 'insights'
                ? 'text-[#111111]'
                : 'text-[#666666]'
            }`}
          >
            <span
              className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                tab === 'home' || tab === 'goals' || tab === 'insights' ? 'bg-[#FEF9C3]' : ''
              }`}
            >
              <Home className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>{t.tabHome}</span>
          </button>

          {/* 2. Riwayat */}
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`flex min-h-12 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              tab === 'history' ? 'text-[#111111]' : 'text-[#666666]'
            }`}
          >
            <span
              className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                tab === 'history' ? 'bg-[#FEF9C3]' : ''
              }`}
            >
              <Clock className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>{t.tabHistory}</span>
          </button>

          {/* 3. CENTER (+) CATAT FAB */}
          <div className="flex flex-col items-center justify-end">
            <button
              type="button"
              onClick={() => openAddFlow({ scope: 'personal', type: 'expense' })}
              aria-label={t.add}
              className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full border-4 border-white bg-[#111111] text-[#FACC15] shadow-md transition-transform active:scale-95"
            >
              <Plus className="h-7 w-7 stroke-[2.6]" aria-hidden="true" />
            </button>
          </div>

          {/* 4. Dompet */}
          <button
            type="button"
            onClick={() => setTab('wallets')}
            className={`flex min-h-12 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              tab === 'wallets' ? 'text-[#111111]' : 'text-[#666666]'
            }`}
          >
            <span
              className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                tab === 'wallets' ? 'bg-[#FEF9C3]' : ''
              }`}
            >
              <Wallet className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>{isId ? 'Dompet' : 'Wallets'}</span>
          </button>

          {/* 5. Profil */}
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`flex min-h-12 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              tab === 'profile' || tab === 'family' ? 'text-[#111111]' : 'text-[#666666]'
            }`}
          >
            <span
              className={`relative flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                tab === 'profile' || tab === 'family' ? 'bg-[#FEF9C3]' : ''
              }`}
            >
              <User className="h-5 w-5" aria-hidden="true" />
              {cloud.unreadAlertsCount > 0 && (
                <span className="absolute right-2 top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#C4271B] px-1 text-[9px] font-bold text-white">
                  {cloud.unreadAlertsCount}
                </span>
              )}
            </span>
            <span>{t.tabProfile}</span>
          </button>
        </div>
      </nav>

      {/* Tallyo 4-Step Quick Add Transaction Flow */}
      <AddTransactionFlow
        open={addOpen}
        onClose={() => setAddOpen(false)}
        language={state.language}
        currency={state.currency}
        user={state.user}
        categories={state.categories}
        wallets={activeWallets}
        transactions={activeTransactions}
        hasFamily={Boolean(cloud.family)}
        familyName={cloud.family?.name}
        familyRole={cloud.activeRole}
        defaultBookScope={addDefaultBook}
        initialType={addInitialType}
        initialWalletId={addInitialWalletId}
        childMembers={cloud.childMembers}
        currentUid={cloud.authUser?.uid}
        onSaveFamilyTx={async (payload) => {
          if (!cloud.family || !cloud.authUser) return;
          await cloud.addFamilyTransaction({
            familyId: cloud.family.id,
            familyDoc: cloud.family,
            tx: {
              ...payload,
              createdByUid: cloud.authUser.uid,
              createdByName: cloud.cloudProfile?.fullName || state.user?.fullName || 'Anggota',
            },
          });
        }}
        onSave={addTransaction}
      />

      {/* Fullscreen App Lock Overlay (when PIN Lock is ON) */}
      {state.security.pinLockEnabled && state.security.pinHash && appLocked && (
        <AppLockScreen
          language={state.language}
          security={state.security}
          onUnlock={() => setAppLocked(false)}
          onRecordFailure={recordPinFailure}
          onResetFailures={resetPinFailures}
          onSetDevicePin={setDevicePin}
          onDeleteAllLocalData={() => {
            if (cloud.authUser) {
              void cloud.signOutCloudAccount();
            }
            setAppLocked(false);
            deleteAccount();
          }}
        />
      )}
    </div>
  );
}

export default App;
