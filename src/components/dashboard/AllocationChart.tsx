import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import type { AllocationDeviation } from '../../types/valuation';
import type { DcaAnalyticsSummary } from '../../domain/dca';
import { formatCny, formatPercent, formatSignedPercent } from '../../utils/format';

interface AllocationChartProps {
  allocations: AllocationDeviation[];
  totalValueCny: number;
  dcaSummary?: DcaAnalyticsSummary;
  onEditTargets: () => void;
}

export function AllocationChart({
  allocations,
  totalValueCny,
  dcaSummary,
  onEditTargets,
}: AllocationChartProps) {
  const hasDca = Boolean(dcaSummary && dcaSummary.totalDcaAmountCny > 0);
  const baseValueCny = Math.max(0, totalValueCny - (dcaSummary?.totalDcaAmountCny ?? 0));
  const activeRows = allocations.filter(
    (a) => a.currentValueCny > 0 || a.targetPercent > 0
  );

  const chartData = activeRows.map((a) => ({
    name: a.name,
    实际占比: Number(a.currentPercent.toFixed(2)),
    目标占比: Number(a.targetPercent.toFixed(2)),
  }));

  const targetSum = allocations.reduce((sum, a) => sum + a.targetPercent, 0);

  // Paychain dual stat pills: largest underweight vs largest overweight
  const mostUnder = [...activeRows].sort((a, b) => a.deviationPercent - b.deviationPercent)[0];
  const mostOver = [...activeRows].sort((a, b) => b.deviationPercent - a.deviationPercent)[0];

  return (
    <section className="paychain-card rounded-[16px] p-5 space-y-5">
      {/* Paychain Analytics Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs text-[#475467]">资产配置</div>
          <div className="text-2xl font-bold text-[#101828] tabular-nums mt-0.5">
            {formatCny(totalValueCny, 0)}
          </div>
          {hasDca && dcaSummary && (
            <div className="text-[11px] text-[#667085] mt-1 tabular-nums flex items-center gap-2">
              <span>底仓 {formatCny(baseValueCny, 0)}</span>
              <span>·</span>
              <span className="text-amber-600 font-medium">
                定投 {formatCny(dcaSummary.totalDcaAmountCny, 0)}
              </span>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onEditTargets}
          className="px-3 py-1.5 rounded-lg bg-[#f2f4f7] hover:bg-[#e5e7eb] text-xs font-semibold text-[#475467] transition-colors cursor-pointer"
        >
          目标 {targetSum.toFixed(0)}% · 调整
        </button>
      </div>

      {/* Paychain Signature #6172F3 vs #FDE272 Paired Slim Bar Chart */}
      {chartData.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-4 text-[11px] text-[#667085]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#6172f3]" />
              实际占比
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-[#fde272]" />
              目标占比
            </span>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 4, left: -20, bottom: 0 }}
                barGap={4}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eaecf0" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: '#969696' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  unit="%"
                  tick={{ fontSize: 10, fill: '#969696' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#f9fafb' }}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #eaecf0',
                    fontSize: '12px',
                    boxShadow: '0 4px 16px rgba(16, 24, 40, 0.08)',
                  }}
                  formatter={(value: number) => `${value.toFixed(2)}%`}
                />
                <Bar dataKey="实际占比" fill="#6172f3" radius={[4, 4, 0, 0]} maxBarSize={12} />
                <Bar dataKey="目标占比" fill="#fde272" radius={[4, 4, 0, 0]} maxBarSize={12} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Paychain Dual Stat Cards (Income / Expense style adapted to Underweight / Overweight) */}
      {mostUnder && mostOver && (
        <div className="grid grid-cols-2 gap-3">
          <div className="border border-[#eaecf0] rounded-[16px] p-3 flex items-center gap-3">
            <div className="w-7 h-7 rounded-full bg-[#6172f3] text-white flex items-center justify-center shrink-0">
              <ArrowUpRight className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-[#667085] truncate">最需补仓</div>
              <div className="text-xs font-semibold text-[#101828] truncate mt-0.5 tabular-nums">
                {mostUnder.name} {formatSignedPercent(mostUnder.deviationPercent, true, 1)}
              </div>
            </div>
          </div>

          <div className="border border-[#eaecf0] rounded-[16px] p-3 flex items-center gap-3">
            <div className="w-7 h-7 rounded-full bg-[#fde272] text-[#101828] flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-[#667085] truncate">当前超配</div>
              <div className="text-xs font-semibold text-[#101828] truncate mt-0.5 tabular-nums">
                {mostOver.name} {formatSignedPercent(mostOver.deviationPercent, true, 1)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Deviation Breakdown Table */}
      <div className="overflow-x-auto pt-1">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-[#f2f4f7] text-[#667085]">
              <th className="text-left py-2 pr-2 font-medium">核心大类</th>
              <th className="text-right py-2 px-2 font-medium">市值</th>
              <th className="text-right py-2 px-2 font-medium">实际 / 目标</th>
              <th className="text-right py-2 pl-2 font-medium">偏离</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f2f4f7] tabular-nums">
            {activeRows.map((row) => {
              const dev = row.deviationPercent;
              const devClass =
                Math.abs(dev) < 0.5
                  ? 'text-[#667085]'
                  : dev > 0
                    ? 'text-amber-600 font-semibold'
                    : 'text-[#6172f3] font-semibold';
              return (
                <tr key={row.benchmarkId}>
                  <td className="py-2.5 pr-2">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: row.color }}
                      />
                      <span className="font-medium text-[#101828]">{row.name}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-2 text-right text-[#344054]">
                    <div>{formatCny(row.currentValueCny, 0)}</div>
                    {(dcaSummary?.byBenchmark[row.benchmarkId] ?? 0) > 0 && (
                      <div className="text-[10px] text-amber-600 font-medium">
                        定投 {formatCny(dcaSummary!.byBenchmark[row.benchmarkId]!, 0)}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-2 text-right text-[#667085]">
                    <span className="text-[#101828] font-medium">
                      {formatPercent(row.currentPercent, true, 1)}
                    </span>
                    {' / '}
                    {formatPercent(row.targetPercent, true, 0)}
                  </td>
                  <td className={`py-2.5 pl-2 text-right ${devClass}`}>
                    {formatSignedPercent(dev, true, 1)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
