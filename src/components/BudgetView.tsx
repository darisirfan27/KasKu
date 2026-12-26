import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Pencil,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import { BudgetStatusItem } from '../hooks/useFinanceStore';
import { BudgetPlan, Category, DateRangeFilter } from '../types/finance';
import {
  formatMonthYearId,
  formatRupiah,
  formatRupiahInput,
  formatShortDateRangeId,
  getMonthDateBounds,
  parseRupiahInput,
} from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface BudgetViewProps {
  dateRange: DateRangeFilter;
  periodLabel: string;
  categories: Category[];
  budgetStatuses: BudgetStatusItem[];
  totalExpense: number;
  onUpsertBudget: (
    monthKey: string,
    categoryId: string,
    limitAmount: number,
    startDate?: string,
    endDate?: string,
    budgetId?: string
  ) => void;
}

export function BudgetView({
  dateRange,
  periodLabel,
  categories,
  budgetStatuses,
  totalExpense,
  onUpsertBudget,
}: BudgetViewProps) {
  const [selectedCatId, setSelectedCatId] = useState('global');
  const [limitInput, setLimitInput] = useState('');
  const [startDate, setStartDate] = useState(dateRange.startDate);
  const [endDate, setEndDate] = useState(dateRange.endDate);
  const [formError, setFormError] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingAmount, setEditingAmount] = useState('');
  const [editingStartDate, setEditingStartDate] = useState('');
  const [editingEndDate, setEditingEndDate] = useState('');
  const [editError, setEditError] = useState('');

  useEffect(() => {
    setStartDate(dateRange.startDate);
    setEndDate(dateRange.endDate);
    setFormError('');
  }, [dateRange.startDate, dateRange.endDate]);

  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === 'expense'),
    [categories]
  );

  const globalBudget = budgetStatuses.find((b) => b.budget.categoryId === 'global');
  const categoryBudgets = budgetStatuses.filter((b) => b.budget.categoryId !== 'global');

  // Period bounds strictly following the active global budget in Daftar Anggaran Aktif
  const globalPeriodBounds = useMemo(() => {
    if (!globalBudget) return null;
    if (globalBudget.budget.startDate && globalBudget.budget.endDate) {
      return {
        startDate: globalBudget.budget.startDate,
        endDate: globalBudget.budget.endDate,
        label: formatShortDateRangeId(
          globalBudget.budget.startDate,
          globalBudget.budget.endDate
        ),
      };
    }
    const bounds = getMonthDateBounds(globalBudget.budget.monthKey);
    return {
      ...bounds,
      label: formatMonthYearId(globalBudget.budget.monthKey),
    };
  }, [globalBudget]);

  // Remaining days in active global budget period for daily safe spending limit
  const dailyPlan = useMemo(() => {
    if (!globalPeriodBounds) return null;
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const toDate = (iso: string) => {
      const [y, m, d] = iso.split('-').map(Number);
      return new Date(y, m - 1, d);
    };

    const startDt = toDate(globalPeriodBounds.startDate);
    const endDt = toDate(globalPeriodBounds.endDate);
    const todayDt = toDate(todayIso);

    if (todayDt > endDt) {
      return { status: 'ended' as const, days: 0 };
    }
    if (todayDt >= startDt && todayDt <= endDt) {
      const days = Math.max(1, Math.round((endDt.getTime() - todayDt.getTime()) / 86400000) + 1);
      return { status: 'active' as const, days };
    }
    const days = Math.max(1, Math.round((endDt.getTime() - startDt.getTime()) / 86400000) + 1);
    return { status: 'upcoming' as const, days };
  }, [globalPeriodBounds]);

  const totalCategoryAllocated = categoryBudgets.reduce(
    (s, b) => s + b.budget.limitAmount,
    0
  );

  const handleSaveNewBudget = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = parseRupiahInput(limitInput, false);
    if (!Number.isFinite(cleaned) || cleaned <= 0) {
      setFormError('Masukkan batas nominal lebih dari Rp 0.');
      return;
    }
    if (!startDate || !endDate) {
      setFormError('Pilih periode tanggal Dari dan Sampai dengan lengkap.');
      return;
    }
    if (startDate > endDate) {
      setFormError('Tanggal "Dari" tidak boleh melewati tanggal "Sampai".');
      return;
    }
    setFormError('');
    const existing = budgetStatuses.find((b) => b.budget.categoryId === selectedCatId);
    const targetMonthKey = existing ? existing.budget.monthKey : startDate.slice(0, 7);
    onUpsertBudget(
      targetMonthKey,
      selectedCatId,
      cleaned,
      startDate,
      endDate,
      existing?.budget.id
    );
    setLimitInput('');
  };

  const handleSaveInlineEdit = (budget: BudgetPlan) => {
    const cleaned = parseRupiahInput(editingAmount, false);
    if (!Number.isFinite(cleaned) || cleaned <= 0) {
      setEditError('Nominal harus lebih dari Rp 0.');
      return;
    }
    if (editingStartDate && editingEndDate && editingStartDate > editingEndDate) {
      setEditError('Tanggal "Dari" tidak boleh melewati tanggal "Sampai".');
      return;
    }
    setEditError('');
    onUpsertBudget(
      budget.monthKey,
      budget.categoryId,
      cleaned,
      editingStartDate || undefined,
      editingEndDate || undefined,
      budget.id
    );
    setEditingId(null);
  };

  const displayedGlobalSpent = globalBudget ? globalBudget.spent : totalExpense;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Top Global Monthly Budget Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
        <div>
          <h2 className="text-sm sm:text-lg font-bold text-slate-900 dark:text-slate-100">
            Batas Pengeluaran
          </h2>
          <p className="mt-0.5 text-xs font-semibold text-teal-700 dark:text-teal-400">
            {periodLabel}
          </p>
        </div>

        <div className="mt-4 sm:mt-5 grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4 pt-4 sm:pt-5 border-t border-slate-100 dark:border-slate-800">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
              Batas Total Anggaran
            </p>
            <p className="mt-1 text-base sm:text-xl font-bold font-mono-num text-slate-900 dark:text-slate-100 truncate">
              {globalBudget ? formatRupiah(globalBudget.budget.limitAmount) : 'Belum Diatur'}
            </p>
            {globalPeriodBounds ? (
              <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                {globalPeriodBounds.label}
              </p>
            ) : (
              totalCategoryAllocated > 0 && (
                <p className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono-num truncate">
                  Alokasi: {formatRupiah(totalCategoryAllocated)}
                </p>
              )
            )}
          </div>

          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
              Pengeluaran Saat Ini
            </p>
            <p className="mt-1 text-base sm:text-xl font-bold font-mono-num text-rose-600 dark:text-rose-400 truncate">
              {formatRupiah(displayedGlobalSpent)}
            </p>
            {globalBudget && (
              <p className="mt-1 text-[11px] sm:text-xs font-mono-num text-slate-500 dark:text-slate-400 truncate">
                {globalBudget.percentage.toFixed(1)}% dari batas
              </p>
            )}
          </div>

          <div className="col-span-2 md:col-span-1 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-slate-800 min-w-0">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Sisa Anggaran & Rekomendasi Harian
            </p>
            {globalBudget && dailyPlan && globalPeriodBounds ? (
              <>
                <p
                  className={`mt-1 text-base sm:text-xl font-bold font-mono-num truncate ${
                    globalBudget.remaining >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatRupiah(globalBudget.remaining)}
                </p>
                <p className="mt-1 text-[11px] sm:text-xs font-mono-num text-slate-500 dark:text-slate-400">
                  {globalBudget.remaining <= 0
                    ? 'Anggaran total pada periode ini sudah habis'
                    : dailyPlan.status === 'ended'
                      ? 'Periode anggaran aktif sudah berakhir'
                      : dailyPlan.status === 'upcoming'
                        ? `Aman maks. ${formatRupiah(Math.floor(globalBudget.remaining / dailyPlan.days))} / hari (${dailyPlan.days} hari periode)`
                        : `Aman maks. ${formatRupiah(Math.floor(globalBudget.remaining / dailyPlan.days))} / hari (${dailyPlan.days} hari tersisa)`}
                </p>
                {(globalPeriodBounds.startDate !== dateRange.startDate ||
                  globalPeriodBounds.endDate !== dateRange.endDate) && (
                  <p className="mt-0.5 text-[10px] sm:text-[11px] text-slate-400 dark:text-slate-500 truncate">
                    Periode anggaran aktif: {globalPeriodBounds.label}
                  </p>
                )}
              </>
            ) : (
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Tambahkan &quot;Anggaran Total (Semua Kategori)&quot; di bawah untuk batas harian.
              </p>
            )}
          </div>
        </div>

        {globalBudget && (
          <div className="mt-4">
            <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  globalBudget.status === 'exceeded'
                    ? 'bg-rose-600'
                    : globalBudget.status === 'warning'
                      ? 'bg-amber-500'
                      : 'bg-teal-600'
                }`}
                style={{ width: `${Math.min(100, Math.max(0, globalBudget.percentage))}%` }}
              />
            </div>
          </div>
        )}
      </section>

      {/* Add / Update Budget Form */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">
          Tetapkan atau Perbarui Batas Anggaran
        </h3>
        <form onSubmit={handleSaveNewBudget} className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-3">
            <div className="md:col-span-6">
              <label
                htmlFor="bud-cat"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1"
              >
                Target Anggaran
              </label>
              <select
                id="bud-cat"
                value={selectedCatId}
                onChange={(e) => {
                  const nextCat = e.target.value;
                  setSelectedCatId(nextCat);
                  const existing = budgetStatuses.find((b) => b.budget.categoryId === nextCat);
                  if (existing) {
                    const fallback = getMonthDateBounds(existing.budget.monthKey);
                    setLimitInput(formatRupiahInput(String(existing.budget.limitAmount), false));
                    setStartDate(existing.budget.startDate ?? fallback.startDate);
                    setEndDate(existing.budget.endDate ?? fallback.endDate);
                  } else {
                    setStartDate(dateRange.startDate);
                    setEndDate(dateRange.endDate);
                  }
                  setFormError('');
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                <option value="global">Anggaran Total (Semua Kategori)</option>
                {expenseCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    Kategori: {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-6">
              <label
                htmlFor="bud-limit"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1"
              >
                Batas Nominal
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  Rp
                </span>
                <input
                  id="bud-limit"
                  type="text"
                  inputMode="numeric"
                  value={limitInput}
                  onChange={(e) => {
                    setLimitInput(formatRupiahInput(e.target.value, false));
                    if (formError) setFormError('');
                  }}
                  placeholder="0"
                  required
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-12 gap-2.5 sm:gap-3 items-end">
            <div className="col-span-1 md:col-span-4">
              <label
                htmlFor="bud-start"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1"
              >
                Dari Tanggal
              </label>
              <input
                id="bud-start"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (formError) setFormError('');
                }}
                required
                className="w-full px-2.5 sm:px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="col-span-1 md:col-span-4">
              <label
                htmlFor="bud-end"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1"
              >
                Sampai Tanggal
              </label>
              <input
                id="bud-end"
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  if (formError) setFormError('');
                }}
                required
                className="w-full px-2.5 sm:px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="col-span-2 md:col-span-4">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 transition-colors min-h-[42px]"
              >
                <Plus className="w-4 h-4" />
                <span>Simpan Batas</span>
              </button>
            </div>
          </div>

          {formError && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{formError}</p>
          )}
        </form>
      </section>

      {/* Budget List */}
      <section className="space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 px-1">
          Daftar Anggaran Aktif ({budgetStatuses.length})
        </h3>

        {budgetStatuses.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Belum ada anggaran yang ditetapkan pada periode {periodLabel}. Gunakan formulir di atas untuk membatasi pengeluaran kategori tertentu.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            {budgetStatuses.map((item) => {
              const isEditing = editingId === item.budget.id;
              const barColor =
                item.status === 'exceeded'
                  ? 'bg-rose-600'
                  : item.status === 'warning'
                    ? 'bg-amber-500'
                    : 'bg-teal-600';

              return (
                <div
                  key={item.budget.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                        style={{
                          backgroundColor: item.category ? item.category.color : '#0F766E',
                        }}
                      >
                        <CategoryIcon
                          icon={item.category ? item.category.icon : 'wallet'}
                          className="w-4 h-4"
                        />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {item.category ? item.category.name : 'Anggaran Total'}
                        </p>
                        <p className="inline-flex items-center gap-1 text-xs font-medium mt-0.5">
                          {item.status === 'exceeded' ? (
                            <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                          ) : item.status === 'warning' ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                          <span
                            className={
                              item.status === 'exceeded'
                                ? 'text-rose-600 dark:text-rose-400'
                                : item.status === 'warning'
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-600 dark:text-emerald-400'
                            }
                          >
                            {item.status === 'exceeded'
                              ? 'Melebihi Batas'
                              : item.status === 'warning'
                                ? 'Mendekati Batas'
                                : 'Aman'}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const fallback = getMonthDateBounds(item.budget.monthKey);
                          setEditingId(item.budget.id);
                          setEditingAmount(formatRupiahInput(String(item.budget.limitAmount), false));
                          setEditingStartDate(item.budget.startDate ?? fallback.startDate);
                          setEditingEndDate(item.budget.endDate ?? fallback.endDate);
                          setEditError('');
                        }}
                        aria-label="Ubah batas budget"
                        className="min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpsertBudget(
                            item.budget.monthKey,
                            item.budget.categoryId,
                            0,
                            undefined,
                            undefined,
                            item.budget.id
                          )
                        }
                        aria-label="Hapus batas budget"
                        className="min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2.5 pt-1">
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                          Rp
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={editingAmount}
                          onChange={(e) => {
                            setEditingAmount(formatRupiahInput(e.target.value, false));
                            if (editError) setEditError('');
                          }}
                          className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono-num text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                            Dari
                          </label>
                          <input
                            type="date"
                            value={editingStartDate}
                            onChange={(e) => {
                              setEditingStartDate(e.target.value);
                              if (editError) setEditError('');
                            }}
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-0.5">
                            Sampai
                          </label>
                          <input
                            type="date"
                            value={editingEndDate}
                            onChange={(e) => {
                              setEditingEndDate(e.target.value);
                              if (editError) setEditError('');
                            }}
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </div>
                      {editError && (
                        <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          {editError}
                        </p>
                      )}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditError('');
                          }}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          Batal
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveInlineEdit(item.budget)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800"
                        >
                          Simpan
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barColor}`}
                          style={{
                            width: `${Math.min(100, Math.max(0, item.percentage))}%`,
                          }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-xs font-mono-num">
                        <span className="text-slate-600 dark:text-slate-300">
                          Terpakai <strong>{formatRupiah(item.spent)}</strong> (
                          {item.percentage.toFixed(0)}%)
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {item.remaining >= 0
                            ? `Sisa ${formatRupiah(item.remaining)}`
                            : `Lebih ${formatRupiah(Math.abs(item.remaining))}`}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 dark:text-slate-500">
                        <span className="font-mono-num">
                          Batas: {formatRupiah(item.budget.limitAmount)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <CalendarRange className="w-3 h-3 shrink-0" />
                          <span>
                            {item.budget.startDate && item.budget.endDate
                              ? formatShortDateRangeId(
                                  item.budget.startDate,
                                  item.budget.endDate
                                )
                              : formatMonthYearId(item.budget.monthKey)}
                          </span>
                        </span>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
