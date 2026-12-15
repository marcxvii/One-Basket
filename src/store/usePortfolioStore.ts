import { create } from 'zustand';
import type {
  MarketAsset,
  MarketSignals,
  OtcFundNavQuote,
  PriceFeed,
} from '../types/market';
import type {
  Account,
  AccountPlatformType,
  AssetSnapshot,
  BackupPayload,
  DcaExecution,
  DcaPlan,
  Holding,
  TargetAllocation,
  TradeRule,
} from '../types/portfolio';
import { storageService } from '../services/storage';
import { loadPriceFeed, type PriceSource } from '../services/market/priceService';
import {
  fetchOfficialOtcFundNavBatch,
  normalizeOtcCode,
} from '../services/market/otcNavService';
import { fetchLiveMarketSignals } from '../services/market/signalService';
import { createDemoHoldings } from '../domain/demoData';
import { executeDueDcaPlans, reconcileDcaHoldings } from '../domain/dca';
import { mergePriceFeedWithCustomAssets } from '../domain/customAssets';
import { getFxRate } from '../domain/valuation';
import { generateId } from '../utils/format';

export type ActiveTab = 'dashboard' | 'analytics' | 'holdings' | 'settings';

interface PortfolioState {
  initialized: boolean;
  loading: boolean;
  error: string | null;
  activeTab: ActiveTab;
  quickAddOpen: boolean;

  rawPriceFeed: PriceFeed | null;
  priceFeed: PriceFeed | null;
  priceSource: PriceSource | null;
  customAssets: MarketAsset[];
  tradeRules: TradeRule[];
  liveOtcNavs: Record<string, OtcFundNavQuote>;
  liveSignals: MarketSignals | null;

  accounts: Account[];
  holdings: Holding[];
  targets: TargetAllocation[];
  snapshots: AssetSnapshot[];
  dcaPlans: DcaPlan[];
  dcaExecutions: DcaExecution[];
  dcaAutoNotice: string | null;

  setActiveTab: (tab: ActiveTab) => void;
  setQuickAddOpen: (open: boolean) => void;
  bootstrap: () => Promise<void>;
  refreshPrices: () => Promise<void>;

  addAccount: (name: string, platformType: AccountPlatformType) => Promise<Account>;
  renameAccount: (id: string, name: string, platformType: AccountPlatformType) => Promise<void>;
  deleteAccount: (id: string) => Promise<void>;

  upsertHolding: (holding: Holding) => Promise<void>;
  deleteHolding: (id: string) => Promise<void>;
  loadDemoData: () => Promise<void>;
  clearAllHoldings: () => Promise<void>;

  saveTargets: (targets: TargetAllocation[]) => Promise<void>;
  saveCustomAsset: (asset: MarketAsset) => Promise<void>;
  deleteCustomAsset: (assetId: string) => Promise<void>;
  saveTradeRule: (rule: TradeRule) => Promise<void>;
  toggleTradeRule: (ruleId: string, enabled: boolean) => Promise<void>;
  deleteTradeRule: (ruleId: string) => Promise<void>;
  saveLiveOtcNav: (quote: OtcFundNavQuote) => Promise<void>;
  syncHeldOtcNavs: (forceAll?: boolean) => Promise<void>;
  refreshMarketSignals: () => Promise<void>;
  recordTodaySnapshot: (totalValueCny: number, dailyPnlCny: number) => Promise<void>;
  saveDcaPlan: (plan: DcaPlan) => Promise<void>;
  toggleDcaPlan: (planId: string, enabled: boolean) => Promise<void>;
  deleteDcaPlan: (planId: string) => Promise<void>;
  revertDcaExecution: (executionId: string) => Promise<void>;
  dismissDcaNotice: () => void;
  exportBackup: () => Promise<BackupPayload>;
  importBackup: (payload: BackupPayload) => Promise<void>;
}

