import { FileSpreadsheet, FileText } from 'lucide-react';
import { useState } from 'react';
import { CategoryBreakdownItem } from '../hooks/useFinanceStore';
import { formatRupiah } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';
import {
  CategoryDonutChart,
  DailyCashflowChart,
  DailySeriesItem,
  MonthlyComparisonChart,
} from './Charts';

interface ReportsViewProps {
  periodLabel: string;
  summary: { income: number; expense: number; transfer: number; net: number; savingsRate: number };
  getMonthlySeries: (monthsCount: number) => Array<{
    monthKey: string;
    income: number;
    expense: number;
    net: number;
  }>;
  dailySeries: DailySeriesItem[];
  expenseByCategory: CategoryBreakdownItem[];
  incomeByCategory: CategoryBreakdownItem[];
  onExportPDF: () => void;
  onExportExcel: () => void;
}

export function ReportsView({
  periodLabel,
  summary,
  getMonthlySeries,
  dailySeries,
  expenseByCategory,
  incomeByCategory,
  onExportPDF,
  onExportExcel,
}: ReportsViewProps) {
  const [rangeMonths, setRangeMonths] = useState<6 | 12>(6);
  const [activeCategoryTab, setActiveCategoryTab] = useState<'expense' | 'income'>('expense');

  const monthlySeries = getMonthlySeries(rangeMonths);
  const activeBreakdown =
    activeCategoryTab === 'expense' ? expenseByCategory : incomeByCategory;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Report Export & Summary Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
            Laporan Keuangan
          </h2>
          <p className="mt-0.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
            {periodLabel}
          </p>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Masuk {formatRupiah(summary.income)} · Keluar {formatRupiah(summary.expense)} · Tabungan{' '}
            <span className="font-mono-num font-semibold text-slate-800 dark:text-slate-200">
              {summary.savingsRate}%
            </span>
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onExportPDF}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors min-h-[40px] sm:min-h-0"
          >
            <FileText className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="truncate">Unduh PDF</span>
          </button>
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 transition-colors min-h-[40px] sm:min-h-0"
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span className="truncate">Unduh Excel</span>
          </button>
        </div>
      </div>

      {/* Multi-Month Comparison Chart */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 mb-4">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              Tren Pemasukan & Pengeluaran Bulanan
            </h3>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Evaluasi pertumbuhan arus kas lintas bulan
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setRangeMonths(6)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                rangeMonths === 6
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              6 Bulan
            </button>
            <button
              type="button"
              onClick={() => setRangeMonths(12)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                rangeMonths === 12
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              12 Bulan
            </button>
          </div>
        </div>
        <MonthlyComparisonChart data={monthlySeries} />
      </section>

      {/* Daily Trend + Category Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-6">
        <section className="xl:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
          <div className="mb-4">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              Grafik Arus Kas Harian ({periodLabel})
            </h3>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Pergerakan pemasukan dan pengeluaran setiap hari
            </p>
          </div>
          <DailyCashflowChart data={dailySeries} />
        </section>

        <section className="xl:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                Grafik Kategori Keuangan
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                Proporsi transaksi berdasarkan kategori
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveCategoryTab('expense')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  activeCategoryTab === 'expense'
                    ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Pengeluaran
              </button>
              <button
                type="button"
                onClick={() => setActiveCategoryTab('income')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  activeCategoryTab === 'income'
                    ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Pemasukan
              </button>
            </div>
          </div>
          <CategoryDonutChart
            items={activeBreakdown}
            centerLabel={activeCategoryTab === 'expense' ? 'Total Keluar' : 'Total Masuk'}
            emptyText={`Belum ada data ${activeCategoryTab === 'expense' ? 'pengeluaran' : 'pemasukan'} di periode ini.`}
          />
        </section>
      </div>

      {/* Category Breakdown Table */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
            Tabel Rincian Kategori ({activeCategoryTab === 'expense' ? 'Pengeluaran' : 'Pemasukan'})
          </h3>
        </div>
        {activeBreakdown.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Belum ada rincian kategori untuk periode {periodLabel}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 sm:py-3 px-3 sm:px-5">Kategori</th>
                  <th className="py-2.5 sm:py-3 px-2 sm:px-4 text-right whitespace-nowrap">Jml</th>
                  <th className="py-2.5 sm:py-3 px-2 sm:px-4 text-right">Porsi</th>
                  <th className="py-2.5 sm:py-3 px-3 sm:px-5 text-right whitespace-nowrap">Total Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                {activeBreakdown.map((item) => (
                  <tr
                    key={item.category.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 sm:py-3 px-3 sm:px-5">
                      <div className="flex items-center gap-2 sm:gap-3">
                        <span
                          className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: item.category.color }}
                        >
                          <CategoryIcon icon={item.category.icon} className="w-3.5 h-3.5" />
                        </span>
                        <span className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[120px] sm:max-w-none">
                          {item.category.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 sm:py-3 px-2 sm:px-4 text-right font-mono-num text-slate-600 dark:text-slate-300">
                      {item.count}x
                    </td>
                    <td className="py-2.5 sm:py-3 px-2 sm:px-4 text-right font-mono-num text-slate-600 dark:text-slate-300">
                      {item.percentage.toFixed(1)}%
                    </td>
                    <td className="py-2.5 sm:py-3 px-3 sm:px-5 text-right font-bold font-mono-num text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatRupiah(item.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
