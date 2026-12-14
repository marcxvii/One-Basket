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

export interface OtcFundNavQuote {
  code: string;
  name: string;
  benchmarkId: BenchmarkId;
  /** Official confirmed unit NAV (单位净值 dwjz), never intraday estimate */
  nav: number;
  prevNav: number;
  changePercent: number;
  /** Official NAV date YYYY-MM-DD (净值日期) */
  navDate: string;
  /** True when fetched directly on-device for a user's 6-digit fund code */
  isLive?: boolean;
}

export interface MarketSignalQuote {
  symbol: string;
  name: string;
  value: number;
  prevClose: number;
  changePercent: number;
  updatedAt: string;
}

export interface MarketSignals {
  vix?: MarketSignalQuote;
  esFutures?: MarketSignalQuote;
  nqFutures?: MarketSignalQuote;
}

export interface PriceFeed {
  schemaVersion: 1;
  updatedAt: string;
  fxRates: Record<FxPair, FxRateQuote>;
  benchmarks: Record<BenchmarkId, BenchmarkMeta>;
  assets: MarketAsset[];
  /** Official daily confirmed NAV map keyed by 6-digit OTC fund code */
  otcNavs?: Record<string, OtcFundNavQuote>;
  /** Real-time / latest sentiment & US index futures signals (VIX, ES, NQ) */
  marketSignals?: MarketSignals;
}
