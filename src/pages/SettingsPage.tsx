import { useState } from 'react';
import { Briefcase, ShieldCheck, Sun, Moon, Monitor, ExternalLink, Smartphone } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import {
  getSavedThemeMode,
  setThemeMode,
  type ThemeMode,
} from '../services/platform/themeService';
import {
  applyOtaUpdate,
  checkForOtaUpdate,
  isAndroidOtaSupported,
  type OtaManifest,
} from '../services/platform/otaService';

const APP_VERSION = 'v0.4.2';
const RELEASES_API = 'https://api.github.com/repos/marcxvii/One-Basket/releases/latest';
const RELEASES_PAGE = 'https://github.com/marcxvii/One-Basket/releases';
import type { MarketAsset, PriceFeed } from '../types/market';
import type {
  Account,
  AccountPlatformType,
  BackupPayload,
  TargetAllocation,
} from '../types/portfolio';
import { TargetConfigForm } from '../components/settings/TargetConfigForm';
import { CustomAssetPanel } from '../components/settings/CustomAssetPanel';
import { BackupPanel } from '../components/settings/BackupPanel';
import { PaychainHeroWaves, PaychainHeroArch } from '../components/ui/PaychainArtwork';

interface SettingsPageProps {
  accounts: Account[];
  holdingsCount: number;
  usedAssetIds: Set<string>;
  customAssets: MarketAsset[];
  targets: TargetAllocation[];
  feed: PriceFeed;
  onSaveTargets: (targets: TargetAllocation[]) => Promise<void>;
  onSaveCustomAsset: (asset: MarketAsset) => Promise<void>;
  onDeleteCustomAsset: (assetId: string) => Promise<void>;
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
  usedAssetIds,
  customAssets,
  targets,
  feed,
  onSaveTargets,
  onSaveCustomAsset,
  onDeleteCustomAsset,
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
  const [updateInfo, setUpdateInfo] = useState<{
    checking: boolean;
    applying?: boolean;
    text?: string;
    url?: string;
    otaManifest?: OtaManifest;
  }>({ checking: false });

  const handleThemeChange = (next: ThemeMode) => {
    setThemeModeState(next);
    setThemeMode(next);
  };

  const handleCheckUpdate = async () => {
    setUpdateInfo({ checking: true });

    // On Android native APK, check Cloudflare Pages Web OTA first (zero reinstall)
    if (isAndroidOtaSupported()) {
      const ota = await checkForOtaUpdate();
      if (ota.status === 'available') {
        setUpdateInfo({
          checking: false,
          text: `发现热更新 ${ota.manifest.appVersion}`,
          otaManifest: ota.manifest,
        });
        return;
      }
      if (ota.status === 'up_to_date') {
        setUpdateInfo({ checking: false, text: '已是最新版本' });
        return;
      }
      if (ota.status === 'need_apk') {
        setUpdateInfo({
          checking: false,
          text: `需安装新版 APK (v${ota.manifest.minNativeVersion}+)`,
          url: RELEASES_PAGE,
        });
        return;
      }
    }

    try {
      const res = await fetch(RELEASES_API, { cache: 'no-store' });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { tag_name?: string; html_url?: string };
      const latest = data.tag_name ?? APP_VERSION;
      if (latest !== APP_VERSION) {
        setUpdateInfo({
          checking: false,
          text: `发现新版本 ${latest}`,
          url: data.html_url ?? RELEASES_PAGE,
        });
      } else {
        setUpdateInfo({ checking: false, text: '已是最新版本' });
      }
    } catch {
      setUpdateInfo({ checking: false, text: '检查失败，请稍后重试' });
    }
  };

  const handleApplyOta = async () => {
    if (!updateInfo.otaManifest) return;
    setUpdateInfo((prev) => ({ ...prev, applying: true, text: '正在下载热更新…' }));
    try {
      await applyOtaUpdate(updateInfo.otaManifest);
    } catch {
      setUpdateInfo({
        checking: false,
        applying: false,
        text: '热更新失败，请稍后重试',
      });
    }
  };

