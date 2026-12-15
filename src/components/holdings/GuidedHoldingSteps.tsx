import { useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ScanLine,
  Check,
  Search,
  Plus,
} from 'lucide-react';
import { BENCHMARK_ORDER, type BenchmarkId, type OtcFundNavQuote, type PriceFeed } from '../../types/market';
import type {
  Account,
  AccountPlatformType,
  DcaFrequency,
  DcaPlan,
  Holding,
} from '../../types/portfolio';
import {
  PLATFORM_PRESETS,
  PRODUCT_CHOICE_META,
  type ProductChoice,
} from '../../constants/platforms';
import {
  buildOtcAnchor,
  computeCostBasisFromReturn,
  getFxRate,
} from '../../domain/valuation';
import { buildCustomEtfAsset } from '../../domain/customAssets';
import { fetchOfficialOtcFundNav, normalizeOtcCode } from '../../services/market/otcNavService';
import {
  findMatchingHolding,
  formatLocalDate,
  getNextWorkdayDate,
  isWorkday,
} from '../../domain/dca';
import { usePortfolioStore } from '../../store/usePortfolioStore';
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
const QUICK_DCA_AMOUNTS = [100, 120, 200, 500];
const QUICK_MONTH_DAYS = [1, 5, 10, 15, 20, 25];
const WEEKDAY_LABELS = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
];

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
  const [returnPctInput, setReturnPctInput] = useState<string>('');
  const [anchorNavInput, setAnchorNavInput] = useState<string>('1');
  const [fxAffected, setFxAffected] = useState<boolean>(true);
  const [ocrStatus, setOcrStatus] = useState<string | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const ocrFileRef = useRef<HTMLInputElement>(null);

  // Integrated Auto-DCA mode in Step 3
  const existingHoldings = usePortfolioStore((s) => s.holdings);
  const saveDcaPlan = usePortfolioStore((s) => s.saveDcaPlan);
  const saveCustomAsset = usePortfolioStore((s) => s.saveCustomAsset);
  const saveLiveOtcNav = usePortfolioStore((s) => s.saveLiveOtcNav);

  // OTC official NAV search, benchmark/share-class filters & live 6-digit code lookup in Step 2
  const [otcSearch, setOtcSearch] = useState('');
  const [otcBenchmarkFilter, setOtcBenchmarkFilter] = useState<BenchmarkId | 'ALL'>('ALL');
  const [otcShareClassFilter, setOtcShareClassFilter] = useState<'ALL' | 'A' | 'C' | 'D'>('ALL');
  const [otcLookupLoading, setOtcLookupLoading] = useState(false);
  const [otcLookupError, setOtcLookupError] = useState<string | null>(null);
  const [selectedOtcQuote, setSelectedOtcQuote] = useState<OtcFundNavQuote | null>(null);

  // Quick inline custom ETF creator in Step 2
  const [quickCustomOpen, setQuickCustomOpen] = useState(false);
  const [quickCustomCode, setQuickCustomCode] = useState('');
  const [quickCustomName, setQuickCustomName] = useState('');
  const [quickCustomBenchmark, setQuickCustomBenchmark] = useState<BenchmarkId>('CSI300');
  const [quickCustomPrice, setQuickCustomPrice] = useState('');
  const [quickCustomError, setQuickCustomError] = useState<string | null>(null);
  const cashHoldings = useMemo(
    () => existingHoldings.filter((h) => h.kind === 'cash'),
    [existingHoldings]
  );
  const [entryMode, setEntryMode] = useState<'single' | 'dca'>('single');
  const [dcaAmountInput, setDcaAmountInput] = useState<string>('120');
  const [dcaFrequency, setDcaFrequency] = useState<DcaFrequency>('workdays');
  const [dcaWeekday, setDcaWeekday] = useState<number>(4);
  const [dcaDayOfMonth, setDcaDayOfMonth] = useState<number>(10);
  const [dcaStartTiming, setDcaStartTiming] = useState<'next_workday' | 'today'>(
    'next_workday'
  );
  const [dcaSourceCashId, setDcaSourceCashId] = useState<string>(
    () => existingHoldings.find((h) => h.kind === 'cash')?.id ?? ''
  );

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
    setSelectedOtcQuote(null);
    const meta = feed.benchmarks[b];
    setFxAffected(Boolean(meta?.defaultFxPair));
    setCustomName(`${meta?.name ?? b}指数基金`);
    setFundCode('');
    setAnchorNavInput('1');
    setInputMode('amount');
    setStep(3);
  };

  const handlePickOtcFundQuote = (quote: OtcFundNavQuote) => {
    setSelectedBenchmark(quote.benchmarkId);
    setSelectedOtcQuote(quote);
    const meta = feed.benchmarks[quote.benchmarkId];
    setFxAffected(Boolean(meta?.defaultFxPair));
    setCustomName(quote.name);
    setFundCode(quote.code);
    setAnchorNavInput(quote.nav > 0 ? String(quote.nav) : '1');
    setInputMode('amount');
    setStep(3);
  };

  const handleLookupOtcCode = async () => {
    const code = normalizeOtcCode(otcSearch);
    if (!code) {
      setOtcLookupError('请输入 6 位数字基金代码（如 050025）');
      return;
    }
    setOtcLookupLoading(true);
    setOtcLookupError(null);
    try {
      const existing = feed.otcNavs?.[code];
      if (existing && existing.nav > 0) {
        handlePickOtcFundQuote(existing);
        return;
      }
      const fetched = await fetchOfficialOtcFundNav(code, selectedBenchmark);
      if (!fetched) {
        setOtcLookupError(`未查询到 ${code} 的官方净值，请检查代码或直接点选下方指数分类`);
        return;
      }
      await saveLiveOtcNav(fetched);
      handlePickOtcFundQuote(fetched);
    } finally {
      setOtcLookupLoading(false);
    }
  };

  const availableOtcBenchmarks = useMemo(() => {
    const set = new Set(Object.values(feed.otcNavs ?? {}).map((item) => item.benchmarkId));
    return BENCHMARK_ORDER.filter((b) => set.has(b));
  }, [feed]);

  const builtInOtcList = useMemo(() => {
    const all = Object.values(feed.otcNavs ?? {});
    const q = otcSearch.trim().toLowerCase();
    return all.filter((item) => {
      if (otcBenchmarkFilter !== 'ALL' && item.benchmarkId !== otcBenchmarkFilter) {
        return false;
      }
      if (otcShareClassFilter !== 'ALL') {
        const suffixMatch = item.name.trim().match(/([ACD])$/i);
        const shareClass = suffixMatch?.[1]?.toUpperCase();
        if (shareClass !== otcShareClassFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        item.code.includes(q) ||
        item.name.toLowerCase().includes(q) ||
        (feed.benchmarks[item.benchmarkId]?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [feed, otcSearch, otcBenchmarkFilter, otcShareClassFilter]);

  const handlePickEtf = (assetId: string) => {
    setSelectedAssetId(assetId);
    const asset = feed.assets.find((a) => a.id === assetId);
    if (asset) {
      setCustomName(asset.name);
      setFundCode(asset.code);
    }
    setInputMode('shares');
    setStep(3);
  };

  const handleQuickAddCustomEtf = async () => {
    const venue: 'CN' | 'US' = productChoice === 'us_etf' ? 'US' : 'CN';
    const cleanCode = quickCustomCode.trim().toUpperCase();
    const cleanName = quickCustomName.trim();
    const price = Number(quickCustomPrice);
    if (!cleanCode) {
      setQuickCustomError('请输入 ETF 代码');
      return;
    }
    if (venue === 'CN' && !/^\d{6}$/.test(cleanCode)) {
      setQuickCustomError('A股 ETF 代码应为 6 位数字');
      return;
    }
    if (!cleanName) {
      setQuickCustomError('请输入标的简称');
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      setQuickCustomError('请输入有效的当前单价');
      return;
    }
    setQuickCustomError(null);
    const asset = buildCustomEtfAsset({
      code: cleanCode,
      name: cleanName,
      venue,
      benchmarkId: quickCustomBenchmark,
      price,
    });
    await saveCustomAsset(asset);
    setSelectedAssetId(asset.id);
    setCustomName(asset.name);
    setFundCode(asset.code);
    setQuickCustomOpen(false);
    setQuickCustomCode('');
    setQuickCustomName('');
    setQuickCustomPrice('');
    setInputMode('shares');
    setStep(3);
  };

  const handlePickCash = () => {
    setProductChoice('cash');
    setEntryMode('single');
    setCustomName(currentPreset.cashDefaultName);
    setInputMode('amount');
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

  const todayStr = formatLocalDate();
  const nextWorkdayStr = getNextWorkdayDate(todayStr);
  const todayIsWorkday = isWorkday(todayStr);

  // Detect if the user already has this exact asset in the selected account (avoid duplicate holdings for DCA)
  const matchedExistingHolding = useMemo(() => {
    if (productChoice === 'cash') return undefined;
    const cleanAccName = accountName.trim() || currentPreset.defaultAccountName;
    const existingAcc = accounts.find((a) => a.name === cleanAccName);
    if (!existingAcc) return undefined;

    if ((productChoice === 'cn_etf' || productChoice === 'us_etf') && selectedAsset) {
      return findMatchingHolding(existingHoldings, {
        accountId: existingAcc.id,
        kind: 'etf',
        assetId: selectedAsset.id,
        code: selectedAsset.code,
        benchmarkId: selectedAsset.benchmarkId,
        name: selectedAsset.name,
      });
    }
    if (productChoice === 'otc_fund') {
      const resolvedName =
        customName.trim() ||
        `${feed.benchmarks[selectedBenchmark]?.name ?? selectedBenchmark}指数基金`;
      return findMatchingHolding(existingHoldings, {
        accountId: existingAcc.id,
        kind: 'otc_fund',
        code: fundCode.trim() || undefined,
        benchmarkId: selectedBenchmark,
        name: resolvedName,
      });
    }
    return undefined;
  }, [
    accounts,
    accountName,
    currentPreset.defaultAccountName,
    existingHoldings,
    productChoice,
    selectedAsset,
    customName,
    fundCode,
    selectedBenchmark,
    feed.benchmarks,
  ]);

  const isDcaEnabled = entryMode === 'dca' && productChoice !== 'cash';
  const dcaAmountNum = Math.max(0, Number(dcaAmountInput) || 0);
  const canSubmit = isDcaEnabled
    ? dcaAmountNum > 0
    : computed.shares > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    try {
      const acc = await onEnsureAccount(
        accountName.trim() || currentPreset.defaultAccountName,
        platformType
      );
      const now = new Date().toISOString();
      let holding: Holding;

      const parsedReturnPct =
        returnPctInput.trim() !== '' ? Number(returnPctInput) : NaN;
      const derivedCostBasis =
        !isDcaEnabled &&
        productChoice !== 'cash' &&
        Number.isFinite(parsedReturnPct)
          ? computeCostBasisFromReturn(computed.valueCny, parsedReturnPct)
          : undefined;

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
          costBasisCny: derivedCostBasis,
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
          costBasisCny: derivedCostBasis,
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

      // In DCA mode, reuse existing holding of same account + asset instead of creating duplicates
      const existingMatch = isDcaEnabled
        ? findMatchingHolding(usePortfolioStore.getState().holdings, holding)
        : undefined;

      let targetHolding: Holding;
      if (existingMatch) {
        if (existingMatch.shares <= 0 && computed.shares > 0) {
          targetHolding = {
            ...existingMatch,
            shares: computed.shares,
            costBasisCny: derivedCostBasis ?? existingMatch.costBasisCny,
            updatedAt: now,
          };
          await onSaveHolding(targetHolding);
        } else {
          targetHolding = existingMatch;
        }
      } else {
        targetHolding = holding;
        await onSaveHolding(targetHolding);
      }

      if (isDcaEnabled && dcaAmountNum > 0) {
        const startDate =
          dcaStartTiming === 'today' ? todayStr : nextWorkdayStr;
        const plan: DcaPlan = {
          id: generateId('dca'),
          targetHoldingId: targetHolding.id,
          sourceCashHoldingId: dcaSourceCashId || undefined,
          amountCny: Number(dcaAmountNum.toFixed(2)),
          frequency: dcaFrequency,
          weekday: dcaFrequency === 'weekly' ? dcaWeekday : undefined,
          dayOfMonth: dcaFrequency === 'monthly' ? dcaDayOfMonth : undefined,
          startDate,
          enabled: true,
          createdAt: now,
        };
        await saveDcaPlan(plan);
      }

      // Reset amount for quick continuous entry
      setAmountInput('');
      setSharesInput('');
      setReturnPctInput('');
      onCompleted?.(targetHolding);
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
          {step === 1
            ? '选金融 App'
            : step === 2
              ? '选产品分类'
              : inputMode === 'shares'
                ? '填持有股数'
                : '填持有金额'}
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
              <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-0.5">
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

          {/* OTC Fund: Built-in US OTC Official NAV Pool + 6-digit Live Lookup + 8 Core Index Categories */}
          {productChoice === 'otc_fund' && (
            <div className="space-y-3">
              {/* Search built-in S&P500/NDX/NDXT A/C/D OTC funds or lookup any 6-digit code */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600">
                    搜美股场外基金（A/C/D）或输 6 位代码查官方净值：
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={otcSearch}
                      onChange={(e) => {
                        setOtcSearch(e.target.value);
                        setOtcLookupError(null);
                      }}
                      placeholder="搜代码/公司，如 050025 / 270042 / 022525 / 天弘"
                      className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/10"
                    />
                  </div>
                  {normalizeOtcCode(otcSearch) && (
                    <button
                      type="button"
                      disabled={otcLookupLoading}
                      onClick={() => void handleLookupOtcCode()}
                      className="px-3 py-2 rounded-xl bg-[#6172f3] hover:bg-[#4a5ce2] text-white text-xs font-semibold shrink-0 disabled:opacity-50 cursor-pointer"
                    >
                      {otcLookupLoading ? '查询中…' : '查官方净值'}
                    </button>
                  )}
                </div>
                {otcLookupError && (
                  <div className="text-[11px] text-rose-600">{otcLookupError}</div>
                )}

                {/* Benchmark Category Pills (标普500 / 纳指100 / 纳斯达克科技) */}
                {availableOtcBenchmarks.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      <button
                        type="button"
                        onClick={() => setOtcBenchmarkFilter('ALL')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0 cursor-pointer ${
                          otcBenchmarkFilter === 'ALL'
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        全部指数
                      </button>
                      {availableOtcBenchmarks.map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setOtcBenchmarkFilter(b)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0 cursor-pointer ${
                            otcBenchmarkFilter === b
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {feed.benchmarks[b]?.name ?? b}
                        </button>
                      ))}
                    </div>

                    {/* Share Class Filter Pills (A / C / D) */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            { id: 'ALL', label: '全部份额' },
                            { id: 'A', label: 'A类' },
                            { id: 'C', label: 'C类' },
                            { id: 'D', label: 'D类' },
                          ] as const
                        ).map((cls) => (
                          <button
                            key={cls.id}
                            type="button"
                            onClick={() => setOtcShareClassFilter(cls.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                              otcShareClassFilter === cls.id
                                ? 'bg-[#6172f3] text-white'
                                : 'bg-[#eef4ff]/70 text-[#6172f3] hover:bg-[#eef4ff]'
                            }`}
                          >
                            {cls.label}
                          </button>
                        ))}
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                        共 {builtInOtcList.length} 只
                      </span>
                    </div>
                  </div>
                )}

                {availableOtcBenchmarks.length > 0 && (
                  <div className="max-h-44 overflow-y-auto overscroll-contain divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white">
                    {builtInOtcList.map((item) => (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => handlePickOtcFundQuote(item)}
                        className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50 active:bg-slate-100 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {item.code} · {feed.benchmarks[item.benchmarkId]?.name}
                            {item.navDate ? ` · ${item.navDate.slice(5)}净值` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-xs font-semibold text-slate-700 tabular-nums">
                            {item.nav > 0 ? `¥${item.nav.toFixed(4)}` : '估算'}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
                        </div>
                      </button>
                    ))}
                    {builtInOtcList.length === 0 && (
                      <div className="px-3.5 py-4 text-center text-xs text-slate-400">
                        当前筛选条件下暂无内置基金，可直接输入 6 位代码查询官方净值
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-0.5">
                <div className="text-xs font-medium text-slate-600">
                  或直接按跟踪指数录入（指数+汇率估算）：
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

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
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
                      <div className="text-xs font-semibold text-slate-900 truncate flex items-center gap-1.5">
                        <span className="truncate">{asset.name}</span>
                        {asset.isCustom && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#eef4ff] text-[#6172f3] font-medium shrink-0">
                            自选
                          </span>
                        )}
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
                {filteredEtfs.length === 0 && (
                  <div className="px-3.5 py-4 text-center text-xs text-slate-400">
                    未找到匹配的内置 ETF，可在下方添加为本地自选
                  </div>
                )}
              </div>

              {/* Quick inline custom ETF creation */}
              {!quickCustomOpen ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuickCustomCode(etfSearch.trim());
                    setQuickCustomOpen(true);
                    setQuickCustomError(null);
                  }}
                  className="w-full py-2 px-3 rounded-xl border border-dashed border-[#6172f3]/40 bg-[#eef4ff]/40 hover:bg-[#eef4ff] text-xs font-medium text-[#6172f3] inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  找不到想要的 ETF？添加本地自选 ETF
                </button>
              ) : (
                <div className="p-3 rounded-xl border border-[#6172f3]/30 bg-[#eef4ff]/40 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#101828]">
                    <span>
                      添加本地自选 {productChoice === 'us_etf' ? '美股' : 'A股'} ETF
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuickCustomOpen(false)}
                      className="text-[11px] font-normal text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      收起
                    </button>
                  </div>
                  {quickCustomError && (
                    <div className="text-[11px] text-rose-600">{quickCustomError}</div>
                  )}
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={quickCustomCode}
                      onChange={(e) => setQuickCustomCode(e.target.value)}
                      placeholder={productChoice === 'us_etf' ? '代码如 TLT' : '代码如 512890'}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-mono uppercase"
                    />
                    <input
                      type="text"
                      value={quickCustomName}
                      onChange={(e) => setQuickCustomName(e.target.value)}
                      placeholder="简称如 红利低波ETF"
                      className="col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={quickCustomBenchmark}
                      onChange={(e) => setQuickCustomBenchmark(e.target.value as BenchmarkId)}
                      className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      {otcBenchmarks.map((b) => (
                        <option key={b} value={b}>
                          归属：{feed.benchmarks[b]?.name ?? b}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0.0001"
                      value={quickCustomPrice}
                      onChange={(e) => setQuickCustomPrice(e.target.value)}
                      placeholder={`当前价(${productChoice === 'us_etf' ? 'USD' : 'CNY'})`}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs tabular-nums"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleQuickAddCustomEtf()}
                    className="w-full py-2 rounded-lg bg-[#6172f3] hover:bg-[#4a5ce2] text-white text-xs font-semibold cursor-pointer"
                  >
                    保存自选并继续录入
                  </button>
                </div>
              )}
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

          {productChoice === 'otc_fund' && selectedOtcQuote && selectedOtcQuote.nav > 0 && (
            <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200/70 text-[11px] text-emerald-700 flex items-center justify-between gap-2">
              <span>
                已匹配官方确认净值 <strong>¥{selectedOtcQuote.nav.toFixed(4)}</strong>
              </span>
              {selectedOtcQuote.navDate && (
                <span className="font-mono text-emerald-600/80">
                  {selectedOtcQuote.navDate}
                </span>
              )}
            </div>
          )}

          {/* Entry Mode Switch: Single Holding vs Auto DCA (hidden for cash) */}
          {productChoice !== 'cash' && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#f2f4f7] rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setEntryMode('single')}
                className={`py-2 rounded-lg font-medium transition-colors cursor-pointer ${
                  entryMode === 'single'
                    ? 'bg-white text-[#101828] shadow-xs'
                    : 'text-[#667085]'
                }`}
              >
                已有持仓 / 单笔买入
              </button>
              <button
                type="button"
                onClick={() => setEntryMode('dca')}
                className={`py-2 rounded-lg font-medium transition-colors cursor-pointer ${
                  entryMode === 'dca'
                    ? 'bg-white text-[#6172f3] shadow-xs font-semibold'
                    : 'text-[#667085]'
                }`}
              >
                开启自动定投
              </button>
            </div>
          )}

          {/* Auto-DCA Settings Panel when DCA mode is selected */}
          {isDcaEnabled && (
            <div className="rounded-2xl bg-[#eef4ff]/60 border border-[#6172f3]/20 p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#475467] font-medium mb-1">
                    每次定投金额（元）
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="1"
                    autoFocus
                    value={dcaAmountInput}
                    onChange={(e) => setDcaAmountInput(e.target.value)}
                    placeholder="如 120"
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-base font-semibold text-[#101828] tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[#475467] font-medium mb-1">
                    定投频率
                  </label>
                  <select
                    value={dcaFrequency}
                    onChange={(e) => setDcaFrequency(e.target.value as DcaFrequency)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium"
                  >
                    <option value="workdays">每个工作日（周一至五）</option>
                    <option value="daily">每天（含周末）</option>
                    <option value="weekly">每周固定一天</option>
                    <option value="monthly">每月固定一天</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_DCA_AMOUNTS.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setDcaAmountInput(String(amt))}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold tabular-nums cursor-pointer ${
                      Number(dcaAmountInput) === amt
                        ? 'bg-[#6172f3] text-white'
                        : 'bg-white border border-slate-200 text-[#475467]'
                    }`}
                  >
                    ¥{amt}
                  </button>
                ))}
              </div>

              {dcaFrequency === 'weekly' && (
                <div className="flex gap-1.5">
                  {WEEKDAY_LABELS.map((w) => (
                    <button
                      key={w.value}
                      type="button"
                      onClick={() => setDcaWeekday(w.value)}
                      className={`flex-1 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer ${
                        dcaWeekday === w.value
                          ? 'bg-[#6172f3] text-white'
                          : 'bg-white border border-slate-200 text-[#475467]'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              )}

              {dcaFrequency === 'monthly' && (
                <div className="flex flex-wrap gap-1.5 items-center">
                  {QUICK_MONTH_DAYS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDcaDayOfMonth(d)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium tabular-nums cursor-pointer ${
                        dcaDayOfMonth === d
                          ? 'bg-[#6172f3] text-white'
                          : 'bg-white border border-slate-200 text-[#475467]'
                      }`}
                    >
                      {d}号
                    </button>
                  ))}
                  <div className="inline-flex items-center gap-1 text-[11px] text-[#667085] ml-auto">
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={dcaDayOfMonth}
                      onChange={(e) =>
                        setDcaDayOfMonth(
                          Math.min(31, Math.max(1, Number(e.target.value) || 1))
                        )
                      }
                      className="w-12 h-7 px-2 rounded-lg border border-slate-200 bg-white text-center font-semibold text-[#101828] tabular-nums"
                    />
                    <span>号</span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] text-[#475467] font-medium mb-1">
                  自动扣款现金（扣完自动减少现金余额）
                </label>
                <select
                  value={dcaSourceCashId}
                  onChange={(e) => setDcaSourceCashId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-white text-xs"
                >
                  <option value="">不扣现金（仅增加这笔基金）</option>
                  {cashHoldings.map((c) => (
                    <option key={c.id} value={c.id}>
                      从「{c.name}」自动扣款
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[#475467] font-medium mb-1.5">
                  首次扣款时间
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDcaStartTiming('next_workday')}
                    className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                      dcaStartTiming === 'next_workday'
                        ? 'border-[#6172f3] bg-white ring-1 ring-[#6172f3]/30'
                        : 'border-slate-200 bg-white/70 hover:bg-white'
                    }`}
                  >
                    <div
                      className={`text-xs font-semibold ${
                        dcaStartTiming === 'next_workday'
                          ? 'text-[#6172f3]'
                          : 'text-[#344054]'
                      }`}
                    >
                      下个工作日开始
                    </div>
                    <div className="text-[10px] text-[#667085] mt-0.5 tabular-nums">
                      {nextWorkdayStr} 起，今日不扣款
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDcaStartTiming('today')}
                    className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                      dcaStartTiming === 'today'
                        ? 'border-[#6172f3] bg-white ring-1 ring-[#6172f3]/30'
                        : 'border-slate-200 bg-white/70 hover:bg-white'
                    }`}
                  >
                    <div
                      className={`text-xs font-semibold ${
                        dcaStartTiming === 'today'
                          ? 'text-[#6172f3]'
                          : 'text-[#344054]'
                      }`}
                    >
                      今天定投
                    </div>
                    <div className="text-[10px] text-[#667085] mt-0.5 tabular-nums">
                      {dcaFrequency === 'workdays' && !todayIsWorkday
                        ? `今日周末，将于 ${nextWorkdayStr} 入账`
                        : dcaSourceCashId
                          ? '今日立即扣减现金入账'
                          : '今日立即记入第一笔'}
                    </div>
                  </button>
                </div>
              </div>

              {matchedExistingHolding && (
                <div className="px-3 py-2 rounded-xl bg-white/90 border border-[#6172f3]/25 text-[11px] text-[#3538cd]">
                  已检测到「{accountName}」下已有 <strong>{matchedExistingHolding.name}</strong>，本次定投将直接关联该持仓，不重复新建。
                </div>
              )}
            </div>
          )}

          {/* ETF Share-First Guidance Banner */}
          {(productChoice === 'cn_etf' || productChoice === 'us_etf') && (
            <div className="px-3 py-2.5 rounded-xl bg-[#eef4ff]/70 border border-[#6172f3]/20 text-[11px] text-[#3538cd] leading-relaxed space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">
                  为什么场内 ETF 推荐直接填股数？
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setInputMode((m) => (m === 'shares' ? 'amount' : 'shares'))
                  }
                  className="text-[11px] font-medium text-[#6172f3] underline shrink-0 cursor-pointer"
                >
                  {inputMode === 'shares' ? '改按金额填' : '改回填股数（推荐）'}
                </button>
              </div>
              <p className="text-[#475467]">
                场内 ETF 盘中价格每秒波动，而软件每日收盘后更新行情。直接填券商里显示的<strong>持仓股数</strong>，不受盘中涨跌影响，每日收盘估值才最准。
              </p>
            </div>
          )}

          {/* Big Mobile-friendly Amount or Shares Input (skip if DCA reuses an existing positive holding) */}
          {!(isDcaEnabled && matchedExistingHolding && matchedExistingHolding.shares > 0) && (inputMode === 'amount' ? (
            <div className="space-y-2.5">
              <label className="block text-xs font-medium text-slate-600">
                {isDcaEnabled
                  ? '目前已经买过多少钱？（刚开始定投可留空）'
                  : '当前持有金额（元）'}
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
                  autoFocus={!isDcaEnabled}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder={isDcaEnabled ? '0（今天刚开始定投）' : '例如 20000'}
                  className="w-full pl-10 pr-4 py-3.5 rounded-2xl border border-slate-300 text-2xl font-semibold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                  required={!isDcaEnabled}
                />
              </div>

              {!isDcaEnabled && (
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
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600">
                {productChoice === 'cn_etf' || productChoice === 'us_etf'
                  ? isDcaEnabled
                    ? '目前已持有的股数（刚开始定投可留空）'
                    : '当前持有股数（看券商里的持仓股数）'
                  : '当前持有份额'}
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                autoFocus={!isDcaEnabled}
                value={sharesInput}
                onChange={(e) => setSharesInput(e.target.value)}
                placeholder={
                  productChoice === 'cn_etf'
                    ? '例如 1000（A股通常为 100 股的整数倍）'
                    : productChoice === 'us_etf'
                      ? '例如 20（填券商里的持有股数）'
                      : '输入准确持有份额'
                }
                className="w-full px-4 py-3.5 rounded-2xl border border-slate-300 text-2xl font-semibold text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                required={!isDcaEnabled}
              />
            </div>
          ))}

          {/* Optional Current Return % Input (single holding entry only, hidden in DCA mode) */}
          {productChoice !== 'cash' && !isDcaEnabled && (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white">
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-700">
                  当前盈利率（选填）
                </div>
                <div className="text-[11px] text-slate-400">
                  填后可按大类汇总盈利率并触发卖出提醒
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={returnPctInput}
                  onChange={(e) => setReturnPctInput(e.target.value)}
                  placeholder="如 -8.5"
                  className="w-20 h-8 px-2.5 rounded-lg border border-slate-200 text-xs font-semibold text-right tabular-nums"
                />
                <span className="text-xs text-slate-500 font-medium">%</span>
              </div>
            </div>
          )}

          {/* Friendly Plain-Language Summary */}
          <div className="flex items-center justify-between text-xs bg-slate-50 rounded-xl px-3.5 py-2.5 tabular-nums text-slate-600">
            {isDcaEnabled &&
            (computed.valueCny === 0 ||
              (matchedExistingHolding && matchedExistingHolding.shares > 0)) ? (
              <span>
                {dcaStartTiming === 'today'
                  ? '保存后今日立即定投入账'
                  : `保存后将于下个工作日（${nextWorkdayStr}）开始定投，今日不扣款`}
              </span>
            ) : (
              <>
                <span>
                  {productChoice === 'cn_etf' || productChoice === 'us_etf'
                    ? `参考收盘价 ${computed.currency === 'USD' ? '$' : '¥'}${computed.unitPriceOrig} · ${formatNumber(computed.shares, 2)} 股`
                    : `约 ${formatNumber(computed.shares, 2)} 份`}
                </span>
                <span>
                  约合估值 <strong className="text-slate-900">{formatCny(computed.valueCny)}</strong>
                </span>
              </>
            )}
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
              <span>改名称或手动填准确份额 / 净值</span>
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
                          onChange={(e) => {
                            const nextCode = e.target.value;
                            setFundCode(nextCode);
                            const normalized = normalizeOtcCode(nextCode);
                            const matched = normalized ? feed.otcNavs?.[normalized] : undefined;
                            if (matched && matched.nav > 0) {
                              setSelectedOtcQuote(matched);
                              setAnchorNavInput(String(matched.nav));
                              if (!customName.trim() || customName.endsWith('指数基金')) {
                                setCustomName(matched.name);
                              }
                            }
                          }}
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
              disabled={submitting || !canSubmit}
              className="px-6 py-2.5 rounded-xl bg-[#6172f3] hover:bg-[#4a5ce2] text-white text-sm font-semibold disabled:opacity-40 cursor-pointer paychain-fab-shadow"
            >
              {isDcaEnabled ? '保存并开启定投' : submitLabel}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
