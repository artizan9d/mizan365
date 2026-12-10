export type TxType = 'income' | 'expense';
export type PaymentMethod = 'cash' | 'card' | 'wallet';
export type AccountKind = 'bank' | 'cash' | 'wallet' | 'savings';
export type DebtDirection = 'owed_by_me' | 'owed_to_me';
export type DebtKind = 'debt' | 'loan' | 'advance' | 'agreement' | 'other';

export interface Category {
  id: string;
  name: string;
  type: TxType;
  icon: string;
  color: string;
  budget: number | null;
}

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  openingBalance: number;
  color: string;
  note: string;
  /** Whether the account's balance counts towards the grand total (default true). */
  includeInTotal?: boolean;
}

export interface Transaction {
  id: string;
  type: TxType;
  amount: number;
  categoryId: string;
  accountId: string;
  date: string;
  note: string;
  method?: PaymentMethod;
}

export interface Transfer {
  id: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  date: string;
  note: string;
}

export interface RecurringRule {
  id: string;
  type: TxType;
  amount: number;
  categoryId: string;
  accountId: string;
  note: string;
  intervalMonths: number;
  dayOfMonth: number;
  startMonth: string;
  occurrences: number | null;
  active: boolean;
}

export interface DebtPayment {
  id: string;
  amount: number;
  date: string;
  note: string;
}

export interface Debt {
  id: string;
  counterparty: string;
  direction: DebtDirection;
  kind: DebtKind;
  amount: number;
  /** Planned number of instalments; 1 means a single payment. */
  installments: number;
  /** Id of the ledger transaction created alongside this commitment, if any. */
  movementId?: string | null;
  startDate: string;
  dueDate: string | null;
  note: string;
  payments: DebtPayment[];
}

export type CurrencyCode =
  | 'EGP'
  | 'SAR'
  | 'AED'
  | 'USD'
  | 'MAD'
  | 'KWD'
  | 'QAR'
  | 'SDG'
  | 'YER'
  | 'IQD'
  | 'JOD'
  | 'TND'
  | 'DZD'
  | 'LBP'
  | 'LYD'
  | 'OMR'
  | 'BHD'
  | 'SYP'
  | 'BRL'
  | 'EUR';

export interface Settings {
  appName: string;
  ownerName: string;
  currency: CurrencyCode;
  hasDemoData: boolean;
  onboarded: boolean;
}

export interface LedgerData {
  version: number;
  updatedAt: string;
  settings: Settings;
  categories: Category[];
  accounts: Account[];
  transactions: Transaction[];
  transfers: Transfer[];
  recurring: RecurringRule[];
  debts: Debt[];
}

export const CURRENCIES: Record<CurrencyCode, { label: string; symbol: string }> = {
  EGP: { label: 'جنيه مصري', symbol: 'ج.م' },
  SAR: { label: 'ريال سعودي', symbol: 'ر.س' },
  AED: { label: 'درهم إماراتي', symbol: 'د.إ' },
  KWD: { label: 'دينار كويتي', symbol: 'د.ك' },
  QAR: { label: 'ريال قطري', symbol: 'ر.ق' },
  BHD: { label: 'دينار بحريني', symbol: 'د.ب' },
  OMR: { label: 'ريال عماني', symbol: 'ر.ع' },
  JOD: { label: 'دينار أردني', symbol: 'د.أ' },
  MAD: { label: 'درهم مغربي', symbol: 'د.م' },
  TND: { label: 'دينار تونسي', symbol: 'د.ت' },
  DZD: { label: 'دينار جزائري', symbol: 'د.ج' },
  LYD: { label: 'دينار ليبي', symbol: 'د.ل' },
  SDG: { label: 'جنيه سوداني', symbol: 'ج.س' },
  SYP: { label: 'ليرة سورية', symbol: 'ل.س' },
  LBP: { label: 'ليرة لبنانية', symbol: 'ل.ل' },
  IQD: { label: 'دينار عراقي', symbol: 'د.ع' },
  YER: { label: 'ريال يمني', symbol: 'ر.ي' },
  USD: { label: 'دولار أمريكي', symbol: '$' },
  BRL: { label: 'ريال برازيلي', symbol: 'R$' },
  EUR: { label: 'يورو', symbol: '€' },
};

