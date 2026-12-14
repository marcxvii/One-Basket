import { useMemo, useRef, useState } from 'react';
import { X, ScanLine, Search } from 'lucide-react';
import { BENCHMARK_ORDER, type BenchmarkId, type PriceFeed } from '../../types/market';
import type { Account, AccountPlatformType, Holding, HoldingKind } from '../../types/portfolio';
import {
  buildOtcAnchor,
  computeCostBasisFromReturn,
  getFxRate,
} from '../../domain/valuation';
import { formatCny, formatNumber, generateId } from '../../utils/format';
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll';
import { GuidedHoldingSteps } from './GuidedHoldingSteps';

interface HoldingFormModalProps {
  accounts: Account[];
  feed: PriceFeed;
  initialHolding?: Holding;
  onEnsureAccount: (name: string, platformType: AccountPlatformType) => Promise<Account>;
  onClose: () => void;
  onSave: (holding: Holding) => Promise<void>;
}

export function HoldingFormModal({
  accounts,
  feed,
  initialHolding,
  onEnsureAccount,
  onClose,
  onSave,
}: HoldingFormModalProps) {
  useLockBodyScroll();

  // Adding a new holding uses the foolproof 3-step Mobile-First Guided Wizard
  if (!initialHolding) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-none">
        <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[92vh] flex flex-col">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
            <h3 className="font-semibold text-base text-slate-900">添加持仓</h3>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-5 overflow-y-auto overscroll-contain safe-bottom">
            <GuidedHoldingSteps
              accounts={accounts}
              feed={feed}
              onEnsureAccount={onEnsureAccount}
              onSaveHolding={onSave}
              onCancel={onClose}
              onCompleted={() => onClose()}
              submitLabel="确认添加"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <EditHoldingModal
      accounts={accounts}
      feed={feed}
      initialHolding={initialHolding}
      onClose={onClose}
      onSave={onSave}
    />
  );
}

