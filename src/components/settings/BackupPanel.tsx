import { useRef, useState } from 'react';
import { Download, Upload, Plus, Trash2, Sparkles, AlertTriangle } from 'lucide-react';
import type { Account, AccountPlatformType, BackupPayload } from '../../types/portfolio';
import { PLATFORM_LABELS } from '../../constants/platforms';

interface BackupPanelProps {
  accounts: Account[];
  holdingsCount: number;
  onAddAccount: (name: string, platformType: AccountPlatformType) => Promise<Account>;
  onDeleteAccount: (id: string) => Promise<void>;
  onExportBackup: () => Promise<BackupPayload>;
  onImportBackup: (payload: BackupPayload) => Promise<void>;
  onLoadDemo: () => Promise<void>;
  onClearHoldings: () => Promise<void>;
  onOpenOnboarding: () => void;
}

export function BackupPanel({
  accounts,
  holdingsCount,
  onAddAccount,
  onDeleteAccount,
  onExportBackup,
  onImportBackup,
  onLoadDemo,
  onClearHoldings,
  onOpenOnboarding,
}: BackupPanelProps) {
  const [newAccName, setNewAccName] = useState('');
  const [newAccType, setNewAccType] = useState<AccountPlatformType>('fund_company');
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3500);
  };

  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAccName.trim()) return;
    await onAddAccount(newAccName.trim(), newAccType);
    setNewAccName('');
    showNotice('ok', '已添加新平台账户');
  };

  const handleExport = async () => {
    const payload = await onExportBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    a.href = url;
    a.download = `one-basket-backup-${dateTag}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice('ok', 'JSON 备份文件已导出');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      await onImportBackup(parsed);
      showNotice('ok', `已恢复备份（${parsed.holdings.length} 条持仓）`);
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : '导入失败，请检查 JSON 文件');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-5">
      {message && (
        <div
          className={`px-4 py-3 rounded-xl text-xs font-medium border ${
            message.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Platform / Account Management */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">平台与账户管理</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            按来源平台隔离持仓（如支付宝、天天基金、华泰证券、盈透证券等）
          </p>
        </div>

        <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
          {accounts.map((acc) => (
            <div
              key={acc.id}
              className="px-4 py-2.5 flex items-center justify-between gap-2 bg-white"
            >
              <div>
                <span className="text-sm font-medium text-slate-800">{acc.name}</span>
                <span className="ml-2 text-[11px] text-slate-400">
                  {PLATFORM_LABELS[acc.platformType]}
                </span>
              </div>
              {accounts.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`确认删除「${acc.name}」及其下全部持仓？`)) {
                      void onDeleteAccount(acc.id);
                    }
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                  title="删除账户"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={handleAddAccount} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={newAccName}
            onChange={(e) => setNewAccName(e.target.value)}
            placeholder="新增平台名称，如：天天基金"
            className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/10"
          />
          <select
            value={newAccType}
            onChange={(e) => setNewAccType(e.target.value as AccountPlatformType)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
          >
            {Object.entries(PLATFORM_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!newAccName.trim()}
            className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-xl bg-[#6172f3] text-white text-xs font-semibold hover:bg-[#4a5ce2] disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            添加平台
          </button>
        </form>
      </section>

      {/* Local JSON Backup */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">本地数据备份与迁移（JSON）</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            纯本地 IndexedDB 存储，零云端上传。更换设备或升级前建议导出 JSON 备份文件。
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => void handleExport()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6172f3] text-white text-xs font-semibold hover:bg-[#4a5ce2] cursor-pointer paychain-fab-shadow"
          >
            <Download className="w-3.5 h-3.5" />
            一键导出 JSON 备份
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            导入 JSON 恢复
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
        </div>

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="inline-flex items-center gap-1.5 text-xs text-slate-700 font-medium hover:text-slate-900 cursor-pointer"
            >
              打开欢迎引导页
            </button>
            <button
              type="button"
              onClick={() => {
                void onLoadDemo().then(() => showNotice('ok', '已载入多平台模拟组合数据'));
              }}
              className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              载入模拟示例持仓
            </button>
          </div>

          {holdingsCount > 0 && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm('确认清空全部持仓记录？建议先导出 JSON 备份。')) {
                  void onClearHoldings().then(() => showNotice('ok', '已清空全部持仓'));
                }
              }}
              className="inline-flex items-center gap-1 text-xs text-rose-600 hover:text-rose-700 cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              清空全部持仓
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
