import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Plus,
  Share2,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import {
  BudgetStatusItem,
  CategoryBreakdownItem,
  WalletWithBalance,
} from '../hooks/useFinanceStore';
import { SpreadsheetInfo } from '../services/sheetsDb';
import { AppTab, Category, Transaction, WalletAccount } from '../types/finance';
import { formatDateGroupId, formatMonthYearId, formatRupiah } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';
import { CategoryDonutChart, MonthlyComparisonChart } from './Charts';

interface DashboardViewProps {
  monthKey: string;
  periodLabel: string;
  totalNetWorth: number;
  netWorthBreakdown: {
    countedCount: number;
    lockedCount: number;
    excludedCount: number;
  };
  summary: { income: number; expense: number; net: number; savingsRate: number };
  previousSummary: { income: number; expense: number; net: number };
  monthlySeries: Array<{ monthKey: string; income: number; expense: number; net: number }>;
  expenseByCategory: CategoryBreakdownItem[];
  budgetStatuses: BudgetStatusItem[];
  recentTransactions: Transaction[];
  walletsWithBalance: WalletWithBalance[];
  categoryMap: Map<string, Category>;
  walletMap: Map<string, WalletAccount>;
  spreadsheetInfo: SpreadsheetInfo | null;
  onNavigate: (tab: AppTab) => void;
  onOpenNewTransaction: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onOpenSpreadsheetManager: () => void;
}

