import type { ReactNode } from 'react';
import {
  LayoutDashboard,
  Wallet,
  SlidersHorizontal,
  RefreshCw,
  ShieldCheck,
  Briefcase,
} from 'lucide-react';
import { usePortfolioStore, type ActiveTab } from '../../store/usePortfolioStore';

interface AppShellProps {
  children: ReactNode;
}

const NAV_ITEMS: { id: ActiveTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: '全局驾驶舱', shortLabel: '驾驶舱', icon: LayoutDashboard },
  { id: 'holdings', label: '多平台持仓', shortLabel: '持仓', icon: Wallet },
  { id: 'settings', label: '配置与备份', shortLabel: '配置', icon: SlidersHorizontal },
];

export function AppShell({ children }: AppShellProps) {
  const activeTab = usePortfolioStore((s) => s.activeTab);
  const setActiveTab = usePortfolioStore((s) => s.setActiveTab);
  const refreshPrices = usePortfolioStore((s) => s.refreshPrices);
  const priceSource = usePortfolioStore((s) => s.priceSource);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-60 md:fixed md:inset-y-0 bg-white border-r border-slate-200/80 z-20">
        <div className="px-5 py-5 border-b border-slate-100 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Briefcase className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-sm tracking-tight text-slate-900 truncate">
              一篮子 One Basket
            </div>
            <div className="text-[11px] text-slate-400">本地指数与 ETF 看板</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-2.5">
          <button
            type="button"
            onClick={() => void refreshPrices()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            刷新静态行情
          </button>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 px-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>
              数据仅存本机{priceSource === 'cache' ? ' · 离线缓存' : ' · 零云端'}
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="md:hidden sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200/80 safe-top">
        <div className="px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center">
              <Briefcase className="w-3.5 h-3.5" />
            </div>
            <span className="font-semibold text-sm tracking-tight">一篮子 One Basket</span>
          </div>
          <button
            type="button"
            onClick={() => void refreshPrices()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-600 active:bg-slate-100"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            刷新
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-60 pb-20 md:pb-8">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-7">{children}</div>
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur border-t border-slate-200/80 safe-bottom">
        <div className="grid grid-cols-3 h-14">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                  active ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.25 : 1.75} />
                <span>{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
