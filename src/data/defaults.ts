import { BudgetPlan, Category, FinanceState, Transaction, WalletAccount, WalletGroup } from '../types/finance';

export const DEFAULT_CATEGORIES: Category[] = [
  // Expense categories
  { id: 'cat-makan', name: 'Makan & Minum', type: 'expense', icon: 'utensils', color: '#EA580C', isDefault: true },
  { id: 'cat-transport', name: 'Transportasi', type: 'expense', icon: 'car', color: '#2563EB', isDefault: true },
  { id: 'cat-belanja', name: 'Belanja Harian', type: 'expense', icon: 'shopping-bag', color: '#DB2777', isDefault: true },
  { id: 'cat-tagihan', name: 'Tagihan & Utilitas', type: 'expense', icon: 'receipt', color: '#D97706', isDefault: true },
  { id: 'cat-hunian', name: 'Hunian & Kos', type: 'expense', icon: 'home', color: '#0D9488', isDefault: true },
  { id: 'cat-kesehatan', name: 'Kesehatan', type: 'expense', icon: 'heart-pulse', color: '#DC2626', isDefault: true },
  { id: 'cat-hiburan', name: 'Hiburan & Hobi', type: 'expense', icon: 'gamepad-2', color: '#7C3AED', isDefault: true },
  { id: 'cat-pendidikan', name: 'Pendidikan', type: 'expense', icon: 'graduation-cap', color: '#0284C7', isDefault: true },
  { id: 'cat-pulsa', name: 'Pulsa & Internet', type: 'expense', icon: 'smartphone', color: '#4F46E5', isDefault: true },
  { id: 'cat-ngopi', name: 'Kopi & Jajan', type: 'expense', icon: 'coffee', color: '#B45309', isDefault: true },
  { id: 'cat-lain-keluar', name: 'Lainnya', type: 'expense', icon: 'more-horizontal', color: '#64748B', isDefault: true },

  // Income categories
  { id: 'cat-gaji', name: 'Gaji Pokok', type: 'income', icon: 'briefcase', color: '#16A34A', isDefault: true },
  { id: 'cat-bonus', name: 'Bonus & THR', type: 'income', icon: 'gift', color: '#059669', isDefault: true },
  { id: 'cat-usaha', name: 'Hasil Usaha', type: 'income', icon: 'store', color: '#0D9488', isDefault: true },
  { id: 'cat-investasi', name: 'Dividen & Investasi', type: 'income', icon: 'trending-up', color: '#2563EB', isDefault: true },
  { id: 'cat-lain-masuk', name: 'Pemasukan Lainnya', type: 'income', icon: 'coins', color: '#65A30D', isDefault: true },
];

export const DEFAULT_WALLET_GROUPS: WalletGroup[] = [
  { id: 'grp-default', name: 'Dompet 1' },
];

export const DEFAULT_WALLETS: WalletAccount[] = [
  { id: 'wal-tunai', name: 'Dompet Tunai', type: 'cash', initialBalance: 850000, color: '#0F766E', icon: 'wallet', note: 'Uang tunai harian', groupId: 'grp-default' },
  { id: 'wal-bca', name: 'Rekening Bank', type: 'bank', initialBalance: 8500000, color: '#1D4ED8', icon: 'landmark', note: 'Rekening utama', groupId: 'grp-default' },
  { id: 'wal-ewallet', name: 'E-Wallet', type: 'ewallet', initialBalance: 650000, color: '#0284C7', icon: 'smartphone', note: 'QRIS & transportasi', groupId: 'grp-default' },
  { id: 'wal-tabungan', name: 'Dana Darurat', type: 'savings', initialBalance: 12000000, color: '#15803D', icon: 'piggy-bank', note: 'Simpanan jangka panjang', groupId: 'grp-default' },
];

