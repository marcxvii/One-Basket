import {
  BENCHMARK_ORDER,
  type BenchmarkId,
  type Currency,
  type FxPair,
  type MarketAsset,
  type PriceFeed,
} from '../types/market';
import type { Account, Holding, OtcFundAnchor, TargetAllocation } from '../types/portfolio';
import type {
  AccountSummary,
  AllocationDeviation,
  HoldingValuation,
  PortfolioSummary,
} from '../types/valuation';

export function getFxRate(feed: PriceFeed, currency: Currency): { rate: number; prevRate: number } {
  if (currency === 'CNY') return { rate: 1, prevRate: 1 };
  const pair: FxPair = `${currency}/CNY` as FxPair;
  const quote = feed.fxRates[pair];
  if (!quote) return { rate: 1, prevRate: 1 };
  return { rate: quote.rate, prevRate: quote.prevRate };
}

export function getFxRateByPair(
  feed: PriceFeed,
  fxPair?: FxPair
): { rate: number; prevRate: number } {
  if (!fxPair) return { rate: 1, prevRate: 1 };
  const quote = feed.fxRates[fxPair];
  if (!quote) return { rate: 1, prevRate: 1 };
  return { rate: quote.rate, prevRate: quote.prevRate };
}

export function findBenchmarkIndexAsset(
  feed: PriceFeed,
  benchmarkId: BenchmarkId
): MarketAsset | undefined {
  const meta = feed.benchmarks[benchmarkId];
  if (!meta?.indexAssetId) return undefined;
  return feed.assets.find((a) => a.id === meta.indexAssetId);
}

/**
 * Create a fresh valuation anchor for an OTC fund mapped to a core benchmark.
 */
export function buildOtcAnchor(
  feed: PriceFeed,
  benchmarkId: BenchmarkId,
  fxAffected: boolean,
  anchorNav: number
): OtcFundAnchor {
  const meta = feed.benchmarks[benchmarkId];
  const indexAsset = findBenchmarkIndexAsset(feed, benchmarkId);
  const fxPair = fxAffected ? meta?.defaultFxPair : undefined;
  const fx = getFxRateByPair(feed, fxPair);

  return {
    benchmarkId,
    fxAffected: Boolean(fxAffected && fxPair),
    fxPair,
    anchorNav: anchorNav > 0 ? anchorNav : 1,
    anchorBenchmarkPrice: indexAsset?.price ?? 1,
    anchorFxRate: fxAffected && fxPair ? fx.rate : 1,
    anchoredAt: new Date().toISOString(),
  };
}

/**
 * Derive total invested costBasisCny from current market value and user-entered return % (e.g. -8.5 for -8.5%).
 */
export function computeCostBasisFromReturn(
  currentValueCny: number,
  returnPercent: number
): number | undefined {
  if (!Number.isFinite(currentValueCny) || currentValueCny <= 0) return undefined;
  if (!Number.isFinite(returnPercent) || returnPercent <= -99.9) return undefined;
  const denom = 1 + returnPercent / 100;
  if (denom <= 0) return undefined;
  return Number((currentValueCny / denom).toFixed(2));
}

function attachReturnMetrics(
  base: HoldingValuation
): HoldingValuation {
  const cost = base.holding.costBasisCny;
  if (typeof cost === 'number' && Number.isFinite(cost) && cost > 0) {
    const profitCny = base.marketValueCny - cost;
    const returnPercent = (profitCny / cost) * 100;
    return {
      ...base,
      costBasisCny: cost,
      profitCny,
      returnPercent,
    };
  }
  return base;
}

/**
 * Core share-anchored valuation (never rolls historical changes):
 * - ETF:      marketValueCny = shares * latestPrice * fxRate
 * - OTC Fund: estimatedNav   = anchorNav * (curIdx / anchorIdx) * (fxAffected ? curFx / anchorFx : 1)
 *             marketValueCny = shares * estimatedNav * holdingCurrencyFx
 * - Cash:     marketValueCny = shares * 1 * holdingCurrencyFx
 */
