import type { PortfolioSummary } from '../types/valuation';
import { AllocationChart } from '../components/dashboard/AllocationChart';
import { RebalancePanel } from '../components/dashboard/RebalancePanel';

interface AnalyticsPageProps {
  summary: PortfolioSummary;
  onGoSettings: () => void;
}

export function AnalyticsPage({ summary, onGoSettings }: AnalyticsPageProps) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-4 space-y-5 safe-top">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-[#101828]">配置分析与再平衡</h1>
          <p className="text-xs text-[#667085] mt-0.5">
            对比实际仓位与目标占比，一键算出下一次定投怎么买
          </p>
        </div>
      </div>

      <AllocationChart
        allocations={summary.allocations}
        totalValueCny={summary.totalValueCny}
        onEditTargets={onGoSettings}
      />

      <RebalancePanel allocations={summary.allocations} />
    </div>
  );
}