export const INITIAL_FINANCE_STATE: FinanceState = {
  profile: {
    name: 'Catatan Keuangan Pribadi',
    email: 'Lokal di Perangkat',
    currency: 'IDR',
  },
  walletGroups: DEFAULT_WALLET_GROUPS,
  wallets: DEFAULT_WALLETS,
  categories: DEFAULT_CATEGORIES,
  transactions: [],
  budgets: [],
  lastUpdated: Date.now(),
};

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function shiftMonth(baseDate: Date, monthOffset: number, day: number): string {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth() + monthOffset, 1);
  const maxDays = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const safeDay = Math.min(day, maxDays);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(safeDay)}`;
}

export function buildSampleData(referenceDate = new Date()): {
  transactions: Transaction[];
  budgets: BudgetPlan[];
} {
  const transactions: Transaction[] = [];
  const budgets: BudgetPlan[] = [];
  let seq = 1;

  const pushTx = (
    offset: number,
    day: number,
    time: string,
    type: Transaction['type'],
    amount: number,
    categoryId: string,
    walletId: string,
    note: string,
    toWalletId?: string
  ) => {
    const date = shiftMonth(referenceDate, offset, day);
    const ts = new Date(`${date}T${time}:00`).getTime();
    transactions.push({
      id: `sample-${seq++}-${date}`,
      type,
      amount,
      categoryId,
      walletId,
      toWalletId,
      date,
      time,
      note,
      createdAt: ts,
      updatedAt: ts,
    });
  };

  // Generate 4 months of realistic Indonesian household/personal transactions (-3, -2, -1, 0)
  const monthOffsets = [-3, -2, -1, 0];
  monthOffsets.forEach((offset) => {
    const currentDayLimit = offset === 0 ? Math.max(referenceDate.getDate(), 5) : 28;

    // Monthly Salary
    pushTx(offset, 1, '09:00', 'income', 11500000, 'cat-gaji', 'wal-bca', 'Gaji bulanan');
    if (offset === -1 || offset === 0) {
      pushTx(offset, 5, '14:30', 'income', 1250000 + (offset === 0 ? 400000 : 0), 'cat-usaha', 'wal-bca', 'Proyek desain & konsultasi');
    } else {
      pushTx(offset, 12, '16:15', 'income', 850000, 'cat-investasi', 'wal-tabungan', 'Imbal hasil reksadana');
    }

    // Monthly Transfer to Savings & E-Wallet
    pushTx(offset, 2, '10:00', 'transfer', 2000000, 'transfer', 'wal-bca', 'Sisihkan tabungan bulanan', 'wal-tabungan');
    pushTx(offset, 3, '08:15', 'transfer', 500000, 'transfer', 'wal-bca', 'Top up saldo E-Wallet', 'wal-ewallet');

    // Recurring monthly bills
    pushTx(offset, 4, '11:20', 'expense', 1800000, 'cat-hunian', 'wal-bca', 'Sewa tempat tinggal');
    pushTx(offset, 6, '13:10', 'expense', 485000, 'cat-tagihan', 'wal-bca', 'Listrik PLN & air PDAM');
    pushTx(offset, 7, '09:45', 'expense', 295000, 'cat-pulsa', 'wal-ewallet', 'Internet rumah & paket data');

    // Daily expenses scaled within currentDayLimit
    const sampleExpenses: Array<[number, string, number, string, string, string]> = [
      [2, '12:30', 68000, 'cat-makan', 'wal-tunai', 'Makan siang warteg & es teh'],
      [3, '19:15', 145000, 'cat-belanja', 'wal-ewallet', 'Belanja kebutuhan dapur minimarket'],
      [5, '08:30', 42000, 'cat-transport', 'wal-ewallet', 'Ojek online berangkat kerja'],
      [8, '15:40', 54000, 'cat-ngopi', 'wal-ewallet', 'Kopi susu & roti sore'],
      [10, '18:50', 220000, 'cat-makan', 'wal-bca', 'Makan malam bersama keluarga'],
      [11, '10:15', 175000, 'cat-transport', 'wal-tunai', 'Isi BBM Pertamax & parkir'],
      [14, '14:00', 310000, 'cat-kesehatan', 'wal-bca', 'Vitamin & cek kesehatan rutin'],
      [16, '20:10', 185000, 'cat-hiburan', 'wal-ewallet', 'Tiket bioskop & camilan'],
      [18, '12:15', 92000, 'cat-makan', 'wal-tunai', 'Nasi padang & lauk tambahan'],
      [20, '17:30', 430000, 'cat-belanja', 'wal-bca', 'Perlengkapan rumah tangga'],
      [22, '09:20', 150000, 'cat-pendidikan', 'wal-bca', 'Buku & kursus online'],
      [25, '19:45', 128000, 'cat-makan', 'wal-ewallet', 'Pesan makan malam'],
      [27, '16:00', 75000, 'cat-ngopi', 'wal-tunai', 'Jajan pasar & minuman'],
    ];

    sampleExpenses.forEach(([day, time, amt, cat, wal, note]) => {
      if (day <= currentDayLimit) {
        const variance = offset === 0 ? 1 : offset === -1 ? 0.94 : 1.05;
        pushTx(offset, day, time, 'expense', Math.round((amt * variance) / 1000) * 1000, cat, wal, note);
      }
    });

    // Build monthly budgets for each month
    const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + offset, 1);
    const monthKey = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    const budgetDefs: Array<[string, number]> = [
      ['global', 6000000],
      ['cat-makan', 1500000],
      ['cat-transport', 600000],
      ['cat-belanja', 1000000],
      ['cat-tagihan', 600000],
      ['cat-hiburan', 400000],
      ['cat-ngopi', 250000],
    ];
    budgetDefs.forEach(([categoryId, limitAmount]) => {
      budgets.push({
        id: `budget-${monthKey}-${categoryId}`,
        monthKey,
        categoryId,
        limitAmount,
      });
    });
  });

  return { transactions, budgets };
}
