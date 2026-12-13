import { useEffect, useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import { BENCHMARK_ORDER, type BenchmarkId, type PriceFeed } from '../../types/market';
import type { TargetAllocation } from '../../types/portfolio';
import { DEFAULT_TARGETS } from '../../services/storage';

interface TargetConfigFormProps {
  targets: TargetAllocation[];
  feed: PriceFeed;
  onSave: (targets: TargetAllocation[]) => Promise<void>;
}

export function TargetConfigForm({ targets, feed, onSave }: TargetConfigFormProps) {
  const [draft, setDraft] = useState<Record<BenchmarkId, number>>(() => {
    const map = {} as Record<BenchmarkId, number>;
    for (const b of BENCHMARK_ORDER) {
      map[b] = targets.find((t) => t.benchmarkId === b)?.targetPercent ?? 0;
    }
    return map;
  });
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const map = {} as Record<BenchmarkId, number>;
    for (const b of BENCHMARK_ORDER) {
      map[b] = targets.find((t) => t.benchmarkId === b)?.targetPercent ?? 0;
    }
    setDraft(map);
  }, [targets]);

  const total = BENCHMARK_ORDER.reduce((sum, b) => sum + (Number(draft[b]) || 0), 0);
  const isExact = Math.abs(total - 100) < 0.01;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const list: TargetAllocation[] = BENCHMARK_ORDER.map((b) => ({
      benchmarkId: b,
      targetPercent: Math.max(0, Number(draft[b]) || 0),
    }));
    await onSave(list);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleReset = () => {
    const map = {} as Record<BenchmarkId, number>;
    for (const b of BENCHMARK_ORDER) {
      map[b] = DEFAULT_TARGETS.find((t) => t.benchmarkId === b)?.targetPercent ?? 0;
    }
    setDraft(map);
  };

  return (
    <form
      onSubmit={handleSave}
      className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">核心大类目标占比（%）</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            用于计算偏离度与定投再平衡分配建议，总和建议为 100%
          </p>
        </div>
        <span
          className={`px-2.5 py-1 rounded-lg text-xs font-semibold tabular-nums shrink-0 ${
            isExact
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-amber-50 text-amber-700'
          }`}
        >
          合计 {total.toFixed(1)}%
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {BENCHMARK_ORDER.map((b) => {
          const meta = feed.benchmarks[b];
          return (
            <div
              key={b}
              className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: meta?.color ?? '#64748b' }}
                />
                <span className="text-xs font-medium text-slate-800 truncate">
                  {meta?.name ?? b}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={draft[b]}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      [b]: Number(e.target.value),
                    }))
                  }
                  className="w-16 px-2 py-1 text-right rounded-lg border border-slate-200 bg-white text-xs font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                />
                <span className="text-xs text-slate-400">%</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between pt-1">
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          恢复默认推荐比例
        </button>

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#6172f3] text-white text-xs font-semibold hover:bg-[#4a5ce2] transition-colors cursor-pointer paychain-fab-shadow"
        >
          {savedNotice ? (
            <>
              <Check className="w-3.5 h-3.5" />
              已保存
            </>
          ) : (
            '保存目标占比'
          )}
        </button>
      </div>
    </form>
  );
}
