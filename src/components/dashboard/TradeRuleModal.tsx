import { useState } from 'react';
import { X, Plus, Trash2, Bell, Power } from 'lucide-react';
import { BENCHMARK_ORDER, type BenchmarkId, type PriceFeed } from '../../types/market';
import type {
  TradeActionTag,
  TradeRule,
  TradeRuleMetric,
  TradeRuleOperator,
  TradeRuleSide,
} from '../../types/portfolio';
import { ACTION_TAG_META } from '../../domain/signals';
import { generateId } from '../../utils/format';
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll';

interface TradeRuleModalProps {
  rules: TradeRule[];
  feed: PriceFeed;
  onSaveRule: (rule: TradeRule) => Promise<void>;
  onToggleRule: (ruleId: string, enabled: boolean) => Promise<void>;
  onDeleteRule: (ruleId: string) => Promise<void>;
  onClose: () => void;
}

const QUICK_TEMPLATES: Array<Omit<TradeRule, 'id' | 'createdAt'>> = [
  {
    name: '纳指100 回血至 -5% 全部卖出',
    side: 'sell',
    metric: 'category_return',
    benchmarkId: 'NDX',
    operator: 'gte',
    threshold: -5,
    actionTag: 'all_sell',
    includeFutures: true,
    enabled: true,
  },
  {
    name: 'VIX 恐慌 ≥ 25 分批买入',
    side: 'buy',
    metric: 'vix',
    operator: 'gte',
    threshold: 25,
    actionTag: 'batch_buy',
    enabled: true,
  },
  {
    name: 'VIX 恐慌 ≥ 30 重仓买入',
    side: 'buy',
    metric: 'vix',
    operator: 'gte',
    threshold: 30,
    actionTag: 'heavy_buy',
    enabled: true,
  },
  {
    name: '标普期指单日跌破 -2% 逢跌买入',
    side: 'buy',
    metric: 'index_change',
    benchmarkId: 'SPX',
    operator: 'lte',
    threshold: -2,
    actionTag: 'batch_buy',
    includeFutures: true,
    enabled: true,
  },
];

const METRIC_LABELS: Record<TradeRuleMetric, string> = {
  category_return: '大类总盈利率 (%)',
  vix: 'VIX 恐慌指数',
  index_price: '核心指数点位',
  index_change: '指数/期指涨跌幅 (%)',
};

