import { useMemo, useState } from 'react';
import { X, Crosshair, ScanLine } from 'lucide-react';
import type { PriceFeed } from '../../types/market';
import type { Holding } from '../../types/portfolio';
import type { HoldingValuation } from '../../types/valuation';
import { buildOtcAnchor, getFxRate } from '../../domain/valuation';
import { formatCny, formatNumber } from '../../utils/format';

interface CalibrateModalProps {
  valuation: HoldingValuation;
  feed: PriceFeed;
  onClose: () => void;
  onConfirm: (updated: Holding) => Promise<void>;
}

export function CalibrateModal({
  valuation,
  feed,
  onClose,
  onConfirm,
}: CalibrateModalProps) {
  const { holding } = valuation;
  const [mode, setMode] = useState<'shares' | 'amount'>('shares');
  const [sharesValue, setSharesValue] = useState(String(holding.shares));
  const [amountValue, setAmountValue] = useState(valuation.marketValueCny.toFixed(2));
  const [otcNavValue, setOtcNavValue] = useState(valuation.unitPrice.toFixed(4));
  const [ocrHint, setOcrHint] = useState(false);
  const [saving, setSaving] = useState(false);

  const preview = useMemo(() => {
    const unitPriceOrig =
      holding.kind === 'otc_fund'
        ? Math.max(0.0001, Number(otcNavValue) || valuation.unitPrice || 1)
        : valuation.unitPrice || 1;
    const fxRate = getFxRate(feed, holding.currency).rate;
    const unitPriceCny = unitPriceOrig * fxRate;

    if (mode === 'shares') {
      const shares = Math.max(0, Number(sharesValue) || 0);
      return { shares, valueCny: shares * unitPriceCny, unitPriceOrig };
    } else {
      const valueCny = Math.max(0, Number(amountValue) || 0);
      const shares = unitPriceCny > 0 ? valueCny / unitPriceCny : 0;
      return { shares: Number(shares.toFixed(6)), valueCny, unitPriceOrig };
    }
  }, [holding, valuation, feed, mode, sharesValue, amountValue, otcNavValue]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (preview.shares <= 0) return;

    setSaving(true);
    try {
      const updated: Holding = {
        ...holding,
        shares: preview.shares,
        otcAnchor:
          holding.kind === 'otc_fund'
            ? buildOtcAnchor(
                feed,
                holding.otcAnchor?.benchmarkId ?? holding.benchmarkId,
                holding.otcAnchor?.fxAffected ?? false,
                preview.unitPriceOrig
              )
            : holding.otcAnchor,
        updatedAt: new Date().toISOString(),
      };
      await onConfirm(updated);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Crosshair className="w-4 h-4 text-slate-700" />
            <h3 className="font-semibold text-base text-slate-900">一键校准持仓</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="bg-slate-50 rounded-xl p-3.5 text-xs space-y-1">
            <div className="font-semibold text-slate-900 text-sm">{holding.name}</div>
            <div className="text-slate-500 tabular-nums">
              当前记录：{formatNumber(holding.shares, 4)} 份 · 估值{' '}
              {formatCny(valuation.marketValueCny)}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setMode('shares')}
              className={`py-1.5 rounded-lg font-medium cursor-pointer ${
                mode === 'shares' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              按真实最新份额
            </button>
            <button
              type="button"
              onClick={() => setMode('amount')}
              className={`py-1.5 rounded-lg font-medium cursor-pointer ${
                mode === 'amount' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              按真实总金额 (CNY)
            </button>
          </div>

          {mode === 'shares' ? (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                真实持有份额
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={sharesValue}
                onChange={(e) => setSharesValue(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-medium tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                required
              />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                真实账户当前总金额（人民币）
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={amountValue}
                onChange={(e) => setAmountValue(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-medium tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                required
              />
            </div>
          )}

          {holding.kind === 'otc_fund' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                最新真实单位净值（同时重置指数与汇率锚点，消除历史跟踪误差）
              </label>
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                value={otcNavValue}
                onChange={(e) => setOtcNavValue(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm tabular-nums"
              />
            </div>
          )}

          <div className="flex items-center justify-between text-xs bg-slate-50 rounded-xl px-3.5 py-2.5 tabular-nums text-slate-600">
            <span>校准后份额：{formatNumber(preview.shares, 4)}</span>
            <span>
              校准后估值：<strong className="text-slate-900">{formatCny(preview.valueCny)}</strong>
            </span>
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setOcrHint((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <ScanLine className="w-3.5 h-3.5" />
              截图识别校准（开发中）
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={saving || preview.shares <= 0}
                className="px-4 py-2 rounded-xl bg-[#6172f3] text-white text-xs font-semibold hover:bg-[#4a5ce2] disabled:opacity-40 cursor-pointer paychain-fab-shadow"
              >
                确认覆盖校准
              </button>
            </div>
          </div>

          {ocrHint && (
            <div className="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
              已预留 <code className="font-mono">ParsedHolding[]</code> 解析契约，未来可直接截屏一键校准账户误差。
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
