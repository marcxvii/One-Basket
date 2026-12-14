import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePortfolioStore } from './store/usePortfolioStore';
import { computePortfolioSummary } from './domain/valuation';
import type { Account, AccountPlatformType } from './types/portfolio';
import { AppShell } from './components/layout/AppShell';
import { OnboardingFlow } from './components/onboarding/OnboardingFlow';
import { HoldingFormModal } from './components/holdings/HoldingFormModal';
import { DashboardPage } from './pages/DashboardPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { HoldingsPage } from './pages/HoldingsPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const {
    initialized,
    loading,
    error,
    activeTab,
    quickAddOpen,
    priceFeed,
    priceSource,
    accounts,
    holdings,
    targets,
    snapshots,
    dcaPlans,
    dcaExecutions,
    customAssets,
    dcaAutoNotice,
    setActiveTab,
    setQuickAddOpen,
    bootstrap,
    refreshPrices,
    addAccount,
    deleteAccount,
    upsertHolding,
    deleteHolding,
    loadDemoData,
    clearAllHoldings,
    saveTargets,
    saveCustomAsset,
    deleteCustomAsset,
    recordTodaySnapshot,
    saveDcaPlan,
    toggleDcaPlan,
    deleteDcaPlan,
    revertDcaExecution,
    dismissDcaNotice,
    exportBackup,
    importBackup,
  } = usePortfolioStore();

  const [inOnboarding, setInOnboarding] = useState<boolean>(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState<boolean>(false);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (initialized && holdings.length === 0 && !onboardingDismissed) {
      setInOnboarding(true);
    }
  }, [initialized, holdings.length, onboardingDismissed]);

  const showOnboarding =
    inOnboarding || (!onboardingDismissed && holdings.length === 0);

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

  // Silently persist today's local net-worth snapshot whenever holdings/prices settle
  useEffect(() => {
    if (initialized && summary && holdings.length > 0 && summary.totalValueCny > 0) {
      void recordTodaySnapshot(summary.totalValueCny, summary.dailyPnlCny);
    }
  }, [initialized, summary, holdings.length, recordTodaySnapshot]);

  if (loading && !initialized) {
    return (
      <div className="min-h-screen bg-[#f9fafb] flex items-center justify-center text-xs text-[#667085]">
        正在加载一篮子 One Basket...
      </div>
    );
  }

  if (error || !priceFeed || !summary) {
    return (
      <div className="min-h-screen bg-[#f9fafb] flex items-center justify-center p-4">
        <div className="paychain-card rounded-[20px] p-6 max-w-sm w-full text-center space-y-3">
          <div className="text-sm font-semibold text-[#101828]">数据加载失败</div>
          <p className="text-xs text-[#667085]">{error ?? '未能加载静态行情文件'}</p>
          <button
            type="button"
            onClick={() => void bootstrap()}
            className="px-5 py-2.5 rounded-xl bg-[#6172f3] text-white text-xs font-semibold hover:bg-[#4a5ce2] cursor-pointer"
          >
            重试
          </button>
        </div>
      </div>
    );
  }

  if (showOnboarding) {
    return (
      <OnboardingFlow
        accounts={accounts}
        feed={priceFeed}
        onEnsureAccount={handleEnsureAccount}
        onSaveHolding={upsertHolding}
        onLoadDemo={loadDemoData}
        onImportBackup={importBackup}
        onFinish={() => {
          setOnboardingDismissed(true);
          setInOnboarding(false);
        }}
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
          dcaPlans={dcaPlans}
          hasHoldings={holdings.length > 0}
          onQuickAdd={() => setQuickAddOpen(true)}
          onGoAnalytics={() => setActiveTab('analytics')}
          onGoHoldings={() => setActiveTab('holdings')}
          onGoSettings={() => setActiveTab('settings')}
          onRefreshPrices={() => void refreshPrices()}
          onLoadDemo={() => void loadDemoData()}
        />
      )}

      {activeTab === 'analytics' && (
        <AnalyticsPage
          summary={summary}
          snapshots={snapshots}
          dcaExecutions={dcaExecutions}
          onGoSettings={() => setActiveTab('settings')}
        />
      )}

      {activeTab === 'holdings' && (
        <HoldingsPage
          summary={summary}
          accounts={accounts}
          feed={priceFeed}
          dcaPlans={dcaPlans}
          dcaExecutions={dcaExecutions}
          dcaAutoNotice={dcaAutoNotice}
          onDismissDcaNotice={dismissDcaNotice}
          onSaveDcaPlan={saveDcaPlan}
          onToggleDcaPlan={toggleDcaPlan}
          onDeleteDcaPlan={deleteDcaPlan}
          onRevertDcaExecution={revertDcaExecution}
          onEnsureAccount={handleEnsureAccount}
          onUpsertHolding={upsertHolding}
          onDeleteHolding={deleteHolding}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsPage
          accounts={accounts}
          holdingsCount={holdings.length}
          usedAssetIds={
            new Set(
              holdings
                .map((h) => h.assetId)
                .filter((id): id is string => Boolean(id))
            )
          }
          customAssets={customAssets}
          targets={targets}
          feed={priceFeed}
          onSaveTargets={saveTargets}
          onSaveCustomAsset={saveCustomAsset}
          onDeleteCustomAsset={deleteCustomAsset}
          onAddAccount={addAccount}
          onDeleteAccount={deleteAccount}
          onExportBackup={exportBackup}
          onImportBackup={importBackup}
          onLoadDemo={loadDemoData}
          onClearHoldings={async () => {
            await clearAllHoldings();
            setOnboardingDismissed(false);
            setInOnboarding(true);
          }}
          onOpenOnboarding={() => setInOnboarding(true)}
        />
      )}

      {/* Global Quick Add Holding Modal triggered from the Paychain center '+' FAB */}
      {quickAddOpen && (
        <HoldingFormModal
          accounts={accounts}
          feed={priceFeed}
          onEnsureAccount={handleEnsureAccount}
          onClose={() => setQuickAddOpen(false)}
          onSave={upsertHolding}
        />
      )}
    </AppShell>
  );
}

export default App;
