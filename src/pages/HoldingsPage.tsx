import { useMemo, useState } from 'react';
import { Plus, ScanLine, Clock, Repeat, CheckCircle2 } from 'lucide-react';
import type { PriceFeed } from '../types/market';
import type {
  Account,
  AccountPlatformType,
  DcaExecution,
  DcaPlan,
  Holding,
} from '../types/portfolio';
import type { HoldingValuation, PortfolioSummary } from '../types/valuation';
import { AccountGroupList } from '../components/holdings/AccountGroupList';
import { HoldingFormModal } from '../components/holdings/HoldingFormModal';
import { CalibrateModal } from '../components/holdings/CalibrateModal';
import { OcrImportModal } from '../components/holdings/OcrImportModal';
import {
  DcaPlanModal,
  formatDcaFrequency,
} from '../components/holdings/DcaPlanModal';

interface HoldingsPageProps {
  summary: PortfolioSummary;
  accounts: Account[];
  feed: PriceFeed;
  dcaPlans: DcaPlan[];
  dcaExecutions: DcaExecution[];
  dcaAutoNotice: string | null;
  onDismissDcaNotice: () => void;
  onSaveDcaPlan: (plan: DcaPlan) => Promise<void>;
  onToggleDcaPlan: (planId: string, enabled: boolean) => Promise<void>;
  onDeleteDcaPlan: (planId: string) => Promise<void>;
  onRevertDcaExecution: (executionId: string) => Promise<void>;
  onEnsureAccount: (name: string, platformType: AccountPlatformType) => Promise<Account>;
  onUpsertHolding: (holding: Holding) => Promise<void>;
  onDeleteHolding: (id: string) => Promise<void>;
}

