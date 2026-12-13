import {
  Plus,
  Crosshair,
  Calculator,
  Download,
  RefreshCw,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  Briefcase,
  Sparkles,
} from 'lucide-react';
import type { PriceFeed } from '../types/market';
import type { PortfolioSummary } from '../types/valuation';
import {
  formatCny,
  formatDateTime,
  formatSignedCny,
  formatSignedPercent,
} from '../utils/format';

interface DashboardPageProps {
  summary: PortfolioSummary;
  feed: PriceFeed;
  priceSource: 'network' | 'cache' | null;
  hasHoldings: boolean;
  onQuickAdd: () => void;
  onGoAnalytics: () => void;
  onGoHoldings: () => void;
  onGoSettings: () => void;
  onRefreshPrices: () => void;
  onLoadDemo: () => void;
}

export function DashboardPage({
  summary,
  feed,
  priceSource,
  hasHoldings,
  onQuickAdd,
  onGoAnalytics,
  onGoHoldings,
  onGoSettings,
  onRefreshPrices,
  onLoadDemo,
}: DashboardPageProps) {
  const isGain = summary.dailyPnlCny > 0;
  const isLoss = summary.dailyPnlCny < 0;

  const topHoldings = [...summary.holdingValuations]
    .sort((a, b) => b.marketValueCny - a.marketValueCny)
    .slice(0, 6);

  const quickActions = [
    { label: '记一笔', icon: Plus, onClick: onQuickAdd },
    { label: '一键校准', icon: Crosshair, onClick: onGoHoldings },
    { label: '定投计算', icon: Calculator, onClick: onGoAnalytics },
    { label: '备份数据', icon: Download, onClick: onGoSettings },
  ];

  return (
    <div className="space-y-4 pb-4">
      {/* Paychain Curved Indigo Hero Header */}
      <div className="paychain-hero-bg text-white px-5 pt-5 pb-20 md:rounded-b-[32px] rounded-b-[28px] safe-top">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs text-white/80 font-medium">你好 👋</div>
            <div className="text-base font-semibold tracking-tight mt-0.5">
              一篮子 One Basket
            </div>
          </div>

          <button
            type="button"
            onClick={onRefreshPrices}
            title="刷新静态行情"
            className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur flex items-center justify-center transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 text-white" />
          </button>
        </div>
      </div>

      {/* Floating Paychain Holographic Glass Asset Card */}
      <div className="px-4 sm:px-6 -mt-16 space-y-4">
        <div className="paychain-asset-card rounded-[20px] p-5 sm:p-6 text-white border border-white/25 relative overflow-hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-white/20 backdrop-blur flex items-center justify-center">
                <Briefcase className="w-3.5 h-3.5 text-white" />
              </div>
              <span className="text-xs font-medium text-white/90">总资产估值 (CNY)</span>
            </div>
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur font-medium">
              {priceSource === 'cache' ? '离线缓存' : '纯本地存储'}
            </span>
          </div>

          <div className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight tabular-nums">
            {formatCny(summary.totalValueCny)}
          </div>

          <div className="mt-4 pt-3.5 border-t border-white/20 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 tabular-nums font-medium">
              <span className="text-white/80">今日预估</span>
              {isGain && <TrendingUp className="w-3.5 h-3.5" />}
              {isLoss && <TrendingDown className="w-3.5 h-3.5" />}
              <span>{formatSignedCny(summary.dailyPnlCny)}</span>
              <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-[11px]">
                {formatSignedPercent(summary.dailyChangePercent)}
              </span>
            </div>
            <div className="text-[11px] text-white/80 tabular-nums">
              USD {feed.fxRates['USD/CNY'].rate.toFixed(2)} · {formatDateTime(feed.updatedAt).slice(5)}
            </div>
          </div>
        </div>

        {/* Paychain 4-Circle Quick Action Dock */}
        <div className="paychain-card rounded-[16px] px-4 py-4">
          <div className="grid grid-cols-4 gap-2">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.label}
                  type="button"
                  onClick={act.onClick}
                  className="flex flex-col items-center gap-2 group cursor-pointer"
                >
                  <div className="w-13 h-13 rounded-full bg-[#eef4ff] group-hover:bg-[#e0eaff] active:scale-95 text-[#6172f3] flex items-center justify-center transition-all">
                    <Icon className="w-5 h-5" strokeWidth={2} />
                  </div>
                  <span className="text-xs font-medium text-[#344054]">{act.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Empty State or Paychain-Style Holdings List */}
        {!hasHoldings ? (
          <div className="paychain-card rounded-[16px] p-6 text-center space-y-3">
            <div className="text-sm font-semibold text-[#101828]">篮子还是空的</div>
            <p className="text-xs text-[#667085] max-w-xs mx-auto">
              点上方「记一笔」或下方按钮，3 步录入你的第一笔基金或 ETF 持仓。
            </p>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onQuickAdd}
                className="px-4 py-2.5 rounded-xl bg-[#6172f3] hover:bg-[#4a5ce2] text-white text-xs font-semibold cursor-pointer"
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
          <div className="paychain-card rounded-[16px] px-5 py-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#101828]">核心持仓</h2>
              <button
                type="button"
                onClick={onGoHoldings}
                className="inline-flex items-center gap-0.5 text-xs font-medium text-[#6172f3] hover:text-[#4a5ce2] cursor-pointer"
              >
                <span>全部持仓</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-[#f2f4f7]">
              {topHoldings.map((val) => {
                const meta = feed.benchmarks[val.holding.benchmarkId];
                const accName =
                  summary.byAccount.find((a) => a.account.id === val.holding.accountId)?.account
                    .name ?? '';
                const pnlColor =
                  val.dailyPnlCny > 0
                    ? 'text-rose-500'
                    : val.dailyPnlCny < 0
                      ? 'text-emerald-600'
                      : 'text-[#667085]';

                return (
                  <div
                    key={val.holding.id}
                    onClick={onGoHoldings}
                    className="py-3 flex items-center justify-between gap-3 cursor-pointer active:bg-[#f9fafb]"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-[12px] border border-[#f2f4f7] bg-[#f9fafb] flex items-center justify-center shrink-0">
                        <span
                          className="w-3.5 h-3.5 rounded-full"
                          style={{ backgroundColor: meta?.color ?? '#6172f3' }}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#101828] truncate">
                          {val.holding.name}
                        </div>
                        <div className="text-xs text-[#667085] truncate mt-0.5">
                          {accName} · {meta?.name ?? val.holding.benchmarkId}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      <div className="text-sm font-semibold text-[#101828]">
                        {formatCny(val.marketValueCny, 0)}
                      </div>
                      <div className={`text-[11px] font-medium mt-0.5 ${pnlColor}`}>
                        {formatSignedCny(val.dailyPnlCny)} ({formatSignedPercent(val.dailyChangePercent)})
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Compact Platform Breakdown Strip */}
        {hasHoldings && (
          <div className="paychain-card rounded-[16px] px-5 py-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#101828]">各平台分布</h2>
              <button
                type="button"
                onClick={onGoAnalytics}
                className="inline-flex items-center gap-0.5 text-xs font-medium text-[#6172f3] cursor-pointer"
              >
                <span>配置偏离分析</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {summary.byAccount
                .filter((g) => g.holdings.length > 0)
                .map((g) => {
                  const pct =
                    summary.totalValueCny > 0
                      ? (g.totalValueCny / summary.totalValueCny) * 100
                      : 0;
                  return (
                    <div
                      key={g.account.id}
                      onClick={onGoHoldings}
                      className="p-3 rounded-[14px] border border-[#eaecf0] bg-[#fcfcfd] cursor-pointer hover:border-[#6172f3]/40 transition-colors"
                    >
                      <div className="text-xs font-medium text-[#667085] truncate">
                        {g.account.name}
                      </div>
                      <div className="text-sm font-semibold text-[#101828] tabular-nums mt-1">
                        {formatCny(g.totalValueCny, 0)}
                      </div>
                      <div className="text-[11px] text-[#6172f3] font-medium tabular-nums mt-0.5">
                        占比 {pct.toFixed(1)}% · {g.holdings.length} 笔
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
