import { useMemo, useRef, useState } from 'react';
import {
  X,
  ScanLine,
  Upload,
  Check,
  Sparkles,
  FileText,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
  Plus,
} from 'lucide-react';
import { BENCHMARK_ORDER, type BenchmarkId, type PriceFeed } from '../../types/market';
import type {
  Account,
  AccountPlatformType,
  Holding,
  HoldingKind,
} from '../../types/portfolio';
import type { OcrProgress, ParsedHolding } from '../../types/ocr';
import { buildOtcAnchor, getFxRate } from '../../domain/valuation';
import { formatCny, formatNumber, generateId } from '../../utils/format';
import { ocrProvider } from '../../services/ocr/ocrAdapter';
import { parseHoldingsFromText } from '../../services/ocr/holdingParser';
import { useLockBodyScroll } from '../../hooks/useLockBodyScroll';

interface EditableOcrRow {
  rowId: string;
  selected: boolean;
  confidence: number;
  name: string;
  code: string;
  kind: HoldingKind;
  matchedAssetId: string;
  benchmarkId: BenchmarkId;
  inputMode: 'amount' | 'shares';
  amountInput: string;
  sharesInput: string;
  navInput: string;
  /** If an existing holding matches in the target account, default to calibrating it */
  matchedExistingId?: string;
  actionMode: 'calibrate' | 'create';
}

interface OcrImportModalProps {
  accounts: Account[];
  existingHoldings: Holding[];
  feed: PriceFeed;
  onEnsureAccount: (
    name: string,
    platformType: AccountPlatformType
  ) => Promise<Account>;
  onUpsertHolding: (holding: Holding) => Promise<void>;
  onClose: () => void;
}

function guessPlatformType(name: string): AccountPlatformType {
  if (/支付宝|蚂蚁财富|余额宝/i.test(name)) return 'alipay';
  if (/京东/i.test(name)) return 'jd_finance';
  if (/微众/i.test(name)) return 'webank';
  if (/盈透|富途|老虎/i.test(name)) return 'us_broker';
  if (/华泰|东方财富|同花顺|证券/i.test(name)) return 'cn_broker';
  if (/天天基金|基金/i.test(name)) return 'fund_company';
  return 'other';
}

