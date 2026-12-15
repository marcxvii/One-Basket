import { useMemo, useState } from 'react';
import { RefreshCw, Sparkles, Wifi, Repeat } from 'lucide-react';
import { BENCHMARK_ORDER, type BenchmarkId, type PriceFeed } from '../types/market';
import type { DcaPlan, TradeRule } from '../types/portfolio';
import type { PriceSource } from '../services/market/priceService';
import type { HoldingValuation, PortfolioSummary } from '../types/valuation';
import { evaluateTradeRules } from '../domain/signals';
import {
  formatCny,
  formatSignedCny,
  formatSignedPercent,
} from '../utils/format';
import { formatDcaFrequency } from '../components/holdings/DcaPlanModal';
import { SignalRadarCard } from '../components/dashboard/SignalRadarCard';
import { TradeRuleModal } from '../components/dashboard/TradeRuleModal';
import {
  PaychainHeroWaves,
  PaychainHeroArch,
  OneBasketCardLogo,
  PaychainCardChip,
  BenchmarkEmblem,
} from '../components/ui/PaychainArtwork';

interface DashboardPageProps {
  summary: PortfolioSummary;
  feed: PriceFeed;
  priceSource: PriceSource | null;
  dcaPlans: DcaPlan[];
  tradeRules: TradeRule[];
  hasHoldings: boolean;
  onQuickAdd: () => void;
  onGoHoldings: () => void;
  onRefreshPrices: () => void;
  onLoadDemo: () => void;
  onSaveTradeRule: (rule: TradeRule) => Promise<void>;
  onToggleTradeRule: (ruleId: string, enabled: boolean) => Promise<void>;
  onDeleteTradeRule: (ruleId: string) => Promise<void>;
}

type DashboardFilter = 'ALL' | 'DCA' | BenchmarkId;

function formatPriceDateBadge(val: HoldingValuation): { label: string; isOfficial: boolean } | null {
  if (val.holding.kind === 'cash') return null;
  if (!val.priceAsOf) return null;
  const shortDate = val.priceAsOf.slice(5);
  if (val.holding.kind === 'otc_fund') {
    return {
      label: val.navSource === 'official' ? `${shortDate} 净值` : `${shortDate} 估算`,
      isOfficial: val.navSource === 'official',
    };
  }
  return {
    label: `${shortDate} 收盘`,
    isOfficial: true,
  };
}

