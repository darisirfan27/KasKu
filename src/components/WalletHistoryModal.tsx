import {
  ArrowDownLeft,
  ArrowUpRight,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { WalletWithBalance } from '../hooks/useFinanceStore';
import { Category, Transaction, WalletAccount, WalletType } from '../types/finance';
import { formatDateGroupId, formatMonthYearId, formatRupiah } from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface WalletHistoryModalProps {
  open: boolean;
  wallet: WalletWithBalance | null;
  allTransactions: Transaction[];
  activeMonthKey: string;
  categoryMap: Map<string, Category>;
  walletMap: Map<string, WalletAccount>;
  onClose: () => void;
  onNewTransaction: (walletId: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onToggleExcludeFromTotal: (walletId: string, exclude: boolean) => void;
}

const WALLET_TYPE_LABELS: Record<WalletType, string> = {
  cash: 'Tunai',
  bank: 'Rekening Bank',
  ewallet: 'E-Wallet',
  savings: 'Tabungan',
  credit: 'Kartu Kredit',
};

type DirectionFilter = 'all' | 'in' | 'out' | 'transfer';

export function WalletHistoryModal({
  open,
  wallet,
  allTransactions,
  activeMonthKey,
  categoryMap,
  walletMap,
  onClose,
  onNewTransaction,
  onEditTransaction,
  onDeleteTransaction,
  onToggleExcludeFromTotal,
}: WalletHistoryModalProps) {
  const [periodMode, setPeriodMode] = useState<'all' | 'month'>('all');
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    setPeriodMode('all');
    setDirectionFilter('all');
    setSearchQuery('');
  }, [open, wallet?.id]);

  // All transactions belonging to this wallet (as source or transfer destination)
  const walletTransactions = useMemo(() => {
    if (!wallet) return [];
    return allTransactions.filter(
      (tx) => tx.walletId === wallet.id || tx.toWalletId === wallet.id
    );
  }, [allTransactions, wallet]);

  // Scoped by period toggle (All Time vs Active Month)
  const periodTransactions = useMemo(() => {
    if (periodMode === 'all') return walletTransactions;
    return walletTransactions.filter((tx) => tx.date.startsWith(activeMonthKey));
  }, [walletTransactions, periodMode, activeMonthKey]);

  // Totals for this wallet in the selected period
  const totals = useMemo(() => {
    if (!wallet) return { totalIn: 0, totalOut: 0 };
    let totalIn = 0;
    let totalOut = 0;
    for (const tx of periodTransactions) {
      if (tx.type === 'income' && tx.walletId === wallet.id) {
        totalIn += tx.amount;
      } else if (tx.type === 'expense' && tx.walletId === wallet.id) {
        totalOut += tx.amount;
      } else if (tx.type === 'transfer') {
        if (tx.toWalletId === wallet.id) totalIn += tx.amount;
        if (tx.walletId === wallet.id) totalOut += tx.amount;
      }
    }
    return { totalIn, totalOut };
  }, [periodTransactions, wallet]);

  // Filtered by direction + search
  const filteredTransactions = useMemo(() => {
    if (!wallet) return [];
    const q = searchQuery.trim().toLowerCase();
    return periodTransactions.filter((tx) => {
      const isIncomingTransfer = tx.type === 'transfer' && tx.toWalletId === wallet.id;
      const isOutgoingTransfer = tx.type === 'transfer' && tx.walletId === wallet.id;

      if (directionFilter === 'in' && tx.type !== 'income' && !isIncomingTransfer) {
        return false;
      }
      if (directionFilter === 'out' && tx.type !== 'expense' && !isOutgoingTransfer) {
        return false;
      }
      if (directionFilter === 'transfer' && tx.type !== 'transfer') {
        return false;
      }

      if (q) {
        const catName =
          tx.type === 'transfer'
            ? 'transfer'
            : (categoryMap.get(tx.categoryId)?.name.toLowerCase() ?? '');
        const counterpartId =
          tx.type === 'transfer'
            ? tx.walletId === wallet.id
              ? tx.toWalletId
              : tx.walletId
            : undefined;
        const counterpartName = counterpartId
          ? (walletMap.get(counterpartId)?.name.toLowerCase() ?? '')
          : '';
        const noteMatch = tx.note.toLowerCase().includes(q);
        const actorMatch = (tx.createdBy ?? '').toLowerCase().includes(q);
        if (
          !noteMatch &&
          !catName.includes(q) &&
          !counterpartName.includes(q) &&
          !actorMatch
        ) {
          return false;
        }
      }
      return true;
    });
  }, [periodTransactions, directionFilter, searchQuery, wallet, categoryMap, walletMap]);

  // Group daily
  const groupedByDate = useMemo(() => {
    if (!wallet) return [];
    const map = new Map<
      string,
      { date: string; totalIn: number; totalOut: number; items: Transaction[] }
    >();
    for (const tx of filteredTransactions) {
      const existing = map.get(tx.date) ?? {
        date: tx.date,
        totalIn: 0,
        totalOut: 0,
        items: [],
      };
      if (tx.type === 'income') {
        existing.totalIn += tx.amount;
      } else if (tx.type === 'expense') {
        existing.totalOut += tx.amount;
      } else if (tx.type === 'transfer') {
        if (tx.toWalletId === wallet.id) existing.totalIn += tx.amount;
        if (tx.walletId === wallet.id) existing.totalOut += tx.amount;
      }
      existing.items.push(tx);
      map.set(tx.date, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [filteredTransactions, wallet]);

  if (!open || !wallet) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/50 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wallet-history-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92dvh] flex flex-col bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
      >
        {/* Sticky Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: wallet.color }}
            >
              <CategoryIcon icon={wallet.icon} className="w-4 h-4 sm:w-5 sm:h-5" />
            </span>
            <div className="min-w-0">
              <h2
                id="wallet-history-title"
                className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate"
              >
                {wallet.name}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                {WALLET_TYPE_LABELS[wallet.type]} · {walletTransactions.length} riwayat transaksi
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup riwayat dompet"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* 3-Column Summary Strip */}
          <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 space-y-2.5">
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
              <div className="min-w-0">
                <p className="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                  Saldo Saat Ini
                </p>
                <p
                  className={`mt-0.5 text-xs sm:text-base font-bold font-mono-num truncate ${
                    wallet.currentBalance >= 0
                      ? 'text-slate-900 dark:text-slate-100'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatRupiah(wallet.currentBalance)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                  <ArrowDownLeft className="w-3 h-3 text-emerald-600 shrink-0" />
                  <span className="truncate">Total Masuk</span>
                </p>
                <p className="mt-0.5 text-xs sm:text-base font-bold font-mono-num text-emerald-600 dark:text-emerald-400 truncate">
                  +{formatRupiah(totals.totalIn)}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                  <ArrowUpRight className="w-3 h-3 text-rose-600 shrink-0" />
                  <span className="truncate">Total Keluar</span>
                </p>
                <p className="mt-0.5 text-xs sm:text-base font-bold font-mono-num text-rose-600 dark:text-rose-400 truncate">
                  -{formatRupiah(totals.totalOut)}
                </p>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="font-mono-num">
                Saldo Awal: {formatRupiah(wallet.initialBalance)}
              </span>
              <span className="truncate">
                Periode: {periodMode === 'all' ? 'Semua Waktu' : formatMonthYearId(activeMonthKey)}
              </span>
            </div>

            {/* Toggle exclude/include this wallet from Total Saldo Bersih */}
            <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-700/70 select-none">
              <div className="flex items-start gap-2 min-w-0">
                {wallet.excludeFromTotal ? (
                  <EyeOff className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <Eye className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Masukkan ke Total Saldo Bersih
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {wallet.excludeFromTotal
                      ? 'Saldo rekening ini sedang tidak dihitung dalam total uang dompet bersih.'
                      : 'Saldo rekening ini ikut dihitung dalam total uang dompet bersih.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={!wallet.excludeFromTotal}
                aria-label="Masukkan ke Total Saldo Bersih"
                onClick={() => onToggleExcludeFromTotal(wallet.id, !wallet.excludeFromTotal)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-1 ${
                  wallet.excludeFromTotal
                    ? 'bg-slate-300 dark:bg-slate-700'
                    : 'bg-teal-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                    wallet.excludeFromTotal ? 'translate-x-1' : 'translate-x-6'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Controls: Period Toggle + CTA */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="grid grid-cols-2 sm:inline-flex gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setPeriodMode('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  periodMode === 'all'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Semua Waktu
              </button>
              <button
                type="button"
                onClick={() => setPeriodMode('month')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  periodMode === 'month'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Bulan {formatMonthYearId(activeMonthKey)}
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNewTransaction(wallet.id)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 transition-colors min-h-[38px] shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Catat di Dompet Ini</span>
            </button>
          </div>

          {/* Search & Direction Filter */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari catatan, kategori, dompet lawan..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div className="grid grid-cols-4 sm:flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'in', label: 'Masuk' },
                  { id: 'out', label: 'Keluar' },
                  { id: 'transfer', label: 'Transfer' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDirectionFilter(opt.id)}
                  className={`px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    directionFilter === opt.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Daily Grouped History List */}
          {groupedByDate.length === 0 ? (
            <div className="border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Belum ada riwayat transaksi di dompet ini
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Catat pemasukan, pengeluaran, atau transfer yang menggunakan {wallet.name}.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {groupedByDate.map((group) => {
                const dInfo = formatDateGroupId(group.date);
                return (
                  <section
                    key={group.date}
                    className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-white dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-sm sm:text-base font-bold font-mono-num text-slate-900 dark:text-slate-100">
                          {dInfo.dayNum}
                        </span>
                        <span className="text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {dInfo.dayName}
                        </span>
                        <span className="text-xs text-slate-400" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {dInfo.monthYear}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] font-mono-num font-semibold">
                        {group.totalIn > 0 && (
                          <span className="text-emerald-600 dark:text-emerald-400">
                            +{formatRupiah(group.totalIn)}
                          </span>
                        )}
                        {group.totalOut > 0 && (
                          <span className="text-rose-600 dark:text-rose-400">
                            -{formatRupiah(group.totalOut)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {group.items.map((tx) => {
                        const isIncomingTransfer =
                          tx.type === 'transfer' && tx.toWalletId === wallet.id;
                        const isPositive = tx.type === 'income' || isIncomingTransfer;
                        const cat =
                          tx.type === 'transfer' ? null : categoryMap.get(tx.categoryId);
                        const fromWal = walletMap.get(tx.walletId);
                        const toWal = tx.toWalletId ? walletMap.get(tx.toWalletId) : null;

                        const title =
                          tx.type === 'transfer'
                            ? isIncomingTransfer
                              ? `Transfer Masuk dari ${fromWal?.name ?? 'Dompet Lain'}`
                              : `Transfer Keluar ke ${toWal?.name ?? 'Dompet Lain'}`
                            : (cat?.name ?? 'Kategori');

                        return (
                          <div
                            key={tx.id}
                            className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0"
                                style={{
                                  backgroundColor:
                                    tx.type === 'transfer'
                                      ? '#0284C7'
                                      : (cat?.color ?? '#64748B'),
                                }}
                              >
                                <CategoryIcon
                                  icon={
                                    tx.type === 'transfer'
                                      ? 'transfer'
                                      : (cat?.icon ?? 'more-horizontal')
                                  }
                                  className="w-4 h-4"
                                />
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  {title}
                                </p>
                                <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                                  <span className="font-mono-num">{tx.time}</span>
                                  {tx.note && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="truncate max-w-[160px] sm:max-w-[260px] text-slate-600 dark:text-slate-300">
                                        {tx.note}
                                      </span>
                                    </>
                                  )}
                                  {tx.createdBy && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="truncate max-w-[120px]">
                                        {tx.createdBy.split('@')[0]}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                              <span
                                className={`text-xs sm:text-sm font-bold font-mono-num ${
                                  isPositive
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {isPositive ? '+' : '-'}
                                {formatRupiah(tx.amount)}
                              </span>

                              <button
                                type="button"
                                onClick={() => onEditTransaction(tx)}
                                aria-label="Ubah transaksi"
                                className="min-h-[34px] min-w-[34px] flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteTransaction(tx.id)}
                                aria-label="Hapus transaksi"
                                className="min-h-[34px] min-w-[34px] flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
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
      </div>
    </div>
  );
}
