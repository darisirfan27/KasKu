import {
  BarChart3,
  BookOpen,
  CalendarRange,
  Check,
  ChevronDown,
  DatabaseBackup,
  FileSpreadsheet,
  LayoutDashboard,
  Lock,
  LockOpen,
  LogOut,
  Moon,
  Sun,
  Target,
  WalletCards,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { SpreadsheetInfo } from '../services/sheetsDb';
import { AppTab, DateRangeFilter, DateRangePreset, WalletGroup } from '../types/finance';
import {
  buildPresetDateRange,
  formatCompactRupiah,
  formatDateRangeLabel,
  formatShortDateRangeId,
  getPeriodDaysCount,
} from '../utils/format';

interface SidebarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  dateRange: DateRangeFilter;
  onChangeDateRange: (next: DateRangeFilter) => void;
  walletGroups?: WalletGroup[];
  activeGroupId?: string;
  unlockedGroupIds?: Set<string>;
  onSelectWalletGroup?: (groupId: string) => void;
  totalNetWorth: number;
  userName: string;
  userEmail: string;
  spreadsheetInfo: SpreadsheetInfo | null;
  onOpenSpreadsheetManager: () => void;
  onSignOut: () => void;
  isDark: boolean;
  onToggleDark: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'transactions', label: 'Catatan Transaksi', icon: BookOpen },
  { id: 'reports', label: 'Grafik & Laporan', icon: BarChart3 },
  { id: 'budgets', label: 'Perencanaan Budget', icon: Target },
  { id: 'wallets', label: 'Dompet & Rekening', icon: WalletCards },
  { id: 'backup', label: 'Backup & Restore', icon: DatabaseBackup },
];

