import {
  Download,
  FileSpreadsheet,
  FileText,
  Menu,
  Plus,
  RefreshCw,
  Share2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AppTab } from '../types/finance';

interface TopBarProps {
  activeTab: AppTab;
  periodLabel: string;
  isSyncing: boolean;
  hasConnectedSheet: boolean;
  onSyncNow: () => void;
  onOpenSpreadsheetManager: () => void;
  onOpenNewTransaction: () => void;
  onExportPDF: () => void;
  onExportExcel: () => void;
  onOpenMobileMenu: () => void;
}

const TAB_TITLES: Record<AppTab, string> = {
  dashboard: 'Ringkasan Keuangan',
  transactions: 'Catatan Transaksi',
  reports: 'Grafik & Laporan',
  budgets: 'Perencanaan Budget Bulanan',
  wallets: 'Dompet',
  backup: 'Backup & Restore',
};

const TAB_SHORT_TITLES: Record<AppTab, string> = {
  dashboard: 'Ringkasan',
  transactions: 'Transaksi',
  reports: 'Laporan',
  budgets: 'Budget',
  wallets: 'Dompet',
  backup: 'Backup',
};

export function TopBar({
  activeTab,
  periodLabel,
  isSyncing,
  hasConnectedSheet,
  onSyncNow,
  onOpenSpreadsheetManager,
  onOpenNewTransaction,
  onExportPDF,
  onExportExcel,
  onOpenMobileMenu,
}: TopBarProps) {
  const [exportOpen, setExportOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="sticky top-0 z-30 h-[52px] sm:h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-3">
      {/* Left: Mobile menu + Breadcrumb Title */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
          className="lg:hidden p-2 -ml-1.5 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2 min-w-0 text-sm">
          <span className="hidden sm:inline text-slate-400 dark:text-slate-500 whitespace-nowrap">
            KasKu
          </span>
          <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
            /
          </span>
          <h1 className="text-sm sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
            <span className="sm:hidden">{TAB_SHORT_TITLES[activeTab]}</span>
            <span className="hidden sm:inline">{TAB_TITLES[activeTab]}</span>
          </h1>
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Sync from Google Sheets */}
        {hasConnectedSheet && (
          <button
            type="button"
            onClick={onSyncNow}
            disabled={isSyncing}
            title="Sinkronkan ulang dari Google Sheets"
            aria-label="Sinkronkan ulang dari Google Sheets"
            className="p-1.5 sm:p-2 rounded-lg text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${isSyncing ? 'animate-spin text-teal-600' : ''}`} />
          </button>
        )}

        {/* Share / Manage Spreadsheet */}
        <button
          type="button"
          onClick={onOpenSpreadsheetManager}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <Share2 className="w-4 h-4 text-teal-600" />
          <span className="hidden md:inline">Database Sheets</span>
        </button>

        {/* Export dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setExportOpen((v) => !v)}
            aria-label="Ekspor laporan"
            className="inline-flex items-center gap-1.5 p-1.5 sm:px-3 sm:py-2 rounded-lg text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500 dark:text-slate-400" />
            <span className="hidden md:inline">Ekspor</span>
          </button>

          {exportOpen && (
            <div className="absolute right-0 mt-2 w-56 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg py-1.5 z-40">
              <div className="px-3 py-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500 border-b border-slate-100 dark:border-slate-800 truncate">
                Laporan {periodLabel}
              </div>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  onExportPDF();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                <div>
                  <p className="font-medium leading-none">Ekspor ke PDF</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Laporan siap cetak (.pdf)
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExportOpen(false);
                  onExportExcel();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <p className="font-medium leading-none">Ekspor ke Excel</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Workbook multi-sheet (.xlsx)
                  </p>
                </div>
              </button>
            </div>
          )}
        </div>

        {/* Primary CTA */}
        <button
          type="button"
          onClick={onOpenNewTransaction}
          disabled={!hasConnectedSheet}
          aria-label="Catat transaksi baru"
          className="inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-lg text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 active:scale-[0.99] transition-all whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          <span className="sm:hidden">Catat</span>
          <span className="hidden sm:inline">Catat Transaksi</span>
        </button>
      </div>
    </header>
  );
}