export function DashboardView({
  monthKey,
  periodLabel,
  totalNetWorth,
  netWorthBreakdown,
  summary,
  previousSummary,
  monthlySeries,
  expenseByCategory,
  budgetStatuses,
  recentTransactions,
  walletsWithBalance,
  categoryMap,
  walletMap,
  spreadsheetInfo,
  onNavigate,
  onOpenNewTransaction,
  onEditTransaction,
  onOpenSpreadsheetManager,
}: DashboardViewProps) {
  const expenseDelta =
    previousSummary.expense > 0
      ? ((summary.expense - previousSummary.expense) / previousSummary.expense) * 100
      : null;

  const incomeDelta =
    previousSummary.income > 0
      ? ((summary.income - previousSummary.income) / previousSummary.income) * 100
      : null;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Connected Spreadsheet Bar */}
      {spreadsheetInfo && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:py-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <FileSpreadsheet className="w-5 h-5 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                Database: {spreadsheetInfo.name}
              </p>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                {spreadsheetInfo.shareMode === 'writer'
                  ? 'Terbuka untuk semua orang (lihat & catat)'
                  : spreadsheetInfo.shareMode === 'reader'
                    ? 'Terbuka untuk semua orang (hanya lihat)'
                    : spreadsheetInfo.shareMode === 'private'
                      ? 'Privat · Atur berbagi di sini'
                      : 'Tersinkronisasi dengan Google Sheets'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
            <a
              href={spreadsheetInfo.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[36px] sm:min-h-0"
            >
              <span>Buka Sheets</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
            <button
              type="button"
              onClick={onOpenSpreadsheetManager}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-900 hover:bg-teal-100 min-h-[36px] sm:min-h-0"
            >
              <Share2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Bagikan / Ganti</span>
            </button>
          </div>
        </div>
      )}

      {/* 4-Column KPI Strip (2x2 on Android, 4-col on Desktop) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              Saldo Bersih
            </span>
            <Wallet className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-teal-700 dark:text-teal-400 shrink-0" />
          </div>
          <p className="mt-1.5 sm:mt-2 text-sm sm:text-xl xl:text-2xl font-bold font-mono-num tracking-tight text-slate-900 dark:text-slate-100 truncate">
            {formatRupiah(totalNetWorth)}
          </p>
          <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
            {(() => {
              const { countedCount, lockedCount, excludedCount } = netWorthBreakdown;
              if (lockedCount === 0 && excludedCount === 0) {
                return `${walletsWithBalance.length} dompet aktif`;
              }
              const parts = [`${countedCount} dihitung`];
              if (lockedCount > 0) parts.push(`${lockedCount} terkunci`);
              if (excludedCount > 0) parts.push(`${excludedCount} dikecualikan`);
              return parts.join(' · ');
            })()}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              Pemasukan
            </span>
            <ArrowDownLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <p className="mt-1.5 sm:mt-2 text-sm sm:text-xl xl:text-2xl font-bold font-mono-num tracking-tight text-emerald-600 dark:text-emerald-400 truncate">
            {formatRupiah(summary.income)}
          </p>
          <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono-num truncate">
            {incomeDelta !== null
              ? `${incomeDelta >= 0 ? '+' : ''}${incomeDelta.toFixed(1)}% vs periode lalu`
              : periodLabel}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              Pengeluaran
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          </div>
          <p className="mt-1.5 sm:mt-2 text-sm sm:text-xl xl:text-2xl font-bold font-mono-num tracking-tight text-rose-600 dark:text-rose-400 truncate">
            {formatRupiah(summary.expense)}
          </p>
          <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono-num truncate">
            {expenseDelta !== null
              ? `${expenseDelta >= 0 ? '+' : ''}${expenseDelta.toFixed(1)}% vs periode lalu`
              : periodLabel}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 min-w-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              Arus Kas Bersih
            </span>
            <span className="text-[11px] sm:text-xs font-mono-num font-semibold text-slate-600 dark:text-slate-300 shrink-0">
              {summary.savingsRate}%
            </span>
          </div>
          <p
            className={`mt-1.5 sm:mt-2 text-sm sm:text-xl xl:text-2xl font-bold font-mono-num tracking-tight truncate ${
              summary.net >= 0
                ? 'text-slate-900 dark:text-slate-100'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {summary.net >= 0 ? '+' : ''}
            {formatRupiah(summary.net)}
          </p>
          <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
            {summary.net >= 0 ? 'Surplus periode ini' : 'Defisit periode ini'}
          </p>
        </div>
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-6">
        <section className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                Arus Kas 6 Bulan Terakhir
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                Perbandingan pemasukan & pengeluaran
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
            >
              <span>Laporan</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <MonthlyComparisonChart data={monthlySeries} />
        </section>

        <section className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                Pengeluaran per Kategori
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                Distribusi belanja {periodLabel}
              </p>
            </div>
          </div>
          <CategoryDonutChart
            items={expenseByCategory}
            centerLabel="Total Keluar"
            emptyText="Belum ada pengeluaran di periode ini."
          />
        </section>
      </div>

      {/* Bottom Row: Budget Watchlist + Recent Transactions */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-6">
        <section className="xl:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                Kontrol Budget
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                Batas pengeluaran {periodLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('budgets')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
            >
              <span>Atur Budget</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {budgetStatuses.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Belum ada batas anggaran untuk periode ini
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                Tetapkan batas pengeluaran agar belanja tetap terkendali.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('budgets')}
                className="mt-4 px-4 py-2 rounded-xl text-xs font-semibold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/50 transition-colors"
              >
                Buat Rencana Budget
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {budgetStatuses.slice(0, 5).map((b) => {
                const barWidth = Math.min(100, Math.max(0, b.percentage));
                const barColor =
                  b.status === 'exceeded'
                    ? 'bg-rose-600'
                    : b.status === 'warning'
                      ? 'bg-amber-500'
                      : 'bg-teal-600';

                return (
                  <div key={b.budget.id} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {b.category ? b.category.name : 'Anggaran Total Bulanan'}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium shrink-0">
                        {b.status === 'exceeded' ? (
                          <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                        ) : b.status === 'warning' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                        <span
                          className={
                            b.status === 'exceeded'
                              ? 'text-rose-600 dark:text-rose-400'
                              : b.status === 'warning'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                          }
                        >
                          {b.status === 'exceeded'
                            ? 'Melebihi Batas'
                            : b.status === 'warning'
                              ? 'Hampir Habis'
                              : 'Aman'}
                        </span>
                      </span>
                    </div>

                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                      <span className="truncate">
                        Terpakai {formatRupiah(b.spent)} ({b.percentage.toFixed(0)}%)
                      </span>
                      <span className="shrink-0">Batas {formatRupiah(b.budget.limitAmount)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="xl:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                Transaksi Terbaru
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                Aktivitas keuangan {periodLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
            >
              <span>Lihat Semua</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Belum ada transaksi tercatat di Google Sheets pada bulan {formatMonthYearId(monthKey)}.
              </p>
              <button
                type="button"
                onClick={onOpenNewTransaction}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Catat Transaksi Pertama</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentTransactions.slice(0, 6).map((tx) => {
                const cat = tx.type === 'transfer' ? null : categoryMap.get(tx.categoryId);
                const wal = walletMap.get(tx.walletId);
                const toWal = tx.toWalletId ? walletMap.get(tx.toWalletId) : null;
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => onEditTransaction(tx)}
                    className="w-full flex items-center justify-between gap-2.5 sm:gap-3 py-2.5 sm:py-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 px-2 -mx-2 rounded-xl transition-colors"
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <span
                        className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                        style={{
                          backgroundColor:
                            tx.type === 'transfer' ? '#0284C7' : (cat?.color ?? '#64748B'),
                        }}
                      >
                        <CategoryIcon
                          icon={tx.type === 'transfer' ? 'transfer' : (cat?.icon ?? 'more-horizontal')}
                          className="w-4 h-4"
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {tx.type === 'transfer'
                            ? 'Transfer Antar Dompet'
                            : (cat?.name ?? 'Kategori')}
                        </p>
                        <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                          {formatDateGroupId(tx.date).full} ·{' '}
                          {tx.type === 'transfer'
                            ? `${wal?.name ?? '-'} → ${toWal?.name ?? '-'}`
                            : (wal?.name ?? '-')}
                          {tx.note ? ` · ${tx.note}` : ''}
                          {tx.createdBy ? ` · ${tx.createdBy.split('@')[0]}` : ''}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-xs sm:text-sm font-bold font-mono-num shrink-0 ${
                        tx.type === 'income'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : tx.type === 'expense'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-sky-600 dark:text-sky-400'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                      {formatRupiah(tx.amount)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
