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

export function isWorkday(dateStr: string): boolean {
  const wd = getIsoWeekday(dateStr);
  return wd >= 1 && wd <= 5;
}

/**
 * Returns the next workday (Mon-Fri) strictly after fromDateStr.
 * e.g. Tue -> Wed, Fri -> Mon, Sat -> Mon, Sun -> Mon.
 */
export function getNextWorkdayDate(fromDateStr: string = formatLocalDate()): string {
  let cursor = addDays(fromDateStr, 1);
  while (!isWorkday(cursor)) {
    cursor = addDays(cursor, 1);
  }
  return cursor;
}

/**
 * Canonical key for identifying the same asset within the same account.
 * Used to avoid creating duplicate zero-share holdings when adding multiple DCA plans.
 */
export function getHoldingDedupKey(
  holding: Pick<Holding, 'accountId' | 'kind' | 'assetId' | 'code' | 'benchmarkId' | 'name'>
): string {
  const acc = holding.accountId;
  if (holding.kind === 'etf') {
    const idPart =
      holding.assetId?.trim() ||
      holding.code?.trim().toUpperCase() ||
      holding.name.trim().toLowerCase();
    return `${acc}|etf|${idPart}`;
  }
  if (holding.kind === 'otc_fund') {
    const digits = holding.code?.trim().replace(/\D/g, '') ?? '';
    if (digits.length === 6) {
      return `${acc}|otc|${digits}`;
    }
    return `${acc}|otc|${holding.benchmarkId}|${holding.name.trim().toLowerCase()}`;
  }
  return `${acc}|cash|${holding.name.trim().toLowerCase()}`;
}

export function findMatchingHolding(
  holdings: Holding[],
  candidate: Pick<Holding, 'accountId' | 'kind' | 'assetId' | 'code' | 'benchmarkId' | 'name'>
): Holding | undefined {
  const key = getHoldingDedupKey(candidate);
  const matches = holdings.filter((h) => getHoldingDedupKey(h) === key);
  if (matches.length === 0) return undefined;
  return [...matches].sort((a, b) => b.shares - a.shares)[0];
}

export interface DcaHoldingReconcileResult {
  deletedHoldingIds: string[];
  updatedPlans: DcaPlan[];
  updatedExecutions: DcaExecution[];
  hasChanges: boolean;
}

/**
 * Deduplicates zero-share holdings that share the same account + asset,
 * redirects any DCA plans/executions pointing to removed duplicates,
 * and cleans up orphaned zero-share non-cash holdings no longer referenced by any DCA plan.
 */
export function reconcileDcaHoldings(
  holdings: Holding[],
  plans: DcaPlan[],
  executions: DcaExecution[]
): DcaHoldingReconcileResult {
  const planCountByHolding = new Map<string, { active: number; total: number }>();
  for (const plan of plans) {
    const cur = planCountByHolding.get(plan.targetHoldingId) ?? { active: 0, total: 0 };
    cur.total += 1;
    if (plan.enabled) cur.active += 1;
    planCountByHolding.set(plan.targetHoldingId, cur);
  }

  const groups = new Map<string, Holding[]>();
  for (const h of holdings) {
    const key = getHoldingDedupKey(h);
    const list = groups.get(key) ?? [];
    list.push(h);
    groups.set(key, list);
  }

  const redirectMap = new Map<string, string>();
  const deletedSet = new Set<string>();

  for (const group of groups.values()) {
    if (group.length <= 1) continue;
    // Choose canonical holding: prefer positive shares (largest), then active DCA plans, then any DCA plans
    const sorted = [...group].sort((a, b) => {
      if ((a.shares > 0) !== (b.shares > 0)) return b.shares - a.shares;
      if (a.shares !== b.shares) return b.shares - a.shares;
      const pa = planCountByHolding.get(a.id) ?? { active: 0, total: 0 };
      const pb = planCountByHolding.get(b.id) ?? { active: 0, total: 0 };
      if (pa.active !== pb.active) return pb.active - pa.active;
      return pb.total - pa.total;
    });

    const canonical = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      const dup = sorted[i];
      if (dup.shares <= 0) {
        redirectMap.set(dup.id, canonical.id);
        deletedSet.add(dup.id);
      }
    }
  }

  const updatedPlans: DcaPlan[] = [];
  const effectivePlans: DcaPlan[] = plans.map((plan) => {
    const nextTarget = redirectMap.get(plan.targetHoldingId) ?? plan.targetHoldingId;
    const nextCash = plan.sourceCashHoldingId
      ? redirectMap.get(plan.sourceCashHoldingId) ?? plan.sourceCashHoldingId
      : undefined;
    if (
      nextTarget !== plan.targetHoldingId ||
      nextCash !== plan.sourceCashHoldingId
    ) {
      const next = {
        ...plan,
        targetHoldingId: nextTarget,
        sourceCashHoldingId: nextCash,
      };
      updatedPlans.push(next);
      return next;
    }
    return plan;
  });

  const updatedExecutions: DcaExecution[] = [];
  for (const ex of executions) {
    const nextTarget = redirectMap.get(ex.targetHoldingId) ?? ex.targetHoldingId;
    const nextCash = ex.sourceCashHoldingId
      ? redirectMap.get(ex.sourceCashHoldingId) ?? ex.sourceCashHoldingId
      : undefined;
    if (nextTarget !== ex.targetHoldingId || nextCash !== ex.sourceCashHoldingId) {
      updatedExecutions.push({
        ...ex,
        targetHoldingId: nextTarget,
        sourceCashHoldingId: nextCash,
      });
    }
  }

  // Clean up orphaned zero-share non-cash holdings with no DCA plans attached
  const referencedHoldingIds = new Set<string>();
  for (const plan of effectivePlans) {
    referencedHoldingIds.add(plan.targetHoldingId);
    if (plan.sourceCashHoldingId) {
      referencedHoldingIds.add(plan.sourceCashHoldingId);
    }
  }

  for (const h of holdings) {
    if (deletedSet.has(h.id)) continue;
    if (h.kind !== 'cash' && h.shares <= 0 && !referencedHoldingIds.has(h.id)) {
      deletedSet.add(h.id);
    }
  }

  const deletedHoldingIds = Array.from(deletedSet);
  return {
    deletedHoldingIds,
    updatedPlans,
    updatedExecutions,
    hasChanges:
      deletedHoldingIds.length > 0 ||
      updatedPlans.length > 0 ||
      updatedExecutions.length > 0,
  };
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
