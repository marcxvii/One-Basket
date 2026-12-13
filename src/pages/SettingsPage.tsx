import { Briefcase, ShieldCheck } from 'lucide-react';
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
  onOpenOnboarding: () => void;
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
  onOpenOnboarding,
}: SettingsPageProps) {
  return (
    <div className="space-y-5 pb-4">
      {/* Paychain Profile Curved Indigo Header */}
      <div className="paychain-hero-bg text-white px-5 pt-6 pb-16 md:rounded-b-[32px] rounded-b-[28px] safe-top">
        <div className="text-base font-semibold tracking-tight">我的与配置</div>
      </div>

      {/* Floating Profile Avatar & Local-First Card */}
      <div className="px-4 sm:px-6 -mt-12 space-y-5">
        <div className="paychain-card rounded-[20px] p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-13 h-13 rounded-full bg-[#eef4ff] text-[#6172f3] border-2 border-white shadow-sm flex items-center justify-center shrink-0">
              <Briefcase className="w-6 h-6" />
            </div>
            <div>
              <div className="text-base font-bold text-[#101828]">一篮子 One Basket</div>
              <div className="text-xs text-[#667085] mt-0.5 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>纯本地 IndexedDB · {holdingsCount} 笔持仓</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenOnboarding}
            className="px-3 py-1.5 rounded-xl bg-[#eef4ff] text-[#6172f3] text-xs font-semibold hover:bg-[#e0eaff] shrink-0 cursor-pointer"
          >
            欢迎引导
          </button>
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
          onOpenOnboarding={onOpenOnboarding}
        />
      </div>
    </div>
  );
}
