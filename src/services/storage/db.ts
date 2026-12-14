import Dexie, { type EntityTable } from 'dexie';
import type { MarketAsset } from '../../types/market';
import type {
  Account,
  AssetSnapshot,
  DcaExecution,
  DcaPlan,
  Holding,
  TargetAllocation,
  TradeRule,
} from '../../types/portfolio';

export interface MetaRecord {
  key: string;
  value: unknown;
  updatedAt: string;
}

class OneBasketDB extends Dexie {
  accounts!: EntityTable<Account, 'id'>;
  holdings!: EntityTable<Holding, 'id'>;
  targets!: EntityTable<TargetAllocation, 'benchmarkId'>;
  snapshots!: EntityTable<AssetSnapshot, 'date'>;
  dcaPlans!: EntityTable<DcaPlan, 'id'>;
  dcaExecutions!: EntityTable<DcaExecution, 'id'>;
  customAssets!: EntityTable<MarketAsset, 'id'>;
  tradeRules!: EntityTable<TradeRule, 'id'>;
  meta!: EntityTable<MetaRecord, 'key'>;

  constructor() {
    super('OneBasketLocalDB');
    this.version(1).stores({
      accounts: 'id, sortOrder, platformType',
      holdings: 'id, accountId, kind, benchmarkId, assetId',
      targets: 'benchmarkId',
      meta: 'key',
    });
    this.version(2).stores({
      accounts: 'id, sortOrder, platformType',
      holdings: 'id, accountId, kind, benchmarkId, assetId',
      targets: 'benchmarkId',
      snapshots: 'date',
      meta: 'key',
    });
    this.version(3).stores({
      accounts: 'id, sortOrder, platformType',
      holdings: 'id, accountId, kind, benchmarkId, assetId',
      targets: 'benchmarkId',
      snapshots: 'date',
      dcaPlans: 'id, targetHoldingId, enabled',
      dcaExecutions: 'id, planId, date, targetHoldingId, benchmarkId',
      meta: 'key',
    });
    this.version(4).stores({
      accounts: 'id, sortOrder, platformType',
      holdings: 'id, accountId, kind, benchmarkId, assetId',
      targets: 'benchmarkId',
      snapshots: 'date',
      dcaPlans: 'id, targetHoldingId, enabled',
      dcaExecutions: 'id, planId, date, targetHoldingId, benchmarkId',
      customAssets: 'id, code, venue, benchmarkId',
      meta: 'key',
    });
    this.version(5).stores({
      accounts: 'id, sortOrder, platformType',
      holdings: 'id, accountId, kind, benchmarkId, assetId',
      targets: 'benchmarkId',
      snapshots: 'date',
      dcaPlans: 'id, targetHoldingId, enabled',
      dcaExecutions: 'id, planId, date, targetHoldingId, benchmarkId',
      customAssets: 'id, code, venue, benchmarkId',
      tradeRules: 'id, side, enabled, benchmarkId',
      meta: 'key',
    });
  }
}

export const db = new OneBasketDB();
