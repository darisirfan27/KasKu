import {
  Briefcase,
  Car,
  Coffee,
  Coins,
  CreditCard,
  Gamepad2,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Landmark,
  MoreHorizontal,
  PiggyBank,
  Plane,
  Receipt,
  ShoppingBag,
  Smartphone,
  Store,
  TrendingUp,
  Utensils,
  Wallet,
  ArrowLeftRight,
} from 'lucide-react';
import { CategoryIconKey } from '../types/finance';

interface CategoryIconProps {
  icon: CategoryIconKey | 'transfer';
  className?: string;
}

export function CategoryIcon({ icon, className = 'w-4 h-4' }: CategoryIconProps) {
  switch (icon) {
    case 'utensils':
      return <Utensils className={className} />;
    case 'car':
      return <Car className={className} />;
    case 'shopping-bag':
      return <ShoppingBag className={className} />;
    case 'receipt':
      return <Receipt className={className} />;
    case 'heart-pulse':
      return <HeartPulse className={className} />;
    case 'graduation-cap':
      return <GraduationCap className={className} />;
    case 'gamepad-2':
      return <Gamepad2 className={className} />;
    case 'home':
      return <Home className={className} />;
    case 'smartphone':
      return <Smartphone className={className} />;
    case 'coffee':
      return <Coffee className={className} />;
    case 'plane':
      return <Plane className={className} />;
    case 'briefcase':
      return <Briefcase className={className} />;
    case 'gift':
      return <Gift className={className} />;
    case 'trending-up':
      return <TrendingUp className={className} />;
    case 'store':
      return <Store className={className} />;
    case 'coins':
      return <Coins className={className} />;
    case 'wallet':
      return <Wallet className={className} />;
    case 'landmark':
      return <Landmark className={className} />;
    case 'credit-card':
      return <CreditCard className={className} />;
    case 'piggy-bank':
      return <PiggyBank className={className} />;
    case 'transfer':
      return <ArrowLeftRight className={className} />;
    default:
      return <MoreHorizontal className={className} />;
  }
}

export const AVAILABLE_CATEGORY_ICONS: Array<{ key: CategoryIconKey; label: string }> = [
  { key: 'utensils', label: 'Makanan' },
  { key: 'coffee', label: 'Kopi' },
  { key: 'car', label: 'Transport' },
  { key: 'shopping-bag', label: 'Belanja' },
  { key: 'receipt', label: 'Tagihan' },
  { key: 'home', label: 'Rumah' },
  { key: 'smartphone', label: 'Digital' },
  { key: 'heart-pulse', label: 'Kesehatan' },
  { key: 'graduation-cap', label: 'Edukasi' },
  { key: 'gamepad-2', label: 'Hiburan' },
  { key: 'plane', label: 'Perjalanan' },
  { key: 'briefcase', label: 'Gaji/Kerja' },
  { key: 'gift', label: 'Hadiah' },
  { key: 'trending-up', label: 'Investasi' },
  { key: 'store', label: 'Usaha' },
  { key: 'coins', label: 'Lainnya' },
  { key: 'wallet', label: 'Tunai' },
  { key: 'landmark', label: 'Bank' },
  { key: 'credit-card', label: 'Kartu' },
  { key: 'piggy-bank', label: 'Tabungan' },
];
