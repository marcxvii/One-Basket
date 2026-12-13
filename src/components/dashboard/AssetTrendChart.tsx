import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AssetSnapshot } from '../../types/portfolio';
import { formatCny, formatSignedCny, formatSignedPercent } from '../../utils/format';

interface AssetTrendChartProps {
  snapshots: AssetSnapshot[];
}

export function AssetTrendChart({ snapshots }: AssetTrendChartProps) {
  const [range, setRange] = useState<'30d' | 'all'>('30d');

  const data = useMemo(() => {
    const sorted = [...snapshots].sort((a, b) => a.date.localeCompare(b.date));
    const sliced = range === '30d' ? sorted.slice(-30) : sorted;
    return sliced.map((s) => ({
      ...s,
      label: s.date.slice(5), // MM-DD
    }));
  }, [snapshots, range]);

  const stats = useMemo(() => {
    if (data.length < 2) return null;
    const first = data[0].totalValueCny;
    const last = data[data.length - 1].totalValueCny;
    const diff = last - first;
    const pct = first > 0 ? diff / first : 0;
    return { diff, pct };
  }, [data]);

  return (
    <section className="paychain-card rounded-[16px] p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-[#101828]">资产走势</h2>
          {stats ? (
            <div className="text-xs mt-0.5 tabular-nums">
              <span className="text-[#667085] mr-1.5">区间变化</span>
              <span
                className={
                  stats.diff >= 0
                    ? 'text-rose-500 font-semibold'
                    : 'text-emerald-600 font-semibold'
                }
              >
                {formatSignedCny(stats.diff)} ({formatSignedPercent(stats.pct)})
              </span>
            </div>
          ) : (
            <div className="text-xs text-[#667085] mt-0.5">
              每日打开自动记录，次日起呈现曲线
            </div>
          )}
        </div>

        {snapshots.length > 30 && (
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[#f2f4f7] text-[11px]">
            <button
              type="button"
              onClick={() => setRange('30d')}
              className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                range === '30d'
                  ? 'bg-white text-[#101828] shadow-2xs'
                  : 'text-[#667085]'
              }`}
            >
              近 30 天
            </button>
            <button
              type="button"
              onClick={() => setRange('all')}
              className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                range === 'all'
                  ? 'bg-white text-[#101828] shadow-2xs'
                  : 'text-[#667085]'
              }`}
            >
              全部
            </button>
          </div>
        )}
      </div>

      {data.length >= 2 ? (
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 6, right: 6, left: -18, bottom: 0 }}>
              <defs>
                <linearGradient id="obTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6172f3" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#6172f3" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: '#98a2b3' }}
                minTickGap={24}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: '#98a2b3' }}
                domain={['auto', 'auto']}
                tickFormatter={(v: number) =>
                  v >= 10000 ? `${(v / 10000).toFixed(1)}w` : String(Math.round(v))
                }
              />
              <Tooltip
                formatter={(value: number) => [formatCny(value), '总资产']}
                labelFormatter={(label: string) => `日期 ${label}`}
                contentStyle={{
                  borderRadius: 12,
                  border: '1px solid rgba(148,163,184,0.2)',
                  fontSize: 12,
                }}
              />
              <Area
                type="monotone"
                dataKey="totalValueCny"
                stroke="#6172f3"
                strokeWidth={2.2}
                fill="url(#obTrendFill)"
                dot={false}
                activeDot={{ r: 4, fill: '#6172f3', stroke: '#ffffff', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="h-24 rounded-xl bg-[#f9fafb] flex items-center justify-center text-xs text-[#667085] tabular-nums">
          {data.length === 1
            ? `已记录今日基准：${formatCny(data[0].totalValueCny)}`
            : '暂无历史记录'}
        </div>
      )}
    </section>
  );
}
