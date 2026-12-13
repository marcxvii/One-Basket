import { describe, expect, it } from 'vitest';
import type { AllocationDeviation } from '../../types/valuation';
import { calculateRebalancePlan } from '../rebalance';

function makeAlloc(
  benchmarkId: AllocationDeviation['benchmarkId'],
  currentValueCny: number,
  targetPercent: number,
  totalValueCny: number
): AllocationDeviation {
  const currentPercent = totalValueCny > 0 ? (currentValueCny / totalValueCny) * 100 : 0;
  return {
    benchmarkId,
    name: benchmarkId,
    color: '#6172f3',
    currentValueCny,
    currentPercent,
    targetPercent,
    deviationPercent: currentPercent - targetPercent,
  };
}

describe('rebalance buy-only calculator', () => {
  it('allocates new cash strictly to underweighted categories proportionally to deficit', () => {
    // Current total = 100,000: SPX 70k (target 50%), NDX 20k (target 30%), GOLD 10k (target 20%)
    const allocs: AllocationDeviation[] = [
      makeAlloc('SPX', 70000, 50, 100000),
      makeAlloc('NDX', 20000, 30, 100000),
      makeAlloc('GOLD', 10000, 20, 100000),
    ];

    const plan = calculateRebalancePlan(allocs, 10000);
    const spx = plan.find((p) => p.benchmarkId === 'SPX')!;
    const ndx = plan.find((p) => p.benchmarkId === 'NDX')!;
    const gold = plan.find((p) => p.benchmarkId === 'GOLD')!;

    // Post total = 110,000 -> targets: SPX 55k (overweight, deficit 0), NDX 33k (deficit 13k), GOLD 22k (deficit 12k)
    expect(spx.suggestedBuyCny).toBe(0);
    expect(ndx.suggestedBuyCny).toBeCloseTo(10000 * (13000 / 25000), 4);
    expect(gold.suggestedBuyCny).toBeCloseTo(10000 * (12000 / 25000), 4);
    expect(spx.suggestedBuyCny + ndx.suggestedBuyCny + gold.suggestedBuyCny).toBeCloseTo(10000, 4);
  });

  it('allocates according to target weights when portfolio is empty', () => {
    const allocs: AllocationDeviation[] = [
      makeAlloc('SPX', 0, 60, 0),
      makeAlloc('GOLD', 0, 40, 0),
    ];
    const plan = calculateRebalancePlan(allocs, 5000);
    expect(plan.find((p) => p.benchmarkId === 'SPX')!.suggestedBuyCny).toBeCloseTo(3000, 4);
    expect(plan.find((p) => p.benchmarkId === 'GOLD')!.suggestedBuyCny).toBeCloseTo(2000, 4);
  });

  it('normalizes target weights when target sum is not exactly 100', () => {
    const allocs: AllocationDeviation[] = [
      makeAlloc('SPX', 0, 30, 0),
      makeAlloc('NDX', 0, 30, 0),
    ];
    const plan = calculateRebalancePlan(allocs, 1000);
    expect(plan.find((p) => p.benchmarkId === 'SPX')!.suggestedBuyCny).toBeCloseTo(500, 4);
    expect(plan.find((p) => p.benchmarkId === 'NDX')!.suggestedBuyCny).toBeCloseTo(500, 4);
  });

  it('handles zero, negative, or NaN cash safely', () => {
    const allocs: AllocationDeviation[] = [makeAlloc('SPX', 10000, 100, 10000)];
    for (const invalid of [0, -500, Number.NaN]) {
      const plan = calculateRebalancePlan(allocs, invalid);
      expect(plan[0].suggestedBuyCny).toBe(0);
      expect(plan[0].postBuyValueCny).toBe(10000);
    }
  });
});