export const CURRENCY_ORDER: CurrencyCode[] = [
  'EGP',
  'SDG',
  'SAR',
  'AED',
  'KWD',
  'QAR',
  'BHD',
  'OMR',
  'JOD',
  'MAD',
  'TND',
  'DZD',
  'LYD',
  'SYP',
  'LBP',
  'IQD',
  'YER',
  'USD',
  'EUR',
  'BRL',
];

/** Region/locale → currency used for the very first run (no stored ledger yet). */
const REGION_CURRENCY: Record<string, CurrencyCode> = {
  BR: 'BRL',
  PT: 'EUR',
  SA: 'SAR',
  AE: 'AED',
  EG: 'EGP',
  KW: 'KWD',
  QA: 'QAR',
  BH: 'BHD',
  OM: 'OMR',
  JO: 'JOD',
  MA: 'MAD',
  TN: 'TND',
  DZ: 'DZD',
  LY: 'LYD',
  SD: 'SDG',
  SY: 'SYP',
  LB: 'LBP',
  IQ: 'IQD',
  YE: 'YER',
  US: 'USD',
};

const EURO_REGIONS = new Set([
  'DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'AT', 'IE', 'FI', 'GR', 'PT', 'SK', 'SI', 'LT', 'LV',
  'EE', 'LU', 'MT', 'CY', 'HR',
]);

/** Timezone prefix → region, used when the browser locale has no usable region. */
const TIMEZONE_CURRENCY: { test: RegExp; currency: CurrencyCode }[] = [
  { test: /^America\/(Sao_Paulo|Bahia|Fortaleza|Recife|Manaus|Belem|Cuiaba|Campo_Grande|Rio_Branco|Porto_Velho|Boa_Vista|Macapa|Santarem|Araguaina|Maceio|Noronha)$/i, currency: 'BRL' },
  { test: /^Asia\/(Riyadh|Jeddah)$/i, currency: 'SAR' },
  { test: /^Asia\/(Dubai|Muscat)$/i, currency: 'AED' },
  { test: /^Africa\/(Cairo)$/i, currency: 'EGP' },
  { test: /^Asia\/(Kuwait)$/i, currency: 'KWD' },
  { test: /^Asia\/(Qatar)$/i, currency: 'QAR' },
  { test: /^Asia\/(Bahrain)$/i, currency: 'BHD' },
  { test: /^Asia\/(Amman)$/i, currency: 'JOD' },
  { test: /^Africa\/(Casablanca|El_Aaiun)$/i, currency: 'MAD' },
  { test: /^Africa\/(Tunis)$/i, currency: 'TND' },
  { test: /^Africa\/(Algiers)$/i, currency: 'DZD' },
  { test: /^Africa\/(Tripoli)$/i, currency: 'LYD' },
  { test: /^Africa\/(Khartoum)$/i, currency: 'SDG' },
  { test: /^Asia\/(Damascus)$/i, currency: 'SYP' },
  { test: /^Asia\/(Beirut)$/i, currency: 'LBP' },
  { test: /^Asia\/(Baghdad)$/i, currency: 'IQD' },
  { test: /^Asia\/(Aden|Sanaa)$/i, currency: 'YER' },
  { test: /^Europe\//i, currency: 'EUR' },
];

/** Brazilian time zones — a visitor running inside Brazil defaults to the Real. */
const BRAZIL_TIMEZONE =
  /^America\/(Sao_Paulo|Bahia|Fortaleza|Recife|Manaus|Belem|Cuiaba|Campo_Grande|Rio_Branco|Porto_Velho|Boa_Vista|Macapa|Santarem|Araguaina|Maceio|Noronha)$/i;

/**
 * Best-effort currency for a first-time visitor based on the browser locale
 * and time zone. Falls back to USD, and the user can always change it later.
 */
export function detectCurrency(): CurrencyCode {
  // The time zone wins when the visitor is physically in Brazil: a browser whose
  // language is not pt-BR (or carries no region) should still default to BRL
  // instead of a neighbouring currency such as AED.
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
    if (zone.startsWith('America/') && BRAZIL_TIMEZONE.test(zone)) return 'BRL';
  } catch {
    /* Intl unavailable */
  }

  if (typeof navigator !== 'undefined') {
    const locales = [navigator.language, ...(navigator.languages ?? [])].filter(Boolean);
    for (const locale of locales) {
      const region = locale.split(/[-_]/)[1]?.toUpperCase();
      if (!region) continue;
      if (EURO_REGIONS.has(region)) return 'EUR';
      const mapped = REGION_CURRENCY[region];
      if (mapped) return mapped;
    }
  }

  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
    const match = TIMEZONE_CURRENCY.find((item) => item.test.test(zone));
    if (match) return match.currency;
  } catch {
    /* Intl unavailable */
  }

  return 'USD';
}

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: 'نقدًا',
  card: 'بطاقة',
  wallet: 'محفظة إلكترونية',
};

