import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePortfolioStore } from './store/usePortfolioStore';
import { computePortfolioSummary } from './domain/valuation';
import type { Account, AccountPlatformType } from './types/portfolio';
import { AppShell } from './components/layout/AppShell';
import { OnboardingFlow } from './components/onboarding/OnboardingFlow';
import { DashboardPage } from './pages/DashboardPage';
import { HoldingsPage } from './pages/HoldingsPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const {
    initialized,
    loading,
    error,
    activeTab,
    priceFeed,
    priceSource,
    accounts,
    holdings,
    targets,
    setActiveTab,
    bootstrap,
    addAccount,
    deleteAccount,
    upsertHolding,
    deleteHolding,
    loadDemoData,
    clearAllHoldings,
    saveTargets,
    exportBackup,
    importBackup,
  } = usePortfolioStore();

  const [onboardingActive, setOnboardingActive] = useState<boolean>(false);
  const [onboardingChecked, setOnboardingChecked] = useState<boolean>(false);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Show clean welcome wizard on first open when there are zero holdings
  useEffect(() => {
    if (initialized && !onboardingChecked) {
      setOnboardingActive(holdings.length === 0);
      setOnboardingChecked(true);
    }
  }, [initialized, onboardingChecked, holdings.length]);

  const handleEnsureAccount = useCallback(
    async (name: string, platformType: AccountPlatformType): Promise<Account> => {
      const cleanName = name.trim();
      const existing = usePortfolioStore
        .getState()
        .accounts.find((a) => a.name === cleanName);
      if (existing) return existing;
      return addAccount(cleanName, platformType);
    },
    [addAccount]
  );

  const summary = useMemo(() => {
    if (!priceFeed) return null;
    return computePortfolioSummary(accounts, holdings, targets, priceFeed);
  }, [accounts, holdings, targets, priceFeed]);

  if (loading && !initialized) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-xs text-slate-500">
        正在加载一篮子 One Basket...
      </div>
    );
  }

  if (error || !priceFeed || !summary) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-sm w-full text-center space-y-3">
          <div className="text-sm font-semibold text-slate-900">数据加载失败</div>
          <p className="text-xs text-slate-500">{error ?? '未能加载静态行情文件'}</p>
          <button
            type="button"
            onClick={() => void bootstrap()}
            className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
          >
            重试
          </button>
        </div>
      </div>
    );
  }

  if (onboardingActive) {
    return (
      <OnboardingFlow
        accounts={accounts}
        feed={priceFeed}
        onEnsureAccount={handleEnsureAccount}
        onSaveHolding={upsertHolding}
        onLoadDemo={loadDemoData}
        onImportBackup={importBackup}
        onFinish={() => setOnboardingActive(false)}
      />
    );
  }

  return (
    <AppShell>
      {activeTab === 'dashboard' && (
        <DashboardPage
          summary={summary}
          feed={priceFeed}
          priceSource={priceSource}
          hasHoldings={holdings.length > 0}
          onGoAddHolding={() => setActiveTab('holdings')}
          onGoSettings={() => setActiveTab('settings')}
          onLoadDemo={() => void loadDemoData()}
        />
      )}

      {activeTab === 'holdings' && (
        <HoldingsPage
          summary={summary}
          accounts={accounts}
          feed={priceFeed}
          onEnsureAccount={handleEnsureAccount}
          onUpsertHolding={upsertHolding}
          onDeleteHolding={deleteHolding}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsPage
          accounts={accounts}
          holdingsCount={holdings.length}
          targets={targets}
          feed={priceFeed}
          onSaveTargets={saveTargets}
          onAddAccount={addAccount}
          onDeleteAccount={deleteAccount}
          onExportBackup={exportBackup}
          onImportBackup={importBackup}
          onLoadDemo={loadDemoData}
          onClearHoldings={clearAllHoldings}
        />
      )}
    </AppShell>
  );
}

export default App;
