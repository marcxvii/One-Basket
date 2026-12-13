import type { AllocationDeviation, RebalanceItem } from '../types/valuation';

/**
 * Buy-only DCA / Rebalancing calculator:
 * Given new cash ΔC, allocates only to underweighted categories proportionally to
 * their post-contribution target deficit so the portfolio moves smoothly toward target weights.
 */
export function calculateRebalancePlan(
  allocations: AllocationDeviation[],
  newCashCny: number
): RebalanceItem[] {
  const safeNewCash = Number.isFinite(newCashCny) && newCashCny > 0 ? newCashCny : 0;
  const currentTotal = allocations.reduce((sum, a) => sum + a.currentValueCny, 0);
  const targetTotalSum = allocations.reduce((sum, a) => sum + a.targetPercent, 0);
  const postTotal = currentTotal + safeNewCash;

  // Normalize weights if user's target sum is slightly off 100
  const weightDivisor = targetTotalSum > 0 ? targetTotalSum : 100;

  const deficits = allocations.map((item) => {
    const normalizedWeight = item.targetPercent / weightDivisor;
    const targetValueAfter = postTotal * normalizedWeight;
    const deficitCny = Math.max(0, targetValueAfter - item.currentValueCny);
    return { item, deficitCny };
  });

  const totalDeficit = deficits.reduce((sum, d) => sum + d.deficitCny, 0);

  return deficits
    .map(({ item, deficitCny }) => {
      let suggestedBuyCny = 0;
      if (safeNewCash > 0) {
        if (totalDeficit > 0) {
          suggestedBuyCny = safeNewCash * (deficitCny / totalDeficit);
        } else if (targetTotalSum > 0) {
          suggestedBuyCny = safeNewCash * (item.targetPercent / weightDivisor);
        }
      }

      const postBuyValueCny = item.currentValueCny + suggestedBuyCny;
      const postBuyPercent = postTotal > 0 ? (postBuyValueCny / postTotal) * 100 : 0;

      return {
        benchmarkId: item.benchmarkId,
        name: item.name,
        color: item.color,
        currentValueCny: item.currentValueCny,
        currentPercent: item.currentPercent,
        targetPercent: item.targetPercent,
        deficitCny,
        suggestedBuyCny,
        postBuyValueCny,
        postBuyPercent,
        postDeviationPercent: postBuyPercent - item.targetPercent,
      };
    })
    .filter((item) => item.targetPercent > 0 || item.currentValueCny > 0)
    .sort((a, b) => b.suggestedBuyCny - a.suggestedBuyCny);
}
