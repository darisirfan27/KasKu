import { DateRangeFilter, DateRangePreset } from '../types/finance';

const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat('id-ID', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return idrFormatter.format(safe);
}

export function formatNumberId(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return numberFormatter.format(safe);
}

export function formatCompactRupiah(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace('.', ',')} jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${Math.round(abs / 1_000)} rb`;
  }
  return formatRupiah(amount);
}

export function getMonthKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTodayString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentTimeString(date = new Date()): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return getMonthKey(d);
}

export function getRecentMonthKeys(endMonthKey: string, count: number): string[] {
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    result.push(shiftMonthKey(endMonthKey, -i));
  }
  return result;
}

const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const MONTH_SHORT_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

const DAY_NAMES_ID = [
  'Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu',
];

export function formatMonthYearId(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return `${MONTH_NAMES_ID[m - 1]} ${y}`;
}

export function formatShortMonthId(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return `${MONTH_SHORT_ID[m - 1]} '${String(y).slice(2)}`;
}

export function formatDateGroupId(dateStr: string): {
  dayNum: string;
  dayName: string;
  monthYear: string;
  full: string;
} {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return {
    dayNum: String(d).padStart(2, '0'),
    dayName: DAY_NAMES_ID[dt.getDay()] || '',
    monthYear: `${MONTH_SHORT_ID[m - 1]} ${y}`,
    full: `${d} ${MONTH_NAMES_ID[m - 1]} ${y}`,
  };
}

/**
 * Safe arithmetic expression evaluator for Play Store-style fast amount entry (e.g. "25000+15000" or "50000*2").
 */
export function evaluateAmountExpression(raw: string): number | null {
  const cleaned = raw.replace(/\./g, '').replace(/,/g, '').replace(/\s+/g, '');
  if (!cleaned) return null;
  if (!/^[0-9+\-*/()]+$/.test(cleaned)) {
    const numOnly = Number(cleaned.replace(/[^0-9]/g, ''));
    return Number.isFinite(numOnly) && numOnly > 0 ? numOnly : null;
  }
  try {
    // Parse tokens safely without eval
    const tokens = cleaned.match(/(\d+|[+\-*/()])/g);
    if (!tokens || tokens.length === 0) return null;
    let idx = 0;

    const parseExpr = (): number => {
      let left = parseTerm();
      while (idx < tokens.length && (tokens[idx] === '+' || tokens[idx] === '-')) {
        const op = tokens[idx++];
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    };

    const parseTerm = (): number => {
      let left = parseFactor();
      while (idx < tokens.length && (tokens[idx] === '*' || tokens[idx] === '/')) {
        const op = tokens[idx++];
        const right = parseFactor();
        left = op === '*' ? left * right : right === 0 ? left : left / right;
      }
      return left;
    };

    const parseFactor = (): number => {
      if (tokens[idx] === '(') {
        idx++;
        const val = parseExpr();
        if (tokens[idx] === ')') idx++;
        return val;
      }
      if (tokens[idx] === '-') {
        idx++;
        return -parseFactor();
      }
      const n = Number(tokens[idx++]);
      return Number.isFinite(n) ? n : 0;
    };

    const res = Math.round(parseExpr());
    return Number.isFinite(res) && res > 0 ? res : null;
  } catch {
    return null;
  }
}

/**
 * Formats a numeric input string with Indonesian dot thousand separators (e.g. "1500000" -> "1.500.000").
 */
export function formatRupiahInput(raw: string, allowNegative = false): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const isNegative = allowNegative && trimmed.startsWith('-');
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (!digits) return isNegative ? '-' : '';
  const normalized = digits.replace(/^0+(?=\d)/, '');
  const formatted = normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return isNegative ? `-${formatted}` : formatted;
}

/**
 * Parses a formatted Rupiah input string back into an integer.
 */
export function parseRupiahInput(raw: string, allowNegative = false): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const isNegative = allowNegative && trimmed.startsWith('-');
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (!digits) return 0;
  const num = Number(digits);
  if (!Number.isFinite(num)) return 0;
  return isNegative ? -num : num;
}

/**
 * Formats each numeric chunk inside a calculator-style amount input with dot thousand separators
 * (e.g. "25000+15000" -> "25.000+15.000").
 */
export function formatAmountExpressionInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9+\-*/()]/g, '');
  if (!cleaned) return '';
  return cleaned.replace(/\d+/g, (seg) => {
    const normalized = seg.replace(/^0+(?=\d)/, '');
    return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  });
}

export function getMonthDateBounds(monthKey: string): {
  startDate: string;
  endDate: string;
} {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) {
    const today = getTodayString();
    return { startDate: today, endDate: today };
  }
  const lastDay = new Date(y, m, 0).getDate();
  const mm = String(m).padStart(2, '0');
  return {
    startDate: `${y}-${mm}-01`,
    endDate: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

export function formatShortDateRangeId(startDate: string, endDate: string): string {
  const fmt = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    if (!y || !m || !d) return iso;
    return `${d} ${MONTH_SHORT_ID[m - 1]} ${y}`;
  };
  return `${fmt(startDate)} – ${fmt(endDate)}`;
}

export function addDaysToIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return getTodayString();
  const dt = new Date(y, m - 1, d + deltaDays);
  return getTodayString(dt);
}

export function getPeriodDaysCount(range: { startDate: string; endDate: string }): number {
  const [sy, sm, sd] = range.startDate.split('-').map(Number);
  const [ey, em, ed] = range.endDate.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return 1;
  const startDt = new Date(sy, sm - 1, sd);
  const endDt = new Date(ey, em - 1, ed);
  return Math.max(1, Math.round((endDt.getTime() - startDt.getTime()) / 86400000) + 1);
}

export function buildPresetDateRange(
  preset: Exclude<DateRangePreset, 'custom'>,
  today = new Date()
): DateRangeFilter {
  const endDate = getTodayString(today);
  if (preset === 'this_month') {
    const startDate = `${endDate.slice(0, 7)}-01`;
    return { preset, startDate, endDate };
  }
  const daysBack = preset === '7d' ? 6 : preset === '14d' ? 13 : 29;
  const startDate = addDaysToIso(endDate, -daysBack);
  return { preset, startDate, endDate };
}

export function getPreviousDateRange(range: DateRangeFilter): {
  startDate: string;
  endDate: string;
} {
  const count = getPeriodDaysCount(range);
  const prevEnd = addDaysToIso(range.startDate, -1);
  const prevStart = addDaysToIso(prevEnd, -(count - 1));
  return { startDate: prevStart, endDate: prevEnd };
}

export function formatShortDayMonthId(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  return `${d} ${MONTH_SHORT_ID[m - 1]}`;
}

export function formatDateRangeLabel(range: DateRangeFilter): string {
  if (range.preset === '7d') return '7 hari terakhir';
  if (range.preset === '14d') return '14 hari terakhir';
  if (range.preset === '30d') return '1 bulan terakhir';
  if (range.preset === 'this_month') return 'Bulan ini';
  return formatShortDateRangeId(range.startDate, range.endDate);
}

export function formatDateRangeShortTag(range: DateRangeFilter): string {
  if (range.preset === '7d') return '7 Hari';
  if (range.preset === '14d') return '14 Hari';
  if (range.preset === '30d') return '1 Bulan';
  if (range.preset === 'this_month') return 'Bulan ini';
  return `${formatShortDayMonthId(range.startDate)} – ${formatShortDayMonthId(range.endDate)}`;
}
