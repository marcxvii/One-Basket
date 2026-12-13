import type { BenchmarkId, Currency, FxPair } from './market';

export type AccountPlatformType =
  | 'alipay'
  | 'jd_finance'
  | 'webank'
  | 'cn_broker'
  | 'fund_company'
  | 'us_broker'
  | 'other';

export interface Account {
  id: string;
  name: string;
  platformType: AccountPlatformType;
  sortOrder: number;
  createdAt: string;
}

/**
 * OTC fund valuation anchor:
 * estimatedNav = anchorNav * (currentBenchmarkPrice / anchorBenchmarkPrice) * fxMultiplier
 * Zero historical roll-forward drift; one-click calibration resets the anchor cleanly.
 */
export interface OtcFundAnchor {
  benchmarkId: BenchmarkId;
  fxAffected: boolean;
  fxPair?: FxPair;
  anchorNav: number;
  anchorBenchmarkPrice: number;
  anchorFxRate: number;
  anchoredAt: string;
}

export type HoldingKind = 'etf' | 'otc_fund' | 'cash';

export interface Holding {
  id: string;
  accountId: string;
  kind: HoldingKind;
  name: string;
  code?: string;
  /** Required when kind === 'etf' */
  assetId?: string;
  /** Required when kind === 'otc_fund' */
  otcAnchor?: OtcFundAnchor;
  benchmarkId: BenchmarkId;
  /** Single source of truth for quantity */
  shares: number;
  currency: Currency;
  note?: string;
  updatedAt: string;
}

export interface TargetAllocation {
  benchmarkId: BenchmarkId;
  targetPercent: number;
}

/** Daily local net-worth snapshot (1 record per YYYY-MM-DD, zero cloud upload) */
export interface AssetSnapshot {
  date: string;
  totalValueCny: number;
  dailyPnlCny: number;
}

export interface BackupPayload {
  schemaVersion: 1;
  appName: 'one-basket';
  exportedAt: string;
  accounts: Account[];
  holdings: Holding[];
  targets: TargetAllocation[];
  snapshots?: AssetSnapshot[];
}