export function HoldingsPage({
  summary,
  accounts,
  feed,
  dcaPlans,
  dcaExecutions,
  dcaAutoNotice,
  onDismissDcaNotice,
  onSaveDcaPlan,
  onToggleDcaPlan,
  onDeleteDcaPlan,
  onRevertDcaExecution,
  onEnsureAccount,
  onUpsertHolding,
  onDeleteHolding,
}: HoldingsPageProps) {
  const [selectedAccountId, setSelectedAccountId] = useState<string>('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editingHolding, setEditingHolding] = useState<Holding | undefined>(undefined);
  const [calibrating, setCalibrating] = useState<HoldingValuation | null>(null);
  const [ocrOpen, setOcrOpen] = useState(false);
  const [dcaOpen, setDcaOpen] = useState(false);
  const [dismissStaleTip, setDismissStaleTip] = useState(false);

  const activeDcaPlans = useMemo(
    () => dcaPlans.filter((p) => p.enabled),
    [dcaPlans]
  );
  const allHoldings = useMemo(
    () => summary.holdingValuations.map((v) => v.holding),
    [summary.holdingValuations]
  );

  const staleOtcValuations = useMemo(() => {
    const thresholdMs = 30 * 24 * 60 * 60 * 1000;
    const now = Date.now();
    return summary.holdingValuations.filter((v) => {
      if (v.holding.kind !== 'otc_fund') return false;
      if (v.navSource === 'official') return false;
      const refIso = v.holding.otcAnchor?.anchoredAt ?? v.holding.updatedAt;
      const ts = Date.parse(refIso);
      return Number.isFinite(ts) && now - ts > thresholdMs;
    });
  }, [summary.holdingValuations]);

  const visibleAccounts = useMemo(() => {
    if (selectedAccountId === 'ALL') return summary.byAccount;
    return summary.byAccount.filter((g) => g.account.id === selectedAccountId);
  }, [summary.byAccount, selectedAccountId]);

  const handleOpenAdd = () => {
    setEditingHolding(undefined);
    setFormOpen(true);
  };

  const handleOpenEdit = (val: HoldingValuation) => {
    setEditingHolding(val.holding);
    setFormOpen(true);
  };

  const handleDelete = (id: string, name: string) => {
    if (window.confirm(`确认删除持仓「${name}」？`)) {
      void onDeleteHolding(id);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-4 space-y-5 safe-top">
      {/* Page Header */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-lg font-semibold text-[#101828]">持仓</h1>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDcaOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#eaecf0] bg-white text-[#344054] text-xs font-semibold hover:bg-[#f9fafb] cursor-pointer"
          >
            <Repeat className="w-3.5 h-3.5 text-[#6172f3]" />
            定投{activeDcaPlans.length > 0 ? ` (${activeDcaPlans.length})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setOcrOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#6172f3]/35 bg-[#eef4ff]/70 text-[#6172f3] text-xs font-semibold hover:bg-[#eef4ff] cursor-pointer"
          >
            <ScanLine className="w-3.5 h-3.5" />
            截图导入
          </button>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6172f3] text-white text-xs font-semibold hover:bg-[#4a5ce2] transition-colors cursor-pointer paychain-fab-shadow"
          >
            <Plus className="w-3.5 h-3.5" />
            添加
          </button>
        </div>
      </div>

      {/* Auto DCA execution notice */}
      {dcaAutoNotice && (
        <div className="px-4 py-2.5 rounded-2xl bg-[#eef4ff] border border-[#6172f3]/25 flex items-center justify-between gap-2 text-xs text-[#3538cd]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#6172f3] shrink-0" />
            <span className="font-medium">{dcaAutoNotice}</span>
          </div>
          <button
            type="button"
            onClick={onDismissDcaNotice}
            className="text-[11px] font-medium hover:underline cursor-pointer shrink-0"
          >
            知道了
          </button>
        </div>
      )}

      {/* Compact Active DCA Summary Strip */}
      {activeDcaPlans.length > 0 && (
        <button
          type="button"
          onClick={() => setDcaOpen(true)}
          className="w-full paychain-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-left hover:opacity-95 transition-opacity cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-[#eef4ff] text-[#6172f3] flex items-center justify-center shrink-0">
              <Repeat className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#101828]">
                正在定投 {activeDcaPlans.length} 项
              </div>
              <div className="text-[11px] text-[#667085] truncate mt-0.5">
                {activeDcaPlans
                  .map((p) => {
                    const name =
                      allHoldings.find((h) => h.id === p.targetHoldingId)?.name ??
                      '持仓';
                    return `${formatDcaFrequency(p)} ¥${p.amountCny} ${name}`;
                  })
                  .join(' · ')}
              </div>
            </div>
          </div>
          <span className="text-xs font-semibold text-[#6172f3] shrink-0">
            管理
          </span>
        </button>
      )}

      {/* 30-day OTC Fund Calibration Gentle Reminder */}
      {!dismissStaleTip && staleOtcValuations.length > 0 && (
        <div className="px-4 py-3 rounded-2xl bg-amber-50/90 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/25 flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
            <span>
              <strong>{staleOtcValuations.length}</strong> 只场外基金已超 30 天未校准
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCalibrating(staleOtcValuations[0])}
              className="px-3 py-1 rounded-lg bg-[#6172f3] text-white font-semibold hover:bg-[#4a5ce2] cursor-pointer"
            >
              立即校准
            </button>
            <button
              type="button"
              onClick={() => setDismissStaleTip(true)}
              className="text-amber-700/80 dark:text-amber-300/80 hover:underline cursor-pointer"
            >
              稍后
            </button>
          </div>
        </div>
      )}

      {/* Account Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => setSelectedAccountId('ALL')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
            selectedAccountId === 'ALL'
              ? 'bg-[#6172f3] text-white'
              : 'bg-white border border-[#eaecf0] text-[#475467] hover:bg-[#f9fafb]'
          }`}
        >
          全部平台 ({summary.holdingValuations.length})
        </button>
        {accounts.map((acc) => {
          const count = summary.byAccount.find((g) => g.account.id === acc.id)?.holdings.length ?? 0;
          return (
            <button
              key={acc.id}
              type="button"
              onClick={() => setSelectedAccountId(acc.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                selectedAccountId === acc.id
                  ? 'bg-[#6172f3] text-white'
                  : 'bg-white border border-[#eaecf0] text-[#475467] hover:bg-[#f9fafb]'
              }`}
            >
              {acc.name} ({count})
            </button>
          );
        })}
      </div>

      <AccountGroupList
        accountSummaries={visibleAccounts}
        feed={feed}
        onCalibrate={(val) => setCalibrating(val)}
        onEdit={handleOpenEdit}
        onDelete={handleDelete}
      />

      {formOpen && (
        <HoldingFormModal
          accounts={accounts}
          feed={feed}
          initialHolding={editingHolding}
          onEnsureAccount={onEnsureAccount}
          onClose={() => setFormOpen(false)}
          onSave={onUpsertHolding}
        />
      )}

      {calibrating && (
        <CalibrateModal
          valuation={calibrating}
          feed={feed}
          onClose={() => setCalibrating(null)}
          onConfirm={onUpsertHolding}
        />
      )}

      {ocrOpen && (
        <OcrImportModal
          accounts={accounts}
          existingHoldings={allHoldings}
          feed={feed}
          onEnsureAccount={onEnsureAccount}
          onUpsertHolding={onUpsertHolding}
          onClose={() => setOcrOpen(false)}
        />
      )}

      {dcaOpen && (
        <DcaPlanModal
          accounts={accounts}
          holdings={allHoldings}
          plans={dcaPlans}
          executions={dcaExecutions}
          onSavePlan={onSaveDcaPlan}
          onTogglePlan={onToggleDcaPlan}
          onDeletePlan={onDeleteDcaPlan}
          onRevertExecution={onRevertDcaExecution}
          onClose={() => setDcaOpen(false)}
        />
      )}
    </div>
  );
}
