import {
  CalendarDays,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Category, Transaction, TransactionType, WalletAccount } from '../types/finance';
import { formatDateGroupId, formatRupiah } from '../utils/format';
import { CalendarLedger } from './CalendarLedger';
import { CategoryIcon } from './CategoryIcon';

interface TransactionsViewProps {
  monthKey: string;
  periodLabel: string;
  transactions: Transaction[];
  categories: Category[];
  wallets: WalletAccount[];
  categoryMap: Map<string, Category>;
  walletMap: Map<string, WalletAccount>;
  summary: { income: number; expense: number; net: number };
  onEdit: (tx: Transaction) => void;
  onDelete: (id: string) => void;
  onNewTransaction: (defaultDate?: string) => void;
}

export function TransactionsView({
  monthKey,
  periodLabel,
  transactions,
  categories,
  wallets,
  categoryMap,
  walletMap,
  summary,
  onEdit,
  onDelete,
  onNewTransaction,
}: TransactionsViewProps) {
  const [viewMode, setViewMode] = useState<'daily' | 'calendar'>('daily');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [walletFilter, setWalletFilter] = useState('all');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const filteredTransactions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (selectedDate && tx.date !== selectedDate) return false;
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) return false;
      if (
        walletFilter !== 'all' &&
        tx.walletId !== walletFilter &&
        tx.toWalletId !== walletFilter
      ) {
        return false;
      }
      if (q) {
        const catName =
          tx.type === 'transfer'
            ? 'transfer'
            : (categoryMap.get(tx.categoryId)?.name.toLowerCase() ?? '');
        const walName = walletMap.get(tx.walletId)?.name.toLowerCase() ?? '';
        const noteMatch = tx.note.toLowerCase().includes(q);
        if (!noteMatch && !catName.includes(q) && !walName.includes(q)) return false;
      }
      return true;
    });
  }, [
    transactions,
    selectedDate,
    typeFilter,
    categoryFilter,
    walletFilter,
    searchQuery,
    categoryMap,
    walletMap,
  ]);

  const groupedByDate = useMemo(() => {
    const map = new Map<
      string,
      { date: string; income: number; expense: number; items: Transaction[] }
    >();
    for (const tx of filteredTransactions) {
      const existing = map.get(tx.date) ?? {
        date: tx.date,
        income: 0,
        expense: 0,
        items: [],
      };
      if (tx.type === 'income') existing.income += tx.amount;
      else if (tx.type === 'expense') existing.expense += tx.amount;
      existing.items.push(tx);
      map.set(tx.date, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [filteredTransactions]);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Period Strip Summary + View Toggle */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div className="space-y-2 min-w-0">
          <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-400">
            Periode: {periodLabel}
          </p>
          <div className="grid grid-cols-3 gap-2 sm:gap-8">
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
              Pemasukan
            </p>
            <p className="mt-0.5 text-xs sm:text-base font-bold font-mono-num text-emerald-600 dark:text-emerald-400 truncate">
              {formatRupiah(summary.income)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
              Pengeluaran
            </p>
            <p className="mt-0.5 text-xs sm:text-base font-bold font-mono-num text-rose-600 dark:text-rose-400 truncate">
              {formatRupiah(summary.expense)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
              Selisih Bersih
            </p>
            <p
              className={`mt-0.5 text-xs sm:text-base font-bold font-mono-num truncate ${
                summary.net >= 0
                  ? 'text-slate-900 dark:text-slate-100'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {formatRupiah(summary.net)}
            </p>
          </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-full sm:w-auto md:self-auto">
          <button
            type="button"
            onClick={() => {
              setViewMode('daily');
              setSelectedDate(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors min-h-[34px] sm:min-h-0 ${
              viewMode === 'daily'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Harian</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors min-h-[34px] sm:min-h-0 ${
              viewMode === 'calendar'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Kalender</span>
          </button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row gap-2.5 sm:gap-3 items-stretch lg:items-center justify-between">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari catatan, kategori, atau dompet..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
          <div className="grid grid-cols-4 sm:flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'expense', label: 'Keluar' },
                { id: 'income', label: 'Masuk' },
                { id: 'transfer', label: 'Transfer' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`px-2 sm:px-2.5 py-1.5 sm:py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  typeFilter === opt.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <select
              aria-label="Filter kategori"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full sm:w-auto px-2.5 sm:px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="all">Semua Kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter dompet"
              value={walletFilter}
              onChange={(e) => setWalletFilter(e.target.value)}
              className="w-full sm:w-auto px-2.5 sm:px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-600"
            >
              <option value="all">Semua Dompet</option>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Calendar View */}
      {viewMode === 'calendar' && (
        <div className="space-y-3 sm:space-y-4">
          <CalendarLedger
            monthKey={monthKey}
            transactions={transactions}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
          />
          {selectedDate && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 px-1">
              <span>
                Tanggal:{' '}
                <strong className="text-slate-900 dark:text-slate-100">
                  {formatDateGroupId(selectedDate).full}
                </strong>
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNewTransaction(selectedDate)}
                  className="font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                >
                  + Tambah di tanggal ini
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  className="font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
                >
                  Semua tanggal
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Daily Grouped Ledger */}
      {groupedByDate.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 sm:p-10 text-center">
          <p className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
            Belum ada catatan transaksi di periode atau filter ini
          </p>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Setiap transaksi yang Anda catat akan tersimpan langsung ke tab Transaksi di Google Sheets.
          </p>
          <div className="mt-5 flex justify-center">
            <button
              type="button"
              onClick={() => onNewTransaction(selectedDate ?? undefined)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 transition-colors"
            >
              <Plus className="w-4 h-4" />
              Catat Transaksi Pertama
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3 sm:space-y-4">
          {groupedByDate.map((group) => {
            const dInfo = formatDateGroupId(group.date);
            return (
              <section
                key={group.date}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 sm:px-5 py-2.5 sm:py-3 bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-baseline gap-1.5 sm:gap-2">
                    <span className="text-base sm:text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100">
                      {dInfo.dayNum}
                    </span>
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {dInfo.dayName}
                    </span>
                    <span className="text-xs text-slate-400" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                      {dInfo.monthYear}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 sm:gap-4 text-[11px] sm:text-xs font-mono-num font-semibold">
                    {group.income > 0 && (
                      <span className="text-emerald-600 dark:text-emerald-400">
                        +{formatRupiah(group.income)}
                      </span>
                    )}
                    {group.expense > 0 && (
                      <span className="text-rose-600 dark:text-rose-400">
                        -{formatRupiah(group.expense)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {group.items.map((tx) => {
                    const cat =
                      tx.type === 'transfer' ? null : categoryMap.get(tx.categoryId);
                    const wal = walletMap.get(tx.walletId);
                    const toWal = tx.toWalletId ? walletMap.get(tx.toWalletId) : null;

                    return (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between gap-2.5 sm:gap-3 px-3.5 sm:px-5 py-2.5 sm:py-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors group"
                      >
                        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
                          <div
                            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                            style={{
                              backgroundColor:
                                tx.type === 'transfer'
                                  ? '#0284C7'
                                  : (cat?.color ?? '#64748B'),
                            }}
                          >
                            <CategoryIcon
                              icon={tx.type === 'transfer' ? 'transfer' : (cat?.icon ?? 'more-horizontal')}
                              className="w-4 h-4"
                            />
                          </div>

                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {tx.type === 'transfer'
                                ? 'Transfer Antar Dompet'
                                : (cat?.name ?? 'Kategori')}
                            </p>
                            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                              <span className="font-mono-num">{tx.time}</span>
                              <span aria-hidden="true">·</span>
                              <span className="truncate max-w-[110px] sm:max-w-none">
                                {tx.type === 'transfer'
                                  ? `${wal?.name ?? '-'} → ${toWal?.name ?? '-'}`
                                  : (wal?.name ?? '-')}
                              </span>
                              {tx.note && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate max-w-[130px] sm:max-w-[340px] text-slate-600 dark:text-slate-300">
                                    {tx.note}
                                  </span>
                                </>
                              )}
                              {tx.createdBy && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate max-w-[110px]">
                                    {tx.createdBy.split('@')[0]}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
                          <span
                            className={`text-xs sm:text-sm font-bold font-mono-num ${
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

                          <div className="flex items-center gap-0.5 sm:gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => onEdit(tx)}
                              aria-label="Ubah transaksi"
                              className="min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDelete(tx.id)}
                              aria-label="Hapus transaksi"
                              className="min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
