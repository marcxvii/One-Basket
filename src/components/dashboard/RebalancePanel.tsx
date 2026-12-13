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
    <section className="paychain-card rounded-[16px] p-5 space-y-5">
      <div>
        <h2 className="text-[15px] font-semibold text-[#101828] flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-[#eef4ff] text-[#6172f3] flex items-center justify-center">
            <Calculator className="w-4 h-4" />
          </span>
          定投 / 再平衡助手
        </h2>
        <p className="text-xs text-[#667085] mt-1">
          输入计划新投入的资金，自动优先补齐低配大类（仅买入不卖出）
        </p>
      </div>

      {/* Paychain Withdraw-inspired Amount Input & Pill Presets */}
      <div className="space-y-3">
        <div className="relative">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-semibold text-[#667085]">
            ¥
          </span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="100"
            value={inputAmount}
            onChange={(e) => setInputAmount(e.target.value)}
            placeholder="输入新增投入金额"
            className="w-full pl-9 pr-4 py-3 rounded-[14px] border border-[#eaecf0] bg-[#fcfcfd] text-xl font-bold text-[#101828] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#6172f3]/20 focus:border-[#6172f3]"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {PRESET_AMOUNTS.map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => setInputAmount(String(amt))}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                numericAmount === amt
                  ? 'bg-[#6172f3] text-white'
                  : 'bg-[#eef4ff] text-[#6172f3] hover:bg-[#e0eaff]'
              }`}
            >
              ¥{amt.toLocaleString('zh-CN')}
            </button>
          ))}
        </div>
      </div>

      {numericAmount <= 0 ? (
        <div className="text-xs text-[#667085] py-4 text-center">
          请输入大于 0 的新增资金金额查看分配建议
        </div>
      ) : buyItems.length === 0 ? (
        <div className="text-xs text-[#667085] py-4 text-center">
          请先在「我的」页面设置各核心大类的目标占比
        </div>
      ) : (
        <div className="divide-y divide-[#f2f4f7] border-t border-[#f2f4f7]">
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
                  <span className="text-sm font-semibold text-[#101828] truncate">
                    {item.name}
                  </span>
                </div>
                <div className="text-[11px] text-[#667085] mt-0.5 tabular-nums">
                  {formatPercent(item.currentPercent, true, 1)} →{' '}
                  <span className="text-[#6172f3] font-semibold">
                    {formatPercent(item.postBuyPercent, true, 1)}
                  </span>
                  （目标 {formatPercent(item.targetPercent, true, 0)}，余偏{' '}
                  {formatSignedPercent(item.postDeviationPercent, true, 1)}）
                </div>
              </div>

              <div className="text-right shrink-0 tabular-nums">
                <div className="text-[11px] text-[#667085]">建议买入</div>
                <div className="text-base font-bold text-[#6172f3]">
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
