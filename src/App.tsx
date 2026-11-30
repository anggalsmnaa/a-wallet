import { useEffect, useState } from 'react';
import { Clock, Home, PieChart, Target, User } from 'lucide-react';
import { usePentyStore } from './store/usePentyStore';
import { useT } from './i18n/translations';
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
    totals,
    hasDemoData,
    setLanguage,
    setCurrency,
    completeOnboarding,
    updateUser,
    logout,
    toggleHideBalances,
    setMonthlyBudget,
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

  if (!state.onboardingDone) {
    return (
      <OnboardingFlow
        language={state.language}
        existingUser={state.user}
        onSelectLanguage={setLanguage}
        onComplete={completeOnboarding}
      />
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col bg-white text-[#111111]">
      <main className="safe-top flex-1 px-4 pb-24">
        {tab === 'home' && (
          <HomeScreen
            language={state.language}
            currency={state.currency}
            user={state.user}
            balance={totals.balance}
            monthlyBudget={state.monthlyBudget}
            hideBalances={state.hideBalances}
            hasDemoData={hasDemoData}
            categories={state.categories}
            transactions={state.transactions}
            goals={state.goals}
            onToggleHide={toggleHideBalances}
            onOpenAdd={() => setAddOpen(true)}
            onGoTab={setTab}
            onSetBudget={setMonthlyBudget}
            onLoadDemo={loadDemoData}
            onClearDemo={clearDemoData}
          />
        )}

        {tab === 'history' && (
          <HistoryScreen
            language={state.language}
            currency={state.currency}
            hideBalances={state.hideBalances}
            categories={state.categories}
            transactions={state.transactions}
            onUpdateTransaction={updateTransaction}
            onDeleteTransaction={deleteTransaction}
            onRestoreTransaction={restoreTransaction}
          />
        )}

        {tab === 'goals' && (
          <GoalsScreen
            language={state.language}
            currency={state.currency}
            hideBalances={state.hideBalances}
            goals={state.goals}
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
            hideBalances={state.hideBalances}
            categories={state.categories}
            transactions={state.transactions}
          />
        )}

        {tab === 'profile' && (
          <ProfileScreen
            language={state.language}
            currency={state.currency}
            user={state.user}
            monthlyBudget={state.monthlyBudget}
            transactionCount={state.transactions.length}
            goalCount={state.goals.length}
            hasDemoData={hasDemoData}
            onUpdateUser={updateUser}
            onChangeLanguage={(lang) => setLanguage(lang, state.transactions.length === 0)}
            onChangeCurrency={setCurrency}
            onSetBudget={setMonthlyBudget}
            onClearDemo={clearDemoData}
            onLogout={logout}
          />
        )}
      </main>

      {/* Penty 5-Tab Bottom Navigation Bar with #FEF9C3 Pill Indicator */}
      <nav
        aria-label="Main navigation"
        className="safe-bottom fixed bottom-0 left-0 right-0 z-30 border-t border-[#E5E5E0] bg-white/95 backdrop-blur-md"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 items-center px-2 pt-1.5">
          {(
            [
              { id: 'home', label: t.tabHome, Icon: Home },
              { id: 'history', label: t.tabHistory, Icon: Clock },
              { id: 'goals', label: t.tabGoals, Icon: Target },
              { id: 'insights', label: t.tabInsights, Icon: PieChart },
              { id: 'profile', label: t.tabProfile, Icon: User },
            ] as const
          ).map(({ id, label, Icon }) => {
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

      {/* Penty 4-Step Quick Add Transaction Flow */}
      <AddTransactionFlow
        open={addOpen}
        onClose={() => setAddOpen(false)}
        language={state.language}
        currency={state.currency}
        categories={state.categories}
        transactions={state.transactions}
        onSave={addTransaction}
      />
    </div>
  );
}

export default App;
