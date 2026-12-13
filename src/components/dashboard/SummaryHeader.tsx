import { Clock, TrendingUp, TrendingDown, Sparkles, Plus } from 'lucide-react';
import type { PriceFeed } from '../../types/market';
import type { PriceSource } from '../../services/market/priceService';
import type { PortfolioSummary } from '../../types/valuation';
import {
  formatCny,
  formatDateTime,
  formatSignedCny,
  formatSignedPercent,
} from '../../utils/format';

interface SummaryHeaderProps {
  summary: PortfolioSummary;
  feed: PriceFeed;
  priceSource: PriceSource | null;
  hasHoldings: boolean;
  onAddHolding: () => void;
  onLoadDemo: () => void;
}

export function SummaryHeader({
  summary,
  feed,
  priceSource,
  hasHoldings,
  onAddHolding,
  onLoadDemo,
}: SummaryHeaderProps) {
  const isGain = summary.dailyPnlCny > 0;
  const isLoss = summary.dailyPnlCny < 0;
  const pnlColor = isGain
    ? 'text-rose-600'
    : isLoss
      ? 'text-emerald-600'
      : 'text-slate-500';

  return (
    <section className="space-y-4">
      <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-500 mb-1.5">
              总资产估值（折算人民币）
            </div>
            <div className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 tabular-nums">
              {formatCny(summary.totalValueCny)}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <div>
              <div className="text-xs text-slate-500 mb-1">今日预估盈亏</div>
              <div className={`flex items-center gap-1.5 text-lg font-semibold tabular-nums ${pnlColor}`}>
                {isGain && <TrendingUp className="w-4 h-4" />}
                {isLoss && <TrendingDown className="w-4 h-4" />}
                <span>{formatSignedCny(summary.dailyPnlCny)}</span>
                <span className="text-xs font-medium px-1.5 py-0.5 rounded-md bg-slate-100">
                  {formatSignedPercent(summary.dailyChangePercent)}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>行情更新：{formatDateTime(feed.updatedAt)}</span>
            {priceSource === 'cache' && (
              <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-medium">
                离线缓存
              </span>
            )}
            {priceSource === 'bundled' && (
              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                内置行情
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <span>USD/CNY {feed.fxRates['USD/CNY'].rate.toFixed(4)}</span>
            <span className="text-slate-300">|</span>
            <span>HKD/CNY {feed.fxRates['HKD/CNY'].rate.toFixed(4)}</span>
            <span className="text-slate-300">|</span>
            <span>JPY/CNY {feed.fxRates['JPY/CNY'].rate.toFixed(4)}</span>
          </div>
        </div>
      </div>

      {!hasHoldings && (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-6 text-center space-y-3">
          <div className="text-sm font-medium text-slate-800">
            还没有录入任何持仓
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            所有数据仅保存在本机浏览器 IndexedDB 中。你可以立即录入第一笔持仓，或先一键载入模拟多平台组合体验完整看板。
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onAddHolding}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              添加第一笔持仓
            </button>
            <button
              type="button"
              onClick={onLoadDemo}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              载入示例组合体验
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
