export type TransactionType = 'expense' | 'income' | 'transfer';

export type AppTab =
  | 'dashboard'
  | 'transactions'
  | 'reports'
  | 'budgets'
  | 'wallets'
  | 'backup';

export type DateRangePreset = '7d' | '14d' | '30d' | 'this_month' | 'custom';

export interface DateRangeFilter {
  preset: DateRangePreset;
  startDate: string; // YYYY-MM-DD (inclusive)
  endDate: string; // YYYY-MM-DD (inclusive)
}

export type CategoryIconKey =
  | 'utensils'
  | 'car'
  | 'shopping-bag'
  | 'receipt'
  | 'heart-pulse'
  | 'graduation-cap'
  | 'gamepad-2'
  | 'home'
  | 'smartphone'
  | 'coffee'
  | 'plane'
  | 'briefcase'
  | 'gift'
  | 'trending-up'
  | 'store'
  | 'coins'
  | 'wallet'
  | 'landmark'
  | 'credit-card'
  | 'piggy-bank'
  | 'more-horizontal';

export interface Category {
  id: string;
  name: string;
  type: 'expense' | 'income';
  icon: CategoryIconKey;
  color: string;
  isDefault?: boolean;
}

export type WalletType = 'cash' | 'bank' | 'ewallet' | 'savings' | 'credit';

export interface WalletGroup {
  id: string;
  name: string;
  passwordHash?: string;
  createdBy?: string;
}

export interface WalletAccount {
  id: string;
  name: string;
  type: WalletType;
  initialBalance: number;
  color: string;
  icon: CategoryIconKey;
  note?: string;
  groupId?: string;
  excludeFromTotal?: boolean;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  categoryId: string; // empty string or 'transfer' when type === 'transfer'
  walletId: string;
  toWalletId?: string; // only when type === 'transfer'
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  note: string;
  createdAt: number;
  updatedAt: number;
  createdBy?: string;
}

export interface BudgetPlan {
  id: string;
  monthKey: string; // YYYY-MM
  categoryId: string; // 'global' for overall monthly spending limit, or a category id
  limitAmount: number;
  startDate?: string; // YYYY-MM-DD (optional custom period start)
  endDate?: string; // YYYY-MM-DD (optional custom period end)
}

export interface UserProfile {
  name: string;
  email: string;
  currency: 'IDR';
}

export interface FinanceState {
  profile: UserProfile;
  walletGroups: WalletGroup[];
  wallets: WalletAccount[];
  categories: Category[];
  transactions: Transaction[];
  budgets: BudgetPlan[];
  lastUpdated: number;
}
