import { Bell, SlidersHorizontal, TrendingDown, TrendingUp, Clock } from 'lucide-react';
import type { PriceFeed } from '../../types/market';
import { ACTION_TAG_META, type EvaluatedSignal } from '../../domain/signals';

interface SignalRadarCardProps {
  signals: EvaluatedSignal[];
  feed: PriceFeed;
  onOpenSettings: () => void;
}

export function SignalRadarCard({
  signals,
  feed,
  onOpenSettings,
}: SignalRadarCardProps) {
  const triggered = signals.filter((s) => s.status === 'triggered');
  const near = signals.filter((s) => s.status === 'near');
  const highlighted = [...triggered, ...near];
  const ms = feed.marketSignals;

  const formatPct = (rate: number) =>
    `${rate >= 0 ? '+' : ''}${(rate * 100).toFixed(2)}%`;

  return (
    <div className="paychain-card rounded-[16px] px-4 py-3.5 sm:px-5 space-y-3">
      {/* Header + Live VIX / Futures Strip */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-xl bg-[#eef4ff] text-[#6172f3] flex items-center justify-center shrink-0">
            <Bell className="w-3.5 h-3.5" />
          </span>
          <span className="text-[14px] font-semibold text-[#101828]">买卖时机</span>
          {triggered.length > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-rose-500 text-white font-semibold">
              {triggered.length} 条触发
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#f2f4f7] hover:bg-[#eaecf0] text-[11px] font-semibold text-[#475467] cursor-pointer shrink-0"
        >
          <SlidersHorizontal className="w-3 h-3" />
          策略设置
        </button>
      </div>

      {/* Compact Market Pulse Row (VIX + ES + NQ) */}
      {ms && (ms.vix || ms.esFutures || ms.nqFutures) && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar text-[11px] tabular-nums">
          {ms.vix && (
            <span
              className={`px-2.5 py-1 rounded-lg font-medium shrink-0 ${
                ms.vix.value >= 30
                  ? 'bg-emerald-50 text-emerald-700 font-semibold'
                  : ms.vix.value >= 25
                    ? 'bg-amber-50 text-amber-700 font-semibold'
                    : 'bg-[#f8f9fc] text-[#475467]'
              }`}
            >
              VIX {ms.vix.value.toFixed(1)}
            </span>
          )}
          {ms.esFutures && (
            <span className="px-2.5 py-1 rounded-lg bg-[#f8f9fc] text-[#475467] font-medium shrink-0">
              标普期指{' '}
              <strong
                className={
                  ms.esFutures.changePercent >= 0 ? 'text-rose-500' : 'text-emerald-600'
                }
              >
                {formatPct(ms.esFutures.changePercent)}
              </strong>
            </span>
          )}
          {ms.nqFutures && (
            <span className="px-2.5 py-1 rounded-lg bg-[#f8f9fc] text-[#475467] font-medium shrink-0">
              纳指期指{' '}
              <strong
                className={
                  ms.nqFutures.changePercent >= 0 ? 'text-rose-500' : 'text-emerald-600'
                }
              >
                {formatPct(ms.nqFutures.changePercent)}
              </strong>
            </span>
          )}
        </div>
      )}

      {/* Triggered or Near Signals */}
      {highlighted.length > 0 ? (
        <div className="space-y-2">
          {highlighted.map((sig) => {
            const tag = ACTION_TAG_META[sig.rule.actionTag];
            const isSell = sig.rule.side === 'sell';
            const isTriggered = sig.status === 'triggered';
            return (
              <div
                key={sig.rule.id}
                className={`rounded-xl px-3.5 py-2.5 border space-y-1 ${
                  isTriggered
                    ? isSell
                      ? 'bg-rose-50/80 border-rose-200/80'
                      : 'bg-emerald-50/80 border-emerald-200/80'
                    : 'bg-amber-50/60 border-amber-200/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isSell ? (
                      <TrendingUp className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    ) : (
                      <TrendingDown className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    )}
                    <span className="text-xs font-semibold text-[#101828] truncate">
                      {sig.rule.name}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-md font-semibold shrink-0 ${
                      isTriggered ? tag.tone : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {isTriggered ? `推荐：${tag.label}` : '接近触发'}
                  </span>
                </div>
                <div className="text-[11px] text-[#475467] leading-relaxed">
                  {sig.detail}
                </div>
                {sig.timingHint && (
                  <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600">
                    <Clock className="w-3 h-3 shrink-0" />
                    <span>{sig.timingHint}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : signals.length > 0 ? (
        <div className="text-xs text-[#667085] flex items-center justify-between gap-2">
          <span>已监控 {signals.length} 条买卖策略，暂未触发操作信号</span>
        </div>
      ) : (
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full py-2 px-3 rounded-xl border border-dashed border-[#6172f3]/35 bg-[#eef4ff]/40 hover:bg-[#eef4ff] text-xs font-medium text-[#6172f3] text-left flex items-center justify-between cursor-pointer"
        >
          <span>设置纳指回血卖出线或 VIX 恐慌抄底提醒</span>
          <span className="text-[11px] font-semibold shrink-0">去配置 →</span>
        </button>
      )}
    </div>
  );
}