export function valuateHolding(
  holding: Holding,
  feed: PriceFeed,
  assetMap: Map<string, MarketAsset>
): HoldingValuation {
  const holdingFx = getFxRate(feed, holding.currency);

  if (holding.kind === 'cash') {
    const marketValueCny = holding.shares * holdingFx.rate;
    const prevValueCny = holding.shares * holdingFx.prevRate;
    const dailyPnlCny = marketValueCny - prevValueCny;
    const dailyChangePercent = prevValueCny > 0 ? dailyPnlCny / prevValueCny : 0;

    return {
      holding,
      unitPrice: 1,
      prevUnitPrice: 1,
      fxRate: holdingFx.rate,
      marketValueCny,
      dailyPnlCny,
      dailyChangePercent,
    };
  }

  if (holding.kind === 'etf') {
    const asset = holding.assetId ? assetMap.get(holding.assetId) : undefined;
    const unitPrice = asset?.price ?? 0;
    const prevUnitPrice = asset?.prevClose ?? unitPrice;
    const assetFx = getFxRate(feed, asset?.currency ?? holding.currency);

    const marketValueCny = holding.shares * unitPrice * assetFx.rate;
    const prevValueCny = holding.shares * prevUnitPrice * assetFx.prevRate;
    const dailyPnlCny = marketValueCny - prevValueCny;
    const dailyChangePercent = prevValueCny > 0 ? dailyPnlCny / prevValueCny : 0;

    return attachReturnMetrics({
      holding,
      unitPrice,
      prevUnitPrice,
      fxRate: assetFx.rate,
      marketValueCny,
      dailyPnlCny,
      dailyChangePercent,
      priceAsOf: asset?.asOfDate,
    });
  }

  // kind === 'otc_fund'
  // Priority 1: Official confirmed daily unit NAV (单位净值) by 6-digit fund code (zero tracking drift)
  const cleanCode = holding.code?.trim();
  const officialQuote =
    cleanCode && /^\d{6}$/.test(cleanCode) ? feed.otcNavs?.[cleanCode] : undefined;
  if (officialQuote && officialQuote.nav > 0) {
    const unitPrice = officialQuote.nav;
    const prevUnitPrice =
      officialQuote.prevNav > 0 ? officialQuote.prevNav : officialQuote.nav;
    const marketValueCny = holding.shares * unitPrice * holdingFx.rate;
    // Prefer official daily return rate (JZZZL / equityReturn) to stay accurate even on dividend days
    const hasOfficialRate =
      typeof officialQuote.changePercent === 'number' &&
      Number.isFinite(officialQuote.changePercent) &&
      officialQuote.changePercent > -0.99;
    const prevValueCny = hasOfficialRate
      ? marketValueCny / (1 + officialQuote.changePercent)
      : holding.shares * prevUnitPrice * holdingFx.prevRate;
    const dailyPnlCny = marketValueCny - prevValueCny;
    const dailyChangePercent = hasOfficialRate
      ? officialQuote.changePercent
      : prevValueCny > 0
        ? dailyPnlCny / prevValueCny
        : 0;

    return attachReturnMetrics({
      holding,
      unitPrice,
      prevUnitPrice,
      fxRate: holdingFx.rate,
      marketValueCny,
      dailyPnlCny,
      dailyChangePercent,
      priceAsOf: officialQuote.navDate || undefined,
      navSource: 'official',
    });
  }

  // Priority 2: Fallback to stateless benchmark + FX anchor estimation
  const anchor = holding.otcAnchor;
  const indexAsset = findBenchmarkIndexAsset(feed, anchor?.benchmarkId ?? holding.benchmarkId);

  if (!anchor || !indexAsset || anchor.anchorBenchmarkPrice <= 0) {
    const fallbackNav = anchor?.anchorNav ?? 1;
    const marketValueCny = holding.shares * fallbackNav * holdingFx.rate;
    return attachReturnMetrics({
      holding,
      unitPrice: fallbackNav,
      prevUnitPrice: fallbackNav,
      fxRate: holdingFx.rate,
      marketValueCny,
      dailyPnlCny: 0,
      dailyChangePercent: 0,
      navSource: 'estimated',
    });
  }

  const fxPair = anchor.fxAffected ? (anchor.fxPair ?? feed.benchmarks[anchor.benchmarkId]?.defaultFxPair) : undefined;
  const fx = getFxRateByPair(feed, fxPair);
  const anchorFx = anchor.anchorFxRate > 0 ? anchor.anchorFxRate : 1;

  const fxRatioNow = anchor.fxAffected && fxPair ? fx.rate / anchorFx : 1;
  const fxRatioPrev = anchor.fxAffected && fxPair ? fx.prevRate / anchorFx : 1;

  const unitPrice =
    anchor.anchorNav * (indexAsset.price / anchor.anchorBenchmarkPrice) * fxRatioNow;
  const prevUnitPrice =
    anchor.anchorNav * (indexAsset.prevClose / anchor.anchorBenchmarkPrice) * fxRatioPrev;

  const marketValueCny = holding.shares * unitPrice * holdingFx.rate;
  const prevValueCny = holding.shares * prevUnitPrice * holdingFx.prevRate;
  const dailyPnlCny = marketValueCny - prevValueCny;
  const dailyChangePercent = prevValueCny > 0 ? dailyPnlCny / prevValueCny : 0;

  return attachReturnMetrics({
    holding,
    unitPrice,
    prevUnitPrice,
    fxRate: holdingFx.rate,
    marketValueCny,
    dailyPnlCny,
    dailyChangePercent,
    priceAsOf: indexAsset.asOfDate,
    navSource: 'estimated',
  });
}

