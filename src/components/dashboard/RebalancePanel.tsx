import { useMemo, useState } from 'react';
import { Calculator } from 'lucide-react';
import type { AllocationDeviation } from '../../types/valuation';
import { calculateRebalancePlan } from '../../domain/rebalance';
import { formatCny, formatPercent, formatSignedPercent } from '../../utils/format';

interface RebalancePanelProps {
  allocations: AllocationDeviation[];
}

const PRESET_AMOUNTS = [2000, 5000, 10000, 20000];

export function RebalancePanel({ allocations }: RebalancePanelProps) {
  const [inputAmount, setInputAmount] = useState<string>('5000');
  const numericAmount = Math.max(0, Number(inputAmount) || 0);

  const plan = useMemo(
    () => calculateRebalancePlan(allocations, numericAmount),
    [allocations, numericAmount]
  );

  const buyItems = plan.filter((item) => item.suggestedBuyCny >= 1);

  return (
    <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <Calculator className="w-4 h-4 text-slate-700" />
            定投 / 再平衡助手
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            仅买入不卖出：优先补齐低配大类，使组合平滑逼近目标占比
          </p>
        </div>
      </div>

      {/* Input & Presets */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400 font-medium">
            ¥
          </span>
          <input
            type="number"
            min="0"
            step="100"
            value={inputAmount}
            onChange={(e) => setInputAmount(e.target.value)}
            placeholder="输入计划投入金额"
            className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-medium text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESET_AMOUNTS.map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => setInputAmount(String(amt))}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                numericAmount === amt
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              ¥{amt.toLocaleString('zh-CN')}
            </button>
          ))}
        </div>
      </div>

      {/* Suggested Allocation List */}
      {numericAmount <= 0 ? (
        <div className="text-xs text-slate-400 py-4 text-center">
          请输入大于 0 的新增资金金额查看分配建议
        </div>
      ) : buyItems.length === 0 ? (
        <div className="text-xs text-slate-400 py-4 text-center">
          请先在「配置与备份」中设置各核心大类的目标占比
        </div>
      ) : (
        <div className="divide-y divide-slate-100 border-t border-slate-100">
          {buyItems.map((item) => (
            <div
              key={item.benchmarkId}
              className="py-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-sm font-medium text-slate-900 truncate">
                    {item.name}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  当前 {formatPercent(item.currentPercent, true, 1)} → 买入后{' '}
                  <span className="text-slate-700 font-medium">
                    {formatPercent(item.postBuyPercent, true, 1)}
                  </span>
                  （目标 {formatPercent(item.targetPercent, true, 0)}，余偏{' '}
                  {formatSignedPercent(item.postDeviationPercent, true, 1)}）
                </div>
              </div>

              <div className="text-right shrink-0 tabular-nums">
                <div className="text-xs text-slate-400">建议买入</div>
                <div className="text-base font-semibold text-slate-900">
                  {formatCny(item.suggestedBuyCny, 0)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
