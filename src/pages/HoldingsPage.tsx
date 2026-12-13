import { useMemo, useState } from 'react';
import { Plus, ScanLine } from 'lucide-react';
import type { PriceFeed } from '../types/market';
import type { Account, AccountPlatformType, Holding } from '../types/portfolio';
import type { HoldingValuation, PortfolioSummary } from '../types/valuation';
import { AccountGroupList } from '../components/holdings/AccountGroupList';
import { HoldingFormModal } from '../components/holdings/HoldingFormModal';
import { CalibrateModal } from '../components/holdings/CalibrateModal';

interface HoldingsPageProps {
  summary: PortfolioSummary;
  accounts: Account[];
  feed: PriceFeed;
  onEnsureAccount: (name: string, platformType: AccountPlatformType) => Promise<Account>;
  onUpsertHolding: (holding: Holding) => Promise<void>;
  onDeleteHolding: (id: string) => Promise<void>;
}

export function HoldingsPage({
  summary,
  accounts,
  feed,
  onEnsureAccount,
  onUpsertHolding,
  onDeleteHolding,
}: HoldingsPageProps) {
  const [selectedAccountId, setSelectedAccountId] = useState<string>('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editingHolding, setEditingHolding] = useState<Holding | undefined>(undefined);
  const [calibrating, setCalibrating] = useState<HoldingValuation | null>(null);
  const [ocrNotice, setOcrNotice] = useState(false);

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
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">多平台持仓</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            按份额锚定估值，支持一键校准覆盖历史误差
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOcrNotice((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-slate-300 bg-white text-slate-500 text-xs font-medium hover:bg-slate-50 cursor-pointer"
          >
            <ScanLine className="w-3.5 h-3.5" />
            截图导入（开发中）
          </button>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            添加持仓
          </button>
        </div>
      </div>

      {ocrNotice && (
        <div className="px-4 py-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-600 flex items-center justify-between gap-3">
          <span>
            本地离线识图功能（WASM / 原生 OCR）正在规划中，底层已预留{' '}
            <code className="font-mono text-[11px] bg-slate-100 px-1 py-0.5 rounded">
              ParsedHolding[]
            </code>{' '}
            标准解析接口。
          </span>
          <button
            type="button"
            onClick={() => setOcrNotice(false)}
            className="text-slate-400 hover:text-slate-700 shrink-0 cursor-pointer"
          >
            知道了
          </button>
        </div>
      )}

      {/* Account Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedAccountId('ALL')}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 transition-colors cursor-pointer ${
            selectedAccountId === 'ALL'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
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
              className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 transition-colors cursor-pointer ${
                selectedAccountId === acc.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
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
    </div>
  );
}
