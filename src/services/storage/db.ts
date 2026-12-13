import Dexie, { type EntityTable } from 'dexie';
import type {
  Account,
  AssetSnapshot,
  Holding,
  TargetAllocation,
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
  }
}

export const db = new OneBasketDB();
