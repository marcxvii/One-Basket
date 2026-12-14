import { useMemo, useState } from 'react';
import { RefreshCw, ChevronRight, Sparkles, Wifi, Repeat } from 'lucide-react';
import { BENCHMARK_ORDER, type BenchmarkId, type PriceFeed } from '../types/market';
import type { DcaPlan, TradeRule } from '../types/portfolio';
import type { PriceSource } from '../services/market/priceService';
import type { HoldingValuation, PortfolioSummary } from '../types/valuation';
import {
  computeCategoryReturnStats,
  evaluateTradeRules,
} from '../domain/signals';
import { formatCny } from '../utils/format';
import { formatDcaFrequency } from '../components/holdings/DcaPlanModal';
import { SignalRadarCard } from '../components/dashboard/SignalRadarCard';
import { TradeRuleModal } from '../components/dashboard/TradeRuleModal';
import {
  PaychainHeroWaves,
  PaychainHeroArch,
  OneBasketCardLogo,
  PaychainCardChip,
  PaychainActionIcon,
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
  onGoAnalytics: () => void;
  onGoHoldings: () => void;
  onGoSettings: () => void;
  onRefreshPrices: () => void;
  onLoadDemo: () => void;
  onSaveTradeRule: (rule: TradeRule) => Promise<void>;
  onToggleTradeRule: (ruleId: string, enabled: boolean) => Promise<void>;
  onDeleteTradeRule: (ruleId: string) => Promise<void>;
}

type DashboardFilter = 'ALL' | 'DCA' | BenchmarkId;

