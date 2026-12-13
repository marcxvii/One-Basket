import type { PriceFeed } from '../types/market';
import type { PortfolioSummary } from '../types/valuation';
import { SummaryHeader } from '../components/dashboard/SummaryHeader';
import { AllocationChart } from '../components/dashboard/AllocationChart';
import { RebalancePanel } from '../components/dashboard/RebalancePanel';

interface DashboardPageProps {
  summary: PortfolioSummary;
  feed: PriceFeed;
  priceSource: 'network' | 'cache' | null;
  hasHoldings: boolean;
  onGoAddHolding: () => void;
  onGoSettings: () => void;
  onLoadDemo: () => void;
}

export function DashboardPage({
  summary,
  feed,
  priceSource,
  hasHoldings,
  onGoAddHolding,
  onGoSettings,
  onLoadDemo,
}: DashboardPageProps) {
  return (
    <div className="space-y-5">
      <SummaryHeader
        summary={summary}
        feed={feed}
        priceSource={priceSource}
        hasHoldings={hasHoldings}
        onAddHolding={onGoAddHolding}
        onLoadDemo={onLoadDemo}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7">
          <AllocationChart
            allocations={summary.allocations}
            onEditTargets={onGoSettings}
          />
        </div>
        <div className="lg:col-span-5">
          <RebalancePanel allocations={summary.allocations} />
        </div>
      </div>
    </div>
  );
}
