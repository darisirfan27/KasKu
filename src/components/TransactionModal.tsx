import { AlertTriangle, Calculator, X } from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { BudgetStatusItem, WalletWithBalance } from '../hooks/useFinanceStore';
import { Category, Transaction, TransactionType } from '../types/finance';
import {
  evaluateAmountExpression,
  formatAmountExpressionInput,
  formatRupiah,
  getCurrentTimeString,
  getTodayString,
} from '../utils/format';
import { CategoryIcon } from './CategoryIcon';

interface TransactionModalProps {
  open: boolean;
  editingTransaction: Transaction | null;
  categories: Category[];
  wallets: WalletWithBalance[];
  budgetStatuses: BudgetStatusItem[];
  defaultDate?: string;
  defaultWalletId?: string;
  onClose: () => void;
  onSave: (
    data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => void;
}

const QUICK_AMOUNTS = [10000, 25000, 50000, 100000, 500000];

export function TransactionModal({
  open,
  editingTransaction,
  categories,
  wallets,
  budgetStatuses,
  defaultDate,
  defaultWalletId,
  onClose,
  onSave,
}: TransactionModalProps) {
  const [type, setType] = useState<TransactionType>('expense');
  const [amountInput, setAmountInput] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [walletId, setWalletId] = useState('');
  const [toWalletId, setToWalletId] = useState('');
  const [date, setDate] = useState(getTodayString());
  const [time, setTime] = useState(getCurrentTimeString());
  const [note, setNote] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const filteredCategories = useMemo(
    () => categories.filter((c) => c.type === (type === 'income' ? 'income' : 'expense')),
    [categories, type]
  );

  const wasOpenRef = useRef(false);
  const lastEditingIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      lastEditingIdRef.current = undefined;
      return;
    }

    const currentEditingId = editingTransaction?.id;
    if (wasOpenRef.current && lastEditingIdRef.current === currentEditingId) {
      return;
    }
    wasOpenRef.current = true;
    lastEditingIdRef.current = currentEditingId;

