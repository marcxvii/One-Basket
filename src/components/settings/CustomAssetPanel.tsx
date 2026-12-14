import { useState } from 'react';
import { Plus, Pencil, Trash2, Sparkles, Check, X } from 'lucide-react';
import {
  BENCHMARK_ORDER,
  type BenchmarkId,
  type MarketAsset,
  type PriceFeed,
} from '../../types/market';
import { buildCustomEtfAsset } from '../../domain/customAssets';

interface CustomAssetPanelProps {
  customAssets: MarketAsset[];
  feed: PriceFeed;
  usedAssetIds: Set<string>;
  onSaveCustomAsset: (asset: MarketAsset) => Promise<void>;
  onDeleteCustomAsset: (assetId: string) => Promise<void>;
}

const QUICK_EXAMPLES: Array<{
  code: string;
  name: string;
  venue: 'CN' | 'US';
  benchmarkId: BenchmarkId;
  price: string;
}> = [
  { code: '512890', name: '红利低波ETF', venue: 'CN', benchmarkId: 'CSI300', price: '1.12' },
  { code: '512480', name: '半导体ETF', venue: 'CN', benchmarkId: 'CSI500', price: '0.98' },
  { code: 'TLT', name: '美国20年期国债ETF', venue: 'US', benchmarkId: 'SPX', price: '92.5' },
];