  return (
    <div className="relative overflow-x-clip space-y-5 pb-4 min-h-screen bg-[#f9fafb]">
      {/* 1:1 Paychain Profile Full-Bleed Curved Indigo Backdrop (mobile & desktop unified) */}
      <div
        aria-hidden="true"
        className="absolute top-0 inset-x-0 h-[215px] md:h-[210px] paychain-hero-bg overflow-hidden pointer-events-none"
      >
        <PaychainHeroWaves />
        <PaychainHeroArch top={150} />
      </div>

      <div className="max-w-4xl mx-auto relative z-10 text-white px-6 pt-11 pb-2">
        <div className="text-[20px] font-semibold tracking-tight">我的</div>
      </div>

      {/* Unified Profile & Theme Card */}
      <div className="max-w-4xl mx-auto px-5 sm:px-6 relative z-10 space-y-4">
        <div className="paychain-card rounded-[20px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-[#eef4ff] text-[#6172f3] border-2 border-white shadow-sm flex items-center justify-center shrink-0">
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <div className="text-base font-bold text-[#101828]">一篮子</div>
              <div className="text-xs text-[#667085] mt-0.5 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                <span>本机存储 · {holdingsCount} 笔持仓</span>
              </div>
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

        {/* Mobile Web-only Android APK download strip (desktop sidebar already has one; hidden in native app) */}
        {!Capacitor.isNativePlatform() && (
          <a
            href="https://github.com/marcxvii/One-Basket/releases/latest"
            target="_blank"
            rel="noreferrer"
            className="md:hidden paychain-card rounded-[16px] px-4 py-3.5 flex items-center justify-between gap-3 hover:opacity-95 transition-opacity"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[#eef4ff] text-[#6172f3] flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#101828]">
                  下载 Android 客户端
                </div>
                <div className="text-xs text-[#667085] truncate">
                  最新版 {APP_VERSION} · 免费安装，纯本机数据
                </div>
              </div>
            </div>
            <span className="px-3 py-1.5 rounded-xl bg-[#6172f3] text-white text-xs font-semibold shrink-0">
              下载 APK
            </span>
          </a>
        )}

        <TargetConfigForm targets={targets} feed={feed} onSave={onSaveTargets} />

        <CustomAssetPanel
          customAssets={customAssets}
          feed={feed}
          usedAssetIds={usedAssetIds}
          onSaveCustomAsset={onSaveCustomAsset}
          onDeleteCustomAsset={onDeleteCustomAsset}
        />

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

        {/* Minimal Version & Release Check Footer */}
        <div className="pt-1 pb-2 flex items-center justify-center gap-2 text-[11px] text-[#667085]">
          <span>一篮子 {APP_VERSION}</span>
          <span>·</span>
          <button
            type="button"
            disabled={updateInfo.checking}
            onClick={() => void handleCheckUpdate()}
            className="text-[#6172f3] hover:underline disabled:opacity-50 cursor-pointer"
          >
            {updateInfo.checking ? '检查中…' : '检查更新'}
          </button>
          {updateInfo.text && (
            <>
              <span>·</span>
              {updateInfo.otaManifest ? (
                <button
                  type="button"
                  disabled={updateInfo.applying}
                  onClick={() => void handleApplyOta()}
                  className="text-emerald-600 font-semibold hover:underline disabled:opacity-50 cursor-pointer"
                >
                  {updateInfo.applying ? '正在应用热更新…' : `${updateInfo.text}（点此更新）`}
                </button>
              ) : updateInfo.url ? (
                <a
                  href={updateInfo.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 text-emerald-600 font-medium hover:underline"
                >
                  {updateInfo.text}
                  <ExternalLink className="w-3 h-3" />
                </a>
              ) : (
                <span>{updateInfo.text}</span>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
