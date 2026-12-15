import { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Repeat,
  Plus,
  Trash2,
  Pause,
  Play,
  RotateCcw,
  Wallet,
  Pencil,
  Check,
} from 'lucide-react';
import type {
  Account,
  DcaExecution,
  DcaFrequency,
  DcaPlan,
  Holding,
} from '../../types/portfolio';
import {
  formatLocalDate,
  getNextWorkdayDate,
  isWorkday,
} from '../../domain/dca';
import { formatCny, formatNumber, generateId } from '../../utils/format';
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll';

interface DcaPlanModalProps {
  accounts: Account[];
  holdings: Holding[];
  plans: DcaPlan[];
  executions: DcaExecution[];
  onSavePlan: (plan: DcaPlan) => Promise<void>;
  onTogglePlan: (planId: string, enabled: boolean) => Promise<void>;
  onDeletePlan: (planId: string) => Promise<void>;
  onRevertExecution: (executionId: string) => Promise<void>;
  onClose: () => void;
}

const WEEKDAY_LABELS = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
];

const QUICK_DCA_AMOUNTS = [100, 120, 200, 500];
const QUICK_MONTH_DAYS = [1, 5, 10, 15, 20, 25];

export function formatDcaFrequency(plan: DcaPlan): string {
  if (plan.frequency === 'workdays') return '每工作日';
  if (plan.frequency === 'daily') return '每天';
  if (plan.frequency === 'monthly') return `每月${plan.dayOfMonth ?? 10}日`;
  const wd = WEEKDAY_LABELS.find((w) => w.value === (plan.weekday ?? 4))?.label ?? '周四';
  return `每${wd}`;
}

