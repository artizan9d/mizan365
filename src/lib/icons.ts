import {
  Bus,
  CircleDollarSign,
  Gift,
  GraduationCap,
  Heart,
  Home,
  Landmark,
  Laptop,
  Popcorn,
  Receipt,
  Shirt,
  TrendingUp,
  UtensilsCrossed,
  Wallet,
  Wifi,
  Ellipsis,
  type LucideIcon,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  utensils: UtensilsCrossed,
  bus: Bus,
  receipt: Receipt,
  home: Home,
  heart: Heart,
  graduation: GraduationCap,
  popcorn: Popcorn,
  shirt: Shirt,
  gift: Gift,
  dots: Ellipsis,
  wallet: Wallet,
  laptop: Laptop,
  trending: TrendingUp,
  landmark: Landmark,
  wifi: Wifi,
};

export const CATEGORY_ICON_OPTIONS = [
  { value: 'utensils', label: 'طعام' },
  { value: 'bus', label: 'مواصلات' },
  { value: 'receipt', label: 'فواتير' },
  { value: 'home', label: 'سكن' },
  { value: 'landmark', label: 'أقساط' },
  { value: 'wifi', label: 'اتصالات' },
  { value: 'heart', label: 'صحة' },
  { value: 'graduation', label: 'تعليم' },
  { value: 'popcorn', label: 'ترفيه' },
  { value: 'shirt', label: 'ملابس' },
  { value: 'gift', label: 'هدايا' },
  { value: 'wallet', label: 'راتب' },
  { value: 'laptop', label: 'عمل' },
  { value: 'trending', label: 'دخل' },
  { value: 'dots', label: 'أخرى' },
];

export function categoryIcon(name: string): LucideIcon {
  return ICONS[name] ?? CircleDollarSign;
}