export const usePortfolioStore = create<PortfolioState>((set, get) => ({
  initialized: false,
  loading: true,
  error: null,
  activeTab: 'dashboard',
  quickAddOpen: false,

  rawPriceFeed: null,
  priceFeed: null,
  priceSource: null,
  customAssets: [],
  tradeRules: [],
  liveOtcNavs: {},
  liveSignals: null,

  accounts: [],
  holdings: [],
  targets: [],
  snapshots: [],
  dcaPlans: [],
  dcaExecutions: [],
  dcaAutoNotice: null,

  setActiveTab: (tab) => set({ activeTab: tab }),
  setQuickAddOpen: (open) => set({ quickAddOpen: open }),

  bootstrap: async () => {
    set({ loading: true, error: null });
    try {
      const [snapshot, priceRes, cachedOtcNavs] = await Promise.all([
        storageService.loadAll(),
        loadPriceFeed(),
        storageService.getCachedOtcNavs().catch(() => ({})),
      ]);

      // Automatically catch up any due daily/weekly DCA plans locally
      let accounts = snapshot.accounts;
      let holdings = snapshot.holdings;
      let targets = snapshot.targets;
      let snapshots = snapshot.snapshots;
      let dcaPlans = snapshot.dcaPlans;
      let dcaExecutions = snapshot.dcaExecutions;
      const customAssets = snapshot.customAssets;
      const tradeRules = snapshot.tradeRules;
      const mergedFeed = mergePriceFeedWithCustomAssets(
        priceRes.feed,
        customAssets,
        cachedOtcNavs
      );
      let dcaAutoNotice: string | null = null;

      // Reconcile duplicate zero-share holdings & orphaned DCA shells before catch-up
      if (holdings.length > 0) {
        const reconciled = reconcileDcaHoldings(holdings, dcaPlans, dcaExecutions);
        if (reconciled.hasChanges) {
          await storageService.cleanupDcaHoldings(
            reconciled.deletedHoldingIds,
            reconciled.updatedPlans,
            reconciled.updatedExecutions
          );
          const cleaned = await storageService.loadAll();
          accounts = cleaned.accounts;
          holdings = cleaned.holdings;
          targets = cleaned.targets;
          snapshots = cleaned.snapshots;
          dcaPlans = cleaned.dcaPlans;
          dcaExecutions = cleaned.dcaExecutions;
        }
      }

      if (dcaPlans.length > 0 && holdings.length > 0) {
        const batch = executeDueDcaPlans(
          dcaPlans,
          holdings,
          dcaExecutions,
          mergedFeed
        );
        if (batch.newExecutions.length > 0) {
          await storageService.applyDcaBatch(
            batch.updatedHoldings,
            batch.updatedPlans,
            batch.newExecutions
          );
          const refreshed = await storageService.loadAll();
          accounts = refreshed.accounts;
          holdings = refreshed.holdings;
          targets = refreshed.targets;
          snapshots = refreshed.snapshots;
          dcaPlans = refreshed.dcaPlans;
          dcaExecutions = refreshed.dcaExecutions;

          const totalAmt = batch.newExecutions.reduce(
            (sum, e) => sum + e.amountCny,
            0
          );
          dcaAutoNotice = `已自动入账 ${batch.newExecutions.length} 笔定投，共 ¥${totalAmt.toFixed(0)}`;
        }
      }

      set({
        initialized: true,
        loading: false,
        accounts,
        holdings,
        targets,
        snapshots,
        dcaPlans,
        dcaExecutions,
        customAssets,
        tradeRules,
        liveOtcNavs: cachedOtcNavs,
        dcaAutoNotice,
        rawPriceFeed: priceRes.feed,
        priceFeed: mergedFeed,
        priceSource: priceRes.source,
      });

      // Silently fetch official daily NAVs & live VIX/futures signals in background
      void get().syncHeldOtcNavs(false);
      void get().refreshMarketSignals();
    } catch (err) {
      set({
        loading: false,
        error: err instanceof Error ? err.message : '初始化失败',
      });
    }
  },

  refreshPrices: async () => {
    try {
      const priceRes = await loadPriceFeed();
      const { customAssets, liveOtcNavs, liveSignals } = get();
      set({
        rawPriceFeed: priceRes.feed,
        priceFeed: mergePriceFeedWithCustomAssets(
          priceRes.feed,
          customAssets,
          liveOtcNavs,
          liveSignals
        ),
        priceSource: priceRes.source,
        error: null,
      });
      await Promise.all([
        get().syncHeldOtcNavs(true),
        get().refreshMarketSignals(),
      ]);
    } catch (err) {
      set({ error: err instanceof Error ? err.message : '行情刷新失败' });
    }
  },

  addAccount: async (name, platformType) => {
    const accounts = get().accounts;
    const maxSort = accounts.reduce((m, a) => Math.max(m, a.sortOrder), 0);
    const next: Account = {
      id: generateId('acc'),
      name: name.trim(),
      platformType,
      sortOrder: maxSort + 1,
      createdAt: new Date().toISOString(),
    };
    await storageService.upsertAccount(next);
    set({ accounts: [...accounts, next] });
    return next;
  },

  renameAccount: async (id, name, platformType) => {
    const accounts = get().accounts;
    const target = accounts.find((a) => a.id === id);
    if (!target) return;
    const updated: Account = { ...target, name: name.trim(), platformType };
    await storageService.upsertAccount(updated);
    set({ accounts: accounts.map((a) => (a.id === id ? updated : a)) });
  },

  deleteAccount: async (id) => {
    await storageService.deleteAccount(id);
    set({
      accounts: get().accounts.filter((a) => a.id !== id),
      holdings: get().holdings.filter((h) => h.accountId !== id),
    });
  },

  upsertHolding: async (holding) => {
    const normalized: Holding = {
      ...holding,
      updatedAt: new Date().toISOString(),
    };
    await storageService.upsertHolding(normalized);
    const existing = get().holdings;
    const exists = existing.some((h) => h.id === normalized.id);
    set({
      holdings: exists
        ? existing.map((h) => (h.id === normalized.id ? normalized : h))
        : [...existing, normalized],
    });
  },

  deleteHolding: async (id) => {
    await storageService.deleteHolding(id);
    set({ holdings: get().holdings.filter((h) => h.id !== id) });
  },

  loadDemoData: async () => {
    const feed = get().priceFeed;
    if (!feed) return;
    const demo = createDemoHoldings(feed);
    await storageService.loadDemoHoldings(demo);

    // Seed 14-day smooth demo trend snapshots if none exist yet
    if (get().snapshots.length === 0) {
      const today = new Date();
      const baseValue = 212000;
      const demoSnapshots: AssetSnapshot[] = [];
      const offsets = [-3200, -1800, 900, 2100, 1400, 3500, 4800, 3900, 5600, 7100, 6500, 8400, 9900, 8058];
      for (let i = 0; i < offsets.length; i++) {
        const d = new Date(today);
        d.setDate(today.getDate() - (offsets.length - 1 - i));
        const val = baseValue + offsets[i];
        const prev = i > 0 ? baseValue + offsets[i - 1] : val;
        demoSnapshots.push({
          date: d.toISOString().slice(0, 10),
          totalValueCny: Number(val.toFixed(2)),
          dailyPnlCny: Number((val - prev).toFixed(2)),
        });
      }
      await storageService.saveSnapshotsBulk(demoSnapshots);
    }

    const snapshot = await storageService.loadAll();
    set({
      accounts: snapshot.accounts,
      holdings: snapshot.holdings,
      targets: snapshot.targets,
      snapshots: snapshot.snapshots,
    });
  },

  clearAllHoldings: async () => {
    await storageService.clearAllHoldings();
    set({
      holdings: [],
      snapshots: [],
      dcaPlans: [],
      dcaExecutions: [],
      dcaAutoNotice: null,
    });
  },

  saveTargets: async (targets) => {
    await storageService.saveTargets(targets);
    set({ targets });
  },

  saveCustomAsset: async (asset) => {
    const normalized: MarketAsset = { ...asset, isCustom: true };
    await storageService.upsertCustomAsset(normalized);
    const existing = get().customAssets;
    const exists = existing.some((a) => a.id === normalized.id);
    const nextCustomAssets = exists
      ? existing.map((a) => (a.id === normalized.id ? normalized : a))
      : [...existing, normalized];
    const rawFeed = get().rawPriceFeed;
    const liveOtcNavs = get().liveOtcNavs;
    set({
      customAssets: nextCustomAssets,
      priceFeed: rawFeed
        ? mergePriceFeedWithCustomAssets(rawFeed, nextCustomAssets, liveOtcNavs)
        : get().priceFeed,
    });
  },

  deleteCustomAsset: async (assetId) => {
    await storageService.deleteCustomAsset(assetId);
    const nextCustomAssets = get().customAssets.filter((a) => a.id !== assetId);
    const rawFeed = get().rawPriceFeed;
    const { liveOtcNavs, liveSignals } = get();
    set({
      customAssets: nextCustomAssets,
      priceFeed: rawFeed
        ? mergePriceFeedWithCustomAssets(rawFeed, nextCustomAssets, liveOtcNavs, liveSignals)
        : get().priceFeed,
    });
  },

  saveTradeRule: async (rule) => {
    await storageService.upsertTradeRule(rule);
    const existing = get().tradeRules;
    const exists = existing.some((r) => r.id === rule.id);
    set({
      tradeRules: exists
        ? existing.map((r) => (r.id === rule.id ? rule : r))
        : [...existing, rule],
    });
  },

  toggleTradeRule: async (ruleId, enabled) => {
    const target = get().tradeRules.find((r) => r.id === ruleId);
    if (!target) return;
    await get().saveTradeRule({ ...target, enabled });
  },

  deleteTradeRule: async (ruleId) => {
    await storageService.deleteTradeRule(ruleId);
    set({ tradeRules: get().tradeRules.filter((r) => r.id !== ruleId) });
  },

  refreshMarketSignals: async () => {
    const fetched = await fetchLiveMarketSignals();
    if (!fetched) return;
    const { rawPriceFeed, customAssets, liveOtcNavs, liveSignals } = get();
    const mergedSignals: MarketSignals = { ...(liveSignals ?? {}), ...fetched };
    set({
      liveSignals: mergedSignals,
      priceFeed: rawPriceFeed
        ? mergePriceFeedWithCustomAssets(
            rawPriceFeed,
            customAssets,
            liveOtcNavs,
            mergedSignals
          )
        : get().priceFeed,
    });
  },

  saveLiveOtcNav: async (quote) => {
    const code = normalizeOtcCode(quote.code);
    if (!code || !(quote.nav > 0)) return;
    const nextLive = { ...get().liveOtcNavs, [code]: { ...quote, code, isLive: true } };
    await storageService.saveCachedOtcNavs(nextLive);
    const { rawPriceFeed, customAssets, liveSignals } = get();
    set({
      liveOtcNavs: nextLive,
      priceFeed: rawPriceFeed
        ? mergePriceFeedWithCustomAssets(rawPriceFeed, customAssets, nextLive, liveSignals)
        : get().priceFeed,
    });
  },

  syncHeldOtcNavs: async (forceAll = false) => {
    const { holdings, priceFeed, rawPriceFeed, customAssets, liveOtcNavs } = get();
    if (!priceFeed || holdings.length === 0) return;

    const today = new Date().toISOString().slice(0, 10);
    const targets = holdings
      .filter((h) => h.kind === 'otc_fund' && normalizeOtcCode(h.code))
      .filter((h) => {
        if (forceAll) return true;
        const code = normalizeOtcCode(h.code)!;
        const existing = priceFeed.otcNavs?.[code];
        return !existing || !(existing.nav > 0) || existing.navDate < today;
      })
      .map((h) => ({
        code: normalizeOtcCode(h.code)!,
        benchmarkId: h.benchmarkId,
        name: h.name,
      }));

    if (targets.length === 0) return;

    const fetched = await fetchOfficialOtcFundNavBatch(targets);
    if (Object.keys(fetched).length === 0) return;

    const nextLive = { ...liveOtcNavs, ...fetched };
    await storageService.saveCachedOtcNavs(nextLive);
    const base = rawPriceFeed ?? get().rawPriceFeed;
    if (base) {
      set({
        liveOtcNavs: nextLive,
        priceFeed: mergePriceFeedWithCustomAssets(
          base,
          customAssets,
          nextLive,
          get().liveSignals
        ),
      });
    }
  },

  saveDcaPlan: async (plan) => {
    await storageService.upsertDcaPlan(plan);
    const feed = get().priceFeed;
    let fresh = await storageService.loadAll();

    // Clean up any duplicate/orphaned zero-share holdings (e.g. if plan switched target holding)
    const reconciled = reconcileDcaHoldings(
      fresh.holdings,
      fresh.dcaPlans,
      fresh.dcaExecutions
    );
    if (reconciled.hasChanges) {
      await storageService.cleanupDcaHoldings(
        reconciled.deletedHoldingIds,
        reconciled.updatedPlans,
        reconciled.updatedExecutions
      );
      fresh = await storageService.loadAll();
    }

    let notice = get().dcaAutoNotice;
    if (feed && plan.enabled) {
      const batch = executeDueDcaPlans(
        fresh.dcaPlans,
        fresh.holdings,
        fresh.dcaExecutions,
        feed
      );
      if (batch.newExecutions.length > 0) {
        await storageService.applyDcaBatch(
          batch.updatedHoldings,
          batch.updatedPlans,
          batch.newExecutions
        );
        fresh = await storageService.loadAll();
        const totalAmt = batch.newExecutions.reduce(
          (sum, e) => sum + e.amountCny,
          0
        );
        notice = `已自动入账 ${batch.newExecutions.length} 笔定投，共 ¥${totalAmt.toFixed(0)}`;
      }
    }

    set({
      holdings: fresh.holdings,
      dcaPlans: fresh.dcaPlans,
      dcaExecutions: fresh.dcaExecutions,
      dcaAutoNotice: notice,
    });
  },

  toggleDcaPlan: async (planId, enabled) => {
    const target = get().dcaPlans.find((p) => p.id === planId);
    if (!target) return;
    await get().saveDcaPlan({ ...target, enabled });
  },

  deleteDcaPlan: async (planId) => {
    await storageService.deleteDcaPlan(planId);
    let fresh = await storageService.loadAll();
    const reconciled = reconcileDcaHoldings(
      fresh.holdings,
      fresh.dcaPlans,
      fresh.dcaExecutions
    );
    if (reconciled.hasChanges) {
      await storageService.cleanupDcaHoldings(
        reconciled.deletedHoldingIds,
        reconciled.updatedPlans,
        reconciled.updatedExecutions
      );
      fresh = await storageService.loadAll();
    }
    set({
      holdings: fresh.holdings,
      dcaPlans: fresh.dcaPlans,
      dcaExecutions: fresh.dcaExecutions,
    });
  },

  revertDcaExecution: async (executionId) => {
    const ex = get().dcaExecutions.find((e) => e.id === executionId);
    const feed = get().priceFeed;
    if (!ex || !feed) return;

    const updatedHoldings: Holding[] = [];
    const nowIso = new Date().toISOString();

    const target = get().holdings.find((h) => h.id === ex.targetHoldingId);
    if (target) {
      updatedHoldings.push({
        ...target,
        shares: Number(Math.max(0, target.shares - ex.addedShares).toFixed(6)),
        updatedAt: nowIso,
      });
    }

    if (ex.sourceCashHoldingId) {
      const cash = get().holdings.find((h) => h.id === ex.sourceCashHoldingId);
      if (cash) {
        const cashFx = getFxRate(feed, cash.currency).rate;
        const restoreShares = cashFx > 0 ? ex.amountCny / cashFx : ex.amountCny;
        updatedHoldings.push({
          ...cash,
          shares: Number((cash.shares + restoreShares).toFixed(4)),
          updatedAt: nowIso,
        });
      }
    }

    await storageService.revertDcaExecution(executionId, updatedHoldings);
    const fresh = await storageService.loadAll();
    set({
      holdings: fresh.holdings,
      dcaExecutions: fresh.dcaExecutions,
    });
  },

  dismissDcaNotice: () => set({ dcaAutoNotice: null }),

  recordTodaySnapshot: async (totalValueCny, dailyPnlCny) => {
    if (!Number.isFinite(totalValueCny) || totalValueCny <= 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const roundedTotal = Number(totalValueCny.toFixed(2));
    const roundedPnl = Number(dailyPnlCny.toFixed(2));
    const existing = get().snapshots;
    const prevToday = existing.find((s) => s.date === today);
    if (
      prevToday &&
      Math.abs(prevToday.totalValueCny - roundedTotal) < 0.01 &&
      Math.abs(prevToday.dailyPnlCny - roundedPnl) < 0.01
    ) {
      return;
    }
    const nextItem: AssetSnapshot = {
      date: today,
      totalValueCny: roundedTotal,
      dailyPnlCny: roundedPnl,
    };
    await storageService.saveSnapshot(nextItem);
    const updated = prevToday
      ? existing.map((s) => (s.date === today ? nextItem : s))
      : [...existing, nextItem].sort((a, b) => a.date.localeCompare(b.date));
    set({ snapshots: updated });
  },

  exportBackup: async () => {
    return storageService.exportBackup();
  },

  importBackup: async (payload) => {
    await storageService.importBackup(payload);
    let snapshot = await storageService.loadAll();
    const reconciled = reconcileDcaHoldings(
      snapshot.holdings,
      snapshot.dcaPlans,
      snapshot.dcaExecutions
    );
    if (reconciled.hasChanges) {
      await storageService.cleanupDcaHoldings(
        reconciled.deletedHoldingIds,
        reconciled.updatedPlans,
        reconciled.updatedExecutions
      );
      snapshot = await storageService.loadAll();
    }
    const rawFeed = get().rawPriceFeed;
    const liveOtcNavs = get().liveOtcNavs;
    set({
      accounts: snapshot.accounts,
      holdings: snapshot.holdings,
      targets: snapshot.targets,
      snapshots: snapshot.snapshots,
      dcaPlans: snapshot.dcaPlans,
      dcaExecutions: snapshot.dcaExecutions,
      customAssets: snapshot.customAssets,
      tradeRules: snapshot.tradeRules,
      priceFeed: rawFeed
        ? mergePriceFeedWithCustomAssets(
            rawFeed,
            snapshot.customAssets,
            liveOtcNavs,
            get().liveSignals
          )
        : get().priceFeed,
      dcaAutoNotice: null,
    });
    void get().syncHeldOtcNavs(false);
  },
}));