export const ACCOUNT_LABELS: Record<AccountKind, string> = {
  bank: 'حساب بنكي',
  cash: 'نقدي',
  wallet: 'محفظة إلكترونية',
  savings: 'مدخرات',
};

export const DEBT_KIND_LABELS: Record<DebtKind, string> = {
  debt: 'دين',
  loan: 'قرض',
  advance: 'سلفة',
  agreement: 'اتفاق',
  other: 'أخرى',
};

export const AR_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

const AR_WEEKDAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

const PAD = (n: number) => String(n).padStart(2, '0');

export function toIso(date: Date): string {
  return `${date.getFullYear()}-${PAD(date.getMonth() + 1)}-${PAD(date.getDate())}`;
}

export function todayIso(): string {
  return toIso(new Date());
}

export function monthKeyOf(date: string | Date): string {
  if (typeof date === 'string') return date.slice(0, 7);
  return `${date.getFullYear()}-${PAD(date.getMonth() + 1)}`;
}

export function monthLabel(key: string): string {
  const [year, month] = key.split('-').map(Number);
  return `${AR_MONTHS[month - 1]} ${year}`;
}

export function shiftMonth(key: string, delta: number): string {
  const [year, month] = key.split('-').map(Number);
  const d = new Date(year, month - 1 + delta, 1);
  return `${d.getFullYear()}-${PAD(d.getMonth() + 1)}`;
}

export function monthDiff(from: string, to: string): number {
  const [fy, fm] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

export function daysInMonth(key: string): number {
  const [year, month] = key.split('-').map(Number);
  return new Date(year, month, 0).getDate();
}

export function dayLabel(iso: string): string {
  const today = todayIso();
  if (iso === today) return 'اليوم';
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (iso === toIso(yesterday)) return 'أمس';
  const d = new Date(`${iso}T12:00:00`);
  return `${AR_WEEKDAYS[d.getDay()]} ${d.getDate()} ${AR_MONTHS[d.getMonth()]}`;
}

export function shortDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  return `${d.getDate()} ${AR_MONTHS[d.getMonth()]}`;
}

export function formatNumber(value: number, decimals = false): string {
  return Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  });
}

export function formatMoney(
  value: number,
  currency: CurrencyCode,
  options: { sign?: boolean; decimals?: boolean } = {},
): string {
  const { sign = false, decimals = false } = options;
  const body = formatNumber(value, decimals);
  const marker = sign ? (value < 0 ? '−' : '+') : value < 0 ? '−' : '';
  return `${marker}${body} ${CURRENCIES[currency].symbol}`;
}

