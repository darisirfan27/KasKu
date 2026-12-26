import {
  BarChart3,
  BookOpen,
  LayoutDashboard,
  Target,
  WalletCards,
} from 'lucide-react';
import { AppTab } from '../types/finance';

interface MobileBottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const MOBILE_TABS: Array<{
  id: AppTab;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'transactions', label: 'Transaksi', icon: BookOpen },
  { id: 'reports', label: 'Laporan', icon: BarChart3 },
  { id: 'budgets', label: 'Budget', icon: Target },
  { id: 'wallets', label: 'Dompet', icon: WalletCards },
];

export function MobileBottomNav({ activeTab, onSelectTab }: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Navigasi bawah seluler"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-12 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 grid grid-cols-5"
    >
      {MOBILE_TABS.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTab(item.id)}
            className={`flex flex-col items-center justify-center gap-0.5 transition-colors ${
              active
                ? 'text-teal-700 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="text-[10px] font-semibold leading-none tracking-tight whitespace-nowrap">
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