export function TradeRuleModal({
  rules,
  feed,
  onSaveRule,
  onToggleRule,
  onDeleteRule,
  onClose,
}: TradeRuleModalProps) {
  useLockBodyScroll();

  const [side, setSide] = useState<TradeRuleSide>('sell');
  const [metric, setMetric] = useState<TradeRuleMetric>('category_return');
  const [benchmarkId, setBenchmarkId] = useState<BenchmarkId>('NDX');
  const [operator, setOperator] = useState<TradeRuleOperator>('gte');
  const [thresholdInput, setThresholdInput] = useState<string>('-5');
  const [actionTag, setActionTag] = useState<TradeActionTag>('all_sell');
  const [includeFutures, setIncludeFutures] = useState<boolean>(true);
  const [customName, setCustomName] = useState<string>('');
  const [saving, setSaving] = useState(false);

  const nonCashBenchmarks = BENCHMARK_ORDER.filter((b) => b !== 'CASH');
  const sideActionTags = (Object.keys(ACTION_TAG_META) as TradeActionTag[]).filter(
    (k) => ACTION_TAG_META[k].side === side
  );

  const handleSideChange = (nextSide: TradeRuleSide) => {
    setSide(nextSide);
    if (nextSide === 'sell') {
      setMetric('category_return');
      setOperator('gte');
      setThresholdInput('-5');
      setActionTag('all_sell');
    } else {
      setMetric('vix');
      setOperator('gte');
      setThresholdInput('30');
      setActionTag('heavy_buy');
    }
  };

  const handleMetricChange = (nextMetric: TradeRuleMetric) => {
    setMetric(nextMetric);
    if (nextMetric === 'vix') {
      setOperator('gte');
      setThresholdInput('30');
    } else if (nextMetric === 'index_change') {
      setOperator(side === 'buy' ? 'lte' : 'gte');
      setThresholdInput(side === 'buy' ? '-2' : '2');
    } else if (nextMetric === 'index_price') {
      setOperator(side === 'buy' ? 'lte' : 'gte');
      setThresholdInput('');
    } else {
      setOperator(side === 'sell' ? 'gte' : 'lte');
      setThresholdInput(side === 'sell' ? '-5' : '-10');
    }
  };

  const handleApplyTemplate = async (tpl: (typeof QUICK_TEMPLATES)[number]) => {
    await onSaveRule({
      ...tpl,
      id: generateId('rule'),
      createdAt: new Date().toISOString(),
    });
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const threshold = Number(thresholdInput);
    if (!Number.isFinite(threshold)) return;

    const benchName = feed.benchmarks[benchmarkId]?.name ?? benchmarkId;
    const opSymbol = operator === 'gte' ? '≥' : '≤';
    const unit = metric === 'category_return' || metric === 'index_change' ? '%' : '';
    const autoName =
      metric === 'vix'
        ? `VIX ${opSymbol} ${threshold} ${ACTION_TAG_META[actionTag].label}`
        : `${benchName} ${METRIC_LABELS[metric].replace(' (%)', '')} ${opSymbol} ${threshold}${unit}`;

    setSaving(true);
    try {
      await onSaveRule({
        id: generateId('rule'),
        name: customName.trim() || autoName,
        side,
        metric,
        benchmarkId: metric === 'vix' ? undefined : benchmarkId,
        operator,
        threshold,
        actionTag,
        includeFutures:
          metric === 'category_return' || metric === 'index_change'
            ? includeFutures
            : undefined,
        enabled: true,
        createdAt: new Date().toISOString(),
      });
      setCustomName('');
    } finally {
      setSaving(false);
    }
  };

  const isUsBenchmark =
    benchmarkId === 'SPX' || benchmarkId === 'NDX' || benchmarkId === 'NDXT';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-none">
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[90vh] flex flex-col">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#eef4ff] text-[#6172f3] flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </div>
            <h3 className="font-semibold text-base text-[#101828]">买卖时机策略</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto overscroll-contain space-y-5 flex-1 safe-bottom">
          {/* Quick Templates */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-[#475467]">一键添加常用策略</div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.name}
                  type="button"
                  onClick={() => void handleApplyTemplate(tpl)}
                  className="px-2.5 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#e0eaff] text-[#6172f3] text-[11px] font-medium cursor-pointer transition-colors"
                >
                  + {tpl.name}
                </button>
              ))}
            </div>
          </div>

          {/* Existing Rules */}
          {rules.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#475467]">
                已配置策略 ({rules.length})
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {rules.map((rule) => {
                  const tagMeta = ACTION_TAG_META[rule.actionTag];
                  return (
                    <div
                      key={rule.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-semibold shrink-0 ${tagMeta.tone}`}
                          >
                            {tagMeta.label}
                          </span>
                          <span
                            className={`text-xs font-semibold truncate ${
                              rule.enabled ? 'text-[#101828]' : 'text-slate-400 line-through'
                            }`}
                          >
                            {rule.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#667085] mt-0.5">
                          {METRIC_LABELS[rule.metric]} {rule.operator === 'gte' ? '≥' : '≤'}{' '}
                          {rule.threshold}
                          {rule.metric === 'category_return' || rule.metric === 'index_change'
                            ? '%'
                            : ''}
                          {rule.includeFutures ? ' · 含美股期指预估' : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void onToggleRule(rule.id, !rule.enabled)}
                          title={rule.enabled ? '暂停策略' : '启用策略'}
                          className={`p-1.5 rounded-lg cursor-pointer ${
                            rule.enabled
                              ? 'text-emerald-600 hover:bg-emerald-50'
                              : 'text-slate-400 hover:bg-slate-100'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteRule(rule.id)}
                          title="删除策略"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Create New Rule Form */}
          <form
            onSubmit={handleCreate}
            className="rounded-2xl bg-[#f9fafb] border border-slate-200 p-4 space-y-3"
          >
            <div className="text-xs font-semibold text-[#101828]">自定义买卖规则</div>

            <div className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-slate-200 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => handleSideChange('sell')}
                className={`py-1.5 rounded-lg font-semibold cursor-pointer ${
                  side === 'sell' ? 'bg-rose-500 text-white' : 'text-[#667085]'
                }`}
              >
                卖出提醒
              </button>
              <button
                type="button"
                onClick={() => handleSideChange('buy')}
                className={`py-1.5 rounded-lg font-semibold cursor-pointer ${
                  side === 'buy' ? 'bg-emerald-600 text-white' : 'text-[#667085]'
                }`}
              >
                买入机会
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-[#667085] mb-1">监控指标</label>
                <select
                  value={metric}
                  onChange={(e) => handleMetricChange(e.target.value as TradeRuleMetric)}
                  className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                >
                  <option value="category_return">大类总盈利率 (%)</option>
                  <option value="vix">VIX 恐慌指数</option>
                  <option value="index_price">核心指数点位</option>
                  <option value="index_change">指数/期指涨跌幅 (%)</option>
                </select>
              </div>

              {metric !== 'vix' ? (
                <div>
                  <label className="block text-[11px] text-[#667085] mb-1">监控大类</label>
                  <select
                    value={benchmarkId}
                    onChange={(e) => setBenchmarkId(e.target.value as BenchmarkId)}
                    className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                  >
                    {nonCashBenchmarks.map((b) => (
                      <option key={b} value={b}>
                        {feed.benchmarks[b]?.name ?? b}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] text-[#667085] mb-1">推荐操作</label>
                  <select
                    value={actionTag}
                    onChange={(e) => setActionTag(e.target.value as TradeActionTag)}
                    className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
                  >
                    {sideActionTags.map((tag) => (
                      <option key={tag} value={tag}>
                        {ACTION_TAG_META[tag].label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] text-[#667085] mb-1">触发条件</label>
                <select
                  value={operator}
                  onChange={(e) => setOperator(e.target.value as TradeRuleOperator)}
                  className="w-full h-9 px-2 rounded-xl border border-slate-200 bg-white text-xs"
                >
                  <option value="gte">达到或高于 (≥)</option>
                  <option value="lte">跌至或低于 (≤)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#667085] mb-1">
                  目标值
                  {metric === 'category_return' || metric === 'index_change' ? ' (%)' : ''}
                </label>
                <input
                  type="number"
                  step="any"
                  value={thresholdInput}
                  onChange={(e) => setThresholdInput(e.target.value)}
                  placeholder={metric === 'vix' ? '30' : '-5'}
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold tabular-nums"
                  required
                />
              </div>
              {metric !== 'vix' && (
                <div>
                  <label className="block text-[11px] text-[#667085] mb-1">推荐操作</label>
                  <select
                    value={actionTag}
                    onChange={(e) => setActionTag(e.target.value as TradeActionTag)}
                    className="w-full h-9 px-2 rounded-xl border border-slate-200 bg-white text-xs"
                  >
                    {sideActionTags.map((tag) => (
                      <option key={tag} value={tag}>
                        {ACTION_TAG_META[tag].label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {(metric === 'category_return' || metric === 'index_change') && isUsBenchmark && (
              <label className="flex items-center gap-2 text-[11px] text-[#475467] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeFutures}
                  onChange={(e) => setIncludeFutures(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>综合美股期指（ES/NQ）实时涨跌预估，并在 15:00 前给出操作提示</span>
              </label>
            )}

            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="规则备注名（选填，留空自动生成）"
              className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs"
            />

            <button
              type="submit"
              disabled={saving}
              className="w-full h-10 rounded-xl bg-[#6172f3] hover:bg-[#4a5ce2] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              保存策略规则
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
