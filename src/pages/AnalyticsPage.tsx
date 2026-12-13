import type { AssetSnapshot } from '../types/portfolio';
import type { PortfolioSummary } from '../types/valuation';
import { AssetTrendChart } from '../components/dashboard/AssetTrendChart';
import { AllocationChart } from '../components/dashboard/AllocationChart';
import { RebalancePanel } from '../components/dashboard/RebalancePanel';

interface AnalyticsPageProps {
  summary: PortfolioSummary;
  snapshots: AssetSnapshot[];
  onGoSettings: () => void;
}

export function AnalyticsPage({
  summary,
  snapshots,
  onGoSettings,
}: AnalyticsPageProps) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-4 space-y-5 safe-top">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-[#101828]">分析</h1>
      </div>

      <AssetTrendChart snapshots={snapshots} />

      <AllocationChart
        allocations={summary.allocations}
        totalValueCny={summary.totalValueCny}
        onEditTargets={onGoSettings}
      />

      <RebalancePanel allocations={summary.allocations} />
    </div>
  );
}