function EditHoldingModal({
  accounts,
  feed,
  initialHolding,
  onClose,
  onSave,
}: {
  accounts: Account[];
  feed: PriceFeed;
  initialHolding: Holding;
  onClose: () => void;
  onSave: (holding: Holding) => Promise<void>;
}) {
  const etfAssets = useMemo(() => feed.assets.filter((a) => a.type === 'etf'), [feed]);

  const [accountId, setAccountId] = useState(initialHolding.accountId);
  const [kind, setKind] = useState<HoldingKind>(initialHolding.kind);
  const [etfQuery, setEtfQuery] = useState('');
  const [selectedAssetId, setSelectedAssetId] = useState(
    initialHolding.assetId ?? etfAssets[0]?.id ?? ''
  );

  const [fundName, setFundName] = useState(initialHolding.name);
  const [fundCode, setFundCode] = useState(initialHolding.code ?? '');
  const [otcBenchmark, setOtcBenchmark] = useState<BenchmarkId>(
    initialHolding.otcAnchor?.benchmarkId ?? initialHolding.benchmarkId
  );
  const [fxAffected, setFxAffected] = useState<boolean>(
    initialHolding.otcAnchor?.fxAffected ?? Boolean(feed.benchmarks[initialHolding.benchmarkId]?.defaultFxPair)
  );
  const [anchorNavInput, setAnchorNavInput] = useState<string>(
    String(initialHolding.otcAnchor?.anchorNav ?? 1)
  );
  const [sharesInput, setSharesInput] = useState<string>(String(initialHolding.shares));
  const [returnPctInput, setReturnPctInput] = useState<string>(() => {
    if (
      typeof initialHolding.costBasisCny === 'number' &&
      initialHolding.costBasisCny > 0
    ) {
      const initVal =
        initialHolding.kind === 'etf'
          ? initialHolding.shares *
            (etfAssets.find((a) => a.id === initialHolding.assetId)?.price ?? 0) *
            getFxRate(feed, initialHolding.currency).rate
          : initialHolding.kind === 'otc_fund'
            ? initialHolding.shares *
              ((initialHolding.code && feed.otcNavs?.[initialHolding.code]?.nav) ||
                initialHolding.otcAnchor?.anchorNav ||
                1)
            : initialHolding.shares;
      if (initVal > 0) {
        return (((initVal - initialHolding.costBasisCny) / initialHolding.costBasisCny) * 100).toFixed(2);
      }
    }
    return '';
  });
  const [note, setNote] = useState(initialHolding.note ?? '');
  const [ocrStatus, setOcrStatus] = useState<string | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const ocrFileRef = useRef<HTMLInputElement>(null);

  const handleOcrEditFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrLoading(true);
    setOcrStatus('正在本地离线识别截图…');
    try {
      const { ocrProvider } = await import('../../services/ocr/ocrAdapter');
      const items = await ocrProvider.parseScreenshot(file, {
        feed,
        onProgress: (p) =>
          setOcrStatus(`${p.status} (${Math.round(p.progress * 100)}%)`),
      });
      const first = items[0];
      if (!first) {
        setOcrStatus('未识别到持仓数据，请手动修改。');
        return;
      }
      if (first.unitPrice && kind === 'otc_fund') {
        setAnchorNavInput(String(first.unitPrice));
      }
      if (first.shares && first.shares > 0) {
        setSharesInput(String(first.shares));
        setOcrStatus(`已识别份额 ${first.shares}`);
      } else if (first.marketValue && first.marketValue > 0) {
        const unitCny =
          kind === 'etf' && selectedAsset
            ? selectedAsset.price * getFxRate(feed, selectedAsset.currency).rate
            : kind === 'otc_fund'
              ? Math.max(0.0001, Number(anchorNavInput) || 1)
              : 1;
        const estShares = unitCny > 0 ? Number((first.marketValue / unitCny).toFixed(4)) : 0;
        if (estShares > 0) {
          setSharesInput(String(estShares));
          setOcrStatus(`已按金额 ¥${first.marketValue} 换算份额 ${estShares}`);
        }
      } else {
        setOcrStatus('未提取到金额或份额，请手动输入。');
      }
    } catch (err) {
      setOcrStatus(err instanceof Error ? err.message : '离线识图失败');
    } finally {
      setOcrLoading(false);
      if (ocrFileRef.current) ocrFileRef.current.value = '';
    }
  };

  const selectedAsset = useMemo(
    () => etfAssets.find((a) => a.id === selectedAssetId),
    [etfAssets, selectedAssetId]
  );

  const filteredEtfs = useMemo(() => {
    const q = etfQuery.trim().toLowerCase();
    if (!q) return etfAssets;
    return etfAssets.filter(
      (a) =>
        a.code.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        feed.benchmarks[a.benchmarkId]?.name.toLowerCase().includes(q)
    );
  }, [etfAssets, etfQuery, feed]);

  const computedCny = useMemo(() => {
    const shares = Math.max(0, Number(sharesInput) || 0);
    if (kind === 'etf' && selectedAsset) {
      return shares * selectedAsset.price * getFxRate(feed, selectedAsset.currency).rate;
    }
    if (kind === 'otc_fund') {
      return shares * Math.max(0.0001, Number(anchorNavInput) || 1);
    }
    return shares;
  }, [sharesInput, kind, selectedAsset, feed, anchorNavInput]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const shares = Math.max(0, Number(sharesInput) || 0);
    if (!accountId || shares <= 0) return;

    setSubmitting(true);
    try {
      const now = new Date().toISOString();
      let holding: Holding;

      const parsedRet =
        returnPctInput.trim() !== '' ? Number(returnPctInput) : NaN;
      const nextCostBasis =
        kind !== 'cash' && Number.isFinite(parsedRet)
          ? computeCostBasisFromReturn(computedCny, parsedRet)
          : undefined;

      if (kind === 'etf' && selectedAsset) {
        holding = {
          id: initialHolding.id ?? generateId('hld'),
          accountId,
          kind: 'etf',
          name: selectedAsset.name,
          code: selectedAsset.code,
          assetId: selectedAsset.id,
          benchmarkId: selectedAsset.benchmarkId,
          shares,
          currency: selectedAsset.currency,
          costBasisCny: nextCostBasis,
          note: note.trim() || undefined,
          updatedAt: now,
        };
      } else if (kind === 'otc_fund') {
        const nav = Math.max(0.0001, Number(anchorNavInput) || 1);
        holding = {
          id: initialHolding.id,
          accountId,
          kind: 'otc_fund',
          name: fundName.trim() || `${feed.benchmarks[otcBenchmark]?.name ?? otcBenchmark}指数基金`,
          code: fundCode.trim() || undefined,
          benchmarkId: otcBenchmark,
          otcAnchor: buildOtcAnchor(feed, otcBenchmark, fxAffected, nav),
          shares,
          currency: 'CNY',
          costBasisCny: nextCostBasis,
          note: note.trim() || undefined,
          updatedAt: now,
        };
      } else {
        holding = {
          id: initialHolding.id,
          accountId,
          kind: 'cash',
          name: fundName.trim() || '现金 / 货币基金',
          benchmarkId: 'CASH',
          shares,
          currency: 'CNY',
          note: note.trim() || undefined,
          updatedAt: now,
        };
      }

      await onSave(holding);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const otcBenchmarks = BENCHMARK_ORDER.filter((b) => b !== 'CASH');

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4 overscroll-none">
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[90vh] flex flex-col">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
          <h3 className="font-semibold text-base text-slate-900">编辑持仓</h3>
          <div className="flex items-center gap-2">
            <input
              ref={ocrFileRef}
              type="file"
              accept="image/*"
              onChange={handleOcrEditFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={ocrLoading}
              onClick={() => ocrFileRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#6172f3]/35 bg-[#eef4ff]/60 text-[11px] font-medium text-[#6172f3] hover:bg-[#eef4ff] disabled:opacity-50 cursor-pointer"
            >
              <ScanLine className="w-3.5 h-3.5" />
              {ocrLoading ? '识图中…' : '截图识别'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto overscroll-contain safe-bottom">
          {ocrStatus && (
            <div className="p-3 rounded-xl bg-[#eef4ff] border border-[#6172f3]/20 text-xs text-[#3538cd]">
              {ocrStatus}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              所属平台 / 账户
            </label>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
            {(
              [
                { id: 'etf', label: '场内 ETF' },
                { id: 'otc_fund', label: '场外基金' },
                { id: 'cash', label: '现金 / 货基' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setKind(tab.id)}
                className={`py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                  kind === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {kind === 'etf' && (
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={etfQuery}
                  onChange={(e) => setEtfQuery(e.target.value)}
                  placeholder="搜索 ETF 代码或名称..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <select
                value={selectedAssetId}
                onChange={(e) => setSelectedAssetId(e.target.value)}
                size={4}
                className="w-full p-1.5 rounded-xl border border-slate-200 text-xs bg-white"
              >
                {filteredEtfs.map((asset) => (
                  <option key={asset.id} value={asset.id} className="py-1 px-2">
                    [{asset.venue === 'US' ? '美股' : 'A股'}] {asset.code} · {asset.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {kind === 'otc_fund' && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={fundName}
                  onChange={(e) => setFundName(e.target.value)}
                  placeholder="基金名称"
                  className="col-span-2 px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  required
                />
                <input
                  type="text"
                  value={fundCode}
                  onChange={(e) => setFundCode(e.target.value)}
                  placeholder="代码(选填)"
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={otcBenchmark}
                  onChange={(e) => {
                    const b = e.target.value as BenchmarkId;
                    setOtcBenchmark(b);
                    setFxAffected(Boolean(feed.benchmarks[b]?.defaultFxPair));
                  }}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  {otcBenchmarks.map((b) => (
                    <option key={b} value={b}>
                      {feed.benchmarks[b]?.name ?? b}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.0001"
                  min="0.0001"
                  value={anchorNavInput}
                  onChange={(e) => setAnchorNavInput(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm tabular-nums"
                />
              </div>
              {feed.benchmarks[otcBenchmark]?.defaultFxPair && (
                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fxAffected}
                    onChange={(e) => setFxAffected(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>叠加 {feed.benchmarks[otcBenchmark]?.defaultFxPair} 汇率波动</span>
                </label>
              )}
            </div>
          )}

          {kind === 'cash' && (
            <input
              type="text"
              value={fundName}
              onChange={(e) => setFundName(e.target.value)}
              placeholder="现金 / 货基名称"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              持有份额
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={sharesInput}
              onChange={(e) => setSharesInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold tabular-nums"
              required
            />
            <div className="text-xs text-slate-500 mt-1.5 tabular-nums">
              约合估值 <strong className="text-slate-900">{formatCny(computedCny)}</strong>（
              {formatNumber(Number(sharesInput) || 0, 4)} 份）
            </div>
          </div>

          {kind !== 'cash' && (
            <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/50">
              <span className="text-xs text-slate-600">当前盈利率（选填）</span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={returnPctInput}
                  onChange={(e) => setReturnPctInput(e.target.value)}
                  placeholder="如 -8.5"
                  className="w-20 h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-right tabular-nums"
                />
                <span className="text-xs text-slate-500">%</span>
              </div>
            </div>
          )}

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="备注（选填）"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
          />

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
            >
              保存修改
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
