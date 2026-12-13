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
import { PaychainHeroWaves, PaychainHeroArch } from '../components/ui/PaychainArtwork';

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
    <div className="relative overflow-x-clip space-y-5 pb-4 min-h-screen bg-[#f9fafb]">
      {/* 1:1 Paychain Profile Curved Indigo Backdrop (zero seam) */}
      <div
        aria-hidden="true"
        className="absolute top-0 inset-x-0 h-[230px] paychain-hero-bg overflow-hidden pointer-events-none"
      >
        <PaychainHeroWaves />
        <PaychainHeroArch top={150} />
      </div>

      <div className="relative z-10 text-white px-6 pt-11 pb-2">
        <div className="text-[20px] font-semibold tracking-tight">我的与配置</div>
      </div>

      {/* Floating Profile Avatar & Local-First Card */}
      <div className="px-5 sm:px-6 relative z-10 space-y-5">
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
