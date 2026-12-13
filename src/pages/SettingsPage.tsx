import type { PriceFeed } from '../types/market';
import type {
  Account,
  AccountPlatformType,
  BackupPayload,
  TargetAllocation,
} from '../types/portfolio';
import { TargetConfigForm } from '../components/settings/TargetConfigForm';
import { BackupPanel } from '../components/settings/BackupPanel';

interface SettingsPageProps {
  accounts: Account[];
  holdingsCount: number;
  targets: TargetAllocation[];
  feed: PriceFeed;
  onSaveTargets: (targets: TargetAllocation[]) => Promise<void>;
  onAddAccount: (name: string, platformType: AccountPlatformType) => Promise<Account>;
  onDeleteAccount: (id: string) => Promise<void>;
  onExportBackup: () => Promise<BackupPayload>;
  onImportBackup: (payload: BackupPayload) => Promise<void>;
  onLoadDemo: () => Promise<void>;
  onClearHoldings: () => Promise<void>;
}

export function SettingsPage({
  accounts,
  holdingsCount,
  targets,
  feed,
  onSaveTargets,
  onAddAccount,
  onDeleteAccount,
  onExportBackup,
  onImportBackup,
  onLoadDemo,
  onClearHoldings,
}: SettingsPageProps) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">配置与备份</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          设定大类目标权重、管理多平台账户及导出本地 JSON 备份
        </p>
      </div>

      <TargetConfigForm targets={targets} feed={feed} onSave={onSaveTargets} />

      <BackupPanel
        accounts={accounts}
        holdingsCount={holdingsCount}
        onAddAccount={onAddAccount}
        onDeleteAccount={onDeleteAccount}
        onExportBackup={onExportBackup}
        onImportBackup={onImportBackup}
        onLoadDemo={onLoadDemo}
        onClearHoldings={onClearHoldings}
      />
    </div>
  );
}