const PRESET_OPTIONS: Array<{
  id: Exclude<DateRangePreset, 'custom'>;
  label: string;
}> = [
  { id: '7d', label: '7 hari terakhir' },
  { id: '14d', label: '14 hari terakhir' },
  { id: '30d', label: '1 bulan terakhir' },
  { id: 'this_month', label: 'Bulan ini' },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  dateRange,
  onChangeDateRange,
  walletGroups = [],
  activeGroupId,
  unlockedGroupIds,
  onSelectWalletGroup,
  totalNetWorth,
  userName,
  userEmail,
  spreadsheetInfo,
  onOpenSpreadsheetManager,
  onSignOut,
  isDark,
  onToggleDark,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [periodOpen, setPeriodOpen] = useState(false);
  const [showCustomForm, setShowCustomForm] = useState(dateRange.preset === 'custom');
  const [customStart, setCustomStart] = useState(dateRange.startDate);
  const [customEnd, setCustomEnd] = useState(dateRange.endDate);
  const [customError, setCustomError] = useState('');

  const handleTogglePeriod = () => {
    setPeriodOpen((prev) => {
      const next = !prev;
      if (next) {
        setCustomStart(dateRange.startDate);
        setCustomEnd(dateRange.endDate);
        setShowCustomForm(dateRange.preset === 'custom');
        setCustomError('');
      }
      return next;
    });
  };

  const handleSelectPreset = (preset: Exclude<DateRangePreset, 'custom'>) => {
    onChangeDateRange(buildPresetDateRange(preset));
    setShowCustomForm(false);
    setCustomError('');
    setPeriodOpen(false);
    onCloseMobile();
  };

  const handleApplyCustom = () => {
    if (!customStart || !customEnd) {
      setCustomError('Pilih tanggal Dari dan Sampai terlebih dahulu.');
      return;
    }
    if (customStart > customEnd) {
      setCustomError('Tanggal "Dari" tidak boleh melewati "Sampai".');
      return;
    }
    setCustomError('');
    onChangeDateRange({
      preset: 'custom',
      startDate: customStart,
      endDate: customEnd,
    });
    setPeriodOpen(false);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 w-64 select-none">
      {/* Brand header */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center font-bold text-sm shrink-0">
            K
          </div>
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
            KasKu
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu"
          className="lg:hidden p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Period selector above Total Saldo Bersih */}
      <div className="px-3 py-3 border-b border-slate-200 dark:border-slate-800 space-y-2">
        <button
          type="button"
          onClick={handleTogglePeriod}
          aria-expanded={periodOpen}
          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CalendarRange className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-tight">
                Periode Laporan
              </p>
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {formatDateRangeLabel(dateRange)}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
              periodOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {periodOpen && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 space-y-1">
            <p className="px-2 pt-0.5 pb-1 text-[10px] font-mono-num text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
              {formatShortDateRangeId(dateRange.startDate, dateRange.endDate)} ·{' '}
              {getPeriodDaysCount(dateRange)} hari
            </p>

            <div className="space-y-0.5">
              {PRESET_OPTIONS.map((opt) => {
                const selected = dateRange.preset === opt.id && !showCustomForm;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectPreset(opt.id)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      selected
                        ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {selected && <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setShowCustomForm(true);
                  setCustomStart(dateRange.startDate);
                  setCustomEnd(dateRange.endDate);
                  setCustomError('');
                }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  showCustomForm || dateRange.preset === 'custom'
                    ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300 font-semibold'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span>Custom</span>
                {dateRange.preset === 'custom' && !showCustomForm && (
                  <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                )}
              </button>
            </div>

            {showCustomForm && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 px-1 pb-0.5 space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="min-w-0">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                      Dari
                    </label>
                    <input
                      type="date"
                      value={customStart}
                      onChange={(e) => {
                        setCustomStart(e.target.value);
                        if (customError) setCustomError('');
                      }}
                      className="w-full min-w-0 px-1.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[10px] font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                      Sampai
                    </label>
                    <input
                      type="date"
                      value={customEnd}
                      onChange={(e) => {
                        setCustomEnd(e.target.value);
                        if (customError) setCustomError('');
                      }}
                      className="w-full min-w-0 px-1.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[10px] font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </div>
                {customError && (
                  <p className="text-[10px] font-medium text-rose-600 dark:text-rose-400">
                    {customError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleApplyCustom}
                  className="w-full py-1.5 rounded-lg text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 transition-colors"
                >
                  Terapkan Periode
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Net worth summary */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Total Saldo Bersih
        </p>
        <p className="mt-1 text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 font-mono-num tabular-nums">
          {formatCompactRupiah(totalNetWorth)}
        </p>
      </div>

      {/* Connected Google Sheet Database selector */}
      <div className="px-3 pt-3">
        <button
          type="button"
          onClick={() => {
            onOpenSpreadsheetManager();
            onCloseMobile();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors"
        >
          <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {spreadsheetInfo ? spreadsheetInfo.name : 'Pilih Spreadsheet'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {spreadsheetInfo
                ? spreadsheetInfo.shareMode === 'writer'
                  ? 'Publik · Semua bisa edit'
                  : spreadsheetInfo.shareMode === 'reader'
                    ? 'Publik · Semua bisa lihat'
                    : spreadsheetInfo.shareMode === 'private'
                      ? 'Privat · Hanya Anda'
                      : 'Terhubung ke Google Sheets'
                : 'Belum terhubung ke Sheets'}
            </p>
          </div>
        </button>
      </div>

      {/* Primary navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Menu utama">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <div key={item.id} className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  if (item.id !== 'wallets') {
                    onCloseMobile();
                  }
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-teal-700 dark:text-teal-400' : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>

              {item.id === 'wallets' &&
                isActive &&
                walletGroups.length > 0 &&
                onSelectWalletGroup && (
                  <div className="ml-6 pl-3 border-l border-slate-200 dark:border-slate-800 space-y-0.5 py-0.5">
                    {walletGroups.map((grp) => {
                      const subActive = activeGroupId === grp.id;
                      const hasPassword = Boolean(grp.passwordHash);
                      const isLocked =
                        hasPassword && !(unlockedGroupIds?.has(grp.id) ?? false);
                      return (
                        <button
                          key={grp.id}
                          type="button"
                          onClick={() => {
                            onSelectTab('wallets');
                            onSelectWalletGroup(grp.id);
                            onCloseMobile();
                          }}
                          className={`w-full flex items-center justify-between gap-2 text-left px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                            subActive
                              ? 'text-teal-700 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/40'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                          }`}
                        >
                          <span className="truncate">{grp.name}</span>
                          {hasPassword &&
                            (isLocked ? (
                              <Lock className="w-3 h-3 shrink-0 opacity-75" />
                            ) : (
                              <LockOpen className="w-3 h-3 shrink-0 opacity-75" />
                            ))}
                        </button>
                      );
                    })}
                  </div>
                )}
            </div>
          );
        })}
      </nav>

      {/* Footer theme & Google user */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
        <button
          type="button"
          onClick={onToggleDark}
          className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors"
        >
          <span className="flex items-center gap-2 whitespace-nowrap">
            {isDark ? <Sun className="w-3.5 h-3.5 text-amber-500" /> : <Moon className="w-3.5 h-3.5 text-slate-500" />}
            {isDark ? 'Mode Terang' : 'Mode Gelap'}
          </span>
          <span className="text-slate-400 dark:text-slate-500">{isDark ? 'Gelap' : 'Terang'}</span>
        </button>

        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
              {userName}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {userEmail}
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title="Keluar akun Google"
            aria-label="Keluar akun Google"
            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{navContent}</div>
        </div>
      )}
    </>
  );
}
