export type Currency = 'CNY' | 'USD' | 'HKD' | 'JPY';

export type FxPair = 'USD/CNY' | 'HKD/CNY' | 'JPY/CNY';

/** 9 Core Asset Categories / Benchmarks */
export type BenchmarkId =
  | 'SPX'
  | 'NDX'
  | 'NDXT'
  | 'N225'
  | 'CSI300'
  | 'CSI500'
  | 'HSTECH'
  | 'GOLD'
  | 'CASH';

export const BENCHMARK_ORDER: BenchmarkId[] = [
  'SPX',
  'NDX',
  'NDXT',
  'N225',
  'CSI300',
  'CSI500',
  'HSTECH',
  'GOLD',
  'CASH',
];

export type MarketAssetType = 'index' | 'etf';
export type MarketVenue = 'US' | 'CN' | 'HK' | 'JP' | 'GLOBAL';

export interface MarketAsset {
  id: string;
  code: string;
  name: string;
  type: MarketAssetType;
  venue: MarketVenue;
  benchmarkId: BenchmarkId;
  currency: Currency;
  price: number;
  prevClose: number;
  changePercent: number;
  asOfDate: string;
  /** True when user-defined locally in IndexedDB */
  isCustom?: boolean;
}

export interface FxRateQuote {
  rate: number;
  prevRate: number;
  changePercent: number;
}

export interface BenchmarkMeta {
  id: BenchmarkId;
  name: string;
  indexAssetId?: string;
  defaultFxPair?: FxPair;
  color: string;
}

export interface PriceFeed {
  schemaVersion: 1;
  updatedAt: string;
  fxRates: Record<FxPair, FxRateQuote>;
  benchmarks: Record<BenchmarkId, BenchmarkMeta>;
  assets: MarketAsset[];
}