export function OcrImportModal({
  accounts,
  existingHoldings,
  feed,
  onEnsureAccount,
  onUpsertHolding,
  onClose,
}: OcrImportModalProps) {
  useLockBodyScroll();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const etfAssets = useMemo(
    () => feed.assets.filter((a) => a.type === 'etf'),
    [feed]
  );

  const [tab, setTab] = useState<'image' | 'text'>('image');
  const [pasteText, setPasteText] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<OcrProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rawRecognizedText, setRawRecognizedText] = useState<string>('');
  const [showRawText, setShowRawText] = useState(false);

  const [targetAccountName, setTargetAccountName] = useState<string>(
    accounts[0]?.name ?? '支付宝'
  );
  const [rows, setRows] = useState<EditableOcrRow[]>([]);
  const [saving, setSaving] = useState(false);

  const findExistingMatch = (
    item: ParsedHolding,
    accName: string
  ): Holding | undefined => {
    const acc = accounts.find((a) => a.name === accName);
    if (!acc) return undefined;
    const accHoldings = existingHoldings.filter((h) => h.accountId === acc.id);
    if (item.matchedAssetId) {
      const byAsset = accHoldings.find((h) => h.assetId === item.matchedAssetId);
      if (byAsset) return byAsset;
    }
    if (item.code) {
      const byCode = accHoldings.find(
        (h) => h.code?.toUpperCase() === item.code?.toUpperCase()
      );
      if (byCode) return byCode;
    }
    const cleanName = item.name.replace(/\s+/g, '').toLowerCase();
    return accHoldings.find(
      (h) => h.name.replace(/\s+/g, '').toLowerCase() === cleanName
    );
  };

  const buildRowsFromParsed = (
    parsed: ParsedHolding[],
    accName: string
  ): EditableOcrRow[] => {
    return parsed.map((item) => {
      const matchedAsset = item.matchedAssetId
        ? etfAssets.find((a) => a.id === item.matchedAssetId)
        : undefined;
      const kind: HoldingKind =
        item.suggestedKind ?? (matchedAsset ? 'etf' : 'otc_fund');
      const benchmarkId: BenchmarkId =
        matchedAsset?.benchmarkId ??
        item.suggestedBenchmarkId ??
        (kind === 'cash' ? 'CASH' : 'SPX');
      const existing = findExistingMatch(item, accName);

      const hasAmount = typeof item.marketValue === 'number' && item.marketValue > 0;
      const hasShares = typeof item.shares === 'number' && item.shares > 0;

      return {
        rowId: generateId('ocr'),
        selected: true,
        confidence: item.confidence,
        name: matchedAsset?.name ?? item.name,
        code: matchedAsset?.code ?? item.code ?? '',
        kind,
        matchedAssetId: matchedAsset?.id ?? etfAssets[0]?.id ?? '',
        benchmarkId,
        inputMode: hasAmount || !hasShares ? 'amount' : 'shares',
        amountInput: hasAmount ? String(item.marketValue) : '',
        sharesInput: hasShares ? String(item.shares) : '',
        navInput: item.unitPrice ? String(item.unitPrice) : '1',
        matchedExistingId: existing?.id,
        actionMode: existing ? 'calibrate' : 'create',
      };
    });
  };

  const applyParsedResults = (parsed: ParsedHolding[], rawText: string) => {
    setRawRecognizedText(rawText);
    const detected = parsed.find((p) => p.detectedPlatform)?.detectedPlatform;
    const chosenAcc = detected ?? targetAccountName;
    if (detected) {
      setTargetAccountName(detected);
    }

    if (parsed.length === 0) {
      setRows([]);
      setErrorMsg(
        '未从内容中识别出明确的基金/ETF 持仓，你可以查看原始识别文本或手动补录一行。'
      );
      return;
    }

    setErrorMsg(null);
    setRows(buildRowsFromParsed(parsed, chosenAcc));
  };

  const handleSelectImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));
    setErrorMsg(null);
    setProcessing(true);
    setProgress({ status: '正在准备本地识图引擎…', progress: 0.05 });

    try {
      const text = await ocrProvider.recognizeText(file, (p) => setProgress(p));
      const parsed = parseHoldingsFromText(text, feed);
      applyParsedResults(parsed, text);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `离线识图失败：${err.message}`
          : '离线识图失败，请检查网络是否已缓存语言包或尝试粘贴文本解析。'
      );
    } finally {
      setProcessing(false);
      setProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleParseText = () => {
    const trimmed = pasteText.trim();
    if (!trimmed) return;
    const parsed = parseHoldingsFromText(trimmed, feed);
    applyParsedResults(parsed, trimmed);
  };

  const updateRow = (rowId: string, patch: Partial<EditableOcrRow>) => {
    setRows((prev) =>
      prev.map((r) => (r.rowId === rowId ? { ...r, ...patch } : r))
    );
  };

  const handleAddEmptyRow = () => {
    setRows((prev) => [
      ...prev,
      {
        rowId: generateId('ocr'),
        selected: true,
        confidence: 1,
        name: '标普500联接基金',
        code: '',
        kind: 'otc_fund',
        matchedAssetId: etfAssets[0]?.id ?? '',
        benchmarkId: 'SPX',
        inputMode: 'amount',
        amountInput: '',
        sharesInput: '',
        navInput: '1',
        actionMode: 'create',
      },
    ]);
    setErrorMsg(null);
  };

  const computeRowSharesAndValue = (row: EditableOcrRow) => {
    const amountVal = Math.max(0, Number(row.amountInput) || 0);
    const sharesVal = Math.max(0, Number(row.sharesInput) || 0);
    const navVal = Math.max(0.0001, Number(row.navInput) || 1);

    if (row.kind === 'etf') {
      const asset = etfAssets.find((a) => a.id === row.matchedAssetId);
      const unitCny = asset
        ? asset.price * getFxRate(feed, asset.currency).rate
        : 1;
      if (row.inputMode === 'amount') {
        const shares = unitCny > 0 ? Number((amountVal / unitCny).toFixed(4)) : 0;
        return { shares, valueCny: amountVal, asset };
      }
      return { shares: sharesVal, valueCny: sharesVal * unitCny, asset };
    }

    if (row.kind === 'cash') {
      const val = row.inputMode === 'amount' ? amountVal : sharesVal;
      return { shares: val, valueCny: val, asset: undefined };
    }

    // otc_fund
    if (row.inputMode === 'amount') {
      const shares = Number((amountVal / navVal).toFixed(4));
      return { shares, valueCny: amountVal, asset: undefined };
    }
    return { shares: sharesVal, valueCny: sharesVal * navVal, asset: undefined };
  };

  const selectedValidRows = useMemo(() => {
    return rows.filter((r) => {
      if (!r.selected) return false;
      const calc = computeRowSharesAndValue(r);
      return calc.shares > 0;
    });
  }, [rows, feed, etfAssets]);

  const handleConfirmBatch = async () => {
    if (selectedValidRows.length === 0) return;
    setSaving(true);
    try {
      const acc = await onEnsureAccount(
        targetAccountName.trim() || '我的持仓',
        guessPlatformType(targetAccountName)
      );
      const now = new Date().toISOString();

      for (const row of selectedValidRows) {
        const calc = computeRowSharesAndValue(row);
        const existing =
          row.actionMode === 'calibrate' && row.matchedExistingId
            ? existingHoldings.find((h) => h.id === row.matchedExistingId)
            : undefined;

        let holding: Holding;
        if (row.kind === 'etf' && calc.asset) {
          holding = {
            id: existing?.id ?? generateId('hld'),
            accountId: acc.id,
            kind: 'etf',
            name: calc.asset.name,
            code: calc.asset.code,
            assetId: calc.asset.id,
            benchmarkId: calc.asset.benchmarkId,
            shares: calc.shares,
            currency: calc.asset.currency,
            note: existing?.note ?? '截图离线识图录入',
            updatedAt: now,
          };
        } else if (row.kind === 'cash') {
          holding = {
            id: existing?.id ?? generateId('hld'),
            accountId: acc.id,
            kind: 'cash',
            name: row.name.trim() || '现金/货币基金',
            code: row.code.trim() || undefined,
            benchmarkId: 'CASH',
            shares: calc.shares,
            currency: 'CNY',
            note: existing?.note ?? '截图离线识图录入',
            updatedAt: now,
          };
        } else {
          const nav = Math.max(0.0001, Number(row.navInput) || 1);
          const fxAffected = Boolean(
            feed.benchmarks[row.benchmarkId]?.defaultFxPair
          );
          holding = {
            id: existing?.id ?? generateId('hld'),
            accountId: acc.id,
            kind: 'otc_fund',
            name: row.name.trim() || `${feed.benchmarks[row.benchmarkId]?.name ?? ''}场外基金`,
            code: row.code.trim() || undefined,
            benchmarkId: row.benchmarkId,
            shares: calc.shares,
            currency: 'CNY',
            otcAnchor: buildOtcAnchor(feed, row.benchmarkId, fxAffected, nav),
            note: existing?.note ?? '截图离线识图录入',
            updatedAt: now,
          };
        }

        await onUpsertHolding(holding);
      }

      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#eef4ff] text-[#6172f3] flex items-center justify-center">
              <ScanLine className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-base text-[#101828]">
                本地离线截图导入
              </h3>
              <p className="text-[11px] text-[#667085] flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-500" />
                浏览器本机 WASM 识图，截图绝不上传云端
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Mode Switch */}
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#f2f4f7] rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setTab('image')}
              className={`py-2 rounded-lg font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'image'
                  ? 'bg-white text-[#101828] shadow-xs'
                  : 'text-[#667085]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              选择持仓截图
            </button>
            <button
              type="button"
              onClick={() => setTab('text')}
              className={`py-2 rounded-lg font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                tab === 'text'
                  ? 'bg-white text-[#101828] shadow-xs'
                  : 'text-[#667085]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              粘贴持仓文本
            </button>
          </div>

          {/* Image Upload Area */}
          {tab === 'image' ? (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleSelectImage}
                className="hidden"
              />
              <button
                type="button"
                disabled={processing}
                onClick={() => fileInputRef.current?.click()}
                className="w-full border-2 border-dashed border-[#6172f3]/35 bg-[#eef4ff]/40 hover:bg-[#eef4ff]/70 rounded-2xl p-5 text-center transition-colors cursor-pointer disabled:opacity-60"
              >
                <div className="mx-auto w-10 h-10 rounded-2xl bg-[#6172f3] text-white flex items-center justify-center mb-2.5 paychain-fab-shadow">
                  {processing ? (
                    <RefreshCw className="w-5 h-5 animate-spin" />
                  ) : (
                    <ScanLine className="w-5 h-5" />
                  )}
                </div>
                <div className="text-sm font-semibold text-[#101828]">
                  {processing
                    ? progress?.status ?? '正在本地识别…'
                    : previewUrl
                      ? '重新选择持仓截图'
                      : '点击选择支付宝 / 天天基金 / 券商持仓截图'}
                </div>
                <div className="text-[11px] text-[#667085] mt-1">
                  首次识图需加载本地中英文语言包并自动缓存，之后可完全离线使用
                </div>
              </button>

              {processing && progress && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[#475467]">
                    <span>{progress.status}</span>
                    <span className="tabular-nums font-semibold">
                      {Math.round(progress.progress * 100)}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#eef4ff] overflow-hidden">
                    <div
                      className="h-full bg-[#6172f3] rounded-full transition-all duration-200"
                      style={{ width: `${Math.max(8, Math.round(progress.progress * 100))}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <textarea
                rows={4}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={'直接粘贴多行持仓文本，例如：\n支付宝 博时标普500ETF联接A 050025 25680.50\n159509 景顺纳指科技ETF 12000份\n余额宝 15000'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#6172f3]/20 focus:border-[#6172f3]"
              />
              <button
                type="button"
                disabled={!pasteText.trim()}
                onClick={handleParseText}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6172f3] text-white text-xs font-semibold hover:bg-[#4a5ce2] disabled:opacity-40 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                智能解析持仓
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Raw OCR text toggle */}
          {rawRecognizedText && (
            <div>
              <button
                type="button"
                onClick={() => setShowRawText((v) => !v)}
                className="text-[11px] text-[#6172f3] font-medium hover:underline cursor-pointer"
              >
                {showRawText ? '隐藏原始识别文本' : '查看原始识别文本'}
              </button>
              {showRawText && (
                <pre className="mt-1.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 whitespace-pre-wrap max-h-32 overflow-y-auto font-mono">
                  {rawRecognizedText}
                </pre>
              )}
            </div>
          )}

          {/* Parsed Rows Review Section */}
          {(rows.length > 0 || rawRecognizedText) && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#f9fafb] border border-[#eaecf0] rounded-xl px-3.5 py-2.5">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#667085] shrink-0">导入至平台：</span>
                  <input
                    type="text"
                    list="ocr-account-options"
                    value={targetAccountName}
                    onChange={(e) => setTargetAccountName(e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#101828] w-36"
                  />
                  <datalist id="ocr-account-options">
                    {accounts.map((a) => (
                      <option key={a.id} value={a.name} />
                    ))}
                  </datalist>
                </div>
                <button
                  type="button"
                  onClick={handleAddEmptyRow}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#6172f3] hover:text-[#4a5ce2] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  手动补录一行
                </button>
              </div>

              <div className="space-y-2.5">
                {rows.map((row) => {
                  const calc = computeRowSharesAndValue(row);
                  return (
                    <div
                      key={row.rowId}
                      className={`rounded-2xl border p-3.5 space-y-3 transition-colors ${
                        row.selected
                          ? 'bg-white border-[#6172f3]/35 shadow-xs'
                          : 'bg-slate-50/70 border-slate-200 opacity-60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={(e) =>
                              updateRow(row.rowId, { selected: e.target.checked })
                            }
                            className="w-4 h-4 rounded accent-[#6172f3]"
                          />
                          <span className="text-xs font-semibold text-[#101828]">
                            {row.kind === 'etf'
                              ? calc.asset?.name ?? row.name
                              : row.name || '未命名持仓'}
                          </span>
                          {row.code && (
                            <span className="text-[11px] font-mono text-[#667085] bg-slate-100 px-1.5 py-0.5 rounded">
                              {row.code}
                            </span>
                          )}
                        </label>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                              row.confidence >= 0.75
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {row.confidence >= 0.75 ? '高匹配' : '请核对'}
                          </span>
                        </div>
                      </div>

                      {row.matchedExistingId && (
                        <div className="flex items-center justify-between gap-2 bg-[#eef4ff] text-[#3538cd] px-3 py-1.5 rounded-lg text-[11px]">
                          <span>检测到该平台已有同名持仓</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateRow(row.rowId, { actionMode: 'calibrate' })
                              }
                              className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
                                row.actionMode === 'calibrate'
                                  ? 'bg-[#6172f3] text-white'
                                  : 'bg-white text-[#475467]'
                              }`}
                            >
                              覆盖校准
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateRow(row.rowId, { actionMode: 'create' })
                              }
                              className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
                                row.actionMode === 'create'
                                  ? 'bg-[#6172f3] text-white'
                                  : 'bg-white text-[#475467]'
                              }`}
                            >
                              另建一笔
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                        <select
                          value={row.kind}
                          onChange={(e) =>
                            updateRow(row.rowId, {
                              kind: e.target.value as HoldingKind,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                        >
                          <option value="etf">场内 ETF</option>
                          <option value="otc_fund">场外指数基金</option>
                          <option value="cash">现金 / 货基</option>
                        </select>

                        {row.kind === 'etf' ? (
                          <select
                            value={row.matchedAssetId}
                            onChange={(e) => {
                              const asset = etfAssets.find(
                                (a) => a.id === e.target.value
                              );
                              updateRow(row.rowId, {
                                matchedAssetId: e.target.value,
                                name: asset?.name ?? row.name,
                                code: asset?.code ?? row.code,
                                benchmarkId: asset?.benchmarkId ?? row.benchmarkId,
                              });
                            }}
                            className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                          >
                            {etfAssets.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.code} · {a.name}
                              </option>
                            ))}
                          </select>
                        ) : row.kind === 'otc_fund' ? (
                          <>
                            <input
                              type="text"
                              value={row.name}
                              onChange={(e) =>
                                updateRow(row.rowId, { name: e.target.value })
                              }
                              placeholder="基金名称"
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200"
                            />
                            <select
                              value={row.benchmarkId}
                              onChange={(e) =>
                                updateRow(row.rowId, {
                                  benchmarkId: e.target.value as BenchmarkId,
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                            >
                              {BENCHMARK_ORDER.filter((b) => b !== 'CASH').map((b) => (
                                <option key={b} value={b}>
                                  跟踪：{feed.benchmarks[b]?.name ?? b}
                                </option>
                              ))}
                            </select>
                          </>
                        ) : (
                          <input
                            type="text"
                            value={row.name}
                            onChange={(e) =>
                              updateRow(row.rowId, { name: e.target.value })
                            }
                            placeholder="现金 / 货基名称"
                            className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200"
                          />
                        )}
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-center text-xs">
                        <div className="flex rounded-lg bg-slate-100 p-0.5">
                          <button
                            type="button"
                            onClick={() =>
                              updateRow(row.rowId, { inputMode: 'amount' })
                            }
                            className={`flex-1 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                              row.inputMode === 'amount'
                                ? 'bg-white text-[#101828] shadow-2xs'
                                : 'text-[#667085]'
                            }`}
                          >
                            按金额(¥)
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateRow(row.rowId, { inputMode: 'shares' })
                            }
                            className={`flex-1 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                              row.inputMode === 'shares'
                                ? 'bg-white text-[#101828] shadow-2xs'
                                : 'text-[#667085]'
                            }`}
                          >
                            按份额
                          </button>
                        </div>

                        {row.inputMode === 'amount' ? (
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={row.amountInput}
                            onChange={(e) =>
                              updateRow(row.rowId, { amountInput: e.target.value })
                            }
                            placeholder="金额（人民币）"
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 font-semibold tabular-nums"
                          />
                        ) : (
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={row.sharesInput}
                            onChange={(e) =>
                              updateRow(row.rowId, { sharesInput: e.target.value })
                            }
                            placeholder="持有份额/股数"
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 font-semibold tabular-nums"
                          />
                        )}

                        <div className="col-span-2 sm:col-span-1 text-[11px] text-[#667085] tabular-nums text-right">
                          约 {formatNumber(calc.shares, 2)} 份 ·{' '}
                          <strong className="text-[#101828]">
                            {formatCny(calc.valueCny)}
                          </strong>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-between gap-3 bg-white rounded-b-2xl safe-bottom">
          <div className="text-xs text-[#667085]">
            已勾选{' '}
            <strong className="text-[#101828] tabular-nums">
              {selectedValidRows.length}
            </strong>{' '}
            条有效持仓
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              disabled={saving || selectedValidRows.length === 0}
              onClick={() => void handleConfirmBatch()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#6172f3] text-white text-xs font-semibold hover:bg-[#4a5ce2] disabled:opacity-40 cursor-pointer paychain-fab-shadow"
            >
              <Check className="w-3.5 h-3.5" />
              {saving
                ? '正在写入本地…'
                : `确认导入 / 校准 (${selectedValidRows.length})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
