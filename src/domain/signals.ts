import type {
  BenchmarkId,
  MarketSignalQuote,
  PriceFeed,
} from '../types/market';
import type {
  TradeActionTag,
  TradeRule,
} from '../types/portfolio';
import type { HoldingValuation, PortfolioSummary } from '../types/valuation';
import { findBenchmarkIndexAsset } from './valuation';

export const ACTION_TAG_META: Record<
  TradeActionTag,
  { label: string; side: 'buy' | 'sell'; tone: string }
> = {
  all_sell: { label: '全部卖出', side: 'sell', tone: 'bg-rose-500 text-white' },
  half_sell: { label: '减半仓', side: 'sell', tone: 'bg-amber-500 text-white' },
  batch_sell: { label: '分批卖出', side: 'sell', tone: 'bg-orange-500 text-white' },
  light_buy: { label: '轻仓试探', side: 'buy', tone: 'bg-sky-500 text-white' },
  batch_buy: { label: '分批买入', side: 'buy', tone: 'bg-emerald-500 text-white' },
  heavy_buy: { label: '重仓买入', side: 'buy', tone: 'bg-emerald-600 text-white' },
};

export interface CategoryReturnStats {
  benchmarkId: BenchmarkId;
  totalValueCny: number;
  costBasisCny: number;
  coveredValueCny: number;
  hasCostBasis: boolean;
  /** Weighted cumulative return % based on latest confirmed prices/NAVs */
  returnPercent?: number;
  /** Live US futures quote linked to this benchmark (ES for SPX, NQ for NDX/NDXT) */
  linkedFutures?: MarketSignalQuote;
  /** Projected return % blending live US futures change (and overnight gap for T-2 OTC) */
  projectedReturnPercent?: number;
}

export interface EvaluatedSignal {
  rule: TradeRule;
  status: 'triggered' | 'near' | 'watching';
  currentValue?: number;
  /** Human-readable explanation of current value & futures projection */
  detail: string;
  /** e.g. "建议今日 15:00 前操作" for triggered sell signals during trading day */
  timingHint?: string;
}

export function getLinkedFutures(
  feed: PriceFeed,
  benchmarkId?: BenchmarkId
): MarketSignalQuote | undefined {
  if (!benchmarkId || !feed.marketSignals) return undefined;
  if (benchmarkId === 'SPX') return feed.marketSignals.esFutures;
  if (benchmarkId === 'NDX' || benchmarkId === 'NDXT') {
    return feed.marketSignals.nqFutures;
  }
  return undefined;
}

/**
 * Compute weighted return % and futures-projected return % for a category.
 */
export function computeCategoryReturnStats(
  benchmarkId: BenchmarkId,
  valuations: HoldingValuation[],
  feed: PriceFeed
): CategoryReturnStats {
  const items = valuations.filter((v) => v.holding.benchmarkId === benchmarkId);
  const totalValueCny = items.reduce((s, v) => s + v.marketValueCny, 0);

  let costBasisCny = 0;
  let coveredValueCny = 0;
  for (const item of items) {
    if (typeof item.costBasisCny === 'number' && item.costBasisCny > 0) {
      costBasisCny += item.costBasisCny;
      coveredValueCny += item.marketValueCny;
    }
  }

  const hasCostBasis = costBasisCny > 0;
  const returnPercent = hasCostBasis
    ? ((coveredValueCny - costBasisCny) / costBasisCny) * 100
    : undefined;

  const linkedFutures = getLinkedFutures(feed, benchmarkId);

  let projectedReturnPercent = returnPercent;
  if (hasCostBasis && linkedFutures && Number.isFinite(linkedFutures.changePercent)) {
    const futuresMultiplier = 1 + linkedFutures.changePercent;
    let projectedCoveredValue = 0;
    const spotIndex = findBenchmarkIndexAsset(feed, benchmarkId);

    for (const item of items) {
      if (!(typeof item.costBasisCny === 'number' && item.costBasisCny > 0)) {
        continue;
      }
      // For US OTC funds whose confirmed NAV is older than latest US spot close,
      // also include the pending overnight spot change before applying live futures.
      let pendingOvernight = 1;
      if (
        item.holding.kind === 'otc_fund' &&
        item.navSource === 'official' &&
        item.priceAsOf &&
        spotIndex?.asOfDate &&
        item.priceAsOf < spotIndex.asOfDate &&
        Number.isFinite(spotIndex.changePercent)
      ) {
        pendingOvernight = 1 + spotIndex.changePercent;
      }
      projectedCoveredValue += item.marketValueCny * pendingOvernight * futuresMultiplier;
    }

    projectedReturnPercent =
      ((projectedCoveredValue - costBasisCny) / costBasisCny) * 100;
  }

  return {
    benchmarkId,
    totalValueCny,
    costBasisCny,
    coveredValueCny,
    hasCostBasis,
    returnPercent,
    linkedFutures,
    projectedReturnPercent,
  };
}

function isBeforeAshareClose(now: Date): boolean {
  const day = now.getDay();
  if (day === 0 || day === 6) return false;
  return now.getHours() < 15;
}

function matchesOperator(
  value: number,
  operator: 'gte' | 'lte',
  threshold: number
): boolean {
  return operator === 'gte' ? value >= threshold : value <= threshold;
}

function isNearThreshold(
  value: number,
  operator: 'gte' | 'lte',
  threshold: number,
  tolerance: number
): boolean {
  if (matchesOperator(value, operator, threshold)) return false;
  return operator === 'gte'
    ? threshold - value <= tolerance
    : value - threshold <= tolerance;
}

/**
 * Evaluate all enabled buy/sell trade rules against current portfolio & market signals.
 */
