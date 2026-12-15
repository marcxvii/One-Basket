import { db } from './db';
import {
  BENCHMARK_ORDER,
  type MarketAsset,
  type OtcFundNavQuote,
  type PriceFeed,
} from '../../types/market';
import type {
  Account,
  AssetSnapshot,
  BackupPayload,
  DcaExecution,
  DcaPlan,
  Holding,
  TargetAllocation,
  TradeRule,
} from '../../types/portfolio';

const META_KEY_SEEDED = 'initialized_v1';
const META_KEY_CACHED_PRICES = 'cached_price_feed_v1';
const META_KEY_CACHED_OTC_NAVS = 'cached_otc_navs_v1';

export const DEFAULT_ACCOUNTS: Account[] = [
  {
    id: 'acc_alipay',
    name: '支付宝',
    platformType: 'alipay',
    sortOrder: 1,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'acc_cn_broker',
    name: '国内证券账户',
    platformType: 'cn_broker',
    sortOrder: 2,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'acc_us_broker',
    name: '美股券商账户',
    platformType: 'us_broker',
    sortOrder: 3,
    createdAt: new Date().toISOString(),
  },
];

export const DEFAULT_TARGETS: TargetAllocation[] = [
  { benchmarkId: 'SPX', targetPercent: 25 },
  { benchmarkId: 'NDX', targetPercent: 20 },
  { benchmarkId: 'NDXT', targetPercent: 10 },
  { benchmarkId: 'N225', targetPercent: 5 },
  { benchmarkId: 'CSI300', targetPercent: 10 },
  { benchmarkId: 'CSI500', targetPercent: 5 },
  { benchmarkId: 'HSTECH', targetPercent: 10 },
  { benchmarkId: 'GOLD', targetPercent: 10 },
  { benchmarkId: 'CASH', targetPercent: 5 },
];

export interface PortfolioSnapshot {
  accounts: Account[];
  holdings: Holding[];
  targets: TargetAllocation[];
  snapshots: AssetSnapshot[];
  dcaPlans: DcaPlan[];
  dcaExecutions: DcaExecution[];
  customAssets: MarketAsset[];
  tradeRules: TradeRule[];
}