export function createId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function sanitizeAmount(raw: string): number {
  const cleaned = raw.replace(/[^\d.]/g, '');
  const value = Number.parseFloat(cleaned);
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
}

export function percentileTone(ratio: number): 'safe' | 'warn' | 'over' {
  if (ratio > 1) return 'over';
  if (ratio >= 0.85) return 'warn';
  return 'safe';
}

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat_food', name: 'طعام وشرب', type: 'expense', icon: 'utensils', color: '#C2563C', budget: 6000 },
  { id: 'cat_transport', name: 'مواصلات', type: 'expense', icon: 'bus', color: '#3E6F8E', budget: 1800 },
  { id: 'cat_home', name: 'سكن وإيجار', type: 'expense', icon: 'home', color: '#145043', budget: 4500 },
  { id: 'cat_bills', name: 'فواتير ومرافق', type: 'expense', icon: 'receipt', color: '#C08A2E', budget: 2200 },
  { id: 'cat_telecom', name: 'اتصالات وإنترنت', type: 'expense', icon: 'wifi', color: '#2C7A8C', budget: 900 },
  { id: 'cat_health', name: 'صحة', type: 'expense', icon: 'heart', color: '#B2483A', budget: 1000 },
  { id: 'cat_education', name: 'تعليم', type: 'expense', icon: 'graduation', color: '#4A7C59', budget: null },
  { id: 'cat_loans', name: 'أقساط وقروض', type: 'expense', icon: 'landmark', color: '#4A5D8A', budget: null },
  { id: 'cat_fun', name: 'ترفيه وخروج', type: 'expense', icon: 'popcorn', color: '#8A5A9B', budget: 1200 },
  { id: 'cat_clothes', name: 'ملابس', type: 'expense', icon: 'shirt', color: '#A9713F', budget: 800 },
  { id: 'cat_gifts', name: 'هدايا وصدقات', type: 'expense', icon: 'gift', color: '#2F7D5F', budget: 500 },
  { id: 'cat_other', name: 'أخرى', type: 'expense', icon: 'dots', color: '#6B7A75', budget: 700 },
  { id: 'cat_salary', name: 'راتب', type: 'income', icon: 'wallet', color: '#145043', budget: null },
  { id: 'cat_freelance', name: 'عمل حر', type: 'income', icon: 'laptop', color: '#3E6F8E', budget: null },
  { id: 'cat_extra', name: 'دخل إضافي', type: 'income', icon: 'trending', color: '#2F7D5F', budget: null },
];

/**
 * Income category used for automatic opening-balance movements: prefers the
 * default «دخل إضافي», then falls back to the first income category available.
 */
export function openingIncomeCategoryId(categories: Category[]): string | null {
  return (
    categories.find((category) => category.id === 'cat_extra' && category.type === 'income')?.id ??
    categories.find((category) => category.type === 'income')?.id ??
    null
  );
}

export const DEFAULT_ACCOUNTS: Account[] = [
  {
    id: 'acc_cash',
    name: 'نقدي',
    kind: 'cash',
    openingBalance: 0,
    color: '#145043',
    note: 'المصروف اليومي',
  },
  {
    id: 'acc_bank',
    name: 'الحساب البنكي',
    kind: 'bank',
    openingBalance: 0,
    color: '#3E6F8E',
    note: 'الراتب والأقساط',
  },
];

export const DEFAULT_SETTINGS: Settings = {
  appName: 'ميزان',
  ownerName: '',
  currency: 'EGP',
  hasDemoData: false,
  onboarded: false,
};

export const EMPTY_LEDGER: LedgerData = {
  version: 3,
  updatedAt: new Date(0).toISOString(),
  settings: DEFAULT_SETTINGS,
  categories: DEFAULT_CATEGORIES,
  accounts: DEFAULT_ACCOUNTS,
  transactions: [],
  transfers: [],
  recurring: [],
  debts: [],
};