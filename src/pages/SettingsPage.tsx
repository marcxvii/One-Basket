import { useState } from 'react';
import { Briefcase, ShieldCheck, Sun, Moon, Monitor } from 'lucide-react';
import {
  getSavedThemeMode,
  setThemeMode,
  type ThemeMode,
} from '../services/platform/themeService';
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
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() =>
    getSavedThemeMode()
  );

  const handleThemeChange = (next: ThemeMode) => {
    setThemeModeState(next);
    setThemeMode(next);
  };

  return (
    <div className="relative overflow-x-clip space-y-5 pb-4 min-h-screen bg-[#f9fafb]">
      {/* 1:1 Paychain Profile Backdrop (mobile full-bleed dome, desktop rounded header card) */}
      <div
        aria-hidden="true"
        className="absolute top-0 inset-x-0 h-[215px] md:top-5 md:inset-x-6 md:h-[146px] md:rounded-[28px] paychain-hero-bg overflow-hidden pointer-events-none"
      >
        <PaychainHeroWaves />
        <PaychainHeroArch top={150} />
      </div>

      <div className="relative z-10 text-white px-6 md:px-11 pt-11 md:pt-12 pb-2">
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

        {/* Paychain Light / Dark / System Theme Switcher */}
        <div className="paychain-card rounded-[16px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-[#101828]">外观主题</div>
            <div className="text-xs text-[#667085] mt-0.5">
              支持 Paychain 浅色、深色暗夜模式或跟随系统自动切换
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#f2f4f7] text-xs shrink-0">
            {(
              [
                { id: 'light', label: '浅色', icon: Sun },
                { id: 'dark', label: '深色', icon: Moon },
                { id: 'system', label: '系统', icon: Monitor },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = themeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleThemeChange(opt.id)}
                  className={`inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#6172f3] text-white shadow-xs'
                      : 'text-[#667085] hover:text-[#101828]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>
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
