import type { BenchmarkId, Currency, FxPair, MarketAsset } from './market';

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
  /** Optional total invested cost in CNY (auto-derived from user-entered return % and updated by DCA) */
  costBasisCny?: number;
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

export type DcaFrequency = 'workdays' | 'daily' | 'weekly' | 'monthly';

/** Recurring DCA plan (e.g. ¥120 every workday into Nanfang S&P 500, deducted from cash holding) */
export interface DcaPlan {
  id: string;
  targetHoldingId: string;
  /** Optional cash holding to automatically deduct from on each execution */
  sourceCashHoldingId?: string;
  amountCny: number;
  frequency: DcaFrequency;
  /** 1 (Mon) - 7 (Sun), used when frequency === 'weekly' */
  weekday?: number;
  /** 1 - 31, used when frequency === 'monthly' (clamped to month's last day for short months) */
  dayOfMonth?: number;
  /** YYYY-MM-DD inclusive start date */
  startDate: string;
  /** YYYY-MM-DD last date executed */
  lastExecutedDate?: string;
  enabled: boolean;
  createdAt: string;
}

/** Immutable ledger record of each executed DCA contribution */
export interface DcaExecution {
  id: string;
  planId: string;
  /** YYYY-MM-DD */
  date: string;
  targetHoldingId: string;
  targetHoldingName: string;
  benchmarkId: BenchmarkId;
  sourceCashHoldingId?: string;
  amountCny: number;
  addedShares: number;
  unitPriceCny: number;
  executedAt: string;
}

export type TradeRuleSide = 'buy' | 'sell';
export type TradeRuleMetric =
  | 'category_return'
  | 'vix'
  | 'index_price'
  | 'index_change';
export type TradeRuleOperator = 'gte' | 'lte';
export type TradeActionTag =
  | 'all_sell'
  | 'half_sell'
  | 'batch_sell'
  | 'light_buy'
  | 'batch_buy'
  | 'heavy_buy';

export interface TradeRule {
  id: string;
  name: string;
  side: TradeRuleSide;
  metric: TradeRuleMetric;
  benchmarkId?: BenchmarkId;
  operator: TradeRuleOperator;
  /** Percentage points (e.g. -5 for -5%) for return/change, or raw index level for vix/index_price */
  threshold: number;
  actionTag: TradeActionTag;
  /** Blend live US futures (ES/NQ) into projected return for US-linked categories */
  includeFutures?: boolean;
  enabled: boolean;
  note?: string;
  createdAt: string;
}

export interface BackupPayload {
  schemaVersion: 1;
  appName: 'one-basket';
  exportedAt: string;
  accounts: Account[];
  holdings: Holding[];
  targets: TargetAllocation[];
  snapshots?: AssetSnapshot[];
  dcaPlans?: DcaPlan[];
  dcaExecutions?: DcaExecution[];
  customAssets?: MarketAsset[];
  tradeRules?: TradeRule[];
}
