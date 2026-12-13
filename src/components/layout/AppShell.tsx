import type { ReactNode } from 'react';
import {
  Home,
  BarChart3,
  CreditCard,
  UserCircle2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Briefcase,
  Smartphone,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { usePortfolioStore, type ActiveTab } from '../../store/usePortfolioStore';

const ANDROID_APK_RELEASE_URL =
  'https://github.com/marcxvii/One-Basket/releases/latest';

interface AppShellProps {
  children: ReactNode;
}

const LEFT_NAV: { id: ActiveTab; label: string; icon: typeof Home }[] = [
  { id: 'dashboard', label: '首页', icon: Home },
  { id: 'analytics', label: '分析', icon: BarChart3 },
];

const RIGHT_NAV: { id: ActiveTab; label: string; icon: typeof Home }[] = [
  { id: 'holdings', label: '持仓', icon: CreditCard },
  { id: 'settings', label: '我的', icon: UserCircle2 },
];

const ALL_NAV = [...LEFT_NAV, ...RIGHT_NAV];

export function AppShell({ children }: AppShellProps) {
  const activeTab = usePortfolioStore((s) => s.activeTab);
  const setActiveTab = usePortfolioStore((s) => s.setActiveTab);
  const setQuickAddOpen = usePortfolioStore((s) => s.setQuickAddOpen);
  const refreshPrices = usePortfolioStore((s) => s.refreshPrices);
  const priceSource = usePortfolioStore((s) => s.priceSource);

  return (
    <div className="min-h-screen bg-[#f9fafb] text-[#101828] flex flex-col md:flex-row">
      {/* Desktop Sidebar (Paychain Light Theme) */}
      <aside className="hidden md:flex md:flex-col md:w-64 md:fixed md:inset-y-0 bg-white border-r border-[#eaecf0] z-20">
        <div className="px-5 py-5 border-b border-[#f2f4f7] flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl bg-[#6172f3] text-white flex items-center justify-center shrink-0 paychain-fab-shadow">
            <Briefcase className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-sm tracking-tight text-[#101828] truncate">
              一篮子 One Basket
            </div>
            <div className="text-[11px] text-[#667085]">个人多平台持仓看板</div>
          </div>
        </div>

        <div className="px-4 pt-4">
          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            className="w-full py-2.5 px-4 rounded-xl bg-[#6172f3] hover:bg-[#4a5ce2] text-white text-sm font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer paychain-fab-shadow"
          >
            <Plus className="w-4 h-4" />
            <span>记一笔持仓</span>
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 mt-1">
          {ALL_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#eef4ff] text-[#6172f3]'
                    : 'text-[#475467] hover:bg-[#f8f9fc] hover:text-[#101828]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={active ? 2.25 : 1.8} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#f2f4f7] space-y-2.5">
          <button
            type="button"
            onClick={() => void refreshPrices()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[#eaecf0] text-xs font-medium text-[#344054] hover:bg-[#f8f9fc] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#6172f3]" />
            刷新静态行情
          </button>
          {!Capacitor.isNativePlatform() && (
            <a
              href={ANDROID_APK_RELEASE_URL}
              target="_blank"
              rel="noreferrer"
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#eef4ff] text-xs font-semibold text-[#6172f3] hover:bg-[#e0eaff] transition-colors"
            >
              <Smartphone className="w-3.5 h-3.5" />
              下载 Android App
            </a>
          )}
          <div className="flex items-center gap-1.5 text-[11px] text-[#667085] px-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>
              纯本机存储
              {priceSource === 'cache'
                ? ' · 离线缓存'
                : priceSource === 'bundled'
                  ? ' · 内置行情'
                  : ' · 远程行情'}
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 md:pl-64 pb-28 md:pb-10 min-w-0">
        <div className="w-full">{children}</div>
      </main>

      {/* Mobile Bottom Nav — 1:1 Paychain Replication (clean white bar, NO white ring around center #6172F3 button, bottom pill indicator) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white shadow-[0_-6px_24px_rgba(16,24,40,0.06)] safe-bottom">
        <div className="grid grid-cols-5 items-center h-[68px] max-w-md mx-auto px-2 relative">
          {LEFT_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                title={item.label}
                onClick={() => setActiveTab(item.id)}
                className="relative h-full flex flex-col items-center justify-center cursor-pointer"
              >
                <Icon
                  className={`w-[22px] h-[22px] transition-colors ${
                    active ? 'text-[#6172f3]' : 'text-[#98a2b3]'
                  }`}
                  strokeWidth={active ? 2.2 : 1.75}
                />
                {active && (
                  <span className="absolute bottom-0 w-9 h-[3.5px] rounded-t-full bg-[#6172f3]" />
                )}
              </button>
            );
          })}

          {/* Pure #6172F3 Floating Center Button — ZERO white outer border, matching Paychain 1:1 */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => setQuickAddOpen(true)}
              aria-label="记一笔持仓"
              className="-mt-9 w-[58px] h-[58px] rounded-full bg-[#6172f3] hover:bg-[#5263ee] active:scale-95 text-white flex items-center justify-center paychain-fab-shadow transition-transform cursor-pointer"
            >
              <Plus className="w-7 h-7" strokeWidth={2.4} />
            </button>
          </div>

          {RIGHT_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                title={item.label}
                onClick={() => setActiveTab(item.id)}
                className="relative h-full flex flex-col items-center justify-center cursor-pointer"
              >
                <Icon
                  className={`w-[22px] h-[22px] transition-colors ${
                    active ? 'text-[#6172f3]' : 'text-[#98a2b3]'
                  }`}
                  strokeWidth={active ? 2.2 : 1.75}
                />
                {active && (
                  <span className="absolute bottom-0 w-9 h-[3.5px] rounded-t-full bg-[#6172f3]" />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
