import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Home,
  ReceiptText,
  Landmark,
  TrendingUp,
  PieChart,
  Settings,
  Plus,
  WifiOff,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FormulaModal } from './FormulaModal';
import { QuickTransactionModal } from './QuickTransactionModal';

const NAV_ITEMS = [
  { to: '/', label: '首頁', icon: Home },
  { to: '/transactions', label: '記帳', icon: ReceiptText },
  { to: '/accounts', label: '資產', icon: Landmark },
  { to: '/portfolio', label: '投資', icon: TrendingUp },
  { to: '/allocation', label: '配置', icon: PieChart },
  { to: '/settings', label: '更多', icon: Settings },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { openQuickAdd, isOnline, mode, dataset } = useApp();
  const officialUrl =
    (import.meta.env.VITE_OFFICIAL_URL as string | undefined) || window.location.origin;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto flex min-h-screen max-w-7xl flex-col md:flex-row">
        {/* Desktop Left Sidebar */}
        <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-slate-200 bg-white p-5 md:flex dark:border-slate-800 dark:bg-slate-900">
          <div>
            <div className="mb-6 flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-emerald-400 font-bold dark:bg-emerald-600 dark:text-white">
                W
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight">WealthNote</h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {mode === 'local' ? '本機隱私模式' : dataset.settings.displayName}
                </p>
              </div>
            </div>

            <nav aria-label="主導覽列" className="space-y-1">
              {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-base font-medium transition ${
                      isActive
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`
                  }
                >
                  <Icon className="h-5 w-5" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
              <span>零廣告・零推銷・資料私人</span>
            </div>
            <p>所有數字皆由您的紀錄即時運算，不推薦標的、不經手金流。</p>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex flex-1 flex-col pb-24 md:pb-6">
          {/* Top Mobile Header + Offline Notice */}
          <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-sm font-bold text-emerald-400">
                W
              </span>
              <span className="text-base font-bold">WealthNote</span>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {mode === 'local' ? '本機模式' : '雲端同步'}
            </span>
          </header>

          {!isOnline && (
            <div className="flex items-center justify-center gap-2 bg-amber-500 px-4 py-1.5 text-sm font-medium text-white">
              <WifiOff className="h-4 w-4" />
              <span>目前處於離線狀態：記帳將暫存於裝置，恢復連線後自動同步。</span>
            </div>
          )}

          <main className="flex-1 p-4 md:p-8">{children}</main>

          {/* Anti-Phishing & Official URL Footer (N2 / N5) */}
          <footer className="border-t border-slate-200 px-4 py-4 text-center text-xs text-slate-500 md:px-8 dark:border-slate-800 dark:text-slate-400">
            <p>
              官方網址：<span className="font-mono">{officialUrl}</span> ｜ 本站不會主動聯繫您要求匯款或提供網銀密碼（N2）
            </p>
          </footer>
        </div>
      </div>

      {/* Global '+' Quick Entry FAB (Bottom-Right, N7) */}
      <button
        type="button"
        onClick={openQuickAdd}
        aria-label="快速記帳"
        className="fixed bottom-20 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg transition hover:scale-105 hover:bg-emerald-700 focus:outline-none focus:ring-4 focus:ring-emerald-500/40 md:bottom-8 md:right-8"
      >
        <Plus className="h-7 w-7" />
      </button>

      {/* Mobile Bottom Navigation (5 primary tabs + more) */}
      <nav
        aria-label="行動版底部導覽"
        className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-sm md:hidden dark:border-slate-800 dark:bg-slate-900/95"
      >
        {NAV_ITEMS.filter((item) => item.to !== '/allocation').map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 py-2 text-xs font-medium ${
                isActive
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <Icon className="h-5 w-5" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <QuickTransactionModal />
      <FormulaModal />
    </div>
  );
};
