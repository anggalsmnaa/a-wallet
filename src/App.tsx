import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Clock, Home, PieChart, Plus, Target, User } from 'lucide-react';
import { usePentyStore } from './store/usePentyStore';
import { useT } from './i18n/translations';
import { exportBackupJSON, exportReportPDF, exportTransactionsCSV } from './utils/exportData';
import { TallyoLogo } from './components/TallyoLogo';
import { PublicDownloadGate } from './components/PublicDownloadGate';
import { AppLockScreen } from './components/AppLockScreen';
import { OnboardingFlow } from './components/OnboardingFlow';
import { AddTransactionFlow } from './components/AddTransactionFlow';
import { HomeScreen } from './screens/HomeScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { GoalsScreen } from './screens/GoalsScreen';
import { InsightsScreen } from './screens/InsightsScreen';
import { ProfileScreen } from './screens/ProfileScreen';

type PentyTab = 'home' | 'history' | 'goals' | 'insights' | 'profile';
const TAB_STORAGE_KEY = 'tallyo:active-tab:v1';
const VALID_TABS: PentyTab[] = ['home', 'history', 'goals', 'insights', 'profile'];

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
  } = usePentyStore();

  const t = useT(state.language);
  const [tab, setTab] = useState<PentyTab>(loadSavedTab);
  const [addOpen, setAddOpen] = useState(false);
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

  const navItems = [
    { id: 'home', label: t.tabHome, Icon: Home },
    { id: 'history', label: t.tabHistory, Icon: Clock },
    { id: 'goals', label: t.tabGoals, Icon: Target },
    { id: 'insights', label: t.tabInsights, Icon: PieChart },
    { id: 'profile', label: t.tabProfile, Icon: User },
  ] as const;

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
          onClick={() => setAddOpen(true)}
          className="mb-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FACC15] text-sm font-bold text-[#111111] transition-colors hover:bg-[#EAB308]"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
          {t.add}
        </button>

        <nav className="space-y-1">
          {navItems.map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex min-h-11 w-full items-center gap-3 rounded-2xl px-3.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#FEF9C3] text-[#111111]'
                    : 'text-[#666666] hover:bg-[#F7F7F5] hover:text-[#111111]'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Container (Mobile full-width / Desktop wide max-w-5xl) */}
      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-1 flex-col bg-white lg:max-w-5xl lg:bg-transparent">
        <main className="safe-top flex-1 px-4 pb-24 lg:px-8 lg:py-6 lg:pb-10">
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
            onToggleHide={toggleHideBalances}
            onOpenAdd={() => setAddOpen(true)}
            onGoTab={setTab}
            onSelectLedger={setActiveLedger}
            onAddLedger={addLedger}
            onUpdateLedger={updateLedger}
            onDeleteLedger={deleteLedger}
            onSetBudget={setMonthlyBudget}
            onSetCategoryBudget={setCategoryBudget}
            onAddWallet={addWallet}
            onUpdateWallet={updateWallet}
            onDeleteWallet={deleteWallet}
            onRestoreWallet={restoreWallet}
            onAddBill={addBill}
            onPayBill={payBill}
            onDeleteBill={deleteBill}
            onRestoreBill={restoreBill}
            onLoadDemo={loadDemoData}
            onClearDemo={clearDemoData}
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
            onUpdateUser={updateUser}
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
            onLogout={logout}
            onDeleteAccount={() => {
              setAppLocked(false);
              deleteAccount();
            }}
          />
        )}
        </main>
      </div>

      {/* Mobile 5-Tab Bottom Navigation Bar (hidden on lg+ where desktop sidebar is shown) */}
      <nav
        aria-label="Main navigation"
        className="safe-bottom fixed bottom-0 left-0 right-0 z-30 border-t border-[#E5E5E0] bg-white/95 backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 items-center px-2 pt-1.5">
          {navItems.map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex min-h-12 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                  active ? 'text-[#111111]' : 'text-[#666666]'
                }`}
              >
                <span
                  className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${
                    active ? 'bg-[#FEF9C3]' : ''
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>{label}</span>
              </button>
            );
          })}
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
            setAppLocked(false);
            deleteAccount();
          }}
        />
      )}
    </div>
  );
}

export default App;