export function DcaPlanModal({
  accounts,
  holdings,
  plans,
  executions,
  onSavePlan,
  onTogglePlan,
  onDeletePlan,
  onRevertExecution,
  onClose,
}: DcaPlanModalProps) {
  useLockBodyScroll();
  const investHoldings = useMemo(
    () => holdings.filter((h) => h.kind !== 'cash'),
    [holdings]
  );
  const cashHoldings = useMemo(
    () => holdings.filter((h) => h.kind === 'cash'),
    [holdings]
  );
  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a.name])),
    [accounts]
  );
  const holdingMap = useMemo(
    () => new Map(holdings.map((h) => [h.id, h])),
    [holdings]
  );

  const todayStr = formatLocalDate();
  const nextWorkdayStr = getNextWorkdayDate(todayStr);
  const todayIsWorkday = isWorkday(todayStr);

  const [tab, setTab] = useState<'plans' | 'history'>('plans');
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [targetHoldingId, setTargetHoldingId] = useState<string>(
    investHoldings[0]?.id ?? ''
  );
  const [sourceCashHoldingId, setSourceCashHoldingId] = useState<string>(
    cashHoldings[0]?.id ?? ''
  );
  const [amountInput, setAmountInput] = useState<string>('120');
  const [frequency, setFrequency] = useState<DcaFrequency>('workdays');
  const [weekday, setWeekday] = useState<number>(4);
  const [dayOfMonth, setDayOfMonth] = useState<number>(10);
  const [startDate, setStartDate] = useState<string>(() =>
    getNextWorkdayDate(formatLocalDate())
  );
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const editingPlan = useMemo(
    () => (editingPlanId ? plans.find((p) => p.id === editingPlanId) ?? null : null),
    [editingPlanId, plans]
  );

  // Keep targetHoldingId valid if holdings list shrinks (e.g. after deleting a plan)
  useEffect(() => {
    if (
      investHoldings.length > 0 &&
      !investHoldings.some((h) => h.id === targetHoldingId)
    ) {
      setTargetHoldingId(investHoldings[0].id);
    }
  }, [investHoldings, targetHoldingId]);

  const sortedExecutions = useMemo(
    () => [...executions].sort((a, b) => b.date.localeCompare(a.date)),
    [executions]
  );

  const resetFormToCreate = () => {
    setEditingPlanId(null);
    setTargetHoldingId(investHoldings[0]?.id ?? '');
    setSourceCashHoldingId(cashHoldings[0]?.id ?? '');
    setAmountInput('120');
    setFrequency('workdays');
    setWeekday(4);
    setDayOfMonth(10);
    setStartDate(getNextWorkdayDate(formatLocalDate()));
  };

  const handleStartEdit = (plan: DcaPlan) => {
    setEditingPlanId(plan.id);
    setTargetHoldingId(plan.targetHoldingId);
    setSourceCashHoldingId(plan.sourceCashHoldingId ?? '');
    setAmountInput(String(plan.amountCny));
    setFrequency(plan.frequency);
    setWeekday(plan.weekday ?? 4);
    setDayOfMonth(plan.dayOfMonth ?? 10);
    setStartDate(plan.startDate || getNextWorkdayDate(formatLocalDate()));
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 30);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCny = Number(amountInput);
    if (!targetHoldingId || !Number.isFinite(amountCny) || amountCny <= 0) return;

    setSaving(true);
    try {
      const plan: DcaPlan = editingPlan
        ? {
            ...editingPlan,
            targetHoldingId,
            sourceCashHoldingId: sourceCashHoldingId || undefined,
            amountCny: Number(amountCny.toFixed(2)),
            frequency,
            weekday: frequency === 'weekly' ? weekday : undefined,
            dayOfMonth: frequency === 'monthly' ? dayOfMonth : undefined,
            startDate: startDate || editingPlan.startDate || nextWorkdayStr,
          }
        : {
            id: generateId('dca'),
            targetHoldingId,
            sourceCashHoldingId: sourceCashHoldingId || undefined,
            amountCny: Number(amountCny.toFixed(2)),
            frequency,
            weekday: frequency === 'weekly' ? weekday : undefined,
            dayOfMonth: frequency === 'monthly' ? dayOfMonth : undefined,
            startDate: startDate || nextWorkdayStr,
            enabled: true,
            createdAt: new Date().toISOString(),
          };
      await onSavePlan(plan);
      if (editingPlan) {
        resetFormToCreate();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-none">
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#eef4ff] text-[#6172f3] flex items-center justify-center">
              <Repeat className="w-4 h-4" />
            </div>
            <h3 className="font-semibold text-base text-[#101828]">自动定投</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3">
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#f2f4f7] rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setTab('plans')}
              className={`py-1.5 rounded-lg font-medium cursor-pointer transition-colors ${
                tab === 'plans'
                  ? 'bg-white text-[#101828] shadow-xs'
                  : 'text-[#667085]'
              }`}
            >
              定投计划 ({plans.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`py-1.5 rounded-lg font-medium cursor-pointer transition-colors ${
                tab === 'history'
                  ? 'bg-white text-[#101828] shadow-xs'
                  : 'text-[#667085]'
              }`}
            >
              入账记录 ({executions.length})
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto overscroll-contain space-y-5 flex-1 safe-bottom">
          {tab === 'plans' ? (
            <>
              {/* Active / Paused Plans */}
              {plans.length > 0 && (
                <div className="space-y-2.5">
                  {plans.map((plan) => {
                    const target = holdingMap.get(plan.targetHoldingId);
                    const cash = plan.sourceCashHoldingId
                      ? holdingMap.get(plan.sourceCashHoldingId)
                      : undefined;
                    const isEditing = editingPlanId === plan.id;
                    return (
                      <div
                        key={plan.id}
                        className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                          isEditing
                            ? 'bg-[#eef4ff]/50 border-[#6172f3] ring-1 ring-[#6172f3]/25'
                            : plan.enabled
                              ? 'bg-white border-[#6172f3]/30'
                              : 'bg-slate-50 border-slate-200 opacity-65'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-[#101828] truncate">
                              {target?.name ?? '已删除持仓'}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-[#eef4ff] text-[#6172f3] text-[11px] font-semibold tabular-nums shrink-0">
                              {formatDcaFrequency(plan)} ¥{plan.amountCny}
                            </span>
                            {isEditing && (
                              <span className="px-1.5 py-0.5 rounded bg-[#6172f3] text-white text-[10px] font-medium shrink-0">
                                编辑中
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#667085] flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1">
                              <Wallet className="w-3 h-3" />
                              {cash ? `扣款：${cash.name}` : '不扣现金'}
                            </span>
                            <span>·</span>
                            <span>
                              {plan.lastExecutedDate
                                ? `已入账至 ${plan.lastExecutedDate}`
                                : `起投 ${plan.startDate}`}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(plan)}
                            title="编辑计划"
                            className={`p-1.5 rounded-lg cursor-pointer ${
                              isEditing
                                ? 'text-[#6172f3] bg-[#eef4ff]'
                                : 'text-slate-500 hover:text-[#6172f3] hover:bg-[#eef4ff]'
                            }`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onTogglePlan(plan.id, !plan.enabled)}
                            title={plan.enabled ? '暂停定投' : '恢复定投'}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#6172f3] hover:bg-[#eef4ff] cursor-pointer"
                          >
                            {plan.enabled ? (
                              <Pause className="w-4 h-4" />
                            ) : (
                              <Play className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm('删除该定投计划？（已入账历史保留）')) {
                                if (editingPlanId === plan.id) {
                                  resetFormToCreate();
                                }
                                void onDeletePlan(plan.id);
                              }
                            }}
                            title="删除计划"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* New Plan Form */}
              {investHoldings.length === 0 ? (
                <div className="rounded-2xl bg-[#f9fafb] border border-dashed border-slate-200 p-5 text-center text-xs text-[#667085]">
                  请先添加至少一笔基金或 ETF 持仓，再为其创建定投计划。
                </div>
              ) : (
                <form
                  ref={formRef}
                  onSubmit={handleSubmit}
                  className={`rounded-2xl border p-4 space-y-3.5 ${
                    editingPlan
                      ? 'bg-[#eef4ff]/40 border-[#6172f3]/40'
                      : 'bg-[#f9fafb] border-[#eaecf0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[#101828]">
                      {editingPlan ? '编辑定投计划' : '新建定投计划'}
                    </div>
                    {editingPlan && (
                      <button
                        type="button"
                        onClick={resetFormToCreate}
                        className="text-[11px] font-medium text-[#667085] hover:text-[#101828] cursor-pointer"
                      >
                        取消编辑
                      </button>
                    )}
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div>
                      <label className="block text-[11px] text-[#667085] mb-1">
                        定投目标持仓
                      </label>
                      <select
                        value={targetHoldingId}
                        onChange={(e) => setTargetHoldingId(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-[#101828]"
                        required
                      >
                        {investHoldings.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name}（{accountMap.get(h.accountId) ?? '账户'}）
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-[#667085] mb-1">
                          每次金额（元）
                        </label>
                        <input
                          type="number"
                          step="any"
                          min="1"
                          value={amountInput}
                          onChange={(e) => setAmountInput(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold tabular-nums"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#667085] mb-1">
                          频率
                        </label>
                        <select
                          value={frequency}
                          onChange={(e) =>
                            setFrequency(e.target.value as DcaFrequency)
                          }
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium"
                        >
                          <option value="workdays">每个工作日（周一至五）</option>
                          <option value="daily">每天（含周末）</option>
                          <option value="weekly">每周固定一天</option>
                          <option value="monthly">每月固定一天</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_DCA_AMOUNTS.map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setAmountInput(String(amt))}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold tabular-nums cursor-pointer ${
                            Number(amountInput) === amt
                              ? 'bg-[#6172f3] text-white'
                              : 'bg-white border border-slate-200 text-[#475467]'
                          }`}
                        >
                          ¥{amt}
                        </button>
                      ))}
                    </div>

                    {frequency === 'weekly' && (
                      <div className="flex gap-1.5">
                        {WEEKDAY_LABELS.map((w) => (
                          <button
                            key={w.value}
                            type="button"
                            onClick={() => setWeekday(w.value)}
                            className={`flex-1 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer ${
                              weekday === w.value
                                ? 'bg-[#6172f3] text-white'
                                : 'bg-white border border-slate-200 text-[#475467]'
                            }`}
                          >
                            {w.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {frequency === 'monthly' && (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap gap-1.5 items-center">
                          {QUICK_MONTH_DAYS.map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => setDayOfMonth(d)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium tabular-nums cursor-pointer ${
                                dayOfMonth === d
                                  ? 'bg-[#6172f3] text-white'
                                  : 'bg-white border border-slate-200 text-[#475467]'
                              }`}
                            >
                              {d}号
                            </button>
                          ))}
                          <div className="inline-flex items-center gap-1 text-[11px] text-[#667085] ml-auto">
                            <span>自定义</span>
                            <input
                              type="number"
                              min={1}
                              max={31}
                              value={dayOfMonth}
                              onChange={(e) =>
                                setDayOfMonth(
                                  Math.min(31, Math.max(1, Number(e.target.value) || 1))
                                )
                              }
                              className="w-12 h-7 px-2 rounded-lg border border-slate-200 bg-white text-center font-semibold text-[#101828] tabular-nums"
                            />
                            <span>号</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* First execution timing quick choice (shown when creating or editing an unexecuted plan) */}
                    {(!editingPlan || !editingPlan.lastExecutedDate) && (
                      <div>
                        <label className="block text-[11px] text-[#667085] mb-1.5">
                          首次扣款时间
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setStartDate(nextWorkdayStr)}
                            className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                              startDate === nextWorkdayStr
                                ? 'border-[#6172f3] bg-white ring-1 ring-[#6172f3]/30'
                                : 'border-slate-200 bg-white/70 hover:bg-white'
                            }`}
                          >
                            <div
                              className={`text-xs font-semibold ${
                                startDate === nextWorkdayStr
                                  ? 'text-[#6172f3]'
                                  : 'text-[#344054]'
                              }`}
                            >
                              下个工作日开始
                            </div>
                            <div className="text-[10px] text-[#667085] mt-0.5 tabular-nums">
                              {nextWorkdayStr} 起，今日不扣款
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => setStartDate(todayStr)}
                            className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                              startDate === todayStr
                                ? 'border-[#6172f3] bg-white ring-1 ring-[#6172f3]/30'
                                : 'border-slate-200 bg-white/70 hover:bg-white'
                            }`}
                          >
                            <div
                              className={`text-xs font-semibold ${
                                startDate === todayStr
                                  ? 'text-[#6172f3]'
                                  : 'text-[#344054]'
                              }`}
                            >
                              今天定投
                            </div>
                            <div className="text-[10px] text-[#667085] mt-0.5 tabular-nums">
                              {frequency === 'workdays' && !todayIsWorkday
                                ? `今日周末，将于 ${nextWorkdayStr} 入账`
                                : sourceCashHoldingId
                                  ? '今日立即扣减现金入账'
                                  : '今日立即记入第一笔'}
                            </div>
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] text-[#667085] mb-1">
                          自动扣款现金
                        </label>
                        <select
                          value={sourceCashHoldingId}
                          onChange={(e) => setSourceCashHoldingId(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                        >
                          <option value="">不扣除现金（仅记加仓）</option>
                          {cashHoldings.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}（{accountMap.get(c.accountId) ?? '账户'}）
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#667085] mb-1">
                          开始日期
                        </label>
                        <input
                          type="date"
                          value={startDate}
                          onChange={(e) => setStartDate(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs tabular-nums"
                          required
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {editingPlan && (
                      <button
                        type="button"
                        onClick={resetFormToCreate}
                        className="px-4 h-10 rounded-xl border border-slate-200 bg-white text-xs font-medium text-[#475467] hover:bg-slate-50 cursor-pointer shrink-0"
                      >
                        取消
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={saving || !targetHoldingId}
                      className="flex-1 h-10 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#6172f3] hover:bg-[#4a5ce2] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer paychain-fab-shadow"
                    >
                      {editingPlan ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      {saving
                        ? '保存中…'
                        : editingPlan
                          ? '保存修改'
                          : '开启自动定投'}
                    </button>
                  </div>
                </form>
              )}
            </>
          ) : sortedExecutions.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#667085]">
              暂无定投入账记录
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl overflow-hidden">
              {sortedExecutions.slice(0, 60).map((ex) => (
                <div
                  key={ex.id}
                  className="px-4 py-3 flex items-center justify-between gap-2 bg-white text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#101828] truncate">
                      {ex.targetHoldingName}
                    </div>
                    <div className="text-[11px] text-[#667085] tabular-nums mt-0.5">
                      {ex.date} · +{formatNumber(ex.addedShares, 2)} 份
                      {ex.sourceCashHoldingId ? ' · 已扣现金' : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="font-semibold text-[#6172f3] tabular-nums">
                      +{formatCny(ex.amountCny)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('撤销这笔定投并退回份额与现金？')) {
                          void onRevertExecution(ex.id);
                        }
                      }}
                      title="撤销此笔"
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
