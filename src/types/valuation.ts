import type { BenchmarkId } from './market';
import type { Account, Holding } from './portfolio';

export interface HoldingValuation {
  holding: Holding;
  unitPrice: number;
  prevUnitPrice: number;
  fxRate: number;
  marketValueCny: number;
  dailyPnlCny: number;
  dailyChangePercent: number;
  /** Optional invested cost basis & cumulative profit/return % */
  costBasisCny?: number;
  profitCny?: number;
  /** Cumulative return in percentage points (e.g. -5.2 means -5.2%) */
  returnPercent?: number;
  priceAsOf?: string;
  /** For OTC funds: 'official' when valued by confirmed daily NAV, 'estimated' when anchored to benchmark */
  navSource?: 'official' | 'estimated';
}

export interface AccountSummary {
  account: Account;
  holdings: HoldingValuation[];
  totalValueCny: number;
  dailyPnlCny: number;
  dailyChangePercent: number;
}

export interface AllocationDeviation {
  benchmarkId: BenchmarkId;
  name: string;
  color: string;
  currentValueCny: number;
  currentPercent: number;
  targetPercent: number;
  deviationPercent: number;
}

export interface RebalanceItem {
  benchmarkId: BenchmarkId;
  name: string;
  color: string;
  currentValueCny: number;
  currentPercent: number;
  targetPercent: number;
  deficitCny: number;
  suggestedBuyCny: number;
  postBuyValueCny: number;
  postBuyPercent: number;
  postDeviationPercent: number;
}

export interface PortfolioSummary {
  totalValueCny: number;
  dailyPnlCny: number;
  dailyChangePercent: number;
  byAccount: AccountSummary[];
  allocations: AllocationDeviation[];
  holdingValuations: HoldingValuation[];
}