export function computePortfolioSummary(
  accounts: Account[],
  holdings: Holding[],
  targets: TargetAllocation[],
  feed: PriceFeed
): PortfolioSummary {
  const assetMap = new Map(feed.assets.map((a) => [a.id, a]));
  const holdingValuations = holdings.map((h) => valuateHolding(h, feed, assetMap));

  let totalValueCny = 0;
  let dailyPnlCny = 0;
  const valueByBenchmark = new Map<BenchmarkId, number>();

  for (const val of holdingValuations) {
    totalValueCny += val.marketValueCny;
    dailyPnlCny += val.dailyPnlCny;
    const prev = valueByBenchmark.get(val.holding.benchmarkId) ?? 0;
    valueByBenchmark.set(val.holding.benchmarkId, prev + val.marketValueCny);
  }

  const prevTotalCny = totalValueCny - dailyPnlCny;
  const dailyChangePercent = prevTotalCny > 0 ? dailyPnlCny / prevTotalCny : 0;

  // Group by account
  const valuationsByAccount = new Map<string, HoldingValuation[]>();
  for (const val of holdingValuations) {
    const list = valuationsByAccount.get(val.holding.accountId) ?? [];
    list.push(val);
    valuationsByAccount.set(val.holding.accountId, list);
  }

  const byAccount: AccountSummary[] = accounts.map((account) => {
    const list = (valuationsByAccount.get(account.id) ?? []).sort(
      (a, b) => b.marketValueCny - a.marketValueCny
    );
    const accTotal = list.reduce((sum, item) => sum + item.marketValueCny, 0);
    const accPnl = list.reduce((sum, item) => sum + item.dailyPnlCny, 0);
    const accPrev = accTotal - accPnl;
    return {
      account,
      holdings: list,
      totalValueCny: accTotal,
      dailyPnlCny: accPnl,
      dailyChangePercent: accPrev > 0 ? accPnl / accPrev : 0,
    };
  });

  // Allocations & deviations across all 9 benchmarks
  const targetMap = new Map(targets.map((t) => [t.benchmarkId, t.targetPercent]));
  const allocations: AllocationDeviation[] = BENCHMARK_ORDER.map((benchmarkId) => {
    const meta = feed.benchmarks[benchmarkId];
    const currentValueCny = valueByBenchmark.get(benchmarkId) ?? 0;
    const currentPercent = totalValueCny > 0 ? (currentValueCny / totalValueCny) * 100 : 0;
    const targetPercent = targetMap.get(benchmarkId) ?? 0;
    return {
      benchmarkId,
      name: meta?.name ?? benchmarkId,
      color: meta?.color ?? '#64748b',
      currentValueCny,
      currentPercent,
      targetPercent,
      deviationPercent: currentPercent - targetPercent,
    };
  });

  return {
    totalValueCny,
    dailyPnlCny,
    dailyChangePercent,
    byAccount,
    allocations,
    holdingValuations,
  };
}
