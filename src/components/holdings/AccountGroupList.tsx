import { Crosshair, Pencil, Trash2, Building2 } from 'lucide-react';
import type { PriceFeed } from '../../types/market';
import type { AccountSummary, HoldingValuation } from '../../types/valuation';
import {
  formatCny,
  formatNumber,
  formatSignedCny,
  formatSignedPercent,
} from '../../utils/format';
import { BenchmarkEmblem } from '../ui/PaychainArtwork';

interface AccountGroupListProps {
  accountSummaries: AccountSummary[];
  feed: PriceFeed;
  onCalibrate: (val: HoldingValuation) => void;
  onEdit: (val: HoldingValuation) => void;
  onDelete: (id: string, name: string) => void;
}

export function AccountGroupList({
  accountSummaries,
  feed,
  onCalibrate,
  onEdit,
  onDelete,
}: AccountGroupListProps) {
  if (accountSummaries.length === 0) {
    return (
      <div className="bg-white border border-slate-200/80 rounded-2xl p-8 text-center text-xs text-slate-400">
        当前筛选条件下暂无平台或持仓记录
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {accountSummaries.map((group) => {
        const pnlColor =
          group.dailyPnlCny > 0
            ? 'text-rose-600'
            : group.dailyPnlCny < 0
              ? 'text-emerald-600'
              : 'text-slate-400';

        return (
          <div
            key={group.account.id}
            className="paychain-card rounded-[16px] overflow-hidden"
          >
            {/* Account Header */}
            <div className="px-5 py-3.5 bg-[#fcfcfd] border-b border-[#f2f4f7] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#eef4ff] text-[#6172f3] flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <span className="font-semibold text-sm text-[#101828] truncate">
                  {group.account.name}
                </span>
                <span className="text-[11px] text-[#667085]">
                  {group.holdings.length} 项
                </span>
              </div>
              <div className="text-right tabular-nums shrink-0">
                <div className="text-sm font-semibold text-slate-900">
                  {formatCny(group.totalValueCny)}
                </div>
                <div className={`text-[11px] ${pnlColor}`}>
                  今日 {formatSignedCny(group.dailyPnlCny)} ({formatSignedPercent(group.dailyChangePercent)})
                </div>
              </div>
            </div>

            {/* Holdings List */}
            {group.holdings.length === 0 ? (
              <div className="px-5 py-5 text-xs text-slate-400">
                该平台下暂无持仓，点击右上角「添加持仓」录入。
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {group.holdings.map((val) => {
                  const { holding } = val;
                  const benchmarkMeta = feed.benchmarks[holding.benchmarkId];
                  const itemPnlColor =
                    val.dailyPnlCny > 0
                      ? 'text-rose-600'
                      : val.dailyPnlCny < 0
                        ? 'text-emerald-600'
                        : 'text-slate-400';

                  const kindBadge =
                    holding.kind === 'etf'
                      ? holding.currency === 'USD'
                        ? '美股 ETF'
                        : 'A股 ETF'
                      : holding.kind === 'otc_fund'
                        ? val.navSource === 'official'
                          ? `场外 · 官方净值`
                          : `场外 · 映射${benchmarkMeta?.name ?? holding.benchmarkId}`
                        : '现金 / 货基';

                  return (
                    <div
                      key={holding.id}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-[44px] h-[44px] rounded-[12px] border border-[#f2f4f7] bg-white flex items-center justify-center shrink-0">
                          <BenchmarkEmblem benchmarkId={holding.benchmarkId} />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-medium text-[#101828] truncate">
                              {holding.name}
                            </span>
                            {holding.code && (
                              <span className="text-[11px] font-mono text-[#98a2b3]">
                                {holding.code}
                              </span>
                            )}
                            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#eef4ff] text-[#6172f3] font-medium">
                              {kindBadge}
                            </span>
                          </div>

                          <div className="text-xs text-[#667085] tabular-nums flex flex-wrap items-center gap-x-3 gap-y-0.5">
                            <span>份额 {formatNumber(holding.shares, 4)}</span>
                            <span>
                              {holding.kind === 'otc_fund' && val.navSource === 'official'
                                ? '净值 '
                                : '单价 '}
                              {holding.currency === 'USD' ? '$' : '¥'}
                              {formatNumber(val.unitPrice, 4)}
                            </span>
                            {holding.kind === 'otc_fund' && val.navSource === 'official' && val.priceAsOf && (
                              <span className="text-[11px] text-emerald-600 font-mono">
                                {val.priceAsOf.slice(5)}确认
                              </span>
                            )}
                            {holding.kind === 'otc_fund' &&
                              val.navSource !== 'official' &&
                              holding.otcAnchor?.fxAffected && (
                                <span className="text-[11px] text-[#98a2b3]">
                                  含{holding.otcAnchor.fxPair}汇率
                                </span>
                              )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                        <div className="text-left sm:text-right tabular-nums">
                          <div className="text-sm font-semibold text-slate-900">
                            {formatCny(val.marketValueCny)}
                          </div>
                          <div className={`text-[11px] ${itemPnlColor}`}>
                            {formatSignedCny(val.dailyPnlCny)} ({formatSignedPercent(val.dailyChangePercent)})
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onCalibrate(val)}
                            title="一键校准份额或总金额"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#e0eaff] text-[#6172f3] text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Crosshair className="w-3.5 h-3.5" />
                            <span>校准</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onEdit(val)}
                            title="编辑"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(holding.id, holding.name)}
                            title="删除"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