export function DashboardPage({
  summary,
  feed,
  dcaPlans,
  tradeRules,
  hasHoldings,
  onQuickAdd,
  onGoHoldings,
  onRefreshPrices,
  onLoadDemo,
  onSaveTradeRule,
  onToggleTradeRule,
  onDeleteTradeRule,
}: DashboardPageProps) {
  const [filter, setFilter] = useState<DashboardFilter>('ALL');
  const [ruleModalOpen, setRuleModalOpen] = useState(false);

  const evaluatedSignals = useMemo(
    () => evaluateTradeRules(tradeRules, summary, feed),
    [tradeRules, summary, feed]
  );

  const activeDcaPlans = useMemo(
    () => dcaPlans.filter((p) => p.enabled),
    [dcaPlans]
  );

  const dcaByHoldingId = useMemo(() => {
    const map = new Map<string, DcaPlan[]>();
    for (const plan of activeDcaPlans) {
      const list = map.get(plan.targetHoldingId) ?? [];
      list.push(plan);
      map.set(plan.targetHoldingId, list);
    }
    return map;
  }, [activeDcaPlans]);

  const accountNameMap = useMemo(
    () => new Map(summary.byAccount.map((g) => [g.account.id, g.account.name])),
    [summary.byAccount]
  );

  const valuationByHoldingId = useMemo(
    () => new Map(summary.holdingValuations.map((v) => [v.holding.id, v])),
    [summary.holdingValuations]
  );

  // Latest market data date across held assets (fallback to feed.updatedAt)
  const latestPriceDate = useMemo(() => {
    let latest = '';
    for (const v of summary.holdingValuations) {
      if (v.priceAsOf && v.priceAsOf > latest) {
        latest = v.priceAsOf;
      }
    }
    if (latest) return latest.slice(5);
    return feed.updatedAt ? feed.updatedAt.slice(5, 10) : '';
  }, [summary.holdingValuations, feed.updatedAt]);

  // Group ALL holdings by benchmark category, and then by App (account) within each category
  const categoryGroups = useMemo(() => {
    const map = new Map<BenchmarkId, HoldingValuation[]>();
    for (const val of summary.holdingValuations) {
      const list = map.get(val.holding.benchmarkId) ?? [];
      list.push(val);
      map.set(val.holding.benchmarkId, list);
    }

    return BENCHMARK_ORDER.filter((b) => map.has(b)).map((benchmarkId) => {
      const items = [...(map.get(benchmarkId) ?? [])].sort(
        (a, b) => b.marketValueCny - a.marketValueCny
      );
      const totalCny = items.reduce((s, item) => s + item.marketValueCny, 0);
      const percent =
        summary.totalValueCny > 0 ? (totalCny / summary.totalValueCny) * 100 : 0;

      // Secondary grouping by App (accountId)
      const byAppMap = new Map<string, HoldingValuation[]>();
      for (const item of items) {
        const list = byAppMap.get(item.holding.accountId) ?? [];
        list.push(item);
        byAppMap.set(item.holding.accountId, list);
      }

      const appGroups = Array.from(byAppMap.entries())
        .map(([accountId, appItems]) => {
          const sortedItems = [...appItems].sort(
            (a, b) => b.marketValueCny - a.marketValueCny
          );
          const appTotalCny = sortedItems.reduce((s, i) => s + i.marketValueCny, 0);
          return {
            accountId,
            accountName: accountNameMap.get(accountId) ?? '其他平台',
            items: sortedItems,
            totalCny: appTotalCny,
          };
        })
        .sort((a, b) => b.totalCny - a.totalCny);

      return {
        benchmarkId,
        name: feed.benchmarks[benchmarkId]?.name ?? benchmarkId,
        color: feed.benchmarks[benchmarkId]?.color ?? '#64748b',
        appGroups,
        totalCny,
        percent,
      };
    });
  }, [summary.holdingValuations, summary.totalValueCny, feed, accountNameMap]);

  // If active filter becomes empty (e.g. user deleted last plan or category), gracefully fall back to ALL
  const effectiveFilter: DashboardFilter =
    filter === 'DCA'
      ? activeDcaPlans.length > 0
        ? 'DCA'
        : 'ALL'
      : filter !== 'ALL' && !categoryGroups.some((g) => g.benchmarkId === filter)
        ? 'ALL'
        : filter;

  const visibleGroups = useMemo(() => {
    if (effectiveFilter === 'ALL') return categoryGroups;
    if (effectiveFilter === 'DCA') return [];
    return categoryGroups.filter((g) => g.benchmarkId === effectiveFilter);
  }, [effectiveFilter, categoryGroups]);

  const renderHoldingRow = (val: HoldingValuation) => {
    const plans = dcaByHoldingId.get(val.holding.id) ?? [];
    const dateBadge = formatPriceDateBadge(val);
    const showDailyPnl = val.holding.kind !== 'cash' && val.marketValueCny > 0;
    const dailyTone =
      val.dailyPnlCny > 0
        ? 'text-rose-500'
        : val.dailyPnlCny < 0
          ? 'text-emerald-600'
          : 'text-[#667085]';

    return (
      <div
        key={val.holding.id}
        onClick={onGoHoldings}
        className="py-2.5 flex items-center justify-between gap-3 cursor-pointer active:bg-[#f8f9fc]"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-[38px] h-[38px] rounded-[11px] border border-[#f2f4f7] bg-white flex items-center justify-center shrink-0">
            <BenchmarkEmblem benchmarkId={val.holding.benchmarkId} />
          </div>
          <div className="min-w-0">
            <div className="text-[14px] font-medium text-[#101828] truncate">
              {val.holding.name}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
              {dateBadge && (
                <span
                  className={`text-[10px] font-mono ${
                    dateBadge.isOfficial ? 'text-emerald-600' : 'text-[#98a2b3]'
                  }`}
                >
                  {dateBadge.label}
                </span>
              )}
              {plans.map((p) => (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-[#eef4ff] text-[#6172f3] font-medium"
                >
                  <Repeat className="w-2.5 h-2.5" />
                  {formatDcaFrequency(p)} ¥{p.amountCny}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="text-right shrink-0 tabular-nums">
          <div className="text-[14px] font-semibold text-[#344054]">
            {formatCny(val.marketValueCny, 0)}
          </div>
          <div className="text-[11px] mt-0.5 flex items-center justify-end gap-1">
            {showDailyPnl ? (
              <span className={`font-medium ${dailyTone}`}>
                {formatSignedCny(val.dailyPnlCny, 0)}{' '}
                {formatSignedPercent(val.dailyChangePercent)}
              </span>
            ) : (
              <span className="text-[#98a2b3]">
                {val.holding.kind === 'cash' ? '现金' : '待定投'}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="relative overflow-x-clip pb-6 min-h-screen bg-[#f9fafb]">
      {/* 1:1 Paychain Hero Full-Bleed Backdrop Layer (mobile & desktop unified) */}
      <div
        aria-hidden="true"
        className="absolute top-0 inset-x-0 h-[320px] md:h-[296px] paychain-hero-bg overflow-hidden pointer-events-none"
      >
        <PaychainHeroWaves />
        <PaychainHeroArch top={240} />
      </div>

      {/* Header Row */}
      <div className="max-w-4xl mx-auto relative z-10 text-white pt-11 pb-6 px-6">
        <div className="flex items-center justify-between">
          <div className="space-y-0.5">
            <div className="text-[13px] font-medium text-[#c7d7fe]">你好 👋</div>
            <div className="text-[20px] font-semibold tracking-tight leading-snug text-white">
              一篮子 One Basket
            </div>
          </div>

          <button
            type="button"
            onClick={onRefreshPrices}
            title="刷新行情"
            className="w-11 h-11 rounded-[14px] border border-white/25 bg-white/10 hover:bg-white/20 backdrop-blur-xs flex items-center justify-center transition-colors cursor-pointer"
          >
            <RefreshCw className="w-[18px] h-[18px] text-white" />
          </button>
        </div>
      </div>

      {/* Content Cards cleanly layered above the seamless dome */}
      <div className="max-w-4xl mx-auto px-5 sm:px-6 relative z-10 space-y-5">
        {/* 1:1 Paychain Holographic Bank-Style Asset Card (h=196px) */}
        <div className="paychain-asset-card rounded-[16px] h-[196px] p-5 text-white relative overflow-hidden flex flex-col justify-between max-w-md md:max-w-none">
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-35"
            style={{
              background:
                'linear-gradient(125deg, rgba(255,255,255,0) 20%, rgba(255,255,255,0.45) 45%, rgba(255,255,255,0) 68%)',
            }}
          />

          {/* Top Row */}
          <div className="relative z-10 flex items-center justify-between">
            <OneBasketCardLogo />
            <div className="flex items-center gap-2.5">
              <Wifi className="w-4 h-4 text-white/75 rotate-90" />
              <div className="flex items-center">
                <span className="w-5 h-5 rounded-full bg-white/55" />
                <span className="w-5 h-5 rounded-full bg-white/35 -ml-2" />
              </div>
            </div>
          </div>

          {/* Middle Row: Daily P&L & FX / Date */}
          <div className="relative z-10 pt-2">
            <div className="text-[12px] font-medium text-white/90 tracking-wide tabular-nums flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span>
                当日 {formatSignedCny(summary.dailyPnlCny, 0)} (
                {formatSignedPercent(summary.dailyChangePercent)})
              </span>
              {latestPriceDate && <span>行情 {latestPriceDate}</span>}
              <span>美元 {feed.fxRates['USD/CNY'].rate.toFixed(2)}</span>
            </div>
          </div>

          {/* Bottom Row: Total Balance + EMV chip */}
          <div className="relative z-10 flex items-end justify-between">
            <div>
              <div className="text-[11px] text-white/75 font-medium">
                总资产 (CNY)
              </div>
              <div className="text-[24px] sm:text-[26px] font-semibold tracking-tight leading-tight tabular-nums mt-0.5">
                {formatCny(summary.totalValueCny)}
              </div>
            </div>
            <PaychainCardChip />
          </div>
        </div>

        {/* Buy / Sell Timing Signal Radar + Per-Category Return Metrics */}
        {hasHoldings && (
          <SignalRadarCard
            signals={evaluatedSignals}
            summary={summary}
            feed={feed}
            onOpenSettings={() => setRuleModalOpen(true)}
          />
        )}

        {/* Full Portfolio Holdings & DCA Plans with Category Filters */}
        {!hasHoldings ? (
          <div className="paychain-card rounded-[16px] p-6 text-center space-y-3">
            <div className="text-sm font-semibold text-[#101828]">篮子还是空的</div>
            <p className="text-xs text-[#667085] max-w-xs mx-auto">
              点底部中央加号，3 步装入你的第一笔基金或 ETF。
            </p>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onQuickAdd}
                className="px-5 py-2.5 rounded-xl bg-[#6172f3] hover:bg-[#4a5ce2] text-white text-xs font-semibold cursor-pointer paychain-fab-shadow"
              >
                立即记一笔
              </button>
              <button
                type="button"
                onClick={onLoadDemo}
                className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl bg-[#eef4ff] text-[#6172f3] text-xs font-semibold hover:bg-[#e0eaff] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                载入示例
              </button>
            </div>
          </div>
        ) : (
          <div className="paychain-card rounded-[16px] px-5 py-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-[#101828]">
                全部持仓
              </h2>
              {latestPriceDate && (
                <span className="text-[11px] text-[#98a2b3] font-mono tabular-nums">
                  最新行情 {latestPriceDate}
                </span>
              )}
            </div>

            {/* Category & DCA Filter Pills (clean scrollbar-free horizontal scroll) */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setFilter('ALL')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                  effectiveFilter === 'ALL'
                    ? 'bg-[#6172f3] text-white'
                    : 'bg-[#f2f4f7] text-[#475467] hover:bg-[#eaecf0]'
                }`}
              >
                全部
              </button>

              {activeDcaPlans.length > 0 && (
                <button
                  type="button"
                  onClick={() => setFilter('DCA')}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                    effectiveFilter === 'DCA'
                      ? 'bg-[#6172f3] text-white'
                      : 'bg-[#eef4ff] text-[#6172f3] hover:bg-[#e0eaff]'
                  }`}
                >
                  <Repeat className="w-3 h-3" />
                  定投
                </button>
              )}

              {categoryGroups.map((group) => (
                <button
                  key={group.benchmarkId}
                  type="button"
                  onClick={() => setFilter(group.benchmarkId)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium shrink-0 transition-colors cursor-pointer ${
                    effectiveFilter === group.benchmarkId
                      ? 'bg-[#6172f3] text-white font-semibold'
                      : 'bg-[#f2f4f7] text-[#475467] hover:bg-[#eaecf0]'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor:
                        effectiveFilter === group.benchmarkId ? '#ffffff' : group.color,
                    }}
                  />
                  {group.name}
                </button>
              ))}
            </div>

            {/* DCA Plans View */}
            {effectiveFilter === 'DCA' ? (
              <div className="divide-y divide-[#f2f4f7] border-t border-[#f2f4f7]">
                {activeDcaPlans.map((plan) => {
                  const targetVal = valuationByHoldingId.get(plan.targetHoldingId);
                  const sourceVal = plan.sourceCashHoldingId
                    ? valuationByHoldingId.get(plan.sourceCashHoldingId)
                    : undefined;
                  const accName = targetVal
                    ? accountNameMap.get(targetVal.holding.accountId) ?? ''
                    : '';

                  return (
                    <div
                      key={plan.id}
                      onClick={onGoHoldings}
                      className="py-3.5 flex items-center justify-between gap-3 cursor-pointer active:bg-[#f8f9fc]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-[40px] h-[40px] rounded-[12px] bg-[#eef4ff] text-[#6172f3] flex items-center justify-center shrink-0">
                          <Repeat className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14px] font-medium text-[#101828] truncate">
                            {targetVal?.holding.name ?? '定投目标'}
                          </div>
                          <div className="text-[11px] text-[#667085] truncate mt-0.5">
                            {accName}
                            {sourceVal ? ` · 扣款 ${sourceVal.holding.name}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-[14px] font-semibold text-[#6172f3]">
                          ¥{plan.amountCny} / {formatDcaFrequency(plan)}
                        </div>
                        {targetVal && (
                          <div className="text-[11px] text-[#667085] mt-0.5">
                            当前 {formatCny(targetVal.marketValueCny, 0)}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Grouped by Category -> App (Account) View */
              <div className="space-y-4 pt-1">
                {visibleGroups.map((group) => (
                  <div key={group.benchmarkId} className="space-y-2">
                    <div className="flex items-center justify-between gap-2 px-1 pb-1.5 border-b border-[#eaecf0]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: group.color }}
                        />
                        <span className="text-xs font-semibold text-[#101828]">
                          {group.name}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-[#344054] tabular-nums shrink-0">
                        {formatCny(group.totalCny, 0)}
                        <span className="ml-1.5 text-[11px] font-normal text-[#667085]">
                          {group.percent.toFixed(1)}%
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {group.appGroups.map((appGroup) => (
                        <div
                          key={`${group.benchmarkId}-${appGroup.accountId}`}
                          className="rounded-xl bg-[#f9fafb] border border-[#f2f4f7] px-3 py-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 py-1 text-[11px] text-[#667085]">
                            <span className="font-medium text-[#475467]">
                              {appGroup.accountName}
                            </span>
                            <span className="tabular-nums font-medium">
                              {formatCny(appGroup.totalCny, 0)}
                            </span>
                          </div>
                          <div className="divide-y divide-[#eaecf0]/70">
                            {appGroup.items.map(renderHoldingRow)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {ruleModalOpen && (
        <TradeRuleModal
          rules={tradeRules}
          feed={feed}
          onSaveRule={onSaveTradeRule}
          onToggleRule={onToggleTradeRule}
          onDeleteRule={onDeleteTradeRule}
          onClose={() => setRuleModalOpen(false)}
        />
      )}
    </div>
  );
}
