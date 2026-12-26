import { useMemo, useState } from 'react';
import { CategoryBreakdownItem } from '../hooks/useFinanceStore';
import { formatCompactRupiah, formatRupiah, formatShortMonthId } from '../utils/format';

interface MonthlySeriesItem {
  monthKey: string;
  income: number;
  expense: number;
  net: number;
}

export function MonthlyComparisonChart({ data }: { data: MonthlySeriesItem[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxValue = useMemo(() => {
    const rawMax = data.reduce((m, d) => Math.max(m, d.income, d.expense), 0);
    return rawMax > 0 ? rawMax * 1.15 : 1_000_000;
  }, [data]);

  const width = 640;
  const height = 250;
  const padLeft = 64;
  const padRight = 16;
  const padTop = 20;
  const padBottom = 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const groupW = data.length > 0 ? plotW / data.length : plotW;
  const barW = Math.min(22, Math.max(8, groupW * 0.28));

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="relative w-full">
      <div className="flex items-center justify-end gap-5 mb-2 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 inline-block" />
          Pemasukan
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-rose-500 inline-block" />
          Pengeluaran
        </span>
      </div>

      <div className="w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto"
          role="img"
          aria-label="Grafik perbandingan pemasukan dan pengeluaran bulanan"
        >
          {/* Horizontal grid lines */}
          {gridTicks.map((t) => {
            const y = padTop + plotH * (1 - t);
            const val = maxValue * t;
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  strokeDasharray={t === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[11px] font-mono-num"
                >
                  {formatCompactRupiah(val).replace('Rp ', '')}
                </text>
              </g>
            );
          })}

          {/* Bars */}
          {data.map((d, i) => {
            const cx = padLeft + i * groupW + groupW / 2;
            const incH = (d.income / maxValue) * plotH;
            const expH = (d.expense / maxValue) * plotH;
            const isHovered = hoveredIdx === i;

            return (
              <g
                key={d.monthKey}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx((prev) => (prev === i ? null : i))}
                className="cursor-pointer"
              >
                {isHovered && (
                  <rect
                    x={padLeft + i * groupW + 2}
                    y={padTop}
                    width={Math.max(groupW - 4, 10)}
                    height={plotH}
                    rx={6}
                    className="fill-slate-100/80 dark:fill-slate-800/50"
                  />
                )}
                {/* Income bar */}
                <rect
                  x={cx - barW - 2}
                  y={padTop + plotH - incH}
                  width={barW}
                  height={Math.max(incH, d.income > 0 ? 2 : 0)}
                  rx={3}
                  className="fill-emerald-600 transition-opacity"
                  opacity={hoveredIdx !== null && !isHovered ? 0.6 : 1}
                />
                {/* Expense bar */}
                <rect
                  x={cx + 2}
                  y={padTop + plotH - expH}
                  width={barW}
                  height={Math.max(expH, d.expense > 0 ? 2 : 0)}
                  rx={3}
                  className="fill-rose-500 transition-opacity"
                  opacity={hoveredIdx !== null && !isHovered ? 0.6 : 1}
                />
                <text
                  x={cx}
                  y={height - 12}
                  textAnchor="middle"
                  className={`text-[11px] font-medium ${
                    isHovered
                      ? 'fill-slate-900 dark:fill-white font-semibold'
                      : 'fill-slate-500 dark:fill-slate-400'
                  }`}
                >
                  {formatShortMonthId(d.monthKey)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Interactive readout bar */}
      <div className="mt-2 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        {hoveredIdx !== null && data[hoveredIdx] ? (
          <>
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {formatShortMonthId(data[hoveredIdx].monthKey)}
            </span>
            <div className="flex flex-wrap items-center gap-3 sm:gap-4 font-mono-num">
              <span className="text-emerald-600 dark:text-emerald-400">
                Masuk: {formatRupiah(data[hoveredIdx].income)}
              </span>
              <span className="text-rose-600 dark:text-rose-400">
                Keluar: {formatRupiah(data[hoveredIdx].expense)}
              </span>
              <span className="text-slate-700 dark:text-slate-300 font-semibold">
                Selisih: {formatRupiah(data[hoveredIdx].net)}
              </span>
            </div>
          </>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">
            Sentuh atau arahkan kursor ke batang grafik untuk rincian bulanan
          </span>
        )}
      </div>
    </div>
  );
}

export interface DailySeriesItem {
  date: string;
  label: string;
  fullLabel: string;
  income: number;
  expense: number;
}

export function DailyCashflowChart({ data }: { data: DailySeriesItem[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const maxValue = useMemo(() => {
    const raw = data.reduce((m, d) => Math.max(m, d.income, d.expense), 0);
    return raw > 0 ? raw * 1.15 : 500_000;
  }, [data]);

  const width = 640;
  const height = 210;
  const padLeft = 60;
  const padRight = 20;
  const padTop = 16;
  const padBottom = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (idx: number) =>
    data.length <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (data.length - 1)) * plotW;
  const getY = (val: number) => padTop + plotH - (val / maxValue) * plotH;

  const expensePath = useMemo(() => {
    if (data.length === 0) return '';
    return data
      .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(d.expense).toFixed(1)}`)
      .join(' ');
  }, [data, maxValue]);

  const expenseArea = useMemo(() => {
    if (data.length === 0) return '';
    const firstX = getX(0).toFixed(1);
    const lastX = getX(data.length - 1).toFixed(1);
    const baseY = (padTop + plotH).toFixed(1);
    return `${expensePath} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  }, [expensePath, data.length]);

  const incomePath = useMemo(() => {
    if (data.length === 0) return '';
    return data
      .map((d, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(d.income).toFixed(1)}`)
      .join(' ');
  }, [data, maxValue]);

  const labelStep = Math.max(1, Math.ceil(data.length / 6));
  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="w-full">
      <div className="flex items-center justify-end gap-5 mb-2 text-xs text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-0.5 bg-emerald-600 inline-block" />
          Pemasukan Harian
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-0.5 bg-rose-500 inline-block" />
          Pengeluaran Harian
        </span>
      </div>

      <div className="w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto"
          role="img"
          aria-label="Grafik tren arus kas harian"
        >
          {[0, 0.5, 1].map((t) => {
            const y = padTop + plotH * (1 - t);
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  strokeDasharray={t === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 text-[11px] font-mono-num"
                >
                  {formatCompactRupiah(maxValue * t).replace('Rp ', '')}
                </text>
              </g>
            );
          })}

          {expenseArea && (
            <path d={expenseArea} className="fill-rose-500/10 dark:fill-rose-500/15" />
          )}
          {expensePath && (
            <path
              d={expensePath}
              fill="none"
              stroke="#F43F5E"
              strokeWidth={2}
              strokeLinejoin="round"
            />
          )}
          {incomePath && (
            <path
              d={incomePath}
              fill="none"
              stroke="#16A34A"
              strokeWidth={2}
              strokeLinejoin="round"
            />
          )}

          {/* Interactive hit columns */}
          {data.map((d, i) => {
            const x = getX(i);
            const showLabel =
              data.length <= 7 ||
              i === 0 ||
              i === data.length - 1 ||
              (i % labelStep === 0 && i < data.length - Math.ceil(labelStep / 2));
            return (
              <g
                key={d.date}
                onMouseEnter={() => setHoveredIdx(i)}
                onMouseLeave={() => setHoveredIdx(null)}
                onClick={() => setHoveredIdx((prev) => (prev === i ? null : i))}
                className="cursor-pointer"
              >
                {hoveredIdx === i && (
                  <>
                    <line
                      x1={x}
                      y1={padTop}
                      x2={x}
                      y2={padTop + plotH}
                      stroke="currentColor"
                      className="text-slate-300 dark:text-slate-700"
                    />
                    <circle cx={x} cy={getY(d.expense)} r={4} className="fill-rose-500" />
                    <circle cx={x} cy={getY(d.income)} r={4} className="fill-emerald-600" />
                  </>
                )}
                <rect
                  x={x - plotW / Math.max(data.length, 1) / 2}
                  y={padTop}
                  width={plotW / Math.max(data.length, 1)}
                  height={plotH}
                  fill="transparent"
                />
                {showLabel && (
                  <text
                    x={x}
                    y={height - 10}
                    textAnchor="middle"
                    className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono-num"
                  >
                    {d.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-2 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        {activePoint ? (
          <>
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {activePoint.fullLabel}
            </span>
            <div className="flex items-center gap-3 sm:gap-4 font-mono-num">
              <span className="text-emerald-600 dark:text-emerald-400">
                Masuk: {formatRupiah(activePoint.income)}
              </span>
              <span className="text-rose-600 dark:text-rose-400">
                Keluar: {formatRupiah(activePoint.expense)}
              </span>
            </div>
          </>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">
            Sentuh atau arahkan kursor ke titik tanggal untuk detail harian
          </span>
        )}
      </div>
    </div>
  );
}

export function CategoryDonutChart({
  items,
  centerLabel,
  emptyText,
}: {
  items: CategoryBreakdownItem[];
  centerLabel: string;
  emptyText: string;
}) {
  const [hoveredCatId, setHoveredCatId] = useState<string | null>(null);
  const total = useMemo(() => items.reduce((s, i) => s + i.total, 0), [items]);

  const segments = useMemo(() => {
    const radius = 64;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return items.map((item) => {
      const length = total > 0 ? (item.total / total) * circumference : 0;
      const seg = {
        item,
        dasharray: `${length} ${circumference}`,
        dashoffset: -offset,
      };
      offset += length;
      return seg;
    });
  }, [items, total]);

  if (items.length === 0) {
    return (
      <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
        {emptyText}
      </div>
    );
  }

  const hoveredItem = hoveredCatId
    ? items.find((i) => i.category.id === hoveredCatId)
    : null;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
      {/* SVG Donut */}
      <div className="relative w-36 h-36 sm:w-44 sm:h-44 shrink-0">
        <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
          <circle
            cx={80}
            cy={80}
            r={64}
            fill="none"
            stroke="currentColor"
            strokeWidth={22}
            className="text-slate-100 dark:text-slate-800"
          />
          {segments.map(({ item, dasharray, dashoffset }) => {
            const isActive = hoveredCatId === null || hoveredCatId === item.category.id;
            return (
              <circle
                key={item.category.id}
                cx={80}
                cy={80}
                r={64}
                fill="none"
                stroke={item.category.color}
                strokeWidth={hoveredCatId === item.category.id ? 25 : 22}
                strokeDasharray={dasharray}
                strokeDashoffset={dashoffset}
                opacity={isActive ? 1 : 0.35}
                className="transition-all duration-150 cursor-pointer"
                onMouseEnter={() => setHoveredCatId(item.category.id)}
                onMouseLeave={() => setHoveredCatId(null)}
                onClick={() =>
                  setHoveredCatId((prev) =>
                    prev === item.category.id ? null : item.category.id
                  )
                }
              />
            );
          })}
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
          <span className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-[96px]">
            {hoveredItem ? hoveredItem.category.name : centerLabel}
          </span>
          <span className="mt-0.5 text-xs sm:text-sm font-bold font-mono-num text-slate-900 dark:text-slate-100">
            {formatCompactRupiah(hoveredItem ? hoveredItem.total : total)}
          </span>
          {hoveredItem && (
            <span className="text-[10px] sm:text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
              {hoveredItem.percentage.toFixed(1)}%
            </span>
          )}
        </div>
      </div>

      {/* Clean Legend List */}
      <div className="flex-1 w-full space-y-2 max-h-56 overflow-y-auto pr-1">
        {items.map((item) => (
          <button
            key={item.category.id}
            type="button"
            onMouseEnter={() => setHoveredCatId(item.category.id)}
            onMouseLeave={() => setHoveredCatId(null)}
            onClick={() =>
              setHoveredCatId((prev) =>
                prev === item.category.id ? null : item.category.id
              )
            }
            className={`w-full flex items-center justify-between gap-2.5 py-1.5 px-2 rounded-lg transition-colors text-left ${
              hoveredCatId === item.category.id
                ? 'bg-slate-100 dark:bg-slate-800/80'
                : ''
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: item.category.color }}
              />
              <span className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                {item.category.name}
              </span>
              <span className="text-[11px] sm:text-xs text-slate-400 dark:text-slate-500 font-mono-num shrink-0">
                {item.percentage.toFixed(1)}%
              </span>
            </div>
            <span className="text-xs sm:text-sm font-semibold font-mono-num text-slate-900 dark:text-slate-100 shrink-0">
              {formatRupiah(item.total)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