export function evaluateTradeRules(
  rules: TradeRule[],
  summary: PortfolioSummary,
  feed: PriceFeed,
  now: Date = new Date()
): EvaluatedSignal[] {
  const results: EvaluatedSignal[] = [];

  for (const rule of rules) {
    if (!rule.enabled) continue;

    if (rule.metric === 'category_return' && rule.benchmarkId) {
      const stats = computeCategoryReturnStats(
        rule.benchmarkId,
        summary.holdingValuations,
        feed
      );
      if (!stats.hasCostBasis || stats.returnPercent === undefined) {
        results.push({
          rule,
          status: 'watching',
          detail: '请先在对应持仓中填写当前盈利率，即可自动追踪',
        });
        continue;
      }

      const useFutures = Boolean(rule.includeFutures && stats.linkedFutures);
      const effectiveReturn =
        useFutures && stats.projectedReturnPercent !== undefined
          ? stats.projectedReturnPercent
          : stats.returnPercent;

      const triggered = matchesOperator(
        effectiveReturn,
        rule.operator,
        rule.threshold
      );
      const near = isNearThreshold(
        effectiveReturn,
        rule.operator,
        rule.threshold,
        1.5
      );

      const benchName = feed.benchmarks[rule.benchmarkId]?.name ?? rule.benchmarkId;
      const futuresText =
        useFutures && stats.linkedFutures
          ? `（含${stats.linkedFutures.name} ${
              stats.linkedFutures.changePercent >= 0 ? '+' : ''
            }${(stats.linkedFutures.changePercent * 100).toFixed(2)}%）`
          : '';
      const opText = rule.operator === 'gte' ? '≥' : '≤';
      const detail = `${benchName}${useFutures ? '综合预估' : '当前'}盈利率 ${
        effectiveReturn >= 0 ? '+' : ''
      }${effectiveReturn.toFixed(2)}%${futuresText}，目标 ${opText} ${
        rule.threshold >= 0 ? '+' : ''
      }${rule.threshold}%`;

      const timingHint =
        triggered && rule.side === 'sell' && isBeforeAshareClose(now)
          ? '建议今日 15:00 前操作（场外基金 15:00 前赎回按当日净值确认）'
          : triggered && rule.side === 'buy' && isBeforeAshareClose(now)
            ? '可在今日 15:00 前按计划分批建仓'
            : undefined;

      results.push({
        rule,
        status: triggered ? 'triggered' : near ? 'near' : 'watching',
        currentValue: effectiveReturn,
        detail,
        timingHint,
      });
      continue;
    }

    if (rule.metric === 'vix') {
      const vix = feed.marketSignals?.vix;
      if (!vix || !(vix.value > 0)) {
        results.push({
          rule,
          status: 'watching',
          detail: '等待获取最新 VIX 恐慌指数',
        });
        continue;
      }
      const triggered = matchesOperator(vix.value, rule.operator, rule.threshold);
      const near = isNearThreshold(vix.value, rule.operator, rule.threshold, 2.5);
      const opText = rule.operator === 'gte' ? '≥' : '≤';
      results.push({
        rule,
        status: triggered ? 'triggered' : near ? 'near' : 'watching',
        currentValue: vix.value,
        detail: `当前 VIX 恐慌指数 ${vix.value.toFixed(2)}，触发线 ${opText} ${rule.threshold}`,
        timingHint: triggered
          ? '市场进入高恐慌区间，适合按纪律执行逆向布局'
          : undefined,
      });
      continue;
    }

    if (rule.metric === 'index_price' && rule.benchmarkId) {
      const idx = findBenchmarkIndexAsset(feed, rule.benchmarkId);
      if (!idx || !(idx.price > 0)) {
        results.push({
          rule,
          status: 'watching',
          detail: '暂无该指数点位数据',
        });
        continue;
      }
      const triggered = matchesOperator(idx.price, rule.operator, rule.threshold);
      const near = isNearThreshold(
        idx.price,
        rule.operator,
        rule.threshold,
        rule.threshold * 0.02
      );
      const opText = rule.operator === 'gte' ? '≥' : '≤';
      results.push({
        rule,
        status: triggered ? 'triggered' : near ? 'near' : 'watching',
        currentValue: idx.price,
        detail: `${idx.name}当前 ${idx.price.toFixed(2)}，触发线 ${opText} ${rule.threshold}`,
      });
      continue;
    }

    if (rule.metric === 'index_change' && rule.benchmarkId) {
      const futures = rule.includeFutures
        ? getLinkedFutures(feed, rule.benchmarkId)
        : undefined;
      const idx = findBenchmarkIndexAsset(feed, rule.benchmarkId);
      const chgPct = futures
        ? futures.changePercent * 100
        : idx
          ? idx.changePercent * 100
          : undefined;
      if (chgPct === undefined) {
        results.push({
          rule,
          status: 'watching',
          detail: '暂无涨跌幅数据',
        });
        continue;
      }
      const triggered = matchesOperator(chgPct, rule.operator, rule.threshold);
      const near = isNearThreshold(chgPct, rule.operator, rule.threshold, 0.5);
      const opText = rule.operator === 'gte' ? '≥' : '≤';
      const label = futures
        ? futures.name
        : feed.benchmarks[rule.benchmarkId]?.name ?? rule.benchmarkId;
      results.push({
        rule,
        status: triggered ? 'triggered' : near ? 'near' : 'watching',
        currentValue: chgPct,
        detail: `${label}涨跌幅 ${chgPct >= 0 ? '+' : ''}${chgPct.toFixed(
          2
        )}%，触发线 ${opText} ${rule.threshold >= 0 ? '+' : ''}${rule.threshold}%`,
      });
    }
  }

  const order = { triggered: 0, near: 1, watching: 2 };
  return results.sort((a, b) => order[a.status] - order[b.status]);
}
