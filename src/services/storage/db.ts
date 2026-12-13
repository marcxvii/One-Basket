import Dexie, { type EntityTable } from 'dexie';
import type { Account, Holding, TargetAllocation } from '../../types/portfolio';

export interface MetaRecord {
  key: string;
  value: unknown;
  updatedAt: string;
}

class OneBasketDB extends Dexie {
  accounts!: EntityTable<Account, 'id'>;
  holdings!: EntityTable<Holding, 'id'>;
  targets!: EntityTable<TargetAllocation, 'benchmarkId'>;
  meta!: EntityTable<MetaRecord, 'key'>;

  constructor() {
    super('OneBasketLocalDB');
    this.version(1).stores({
      accounts: 'id, sortOrder, platformType',
      holdings: 'id, accountId, kind, benchmarkId, assetId',
      targets: 'benchmarkId',
      meta: 'key',
    });
  }
}

export const db = new OneBasketDB();