export function CustomAssetPanel({
  customAssets,
  feed,
  usedAssetIds,
  onSaveCustomAsset,
  onDeleteCustomAsset,
}: CustomAssetPanelProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<MarketAsset | null>(null);
  const [venue, setVenue] = useState<'CN' | 'US'>('CN');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [benchmarkId, setBenchmarkId] = useState<BenchmarkId>('CSI300');
  const [priceInput, setPriceInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const nonCashBenchmarks = BENCHMARK_ORDER.filter((b) => b !== 'CASH');

  const resetForm = () => {
    setEditingAsset(null);
    setVenue('CN');
    setCode('');
    setName('');
    setBenchmarkId('CSI300');
    setPriceInput('');
    setError(null);
  };

  const openCreate = () => {
    resetForm();
    setFormOpen(true);
  };

  const openEdit = (asset: MarketAsset) => {
    setEditingAsset(asset);
    setVenue(asset.venue === 'US' ? 'US' : 'CN');
    setCode(asset.code);
    setName(asset.name);
    setBenchmarkId(asset.benchmarkId);
    setPriceInput(String(asset.price));
    setError(null);
    setFormOpen(true);
  };

  const applyExample = (ex: (typeof QUICK_EXAMPLES)[number]) => {
    setEditingAsset(null);
    setVenue(ex.venue);
    setCode(ex.code);
    setName(ex.name);
    setBenchmarkId(ex.benchmarkId);
    setPriceInput(ex.price);
    setError(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    const cleanName = name.trim();
    const price = Number(priceInput);

    if (!cleanCode) {
      setError('请输入 ETF 代码');
      return;
    }
    if (venue === 'CN' && !/^\d{6}$/.test(cleanCode)) {
      setError('A股 ETF 代码应为 6 位数字（如 512890）');
      return;
    }
    if (venue === 'US' && !/^[A-Z0-9.-]{1,10}$/.test(cleanCode)) {
      setError('美股 ETF 代码应为英文字母组合（如 TLT）');
      return;
    }
    if (!cleanName) {
      setError('请输入标的简称');
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      setError('请输入有效的当前参考单价');
      return;
    }

    // Prevent duplicating a built-in ETF when creating new
    if (!editingAsset) {
      const builtInDup = feed.assets.find(
        (a) =>
          !a.isCustom &&
          a.type === 'etf' &&
          a.venue === venue &&
          a.code.toUpperCase() === cleanCode
      );
      if (builtInDup) {
        setError(`内置标的池已包含 ${builtInDup.code}（${builtInDup.name}），无需重复添加`);
        return;
      }
    }

    setSaving(true);
    setError(null);
    try {
      const asset = buildCustomEtfAsset(
        { code: cleanCode, name: cleanName, venue, benchmarkId, price },
        editingAsset ?? undefined
      );
      await onSaveCustomAsset(asset);
      setFormOpen(false);
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (asset: MarketAsset) => {
    if (usedAssetIds.has(asset.id)) {
      setError(`「${asset.name}」正在被持仓使用，请先移除或修改对应持仓后再删除`);
      return;
    }
    setError(null);
    await onDeleteCustomAsset(asset.id);
  };

  return (
    <section className="paychain-card rounded-[16px] p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-sm font-semibold text-[#101828] flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#6172f3]" />
            <span>自选 ETF 标的池</span>
          </div>
          <p className="text-xs text-[#667085] mt-0.5">
            轻量扩展内置标的（如红利低波、美债、半导体），仅存本机并随 JSON 备份导出
          </p>
        </div>
        {!formOpen && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#eef4ff] text-[#6172f3] hover:bg-[#e0eaff] text-xs font-semibold shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            添加自选
          </button>
        )}
      </div>

      {error && (
        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-600">
          {error}
        </div>
      )}

      {/* Existing custom ETF list */}
      {customAssets.length > 0 ? (
        <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
          {customAssets.map((asset) => {
            const inUse = usedAssetIds.has(asset.id);
            return (
              <div
                key={asset.id}
                className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-[#101828] truncate">
                      {asset.name}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#eef4ff] text-[#6172f3] font-medium shrink-0">
                      {asset.venue === 'US' ? '美股' : 'A股'}
                    </span>
                    {inUse && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-600 font-medium shrink-0">
                        持仓中
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#667085] font-mono mt-0.5">
                    {asset.code} · {feed.benchmarks[asset.benchmarkId]?.name ?? asset.benchmarkId} ·{' '}
                    {asset.currency === 'USD' ? '$' : '¥'}
                    {asset.price}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(asset)}
                    title="更新价格或名称"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-[#6172f3] hover:bg-slate-100 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(asset)}
                    title="删除自选 ETF"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        !formOpen && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[11px] text-[#667085]">常用示例：</span>
            {QUICK_EXAMPLES.map((ex) => (
              <button
                key={ex.code}
                type="button"
                onClick={() => applyExample(ex)}
                className="px-2.5 py-1 rounded-lg bg-[#f2f4f7] hover:bg-[#eef4ff] hover:text-[#6172f3] text-[11px] font-medium text-[#475467] transition-colors cursor-pointer"
              >
                + {ex.code} {ex.name}
              </button>
            ))}
          </div>
        )
      )}

      {/* Create / Edit inline form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl bg-[#f9fafb] border border-slate-200 p-3.5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#101828]">
              {editingAsset ? `编辑自选 · ${editingAsset.code}` : '新增本地自选 ETF'}
            </span>
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 bg-white border border-slate-200 rounded-xl text-xs">
            <button
              type="button"
              disabled={Boolean(editingAsset)}
              onClick={() => setVenue('CN')}
              className={`py-1.5 rounded-lg font-medium cursor-pointer disabled:opacity-60 ${
                venue === 'CN' ? 'bg-[#6172f3] text-white' : 'text-[#667085]'
              }`}
            >
              A股 ETF（CNY）
            </button>
            <button
              type="button"
              disabled={Boolean(editingAsset)}
              onClick={() => setVenue('US')}
              className={`py-1.5 rounded-lg font-medium cursor-pointer disabled:opacity-60 ${
                venue === 'US' ? 'bg-[#6172f3] text-white' : 'text-[#667085]'
              }`}
            >
              美股 ETF（USD）
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              value={code}
              disabled={Boolean(editingAsset)}
              onChange={(e) => setCode(e.target.value)}
              placeholder={venue === 'CN' ? '如 512890' : '如 TLT'}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono uppercase disabled:bg-slate-100"
              required
            />
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="标的简称，如 红利低波ETF"
              className="col-span-2 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-[#667085] mb-1">归属核心分类</label>
              <select
                value={benchmarkId}
                onChange={(e) => setBenchmarkId(e.target.value as BenchmarkId)}
                className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-white text-xs"
              >
                {nonCashBenchmarks.map((b) => (
                  <option key={b} value={b}>
                    {feed.benchmarks[b]?.name ?? b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#667085] mb-1">
                当前单价（{venue === 'US' ? 'USD' : 'CNY'}）
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0.0001"
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                placeholder={venue === 'US' ? '如 92.5' : '如 1.125'}
                className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold tabular-nums"
                required
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              className="px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-[#667085] cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-[#6172f3] hover:bg-[#4a5ce2] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {editingAsset ? '保存更新' : '加入标的池'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
