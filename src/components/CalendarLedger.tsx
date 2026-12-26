import { useMemo } from 'react';
import { Transaction } from '../types/finance';
import { formatCompactRupiah } from '../utils/format';

interface CalendarLedgerProps {
  monthKey: string;
  transactions: Transaction[];
  selectedDate: string | null;
  onSelectDate: (date: string | null) => void;
}

const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function CalendarLedger({
  monthKey,
  transactions,
  selectedDate,
  onSelectDate,
}: CalendarLedgerProps) {
  const { cells, dailyTotals } = useMemo(() => {
    const [year, month] = monthKey.split('-').map(Number);
    const firstDayOfWeek = new Date(year, month - 1, 1).getDay();
    const totalDays = new Date(year, month, 0).getDate();

    const totals = new Map<string, { income: number; expense: number; count: number }>();
    for (const tx of transactions) {
      const cur = totals.get(tx.date) ?? { income: 0, expense: 0, count: 0 };
      if (tx.type === 'income') cur.income += tx.amount;
      else if (tx.type === 'expense') cur.expense += tx.amount;
      cur.count += 1;
      totals.set(tx.date, cur);
    }

    const gridCells: Array<{ date: string | null; day: number | null }> = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      gridCells.push({ date: null, day: null });
    }
    for (let d = 1; d <= totalDays; d++) {
      const dateStr = `${monthKey}-${String(d).padStart(2, '0')}`;
      gridCells.push({ date: dateStr, day: d });
    }
    while (gridCells.length % 7 !== 0) {
      gridCells.push({ date: null, day: null });
    }

    return { cells: gridCells, dailyTotals: totals };
  }, [monthKey, transactions]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
      {/* Weekday header */}
      <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
        {WEEKDAYS.map((day, idx) => (
          <div
            key={day}
            className={`py-2 text-center text-[11px] sm:text-xs font-semibold ${
              idx === 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {day}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
        {cells.map((cell, index) => {
          if (!cell.date || !cell.day) {
            return (
              <div
                key={`empty-${index}`}
                className="min-h-[58px] sm:min-h-[88px] bg-slate-50/40 dark:bg-slate-950/30"
              />
            );
          }

          const stat = dailyTotals.get(cell.date);
          const isSelected = selectedDate === cell.date;

          return (
            <button
              key={cell.date}
              type="button"
              onClick={() => onSelectDate(isSelected ? null : cell.date)}
              className={`min-h-[58px] sm:min-h-[88px] p-1 sm:p-2 text-left flex flex-col justify-between transition-colors min-w-0 ${
                isSelected
                  ? 'bg-teal-50/90 dark:bg-teal-950/50 ring-2 ring-inset ring-teal-600'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <div className="flex items-center justify-between gap-0.5">
                <span
                  className={`text-[11px] sm:text-xs font-semibold font-mono-num ${
                    isSelected
                      ? 'text-teal-800 dark:text-teal-300'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {cell.day}
                </span>
                {stat && stat.count > 0 && (
                  <span className="text-[9px] sm:text-[10px] font-mono-num text-slate-400 dark:text-slate-500">
                    {stat.count}
                  </span>
                )}
              </div>

              {stat && (
                <div className="space-y-0.5 mt-0.5 min-w-0">
                  {stat.income > 0 && (
                    <p className="text-[9px] sm:text-[11px] leading-tight font-semibold font-mono-num text-emerald-600 dark:text-emerald-400 truncate">
                      +{formatCompactRupiah(stat.income).replace('Rp ', '')}
                    </p>
                  )}
                  {stat.expense > 0 && (
                    <p className="text-[9px] sm:text-[11px] leading-tight font-semibold font-mono-num text-rose-600 dark:text-rose-400 truncate">
                      -{formatCompactRupiah(stat.expense).replace('Rp ', '')}
                    </p>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
