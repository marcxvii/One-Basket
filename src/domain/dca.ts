import type { BenchmarkId, PriceFeed } from '../types/market';
import type { DcaExecution, DcaPlan, Holding } from '../types/portfolio';
import { getFxRate, valuateHolding } from './valuation';

export function formatLocalDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateParts(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function addDays(dateStr: string, days: number): string {
  const dt = parseDateParts(dateStr);
  dt.setDate(dt.getDate() + days);
  return formatLocalDate(dt);
}

/** 1 = Mon ... 7 = Sun */
function getIsoWeekday(dateStr: string): number {
  const day = parseDateParts(dateStr).getDay();
  return day === 0 ? 7 : day;
}

function isMonthlyMatch(dateStr: string, targetDay: number): boolean {
  const [y, m, d] = dateStr.split('-').map(Number);
  const lastDayOfMonth = new Date(y, m, 0).getDate();
  const effectiveDay = Math.min(Math.max(1, targetDay), lastDayOfMonth);
  return d === effectiveDay;
}

export function getDueExecutionDates(
  plan: DcaPlan,
  todayStr: string,
  alreadyExecutedDates: Set<string>
): string[] {
  if (!plan.enabled || plan.amountCny <= 0) return [];
  if (!plan.startDate || plan.startDate > todayStr) return [];

  let cursor = plan.lastExecutedDate
    ? addDays(plan.lastExecutedDate, 1)
    : plan.startDate;
  if (cursor < plan.startDate) {
    cursor = plan.startDate;
  }

  const dates: string[] = [];
  let guard = 0;
  while (cursor <= todayStr && guard < 366) {
    guard++;
    const weekday = getIsoWeekday(cursor);
    const matches =
      plan.frequency === 'daily'
        ? true
        : plan.frequency === 'workdays'
          ? weekday >= 1 && weekday <= 5
          : plan.frequency === 'monthly'
            ? isMonthlyMatch(cursor, plan.dayOfMonth ?? 10)
            : weekday === (plan.weekday ?? 4);

    if (matches && !alreadyExecutedDates.has(cursor)) {
      dates.push(cursor);
    }
    cursor = addDays(cursor, 1);
  }

  return dates;
}

export interface DcaBatchResult {
  updatedHoldings: Holding[];
  updatedPlans: DcaPlan[];
  newExecutions: DcaExecution[];
}

/**
 * Pure local catch-up engine:
 * For all enabled DCA plans, executes every due date up to todayStr:
 * 1) Converts amountCny into new shares at the target holding's latest CNY unit price and adds to targetHolding.shares;
 * 2) Deducts amountCny from the linked cash holding (clamped at 0) if configured;
 * 3) Emits idempotent DcaExecution records and advances plan.lastExecutedDate.
 */
export function executeDueDcaPlans(
  plans: DcaPlan[],
  holdings: Holding[],
  existingExecutions: DcaExecution[],
  feed: PriceFeed,
  todayStr: string = formatLocalDate()
): DcaBatchResult {
  const assetMap = new Map(feed.assets.map((a) => [a.id, a]));
  const holdingMap = new Map(holdings.map((h) => [h.id, { ...h }]));
  const changedHoldingIds = new Set<string>();
  const updatedPlans: DcaPlan[] = [];
  const newExecutions: DcaExecution[] = [];

  const executedByPlan = new Map<string, Set<string>>();
  for (const ex of existingExecutions) {
    const set = executedByPlan.get(ex.planId) ?? new Set<string>();
    set.add(ex.date);
    executedByPlan.set(ex.planId, set);
  }

  const nowIso = new Date().toISOString();

  for (const plan of plans) {
    const target = holdingMap.get(plan.targetHoldingId);
    if (!target || !plan.enabled) continue;

    const executedDates = executedByPlan.get(plan.id) ?? new Set<string>();
    const dueDates = getDueExecutionDates(plan, todayStr, executedDates);
    if (dueDates.length === 0) continue;

    const val = valuateHolding(target, feed, assetMap);
    const unitPriceCny = val.unitPrice * val.fxRate;
    if (!Number.isFinite(unitPriceCny) || unitPriceCny <= 0) continue;

    let lastDate = plan.lastExecutedDate;

    for (const date of dueDates) {
      const addedShares = Number((plan.amountCny / unitPriceCny).toFixed(6));
      target.shares = Number((target.shares + addedShares).toFixed(6));
      if (typeof target.costBasisCny === 'number' && target.costBasisCny > 0) {
        target.costBasisCny = Number((target.costBasisCny + plan.amountCny).toFixed(2));
      }
      target.updatedAt = nowIso;
      changedHoldingIds.add(target.id);

      if (plan.sourceCashHoldingId) {
        const cash = holdingMap.get(plan.sourceCashHoldingId);
        if (cash) {
          const cashFx = getFxRate(feed, cash.currency).rate;
          const deductShares = cashFx > 0 ? plan.amountCny / cashFx : plan.amountCny;
          cash.shares = Number(Math.max(0, cash.shares - deductShares).toFixed(4));
          cash.updatedAt = nowIso;
          changedHoldingIds.add(cash.id);
        }
      }

      newExecutions.push({
        id: `dcaex_${plan.id}_${date}`,
        planId: plan.id,
        date,
        targetHoldingId: target.id,
        targetHoldingName: target.name,
        benchmarkId: target.benchmarkId,
        sourceCashHoldingId: plan.sourceCashHoldingId,
        amountCny: plan.amountCny,
        addedShares,
        unitPriceCny: Number(unitPriceCny.toFixed(6)),
        executedAt: nowIso,
      });

      lastDate = date;
    }

    updatedPlans.push({
      ...plan,
      lastExecutedDate: lastDate,
    });
  }

  const updatedHoldings = Array.from(changedHoldingIds)
    .map((id) => holdingMap.get(id)!)
    .filter(Boolean);

  return { updatedHoldings, updatedPlans, newExecutions };
}

export interface DcaAnalyticsSummary {
  totalDcaAmountCny: number;
  totalCount: number;
  byBenchmark: Partial<Record<BenchmarkId, number>>;
  byHolding: Record<string, number>;
  /** Cumulative DCA amount on or before a given YYYY-MM-DD date */
  cumulativeOnDate: (dateStr: string) => number;
}

export function summarizeDcaExecutions(
  executions: DcaExecution[]
): DcaAnalyticsSummary {
  const sorted = [...executions].sort((a, b) => a.date.localeCompare(b.date));
  const byBenchmark: Partial<Record<BenchmarkId, number>> = {};
  const byHolding: Record<string, number> = {};
  let totalDcaAmountCny = 0;

  for (const ex of sorted) {
    totalDcaAmountCny += ex.amountCny;
    byBenchmark[ex.benchmarkId] = (byBenchmark[ex.benchmarkId] ?? 0) + ex.amountCny;
    byHolding[ex.targetHoldingId] = (byHolding[ex.targetHoldingId] ?? 0) + ex.amountCny;
  }

  return {
    totalDcaAmountCny,
    totalCount: sorted.length,
    byBenchmark,
    byHolding,
    cumulativeOnDate: (dateStr: string) => {
      let sum = 0;
      for (const ex of sorted) {
        if (ex.date <= dateStr) sum += ex.amountCny;
        else break;
      }
      return Number(sum.toFixed(2));
    },
  };
}
