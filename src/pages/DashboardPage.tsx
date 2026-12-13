import { RefreshCw, ChevronRight, Sparkles, Wifi } from 'lucide-react';
import type { PriceFeed } from '../types/market';
import type { PriceSource } from '../services/market/priceService';
import type { PortfolioSummary } from '../types/valuation';
import {
  formatCny,
  formatSignedCny,
  formatSignedPercent,
} from '../utils/format';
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
  hasHoldings,
  onQuickAdd,
  onGoAnalytics,
  onGoHoldings,
  onGoSettings,
  onRefreshPrices,
  onLoadDemo,
}: DashboardPageProps) {
  const topHoldings = [...summary.holdingValuations]
    .sort((a, b) => b.marketValueCny - a.marketValueCny)
    .slice(0, 6);

  const quickActions = [
    { label: '记一笔', kind: 'add' as const, onClick: onQuickAdd },
    { label: '一键校准', kind: 'calibrate' as const, onClick: onGoHoldings },
    { label: '定投计算', kind: 'rebalance' as const, onClick: onGoAnalytics },
    { label: '备份数据', kind: 'backup' as const, onClick: onGoSettings },
  ];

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

          {/* Paychain rounded-square frosted notification/refresh button */}
          <button
            type="button"
            onClick={onRefreshPrices}
            title="刷新静态行情"
            className="w-11 h-11 rounded-[14px] border border-white/25 bg-white/10 hover:bg-white/20 backdrop-blur-xs flex items-center justify-center transition-colors cursor-pointer"
          >
            <RefreshCw className="w-[18px] h-[18px] text-white" />
          </button>
        </div>
      </div>

      {/* Content Cards cleanly layered above the seamless dome */}
      <div className="max-w-4xl mx-auto px-5 sm:px-6 relative z-10 space-y-5">
        {/* Top Hero Card Row: mobile stacked 1:1, desktop golden-ratio 380px bank card + 2x2 quick action card */}
        <div className="grid grid-cols-1 md:grid-cols-[minmax(350px,400px)_1fr] gap-5 items-stretch">
          {/* 1:1 Paychain Holographic Bank-Style Asset Card (h=196px) */}
          <div className="paychain-asset-card rounded-[16px] h-[196px] p-5 text-white relative overflow-hidden flex flex-col justify-between">
          {/* Subtle diagonal glass sheen */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-35"
            style={{
              background:
                'linear-gradient(125deg, rgba(255,255,255,0) 20%, rgba(255,255,255,0.45) 45%, rgba(255,255,255,0) 68%)',
            }}
          />

          {/* Top Row: geometric dot logo + contactless & overlapping circles */}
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

          {/* Middle Row: Monospaced daily PnL line (matching card number slot) */}
          <div className="relative z-10 pt-2">
            <div className="text-[13px] font-medium text-white/85 tracking-wide tabular-nums">
              今日预估 &nbsp;{formatSignedCny(summary.dailyPnlCny)} &nbsp;(
              {formatSignedPercent(summary.dailyChangePercent)})
            </div>
          </div>

          {/* Bottom Row: Balance label + crisp amount on left, EMV chip on right */}
          <div className="relative z-10 flex items-end justify-between">
            <div>
              <div className="text-[11px] text-white/70 font-medium">
                总资产估值 (CNY) · USD {feed.fxRates['USD/CNY'].rate.toFixed(2)}
              </div>
              <div className="text-[24px] sm:text-[26px] font-semibold tracking-tight leading-tight tabular-nums mt-0.5">
                {formatCny(summary.totalValueCny)}
              </div>
            </div>
            <PaychainCardChip />
          </div>
        </div>

          {/* 1:1 Paychain 4-Circle Two-Tone Quick Action Bar (4-col row on mobile, 2x2 balanced card on desktop) */}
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

        {/* 1:1 Paychain Transactions-Style Core Holdings Card */}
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
          <div className="paychain-card rounded-[16px] px-5 py-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-[#101828]">核心持仓</h2>
              <button
                type="button"
                onClick={onGoHoldings}
                className="inline-flex items-center gap-0.5 text-[13px] font-normal text-[#101828] hover:text-[#6172f3] transition-colors cursor-pointer"
              >
                <span>全部持仓</span>
                <ChevronRight className="w-4 h-4 text-[#667085]" />
              </button>
            </div>

            <div className="divide-y divide-[#f2f4f7] border-t border-[#f2f4f7]">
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
                    className="py-3.5 flex items-center justify-between gap-3 cursor-pointer active:bg-[#f8f9fc]"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-[48px] h-[48px] rounded-[12px] border border-[#f2f4f7] bg-white flex items-center justify-center shrink-0">
                        <BenchmarkEmblem benchmarkId={val.holding.benchmarkId} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[14px] font-medium text-[#101828] truncate">
                          {val.holding.name}
                        </div>
                        <div className="text-[12px] text-[#667085] truncate mt-0.5">
                          {accName} · {meta?.name ?? val.holding.benchmarkId}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      <div className="text-[14px] font-semibold text-[#344054]">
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
      </div>
    </div>
  );
}