export function DashboardPage({
  summary,
  feed,
  dcaPlans,
  tradeRules,
  hasHoldings,
  onQuickAdd,
  onGoAnalytics,
  onGoHoldings,
  onGoSettings,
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

  // Group ALL holdings by benchmark category in canonical order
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
      const returnStats = computeCategoryReturnStats(
        benchmarkId,
        summary.holdingValuations,
        feed
      );
      return {
        benchmarkId,
        name: feed.benchmarks[benchmarkId]?.name ?? benchmarkId,
        color: feed.benchmarks[benchmarkId]?.color ?? '#64748b',
        items,
        totalCny,
        percent,
        returnStats,
      };
    });
  }, [summary.holdingValuations, summary.totalValueCny, feed]);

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

  const quickActions = [
    { label: '记一笔', kind: 'add' as const, onClick: onQuickAdd },
    { label: '校准', kind: 'calibrate' as const, onClick: onGoHoldings },
    { label: '配比分析', kind: 'rebalance' as const, onClick: onGoAnalytics },
    { label: '备份数据', kind: 'backup' as const, onClick: onGoSettings },
  ];

  const renderHoldingRow = (val: HoldingValuation) => {
    const accName = accountNameMap.get(val.holding.accountId) ?? '';
    const plans = dcaByHoldingId.get(val.holding.id) ?? [];
    const weightPct =
      summary.totalValueCny > 0
        ? (val.marketValueCny / summary.totalValueCny) * 100
        : 0;

    return (
      <div
        key={val.holding.id}
        onClick={onGoHoldings}
        className="py-3 flex items-center justify-between gap-3 cursor-pointer active:bg-[#f8f9fc]"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-[42px] h-[42px] rounded-[12px] border border-[#f2f4f7] bg-white flex items-center justify-center shrink-0">
            <BenchmarkEmblem benchmarkId={val.holding.benchmarkId} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[14px] font-medium text-[#101828] truncate">
                {val.holding.name}
              </span>
              {val.holding.code && (
                <span className="text-[11px] font-mono text-[#98a2b3] shrink-0">
                  {val.holding.code}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
              <span className="text-[11px] text-[#667085] truncate">
                {accName}
              </span>
              {val.holding.kind === 'otc_fund' &&
                val.navSource === 'official' &&
                val.priceAsOf && (
                  <span className="text-[10px] font-mono text-emerald-600">
                    {val.priceAsOf.slice(5)}净值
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
          <div className="text-[11px] text-[#667085] mt-0.5 flex items-center justify-end gap-1.5">
            {val.returnPercent !== undefined && (
              <span
                className={`font-semibold ${
                  val.returnPercent >= 0 ? 'text-rose-500' : 'text-emerald-600'
                }`}
              >
                {val.returnPercent >= 0 ? '+' : ''}
                {val.returnPercent.toFixed(1)}%
              </span>
            )}
            <span>占比 {weightPct.toFixed(1)}%</span>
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
        {/* Top Hero Card Row */}
        <div className="grid grid-cols-1 md:grid-cols-[minmax(350px,400px)_1fr] gap-5 items-stretch">
          {/* 1:1 Paychain Holographic Bank-Style Asset Card (h=196px) */}
          <div className="paychain-asset-card rounded-[16px] h-[196px] p-5 text-white relative overflow-hidden flex flex-col justify-between">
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

            {/* Middle Row: Clean portfolio composition stats (no inaccurate intraday estimate) */}
            <div className="relative z-10 pt-2">
              <div className="text-[12px] font-medium text-white/85 tracking-wide tabular-nums flex flex-wrap items-center gap-x-3 gap-y-0.5">
                <span>持仓 {summary.holdingValuations.length} 笔</span>
                {activeDcaPlans.length > 0 && (
                  <span>定投 {activeDcaPlans.length} 项</span>
                )}
                <span>美元汇率 {feed.fxRates['USD/CNY'].rate.toFixed(2)}</span>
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

          {/* 4-Circle Two-Tone Quick Action Bar */}
          <div className="paychain-card rounded-[16px] px-4 py-4 md:p-5 flex items-center">
            <div className="w-full grid grid-cols-4 md:grid-cols-2 gap-2 md:gap-4">
              {quickActions.map((act) => (
                <button
                  key={act.label}
                  type="button"
                  onClick={act.onClick}
                  className="flex flex-col md:flex-row items-center md:justify-start gap-2 md:gap-3.5 md:px-3.5 md:py-2.5 md:rounded-xl md:hover:bg-[#f8f9fc] dark:md:hover:bg-white/5 group cursor-pointer transition-colors"
                >
                  <div className="w-12 h-12 min-[360px]:w-[54px] min-[360px]:h-[54px] md:w-11 md:h-11 rounded-full bg-[#eef4ff] group-hover:bg-[#e1ebff] active:scale-95 flex items-center justify-center transition-all shrink-0">
                    <PaychainActionIcon kind={act.kind} />
                  </div>
                  <span className="text-[12px] md:text-[13px] font-medium text-[#344054] whitespace-nowrap">
                    {act.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Buy / Sell Timing Signal Radar */}
        {hasHoldings && (
          <SignalRadarCard
            signals={evaluatedSignals}
            feed={feed}
            onOpenSettings={() => setRuleModalOpen(true)}
          />
        )}

        {/* Full Portfolio Holdings & DCA Plans with Category Filters */}
        {!hasHoldings ? (
          <div className="paychain-card rounded-[16px] p-6 text-center space-y-3">
            <div className="text-sm font-semibold text-[#101828]">篮子还是空的</div>
            <p className="text-xs text-[#667085] max-w-xs mx-auto">
              点上方「记一笔」或底部中央加号，3 步装入你的第一笔基金或 ETF。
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
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[#101828]">
                全部持仓
              </h2>
              <button
                type="button"
                onClick={onGoHoldings}
                className="inline-flex items-center gap-0.5 text-[13px] font-medium text-[#6172f3] hover:opacity-80 transition-opacity cursor-pointer"
              >
                <span>管理持仓</span>
                <ChevronRight className="w-4 h-4" />
              </button>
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
                全部 ({summary.holdingValuations.length})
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
                  定投 ({activeDcaPlans.length})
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
                        <div className="w-[42px] h-[42px] rounded-[12px] bg-[#eef4ff] text-[#6172f3] flex items-center justify-center shrink-0">
                          <Repeat className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14px] font-medium text-[#101828] truncate">
                            {targetVal?.holding.name ?? '定投目标'}
                          </div>
                          <div className="text-[11px] text-[#667085] truncate mt-0.5">
                            {accName}
                            {sourceVal ? ` · 扣款来源 ${sourceVal.holding.name}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-[14px] font-semibold text-[#6172f3]">
                          ¥{plan.amountCny} / {formatDcaFrequency(plan)}
                        </div>
                        {targetVal && (
                          <div className="text-[11px] text-[#667085] mt-0.5">
                            当前持仓 {formatCny(targetVal.marketValueCny, 0)}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* Grouped by Category View (All or single selected category) */
              <div className="space-y-4 pt-1">
                {visibleGroups.map((group) => (
                  <div key={group.benchmarkId} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 px-1 pb-1 border-b border-[#f2f4f7]">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: group.color }}
                        />
                        <span className="text-xs font-semibold text-[#101828]">
                          {group.name}
                        </span>
                        <span className="text-[11px] text-[#98a2b3]">
                          {group.items.length} 笔
                        </span>
                        {group.returnStats.hasCostBasis &&
                          group.returnStats.returnPercent !== undefined && (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-semibold tabular-nums ${
                                group.returnStats.returnPercent >= 0
                                  ? 'bg-rose-50 text-rose-600'
                                  : 'bg-emerald-50 text-emerald-700'
                              }`}
                            >
                              盈利率 {group.returnStats.returnPercent >= 0 ? '+' : ''}
                              {group.returnStats.returnPercent.toFixed(1)}%
                            </span>
                          )}
                        {group.returnStats.hasCostBasis &&
                          group.returnStats.linkedFutures &&
                          group.returnStats.projectedReturnPercent !== undefined && (
                            <span className="text-[10px] text-[#667085] tabular-nums">
                              期指预估 {group.returnStats.projectedReturnPercent >= 0 ? '+' : ''}
                              {group.returnStats.projectedReturnPercent.toFixed(1)}%
                            </span>
                          )}
                      </div>
                      <div className="text-xs font-semibold text-[#344054] tabular-nums shrink-0">
                        {formatCny(group.totalCny, 0)}
                        <span className="ml-1.5 text-[11px] font-normal text-[#667085]">
                          {group.percent.toFixed(1)}%
                        </span>
                      </div>
                    </div>

                    <div className="divide-y divide-[#f2f4f7]">
                      {group.items.map(renderHoldingRow)}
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
