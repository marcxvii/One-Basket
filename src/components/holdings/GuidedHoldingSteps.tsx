import { useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ScanLine,
  Check,
  Search,
} from 'lucide-react';
import { BENCHMARK_ORDER, type BenchmarkId, type PriceFeed } from '../../types/market';
import type { Account, AccountPlatformType, Holding } from '../../types/portfolio';
import {
  PLATFORM_PRESETS,
  PRODUCT_CHOICE_META,
  type ProductChoice,
} from '../../constants/platforms';
import { buildOtcAnchor, getFxRate } from '../../domain/valuation';
import { formatCny, formatNumber, generateId } from '../../utils/format';

interface GuidedHoldingStepsProps {
  accounts: Account[];
  feed: PriceFeed;
  onEnsureAccount: (name: string, platformType: AccountPlatformType) => Promise<Account>;
  onSaveHolding: (holding: Holding) => Promise<void>;
  onCompleted?: (holding: Holding) => void;
  onCancel?: () => void;
  submitLabel?: string;
}

const ALL_PRODUCT_CHOICES: ProductChoice[] = ['otc_fund', 'cn_etf', 'us_etf', 'cash'];
const QUICK_AMOUNTS = [5000, 10000, 30000, 50000];

export function GuidedHoldingSteps({
  accounts,
  feed,
  onEnsureAccount,
  onSaveHolding,
  onCompleted,
  onCancel,
  submitLabel = '装入一篮子',
}: GuidedHoldingStepsProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Financial App
  const [platformType, setPlatformType] = useState<AccountPlatformType>('alipay');
  const [accountName, setAccountName] = useState<string>('支付宝');

  // Step 2: Product Type & Category / ETF
  const [productChoice, setProductChoice] = useState<ProductChoice>('otc_fund');
  const [selectedBenchmark, setSelectedBenchmark] = useState<BenchmarkId>('SPX');
  const [etfCategoryFilter, setEtfCategoryFilter] = useState<BenchmarkId | 'ALL'>('ALL');
  const [etfSearch, setEtfSearch] = useState('');
  const [selectedAssetId, setSelectedAssetId] = useState<string>('');

  // Step 3: Amount (foolproof default) & optional advanced shares/NAV
  const [amountInput, setAmountInput] = useState<string>('');
  const [customName, setCustomName] = useState<string>('');
  const [fundCode, setFundCode] = useState<string>('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [inputMode, setInputMode] = useState<'amount' | 'shares'>('amount');
  const [sharesInput, setSharesInput] = useState<string>('');
  const [anchorNavInput, setAnchorNavInput] = useState<string>('1');
  const [fxAffected, setFxAffected] = useState<boolean>(true);
  const [ocrStatus, setOcrStatus] = useState<string | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const ocrFileRef = useRef<HTMLInputElement>(null);

  const handleOcrStep3File = async (e: React.ChangeEvent<HTMLInputElement>) => {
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
        setOcrStatus('未识别到持仓数值，请手动输入金额。');
        return;
      }
      if (first.marketValue && first.marketValue > 0) {
        setInputMode('amount');
        setAmountInput(String(first.marketValue));
        setOcrStatus(`已从截图自动填入金额 ¥${first.marketValue}（可继续微调）`);
      } else if (first.shares && first.shares > 0) {
        setInputMode('shares');
        setSharesInput(String(first.shares));
        setOcrStatus(`已从截图自动填入份额 ${first.shares}（可继续微调）`);
      } else {
        setOcrStatus('已识别名称但未提取到金额，请手动补充。');
      }
      if (first.unitPrice && productChoice === 'otc_fund') {
        setAnchorNavInput(String(first.unitPrice));
      }
    } catch (err) {
      setOcrStatus(err instanceof Error ? err.message : '离线识图失败');
    } finally {
      setOcrLoading(false);
      if (ocrFileRef.current) ocrFileRef.current.value = '';
    }
  };

  const currentPreset = useMemo(
    () => PLATFORM_PRESETS.find((p) => p.type === platformType) ?? PLATFORM_PRESETS[0],
    [platformType]
  );

  const etfPool = useMemo(() => {
    const venue = productChoice === 'us_etf' ? 'US' : 'CN';
    return feed.assets.filter((a) => a.type === 'etf' && a.venue === venue);
  }, [feed, productChoice]);

  const filteredEtfs = useMemo(() => {
    const q = etfSearch.trim().toLowerCase();
    return etfPool.filter((a) => {
      if (etfCategoryFilter !== 'ALL' && a.benchmarkId !== etfCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        a.code.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        feed.benchmarks[a.benchmarkId]?.name.toLowerCase().includes(q)
      );
    });
  }, [etfPool, etfCategoryFilter, etfSearch, feed]);

  const selectedAsset = useMemo(
    () => feed.assets.find((a) => a.id === selectedAssetId),
    [feed, selectedAssetId]
  );

  const handleSelectPlatform = (type: AccountPlatformType) => {
    const preset = PLATFORM_PRESETS.find((p) => p.type === type) ?? PLATFORM_PRESETS[0];
    setPlatformType(type);
    // Reuse existing account name of same type if user already has one
    const existing = accounts.find((a) => a.platformType === type);
    setAccountName(existing?.name ?? preset.defaultAccountName);

    const defaultProd = preset.recommendedProducts[0] ?? 'otc_fund';
    setProductChoice(defaultProd);
    setEtfCategoryFilter('ALL');
    setEtfSearch('');
    setSelectedAssetId('');
  };

  const handleGoStep2 = () => {
    setStep(2);
  };

  const handlePickOtcBenchmark = (b: BenchmarkId) => {
    setSelectedBenchmark(b);
    const meta = feed.benchmarks[b];
    setFxAffected(Boolean(meta?.defaultFxPair));
    setCustomName(`${meta?.name ?? b}指数基金`);
    setAnchorNavInput('1');
    setStep(3);
  };

  const handlePickEtf = (assetId: string) => {
    setSelectedAssetId(assetId);
    const asset = feed.assets.find((a) => a.id === assetId);
    if (asset) {
      setCustomName(asset.name);
      setFundCode(asset.code);
    }
    setStep(3);
  };

  const handlePickCash = () => {
    setProductChoice('cash');
    setCustomName(currentPreset.cashDefaultName);
    setStep(3);
  };

  const computed = useMemo(() => {
    let unitPriceOrig = 1;
    let currency: 'CNY' | 'USD' | 'HKD' | 'JPY' = 'CNY';

    if ((productChoice === 'cn_etf' || productChoice === 'us_etf') && selectedAsset) {
      unitPriceOrig = selectedAsset.price;
      currency = selectedAsset.currency;
    } else if (productChoice === 'otc_fund') {
      unitPriceOrig = Math.max(0.0001, Number(anchorNavInput) || 1);
      currency = 'CNY';
    } else {
      unitPriceOrig = 1;
      currency = 'CNY';
    }

    const fxRate = getFxRate(feed, currency).rate;
    const unitPriceCny = unitPriceOrig * fxRate;

    if (inputMode === 'amount') {
      const amountCny = Math.max(0, Number(amountInput) || 0);
      const shares = unitPriceCny > 0 ? amountCny / unitPriceCny : 0;
      return {
        shares: Number(shares.toFixed(6)),
        valueCny: amountCny,
        unitPriceOrig,
        currency,
      };
    } else {
      const shares = Math.max(0, Number(sharesInput) || 0);
      return {
        shares,
        valueCny: shares * unitPriceCny,
        unitPriceOrig,
        currency,
      };
    }
  }, [productChoice, selectedAsset, anchorNavInput, feed, inputMode, amountInput, sharesInput]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (computed.shares <= 0) return;

    setSubmitting(true);
    try {
      const acc = await onEnsureAccount(
        accountName.trim() || currentPreset.defaultAccountName,
        platformType
      );
      const now = new Date().toISOString();
      let holding: Holding;

      if ((productChoice === 'cn_etf' || productChoice === 'us_etf') && selectedAsset) {
        holding = {
          id: generateId('hld'),
          accountId: acc.id,
          kind: 'etf',
          name: selectedAsset.name,
          code: selectedAsset.code,
          assetId: selectedAsset.id,
          benchmarkId: selectedAsset.benchmarkId,
          shares: computed.shares,
          currency: selectedAsset.currency,
          updatedAt: now,
        };
      } else if (productChoice === 'otc_fund') {
        const nav = Math.max(0.0001, Number(anchorNavInput) || 1);
        holding = {
          id: generateId('hld'),
          accountId: acc.id,
          kind: 'otc_fund',
          name:
            customName.trim() ||
            `${feed.benchmarks[selectedBenchmark]?.name ?? selectedBenchmark}指数基金`,
          code: fundCode.trim() || undefined,
          benchmarkId: selectedBenchmark,
          otcAnchor: buildOtcAnchor(feed, selectedBenchmark, fxAffected, nav),
          shares: computed.shares,
          currency: 'CNY',
          updatedAt: now,
        };
      } else {
        holding = {
          id: generateId('hld'),
          accountId: acc.id,
          kind: 'cash',
          name: customName.trim() || currentPreset.cashDefaultName,
          benchmarkId: 'CASH',
          shares: computed.shares,
          currency: 'CNY',
          updatedAt: now,
        };
      }

      await onSaveHolding(holding);
      // Reset amount for quick continuous entry
      setAmountInput('');
      setSharesInput('');
      onCompleted?.(holding);
    } finally {
      setSubmitting(false);
    }
  };

  const otcBenchmarks = BENCHMARK_ORDER.filter((b) => b !== 'CASH');
  const availableEtfBenchmarks = useMemo(() => {
    const set = new Set(etfPool.map((a) => a.benchmarkId));
    return BENCHMARK_ORDER.filter((b) => set.has(b));
  }, [etfPool]);

  return (
    <div className="space-y-4">
      {/* Step Progress Bar */}
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <div className="flex items-center gap-1.5">
          {[1, 2, 3].map((s) => (
            <span
              key={s}
              className={`h-1.5 rounded-full transition-all ${
                s === step
                  ? 'w-7 bg-[#6172f3]'
                  : s < step
                    ? 'w-4 bg-[#6172f3]/40'
                    : 'w-4 bg-[#eaecf0]'
              }`}
            />
          ))}
        </div>
        <span className="font-medium text-slate-500">
          第 {step} / 3 步 ·{' '}
          {step === 1 ? '选金融 App' : step === 2 ? '选产品分类' : '填持有金额'}
        </span>
      </div>

      {/* STEP 1: Select Financial App */}
      {step === 1 && (
        <div className="space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              这笔钱放在哪个金融 App？
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              选好 App 后，下一步会自动匹配对应的产品类型
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {PLATFORM_PRESETS.map((preset) => {
              const selected = platformType === preset.type;
              return (
                <button
                  key={preset.type}
                  type="button"
                  onClick={() => handleSelectPlatform(preset.type)}
                  className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                    selected
                      ? 'border-[#6172f3] bg-[#6172f3] text-white paychain-fab-shadow'
                      : 'border-[#eaecf0] bg-white text-[#101828] hover:border-[#6172f3]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-sm font-semibold">{preset.label}</span>
                    {selected && <Check className="w-4 h-4 shrink-0" />}
                  </div>
                  <div
                    className={`text-[11px] mt-1 leading-snug ${
                      selected ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {preset.subtitle}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Optional quick sub-name pills for brokers / fund companies */}
          {currentPreset.quickSubNames && (
            <div className="space-y-2 pt-1">
              <div className="text-xs text-slate-500">常用具体名称（点选或自定义）：</div>
              <div className="flex flex-wrap gap-1.5">
                {currentPreset.quickSubNames.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setAccountName(sub)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                      accountName === sub
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="自定义该 App / 账户名称"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            {onCancel ? (
              <button
                type="button"
                onClick={onCancel}
                className="px-3.5 py-2.5 rounded-xl text-xs font-medium text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                取消
              </button>
            ) : (
              <div />
            )}
            <button
              type="button"
              onClick={handleGoStep2}
              className="inline-flex items-center gap-1 px-6 py-2.5 rounded-xl bg-[#6172f3] hover:bg-[#4a5ce2] text-white text-sm font-semibold cursor-pointer paychain-fab-shadow"
            >
              下一步
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: Select Product Type & Category */}
      {step === 2 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                在「{accountName}」里买了什么？
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                先选产品类型，再点选对应的指数分类或 ETF
              </p>
            </div>
          </div>

          {/* Product Type Selector */}
          <div className="grid grid-cols-2 gap-2">
            {ALL_PRODUCT_CHOICES.map((choice) => {
              const meta = PRODUCT_CHOICE_META[choice];
              const isRec = currentPreset.recommendedProducts.includes(choice);
              const active = productChoice === choice;
              return (
                <button
                  key={choice}
                  type="button"
                  onClick={() => {
                    if (choice === 'cash') {
                      handlePickCash();
                    } else {
                      setProductChoice(choice);
                      setEtfCategoryFilter('ALL');
                      setEtfSearch('');
                    }
                  }}
                  className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? 'border-[#6172f3] bg-[#6172f3] text-white'
                      : isRec
                        ? 'border-[#6172f3]/30 bg-[#eef4ff]/40 text-[#101828] hover:border-[#6172f3]'
                        : 'border-[#eaecf0] bg-[#f9fafb] text-[#667085] hover:bg-white'
                  }`}
                >
                  <div className="text-xs font-semibold flex items-center justify-between">
                    <span>{meta.label}</span>
                    {isRec && !active && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                        常用
                      </span>
                    )}
                  </div>
                  <div
                    className={`text-[10px] mt-0.5 ${
                      active ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {meta.desc}
                  </div>
                </button>
              );
            })}
          </div>

          {/* OTC Fund: 8 Core Index Category Cards */}
          {productChoice === 'otc_fund' && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-600">
                点选该基金跟踪的指数分类：
              </div>
              <div className="grid grid-cols-2 gap-2">
                {otcBenchmarks.map((b) => {
                  const meta = feed.benchmarks[b];
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => handlePickOtcBenchmark(b)}
                      className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-white hover:border-slate-900 active:scale-[0.99] transition-all cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: meta?.color ?? '#64748b' }}
                        />
                        <span className="text-sm font-medium text-slate-800 truncate">
                          {meta?.name ?? b}
                        </span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* CN ETF / US ETF: Category Pills + Tappable ETF List */}
          {(productChoice === 'cn_etf' || productChoice === 'us_etf') && (
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={etfSearch}
                  onChange={(e) => setEtfSearch(e.target.value)}
                  placeholder="搜代码或名称，如 513500 / 159509 / VOO / QQQ"
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setEtfCategoryFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0 cursor-pointer ${
                    etfCategoryFilter === 'ALL'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  全部
                </button>
                {availableEtfBenchmarks.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setEtfCategoryFilter(b)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0 cursor-pointer ${
                      etfCategoryFilter === b
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {feed.benchmarks[b]?.name ?? b}
                  </button>
                ))}
              </div>

              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white">
                {filteredEtfs.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => handlePickEtf(asset.id)}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50 active:bg-slate-100 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">
                        {asset.name}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {asset.code} · {feed.benchmarks[asset.benchmarkId]?.name}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-semibold text-slate-700 tabular-nums">
                        {asset.currency === 'USD' ? '$' : '¥'}
                        {asset.price}
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              重选 App
            </button>
            <button
              type="button"
              onClick={handlePickCash}
              className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              这笔是现金 / 货基 →
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Foolproof Amount Input */}
      {step === 3 && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] text-slate-400">
                {accountName} · {PRODUCT_CHOICE_META[productChoice].label}
              </div>
              <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                {productChoice === 'cn_etf' || productChoice === 'us_etf'
                  ? `${selectedAsset?.name ?? ''} (${selectedAsset?.code ?? ''})`
                  : customName}
              </h3>
            </div>
            <input
              ref={ocrFileRef}
              type="file"
              accept="image/*"
              onChange={handleOcrStep3File}
              className="hidden"
            />
            <button
              type="button"
              disabled={ocrLoading}
              onClick={() => ocrFileRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#6172f3]/35 bg-[#eef4ff]/60 text-[11px] font-medium text-[#6172f3] hover:bg-[#eef4ff] disabled:opacity-50 shrink-0 cursor-pointer"
            >
              <ScanLine className="w-3.5 h-3.5" />
              {ocrLoading ? '识图中…' : '截图识别'}
            </button>
          </div>

          {ocrStatus && (
            <div className="p-2.5 rounded-xl bg-[#eef4ff] border border-[#6172f3]/20 text-[11px] text-[#3538cd]">
              {ocrStatus}
            </div>
          )}

          {/* Big Mobile-friendly Amount Input */}
          {inputMode === 'amount' ? (
            <div className="space-y-2.5">
              <label className="block text-xs font-medium text-slate-600">
                当前持有金额（人民币元）
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-semibold text-slate-400">
                  ¥
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  autoFocus
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="例如 20000"
                  className="w-full pl-10 pr-4 py-3.5 rounded-2xl border border-slate-300 text-2xl font-semibold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                  required
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setAmountInput(String(amt))}
                    className="px-3 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#e0eaff] text-xs font-semibold text-[#6172f3] tabular-nums cursor-pointer"
                  >
                    ¥{amt.toLocaleString('zh-CN')}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600">
                当前持有份额
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                autoFocus
                value={sharesInput}
                onChange={(e) => setSharesInput(e.target.value)}
                placeholder="输入准确持有份额"
                className="w-full px-4 py-3 rounded-2xl border border-slate-300 text-xl font-semibold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                required
              />
            </div>
          )}

          {/* Auto-anchored Shares Summary */}
          <div className="flex items-center justify-between text-xs bg-slate-50 rounded-xl px-3.5 py-2.5 tabular-nums text-slate-600">
            <span>自动锚定份额：{formatNumber(computed.shares, 4)} 份</span>
            <span>
              估值 <strong className="text-slate-900">{formatCny(computed.valueCny)}</strong>
            </span>
          </div>

          {/* Collapsible Advanced Options */}
          <div className="border-t border-slate-100 pt-2">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              {showAdvanced ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              <span>更多设置（自定义名称 / 按精确份额或净值录入）</span>
            </button>

            {showAdvanced && (
              <div className="mt-3 space-y-3 bg-slate-50/70 p-3.5 rounded-xl border border-slate-100">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600">录入模式</span>
                  <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setInputMode('amount')}
                      className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                        inputMode === 'amount' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                      }`}
                    >
                      按金额换算
                    </button>
                    <button
                      type="button"
                      onClick={() => setInputMode('shares')}
                      className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                        inputMode === 'shares' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                      }`}
                    >
                      按精确份额
                    </button>
                  </div>
                </div>

                {(productChoice === 'otc_fund' || productChoice === 'cash') && (
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      自定义显示名称
                    </label>
                    <input
                      type="text"
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                  </div>
                )}

                {productChoice === 'otc_fund' && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">
                          基金代码（选填）
                        </label>
                        <input
                          type="text"
                          value={fundCode}
                          onChange={(e) => setFundCode(e.target.value)}
                          placeholder="如 050025"
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">
                          参考净值（默认 1）
                        </label>
                        <input
                          type="number"
                          step="0.0001"
                          min="0.0001"
                          value={anchorNavInput}
                          onChange={(e) => setAnchorNavInput(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs tabular-nums"
                        />
                      </div>
                    </div>

                    {feed.benchmarks[selectedBenchmark]?.defaultFxPair && (
                      <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={fxAffected}
                          onChange={(e) => setFxAffected(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span>
                          叠加 {feed.benchmarks[selectedBenchmark]?.defaultFxPair} 汇率波动
                        </span>
                      </label>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              重选产品
            </button>

            <button
              type="submit"
              disabled={submitting || computed.shares <= 0}
              className="px-6 py-2.5 rounded-xl bg-[#6172f3] hover:bg-[#4a5ce2] text-white text-sm font-semibold disabled:opacity-40 cursor-pointer paychain-fab-shadow"
            >
              {submitLabel}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
