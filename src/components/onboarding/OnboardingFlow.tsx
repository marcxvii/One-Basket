import { useRef, useState } from 'react';
import {
  Briefcase,
  ShieldCheck,
  ArrowRight,
  Plus,
  CheckCircle2,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { PriceFeed } from '../../types/market';
import type { Account, AccountPlatformType, BackupPayload, Holding } from '../../types/portfolio';
import { GuidedHoldingSteps } from '../holdings/GuidedHoldingSteps';
import { formatCny } from '../../utils/format';

interface OnboardingFlowProps {
  accounts: Account[];
  feed: PriceFeed;
  onEnsureAccount: (name: string, platformType: AccountPlatformType) => Promise<Account>;
  onSaveHolding: (holding: Holding) => Promise<void>;
  onLoadDemo: () => Promise<void>;
  onImportBackup: (payload: BackupPayload) => Promise<void>;
  onFinish: () => void;
}

export function OnboardingFlow({
  accounts,
  feed,
  onEnsureAccount,
  onSaveHolding,
  onLoadDemo,
  onImportBackup,
  onFinish,
}: OnboardingFlowProps) {
  const [stage, setStage] = useState<'welcome' | 'guided' | 'added'>('welcome');
  const [addedItems, setAddedItems] = useState<{ name: string; amountHint: number }[]>([]);
  const [importError, setImportError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as BackupPayload;
      await onImportBackup(parsed);
      onFinish();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : '备份文件解析失败');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 safe-top safe-bottom">
      <div className="w-full max-w-md">
        {stage === 'welcome' && (
          <div className="bg-white border border-slate-200/80 rounded-3xl p-7 sm:p-8 shadow-xs space-y-7 text-center">
            <div className="space-y-3">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-sm">
                <Briefcase className="w-7 h-7" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                欢迎使用 一篮子
              </h1>
              <p className="text-xs font-medium tracking-wide text-slate-400 uppercase">
                One Basket · 个人多平台持仓看板
              </p>
              <p className="text-sm text-slate-600 leading-relaxed pt-1">
                把分散在支付宝、京东金融、微众银行与各大券商里的基金和 ETF，轻松装进一个篮子。
              </p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-4 text-left space-y-2 text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>纯本机离线存储，不注册账号、不上传云端</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-slate-700 shrink-0" />
                <span>只需填每笔持仓金额，自动追踪涨跌与再平衡</span>
              </div>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setStage('guided')}
                className="w-full py-3.5 px-5 rounded-2xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>开始装入我的第一笔资产</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="flex items-center justify-center gap-4 pt-1 text-xs text-slate-500">
                <button
                  type="button"
                  onClick={() => void onLoadDemo().then(onFinish)}
                  className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  载入示例体验
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  导入 JSON 备份
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImport}
                  className="hidden"
                />
              </div>

              {importError && (
                <div className="text-xs text-rose-600">{importError}</div>
              )}
            </div>
          </div>
        )}

        {stage === 'guided' && (
          <div className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 shadow-xs space-y-4">
            <GuidedHoldingSteps
              accounts={accounts}
              feed={feed}
              onEnsureAccount={onEnsureAccount}
              onSaveHolding={onSaveHolding}
              onCancel={addedItems.length > 0 ? () => setStage('added') : () => setStage('welcome')}
              onCompleted={(h) => {
                const asset = h.assetId ? feed.assets.find((a) => a.id === h.assetId) : undefined;
                const fx =
                  h.currency === 'USD'
                    ? feed.fxRates['USD/CNY'].rate
                    : h.currency === 'HKD'
                      ? feed.fxRates['HKD/CNY'].rate
                      : h.currency === 'JPY'
                        ? feed.fxRates['JPY/CNY'].rate
                        : 1;
                const unitPrice =
                  h.kind === 'etf'
                    ? (asset?.price ?? 1)
                    : h.kind === 'otc_fund'
                      ? (h.otcAnchor?.anchorNav ?? 1)
                      : 1;
                const estCny = h.shares * unitPrice * fx;
                setAddedItems((prev) => [...prev, { name: h.name, amountHint: estCny }]);
                setStage('added');
              }}
            />
          </div>
        )}

        {stage === 'added' && (
          <div className="bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-7 shadow-xs space-y-5 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                已装入 {addedItems.length} 笔资产
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                你可以继续添加其他平台的基金或 ETF，也可以直接进入看板
              </p>
            </div>

            <div className="bg-slate-50 rounded-2xl p-3.5 text-left divide-y divide-slate-200/70 max-h-44 overflow-y-auto">
              {addedItems.map((item, idx) => (
                <div
                  key={`${item.name}-${idx}`}
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between text-xs"
                >
                  <span className="font-medium text-slate-800 truncate pr-2">{item.name}</span>
                  <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                    {formatCny(item.amountHint, 0)}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setStage('guided')}
                className="py-3 px-4 rounded-2xl border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                继续添加下一笔
              </button>
              <button
                type="button"
                onClick={onFinish}
                className="py-3 px-4 rounded-2xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>进入资产看板</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