    setErrorMsg('');
    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmountInput(formatAmountExpressionInput(String(editingTransaction.amount)));
      setCategoryId(editingTransaction.categoryId);
      setWalletId(editingTransaction.walletId);
      setToWalletId(editingTransaction.toWalletId ?? '');
      setDate(editingTransaction.date);
      setTime(editingTransaction.time);
      setNote(editingTransaction.note);
    } else {
      setType('expense');
      setAmountInput('');
      const firstExpense = categories.find((c) => c.type === 'expense');
      setCategoryId(firstExpense?.id ?? '');
      const initialWalletId =
        defaultWalletId && wallets.some((w) => w.id === defaultWalletId)
          ? defaultWalletId
          : (wallets[0]?.id ?? '');
      setWalletId(initialWalletId);
      setToWalletId(
        wallets.find((w) => w.id !== initialWalletId)?.id ?? initialWalletId
      );
      setDate(defaultDate ?? getTodayString());
      setTime(getCurrentTimeString());
      setNote('');
    }
  }, [open, editingTransaction, categories, wallets, defaultDate, defaultWalletId]);

  // Fill wallet selection only if empty (e.g. if wallets loaded after modal opened)
  useEffect(() => {
    if (!open || wallets.length === 0) return;
    if (!walletId || !wallets.some((w) => w.id === walletId)) {
      const fallback =
        defaultWalletId && wallets.some((w) => w.id === defaultWalletId)
          ? defaultWalletId
          : wallets[0].id;
      setWalletId(fallback);
    }
    if (!toWalletId || !wallets.some((w) => w.id === toWalletId)) {
      const alt = wallets.find((w) => w.id !== (walletId || wallets[0].id))?.id ?? wallets[0].id;
      setToWalletId(alt);
    }
  }, [open, wallets, walletId, toWalletId, defaultWalletId]);

  // Ensure categoryId stays valid when switching between expense and income
  useEffect(() => {
    if (type === 'transfer') return;
    const valid = filteredCategories.some((c) => c.id === categoryId);
    if (!valid && filteredCategories.length > 0) {
      setCategoryId(filteredCategories[0].id);
    }
  }, [type, filteredCategories, categoryId]);

  const parsedAmount = useMemo(() => evaluateAmountExpression(amountInput), [amountInput]);

  // Real-time budget check when entering an expense
  const activeBudgetAlert = useMemo(() => {
    if (type !== 'expense' || !parsedAmount) return null;
    const txMonth = date.slice(0, 7);
    const matchesPeriod = (b: BudgetStatusItem, checkDate: string) =>
      b.budget.startDate && b.budget.endDate
        ? checkDate >= b.budget.startDate && checkDate <= b.budget.endDate
        : b.budget.monthKey === checkDate.slice(0, 7);

    const catBudget = budgetStatuses.find(
      (b) => b.budget.categoryId === categoryId && matchesPeriod(b, date)
    );
    const globalBudget = budgetStatuses.find(
      (b) => b.budget.categoryId === 'global' && matchesPeriod(b, date)
    );
    const target = catBudget ?? globalBudget;
    if (!target) return null;

    const existingContribution =
      editingTransaction &&
      editingTransaction.type === 'expense' &&
      matchesPeriod(target, editingTransaction.date) &&
      (target.budget.categoryId === 'global' || editingTransaction.categoryId === categoryId)
        ? editingTransaction.amount
        : 0;

    void txMonth;
    const projectedSpent = target.spent - existingContribution + parsedAmount;
    const pct = (projectedSpent / target.budget.limitAmount) * 100;
    if (pct >= 100) {
      return {
        level: 'exceeded' as const,
        label: target.category ? target.category.name : 'Anggaran Total Bulanan',
        projectedSpent,
        limit: target.budget.limitAmount,
        pct,
      };
    }
    if (pct >= 75) {
      return {
        level: 'warning' as const,
        label: target.category ? target.category.name : 'Anggaran Total Bulanan',
        projectedSpent,
        limit: target.budget.limitAmount,
        pct,
      };
    }
    return null;
  }, [type, parsedAmount, date, categoryId, budgetStatuses, editingTransaction]);

  if (!open) return null;

  const handleQuickAdd = (delta: number) => {
    const current = parsedAmount ?? 0;
    setAmountInput(formatAmountExpressionInput(String(current + delta)));
  };

  const handleEvaluateExpression = () => {
    if (parsedAmount !== null) {
      setAmountInput(formatAmountExpressionInput(String(parsedAmount)));
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!parsedAmount || parsedAmount <= 0) {
      setErrorMsg('Masukkan nominal yang valid lebih dari Rp 0.');
      return;
    }
    if (!walletId) {
      setErrorMsg('Pilih dompet terlebih dahulu.');
      return;
    }
    if (type === 'transfer') {
      if (!toWalletId || toWalletId === walletId) {
        setErrorMsg('Dompet tujuan transfer harus berbeda dengan dompet asal.');
        return;
      }
    } else if (!categoryId) {
      setErrorMsg('Pilih kategori transaksi.');
      return;
    }

    onSave(
      {
        type,
        amount: parsedAmount,
        categoryId: type === 'transfer' ? 'transfer' : categoryId,
        walletId,
        toWalletId: type === 'transfer' ? toWalletId : undefined,
        date,
        time,
        note: note.trim(),
      },
      editingTransaction?.id
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/50 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tx-modal-title"
        className="w-full max-w-lg max-h-[92dvh] overflow-y-auto bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          <h2
            id="tx-modal-title"
            className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100"
          >
            {editingTransaction ? 'Ubah Transaksi' : 'Catat Transaksi Baru'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:text-slate-200 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 sm:space-y-5">
          {/* Segmented Type Selector */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            {(
              [
                { id: 'expense', label: 'Pengeluaran' },
                { id: 'income', label: 'Pemasukan' },
                { id: 'transfer', label: 'Transfer' },
              ] as const
            ).map((tab) => {
              const active = type === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setType(tab.id)}
                  className={`min-h-[40px] py-2 px-2 sm:px-3 rounded-lg text-xs sm:text-sm font-semibold transition-all whitespace-nowrap ${
                    active
                      ? tab.id === 'expense'
                        ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-sm'
                        : tab.id === 'income'
                          ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm'
                          : 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Amount Input with Calculator support */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="tx-amount"
                className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate"
              >
                Nominal (bisa hitung, mis. 25.000+15.000)
              </label>
              {parsedAmount !== null && (
                <span className="text-xs font-semibold font-mono-num text-teal-700 dark:text-teal-400 shrink-0">
                  = {formatRupiah(parsedAmount)}
                </span>
              )}
            </div>
            <div className="relative flex items-center">
              <span className="absolute left-3.5 text-sm font-bold text-slate-400">Rp</span>
              <input
                id="tx-amount"
                type="text"
                inputMode="text"
                autoFocus
                value={amountInput}
                onChange={(e) => setAmountInput(formatAmountExpressionInput(e.target.value))}
                placeholder="0"
                className="w-full pl-11 pr-11 py-2.5 sm:py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-lg sm:text-xl font-bold font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <button
                type="button"
                onClick={handleEvaluateExpression}
                title="Hitung ekspresi"
                className="absolute right-2 min-h-[36px] min-w-[36px] flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-teal-700 hover:bg-slate-200/70 dark:hover:bg-slate-700"
              >
                <Calculator className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleQuickAdd(val)}
                  className="px-2.5 py-1.5 sm:py-1 rounded-md text-xs font-medium font-mono-num bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  +{val >= 1000 ? `${val / 1000}rb` : val}
                </button>
              ))}
            </div>
          </div>

          {/* Real-time Budget Alert */}
          {activeBudgetAlert && (
            <div
              className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs ${
                activeBudgetAlert.level === 'exceeded'
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200'
                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-800 dark:text-amber-200'
              }`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {activeBudgetAlert.level === 'exceeded'
                    ? `Melebihi Batas Budget: ${activeBudgetAlert.label}`
                    : `Mendekati Batas Budget: ${activeBudgetAlert.label}`}
                </p>
                <p className="mt-0.5 opacity-90 font-mono-num">
                  Total terpakai menjadi {formatRupiah(activeBudgetAlert.projectedSpent)} dari batas{' '}
                  {formatRupiah(activeBudgetAlert.limit)} ({activeBudgetAlert.pct.toFixed(0)}%).
                </p>
              </div>
            </div>
          )}

          {/* Category Selector (Expense / Income) */}
          {type !== 'transfer' && (
            <div>
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                Kategori {type === 'expense' ? 'Pengeluaran' : 'Pemasukan'}
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 sm:gap-2 max-h-44 overflow-y-auto pr-1">
                {filteredCategories.map((cat) => {
                  const selected = cat.id === categoryId;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryId(cat.id)}
                      className={`flex flex-col items-center justify-center gap-1 sm:gap-1.5 p-2 sm:p-2.5 rounded-xl border text-center transition-all min-h-[64px] ${
                        selected
                          ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/50 text-teal-900 dark:text-teal-200'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: cat.color }}
                      >
                        <CategoryIcon icon={cat.icon} className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-[11px] font-medium leading-tight line-clamp-1">
                        {cat.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Wallets */}
          <div className={`grid gap-3 ${type === 'transfer' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
            <div>
              <label
                htmlFor="tx-wallet"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                {type === 'transfer' ? 'Dari Dompet' : type === 'income' ? 'Masuk ke Dompet' : 'Bayar dari Dompet'}
              </label>
              <select
                id="tx-wallet"
                value={walletId}
                onChange={(e) => setWalletId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({formatRupiah(w.currentBalance)})
                  </option>
                ))}
              </select>
            </div>

            {type === 'transfer' && (
              <div>
                <label
                  htmlFor="tx-to-wallet"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
                >
                  Ke Dompet Tujuan
                </label>
                <select
                  id="tx-to-wallet"
                  value={toWalletId}
                  onChange={(e) => setToWalletId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({formatRupiah(w.currentBalance)})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Date & Time */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            <div>
              <label
                htmlFor="tx-date"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Tanggal
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full px-2.5 sm:px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
            <div>
              <label
                htmlFor="tx-time"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Waktu
              </label>
              <input
                id="tx-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
                className="w-full px-2.5 sm:px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-mono-num text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          {/* Note */}
          <div>
            <label
              htmlFor="tx-note"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Catatan / Keterangan
            </label>
            <input
              id="tx-note"
              type="text"
              maxLength={140}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Mis. Makan siang, isi bensin, gaji bulan ini..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          {errorMsg && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-2.5 sm:gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-initial min-h-[42px] px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 bg-slate-100 sm:bg-transparent dark:bg-slate-800 sm:dark:bg-transparent hover:bg-slate-200 sm:hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              className="flex-1 sm:flex-initial min-h-[42px] px-5 py-2 rounded-xl text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 transition-colors"
            >
              {editingTransaction ? 'Simpan Perubahan' : 'Simpan Transaksi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