export const storageService = {
  /** Ensure first-time users start with sensible default accounts & target weights */
  async ensureInitialized(): Promise<void> {
    const seeded = await db.meta.get(META_KEY_SEEDED);
    if (seeded) return;

    await db.transaction('rw', db.accounts, db.targets, db.meta, async () => {
      const accountCount = await db.accounts.count();
      if (accountCount === 0) {
        await db.accounts.bulkPut(DEFAULT_ACCOUNTS);
      }
      const targetCount = await db.targets.count();
      if (targetCount === 0) {
        await db.targets.bulkPut(DEFAULT_TARGETS);
      }
      await db.meta.put({
        key: META_KEY_SEEDED,
        value: true,
        updatedAt: new Date().toISOString(),
      });
    });
  },

  async loadAll(): Promise<PortfolioSnapshot> {
    await this.ensureInitialized();
    const [
      accounts,
      holdings,
      rawTargets,
      snapshots,
      dcaPlans,
      dcaExecutions,
      customAssets,
      tradeRules,
    ] = await Promise.all([
      db.accounts.orderBy('sortOrder').toArray(),
      db.holdings.toArray(),
      db.targets.toArray(),
      db.snapshots.orderBy('date').toArray(),
      db.dcaPlans.toArray(),
      db.dcaExecutions.orderBy('date').toArray(),
      db.customAssets.toArray(),
      db.tradeRules.toArray(),
    ]);

    const targetMap = new Map(rawTargets.map((t) => [t.benchmarkId, t.targetPercent]));
    const targets: TargetAllocation[] = BENCHMARK_ORDER.map((benchmarkId) => ({
      benchmarkId,
      targetPercent: targetMap.get(benchmarkId) ?? 0,
    }));

    return {
      accounts,
      holdings,
      targets,
      snapshots,
      dcaPlans,
      dcaExecutions,
      customAssets,
      tradeRules,
    };
  },

  // Accounts
  async upsertAccount(account: Account): Promise<void> {
    await db.accounts.put(account);
  },

  async deleteAccount(accountId: string): Promise<void> {
    await db.transaction('rw', db.accounts, db.holdings, async () => {
      await db.holdings.where('accountId').equals(accountId).delete();
      await db.accounts.delete(accountId);
    });
  },

  // Holdings
  async upsertHolding(holding: Holding): Promise<void> {
    await db.holdings.put(holding);
  },

  async deleteHolding(holdingId: string): Promise<void> {
    await db.holdings.delete(holdingId);
  },

  async loadDemoHoldings(holdings: Holding[]): Promise<void> {
    await db.holdings.bulkPut(holdings);
  },

  // Target Allocations
  async saveTargets(targets: TargetAllocation[]): Promise<void> {
    await db.targets.bulkPut(targets);
  },

  // Price Feed offline cache
  async saveCachedPriceFeed(feed: PriceFeed): Promise<void> {
    await db.meta.put({
      key: META_KEY_CACHED_PRICES,
      value: feed,
      updatedAt: new Date().toISOString(),
    });
  },

  async getCachedPriceFeed(): Promise<PriceFeed | null> {
    const rec = await db.meta.get(META_KEY_CACHED_PRICES);
    return (rec?.value as PriceFeed | undefined) ?? null;
  },

  // Client-fetched official OTC fund NAV cache
  async saveCachedOtcNavs(navs: Record<string, OtcFundNavQuote>): Promise<void> {
    await db.meta.put({
      key: META_KEY_CACHED_OTC_NAVS,
      value: navs,
      updatedAt: new Date().toISOString(),
    });
  },

  async getCachedOtcNavs(): Promise<Record<string, OtcFundNavQuote>> {
    const rec = await db.meta.get(META_KEY_CACHED_OTC_NAVS);
    return (rec?.value as Record<string, OtcFundNavQuote> | undefined) ?? {};
  },

  // Daily Net-Worth Snapshots
  async saveSnapshot(snapshot: AssetSnapshot): Promise<void> {
    await db.snapshots.put(snapshot);
  },

  async saveSnapshotsBulk(snapshots: AssetSnapshot[]): Promise<void> {
    if (snapshots.length > 0) {
      await db.snapshots.bulkPut(snapshots);
    }
  },

  // DCA Plans & Executions
  async upsertDcaPlan(plan: DcaPlan): Promise<void> {
    await db.dcaPlans.put(plan);
  },

  async deleteDcaPlan(planId: string): Promise<void> {
    await db.dcaPlans.delete(planId);
  },

  // Custom local ETFs
  async upsertCustomAsset(asset: MarketAsset): Promise<void> {
    await db.customAssets.put({ ...asset, isCustom: true });
  },

  async deleteCustomAsset(assetId: string): Promise<void> {
    await db.customAssets.delete(assetId);
  },

  // Buy/Sell Strategy Rules
  async upsertTradeRule(rule: TradeRule): Promise<void> {
    await db.tradeRules.put(rule);
  },

  async deleteTradeRule(ruleId: string): Promise<void> {
    await db.tradeRules.delete(ruleId);
  },

  async applyDcaBatch(
    updatedHoldings: Holding[],
    updatedPlans: DcaPlan[],
    newExecutions: DcaExecution[]
  ): Promise<void> {
    await db.transaction(
      'rw',
      [db.holdings, db.dcaPlans, db.dcaExecutions],
      async () => {
        if (updatedHoldings.length > 0) {
          await db.holdings.bulkPut(updatedHoldings);
        }
        if (updatedPlans.length > 0) {
          await db.dcaPlans.bulkPut(updatedPlans);
        }
        if (newExecutions.length > 0) {
          await db.dcaExecutions.bulkPut(newExecutions);
        }
      }
    );
  },

  async cleanupDcaHoldings(
    deletedHoldingIds: string[],
    updatedPlans: DcaPlan[],
    updatedExecutions: DcaExecution[]
  ): Promise<void> {
    await db.transaction(
      'rw',
      [db.holdings, db.dcaPlans, db.dcaExecutions],
      async () => {
        if (updatedPlans.length > 0) {
          await db.dcaPlans.bulkPut(updatedPlans);
        }
        if (updatedExecutions.length > 0) {
          await db.dcaExecutions.bulkPut(updatedExecutions);
        }
        if (deletedHoldingIds.length > 0) {
          await db.holdings.bulkDelete(deletedHoldingIds);
        }
      }
    );
  },

  async revertDcaExecution(
    executionId: string,
    updatedHoldings: Holding[]
  ): Promise<void> {
    await db.transaction('rw', [db.holdings, db.dcaExecutions], async () => {
      if (updatedHoldings.length > 0) {
        await db.holdings.bulkPut(updatedHoldings);
      }
      await db.dcaExecutions.delete(executionId);
    });
  },

  // JSON Backup Export & Import
  async exportBackup(): Promise<BackupPayload> {
    const {
      accounts,
      holdings,
      targets,
      snapshots,
      dcaPlans,
      dcaExecutions,
      customAssets,
      tradeRules,
    } = await this.loadAll();
    return {
      schemaVersion: 1,
      appName: 'one-basket',
      exportedAt: new Date().toISOString(),
      accounts,
      holdings,
      targets,
      snapshots,
      dcaPlans,
      dcaExecutions,
      customAssets,
      tradeRules,
    };
  },

  async importBackup(payload: BackupPayload): Promise<void> {
    if (
      !payload ||
      payload.schemaVersion !== 1 ||
      !Array.isArray(payload.accounts) ||
      !Array.isArray(payload.holdings) ||
      !Array.isArray(payload.targets)
    ) {
      throw new Error('备份文件格式无效或版本不受支持');
    }

    await db.transaction(
      'rw',
      [
        db.accounts,
        db.holdings,
        db.targets,
        db.snapshots,
        db.dcaPlans,
        db.dcaExecutions,
        db.customAssets,
        db.tradeRules,
        db.meta,
      ],
      async () => {
        await db.accounts.clear();
        await db.holdings.clear();
        await db.targets.clear();
        await db.snapshots.clear();
        await db.dcaPlans.clear();
        await db.dcaExecutions.clear();
        await db.customAssets.clear();
        await db.tradeRules.clear();

        if (payload.accounts.length > 0) {
          await db.accounts.bulkPut(payload.accounts);
        }
        if (payload.holdings.length > 0) {
          await db.holdings.bulkPut(payload.holdings);
        }
        if (payload.targets.length > 0) {
          await db.targets.bulkPut(payload.targets);
        }
        if (Array.isArray(payload.snapshots) && payload.snapshots.length > 0) {
          await db.snapshots.bulkPut(payload.snapshots);
        }
        if (Array.isArray(payload.dcaPlans) && payload.dcaPlans.length > 0) {
          await db.dcaPlans.bulkPut(payload.dcaPlans);
        }
        if (
          Array.isArray(payload.dcaExecutions) &&
          payload.dcaExecutions.length > 0
        ) {
          await db.dcaExecutions.bulkPut(payload.dcaExecutions);
        }
        if (Array.isArray(payload.customAssets) && payload.customAssets.length > 0) {
          await db.customAssets.bulkPut(
            payload.customAssets.map((a) => ({ ...a, isCustom: true }))
          );
        }
        if (Array.isArray(payload.tradeRules) && payload.tradeRules.length > 0) {
          await db.tradeRules.bulkPut(payload.tradeRules);
        }
        await db.meta.put({
          key: META_KEY_SEEDED,
          value: true,
          updatedAt: new Date().toISOString(),
        });
      }
    );
  },

  async clearAllHoldings(): Promise<void> {
    await db.transaction(
      'rw',
      [db.holdings, db.snapshots, db.dcaPlans, db.dcaExecutions],
      async () => {
        await db.holdings.clear();
        await db.snapshots.clear();
        await db.dcaPlans.clear();
        await db.dcaExecutions.clear();
      }
    );
  },
};
