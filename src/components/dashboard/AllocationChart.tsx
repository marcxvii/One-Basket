import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import type { AllocationDeviation } from '../../types/valuation';
import { formatCny, formatPercent, formatSignedPercent } from '../../utils/format';

interface AllocationChartProps {
  allocations: AllocationDeviation[];
  onEditTargets: () => void;
}

export function AllocationChart({ allocations, onEditTargets }: AllocationChartProps) {
  const activeRows = allocations.filter(
    (a) => a.currentValueCny > 0 || a.targetPercent > 0
  );

  const chartData = activeRows.map((a) => ({
    name: a.name,
    实际占比: Number(a.currentPercent.toFixed(2)),
    目标占比: Number(a.targetPercent.toFixed(2)),
    color: a.color,
  }));

  const targetSum = allocations.reduce((sum, a) => sum + a.targetPercent, 0);

  return (
    <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">资产配置与偏离度</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            跨平台按核心大类自动归集 · 目标合计 {targetSum.toFixed(0)}%
          </p>
        </div>
        <button
          type="button"
          onClick={onEditTargets}
          className="text-xs font-medium text-slate-600 hover:text-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors cursor-pointer"
        >
          调整目标占比
        </button>
      </div>

      {chartData.length > 0 && (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              barGap={4}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: '#64748b' }}
                axisLine={{ stroke: '#e2e8f0' }}
                tickLine={false}
              />
              <YAxis
                unit="%"
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: '#f8fafc' }}
                contentStyle={{
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  fontSize: '12px',
                  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
                }}
                formatter={(value: number) => `${value.toFixed(2)}%`}
              />
              <Bar dataKey="实际占比" fill="#0f172a" radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Bar dataKey="目标占比" fill="#cbd5e1" radius={[4, 4, 0, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Deviation Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-100 text-slate-400 font-medium">
              <th className="text-left py-2 pr-3 font-medium">核心大类</th>
              <th className="text-right py-2 px-2 font-medium">当前市值</th>
              <th className="text-right py-2 px-2 font-medium">实际占比</th>
              <th className="text-right py-2 px-2 font-medium">目标占比</th>
              <th className="text-right py-2 pl-2 font-medium">偏离度</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {activeRows.map((row) => {
              const dev = row.deviationPercent;
              const devClass =
                Math.abs(dev) < 0.5
                  ? 'text-slate-500'
                  : dev > 0
                    ? 'text-amber-600 font-medium'
                    : 'text-blue-600 font-medium';
              return (
                <tr key={row.benchmarkId} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: row.color }}
                      />
                      <span className="font-medium text-slate-800">{row.name}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-2 text-right text-slate-700">
                    {formatCny(row.currentValueCny, 0)}
                  </td>
                  <td className="py-2.5 px-2 text-right text-slate-900 font-medium">
                    {formatPercent(row.currentPercent, true, 1)}
                  </td>
                  <td className="py-2.5 px-2 text-right text-slate-500">
                    {formatPercent(row.targetPercent, true, 1)}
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
