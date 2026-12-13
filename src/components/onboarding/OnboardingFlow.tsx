import { useRef, useState } from 'react';
import {
  Briefcase,
  ShieldCheck,
  ArrowRight,
  Plus,
  CheckCircle2,
  Sparkles,
  Upload,
  Smartphone,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import type { PriceFeed } from '../../types/market';
import type { Account, AccountPlatformType, BackupPayload, Holding } from '../../types/portfolio';
import { GuidedHoldingSteps } from '../holdings/GuidedHoldingSteps';
import { formatCny } from '../../utils/format';
import { PaychainHeroWaves, PaychainHeroArch } from '../ui/PaychainArtwork';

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
    <div className="relative min-h-screen bg-[#f9fafb] overflow-x-clip flex flex-col">
      {/* 1:1 Paychain Hero Backdrop with exact radiating waves & seamless #F9FAFB dome */}
      <div
        aria-hidden="true"
        className="absolute top-0 inset-x-0 h-[310px] paychain-hero-bg overflow-hidden pointer-events-none"
      >
        <PaychainHeroWaves />
        <PaychainHeroArch top={210} />
      </div>

      <div className="relative z-10 text-white px-6 pt-12 pb-8 text-center">
        <div className="max-w-md mx-auto space-y-2.5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-white/15 backdrop-blur border border-white/25 flex items-center justify-center">
            <Briefcase className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-[22px] font-bold tracking-tight">一篮子</h1>
          <p className="text-xs text-[#c7d7fe]">
            多平台持仓看板
          </p>
        </div>
      </div>

      {/* Main Floating Paychain Card */}
      <div className="flex-1 px-5 pb-10 relative z-10 safe-bottom">
        <div className="w-full max-w-md mx-auto">
          {stage === 'welcome' && (
            <div className="paychain-card rounded-[24px] p-6 sm:p-7 space-y-6 text-center">
              <div className="space-y-2">
                <h2 className="text-lg font-bold text-[#101828]">
                  把分散的持仓装进一个篮子
                </h2>
                <p className="text-xs text-[#667085] leading-relaxed">
                  汇总各平台基金与 ETF，实时看清总资产、涨跌与配比。
                </p>
              </div>

              <div className="bg-[#f9fafb] border border-[#f2f4f7] rounded-2xl p-4 text-left space-y-2.5 text-xs text-[#344054]">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#eef4ff] text-[#6172f3] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </span>
                  <span>本地记账，数据只留在你的设备</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#eef4ff] text-[#6172f3] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </span>
                  <span>按金额快速录入，随时校准与算定投</span>
                </div>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setStage('guided')}
                  className="w-full py-3.5 px-5 rounded-2xl bg-[#6172f3] hover:bg-[#4a5ce2] active:scale-[0.99] text-white text-sm font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer paychain-fab-shadow"
                >
                  <span>开始记第一笔</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-xs text-[#667085]">
                  <button
                    type="button"
                    onClick={() => void onLoadDemo().then(onFinish)}
                    className="inline-flex items-center gap-1 text-[#6172f3] font-medium hover:text-[#4a5ce2] cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    载入示例体验
                  </button>
                  <span className="text-[#eaecf0]">|</span>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1 hover:text-[#101828] cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    导入 JSON 备份
                  </button>
                  {!Capacitor.isNativePlatform() && (
                    <>
                      <span className="text-[#eaecf0]">|</span>
                      <a
                        href="https://github.com/marcxvii/One-Basket/releases/latest"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 hover:text-[#6172f3]"
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        下载安卓 App
                      </a>
                    </>
                  )}
                  <input
                    ref={fileRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImport}
                    className="hidden"
                  />
                </div>

                {importError && <div className="text-xs text-rose-600">{importError}</div>}
              </div>
            </div>
          )}

          {stage === 'guided' && (
            <div className="paychain-card rounded-[24px] p-5 sm:p-6">
              <GuidedHoldingSteps
                accounts={accounts}
                feed={feed}
                onEnsureAccount={onEnsureAccount}
                onSaveHolding={onSaveHolding}
                onCancel={
                  addedItems.length > 0 ? () => setStage('added') : () => setStage('welcome')
                }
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
            <div className="paychain-card rounded-[24px] p-6 sm:p-7 space-y-5 text-center">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#eef4ff] text-[#6172f3] flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#101828]">
                  已装入 {addedItems.length} 笔资产
                </h2>
                <p className="text-xs text-[#667085] mt-1">
                  可以继续添加其他金融 App 的持仓，或立即查看资产看板
                </p>
              </div>

              <div className="bg-[#f9fafb] border border-[#f2f4f7] rounded-2xl p-3.5 text-left divide-y divide-[#f2f4f7] max-h-44 overflow-y-auto">
                {addedItems.map((item, idx) => (
                  <div
                    key={`${item.name}-${idx}`}
                    className="py-2 first:pt-0 last:pb-0 flex items-center justify-between text-xs"
                  >
                    <span className="font-medium text-[#101828] truncate pr-2">{item.name}</span>
                    <span className="font-semibold text-[#6172f3] tabular-nums shrink-0">
                      {formatCny(item.amountHint, 0)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setStage('guided')}
                  className="py-3 px-4 rounded-xl bg-[#eef4ff] text-[#6172f3] text-xs font-semibold hover:bg-[#e0eaff] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  继续添加
                </button>
                <button
                  type="button"
                  onClick={onFinish}
                  className="py-3 px-4 rounded-xl bg-[#6172f3] hover:bg-[#4a5ce2] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer paychain-fab-shadow"
                >
                  <span>进入看板</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
