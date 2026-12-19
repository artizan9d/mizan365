import { getActiveLang, isolateLtr, translate, type MessageKey } from '@/i18n';

export type TxType = 'income' | 'expense';
export type PaymentMethod = 'cash' | 'card' | 'wallet';
export type AccountKind = 'bank' | 'cash' | 'wallet' | 'savings' | 'credit';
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
  customName?: boolean;
  id: string;
  name: string;
  kind: AccountKind;
  openingBalance: number;
  color: string;
  note: string;
  /** Whether the account's balance counts towards the grand total (default true). */
  includeInTotal?: boolean;
  /** Credit cards: day of month (1-31) the monthly statement closes, e.g. 25. */
  statementClosingDay?: number;
  /** Credit cards: day of month (1-31) the statement payment is due, e.g. 4. */
  statementDueDay?: number;
  /** Credit cards: total credit limit, used to display the utilisation ratio. */
  creditLimit?: number;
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
  /** A statement total dated on its due date, not a new purchase. */
  cardStatement?: boolean;
  /** Marked as important by the user: highlighted in lists and included in email alerts. */
  isImportant?: boolean;
  /** Ask for an email reminder on the due date. */
  remindByEmail?: boolean;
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
  /** Ledger movement booked automatically for this payment (income/expense). */
  movementId?: string | null;
}

export interface Debt {
  id: string;
  counterparty: string;
  direction: DebtDirection;
  kind: DebtKind;
  amount: number;
  /** Planned number of instalments; 1 means a single payment. */
  installments: number;
  /** When explicitly selected, dueDate is the first instalment date. */
  monthlySchedule?: boolean;
  /** Id of the ledger transaction created alongside this commitment, if any. */
  movementId?: string | null;
  startDate: string;
  dueDate: string | null;
  note: string;
  payments: DebtPayment[];
}

/** How often a bill comes due. */
export type BillFrequency = 'monthly' | 'yearly' | 'once';

/** A single recorded settlement of a bill for one period. */
export interface BillPayment {
  id: string;
  /** Month the payment settles, e.g. "2026-12". */
  periodKey: string;
  amount: number;
  paidDate: string;
  accountId: string;
  /** Id of the expense movement created alongside this payment, when any. */
  transactionId?: string | null;
}

export interface Bill {
  id: string;
  name: string;
  /** Default (estimated) amount due every period. */
  amount: number;
  /** Day of month (1-31) a monthly bill comes due. */
  dueDay: number;
  categoryId: string;
  /** Account suggested when paying; optional. */
  defaultAccountId?: string;
  frequency: BillFrequency;
  /** Full due date (YYYY-MM-DD) for yearly and one-time bills. */
  dueDate?: string | null;
  active: boolean;
  payments: BillPayment[];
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

export interface AlertTypes {
  /** Recurring bills, scheduled movements and credit card statements. */
  recurringBills: boolean;
  /** Debts owed to the user (money to collect). */
  debtReceivable: boolean;
  /** Debts and commitments the user has to pay. */
  debtPayable: boolean;
  /** Movements flagged as important / remind by email. */
  importantItems: boolean;
}

export interface AlertSettings {
  enabled: boolean;
  /** Recipient address; defaults to the signed-in Google account email. */
  email: string;
  /** Days before the due date to remind (0 = same day, 1 = day before, 3 = 3 days before). */
  leadDays: number[];
  types: AlertTypes;
  /** App language used to compose the email. */
  lang?: string;
}

export interface SavingsGoal {
  id: string;
  name: string;
  target: number;
  saved: number;
  deadline: string;
}

export interface Settings {
  goals?: SavingsGoal[];
  calendarLeadDays?: number;
  appName: string;
  ownerName: string;
  currency: CurrencyCode;
  hasDemoData: boolean;
  onboarded: boolean;
  alerts: AlertSettings;
}

export const DEFAULT_ALERT_TYPES: AlertTypes = {
  recurringBills: true,
  debtReceivable: true,
  debtPayable: true,
  importantItems: true,
};

export const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  enabled: false,
  email: '',
  leadDays: [0, 1, 3],
  types: DEFAULT_ALERT_TYPES,
};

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
  bills: Bill[];
}

export const CURRENCIES: Record<CurrencyCode, { readonly label: string; symbol: string }> = {
  EGP: { get label() { return translate('ledger.currency.EGP'); }, symbol: 'ج.م' },
  SAR: { get label() { return translate('ledger.currency.SAR'); }, symbol: 'ر.س' },
  AED: { get label() { return translate('ledger.currency.AED'); }, symbol: 'د.إ' },
  KWD: { get label() { return translate('ledger.currency.KWD'); }, symbol: 'د.ك' },
  QAR: { get label() { return translate('ledger.currency.QAR'); }, symbol: 'ر.ق' },
  BHD: { get label() { return translate('ledger.currency.BHD'); }, symbol: 'د.ب' },
  OMR: { get label() { return translate('ledger.currency.OMR'); }, symbol: 'ر.ع' },
  JOD: { get label() { return translate('ledger.currency.JOD'); }, symbol: 'د.أ' },
  MAD: { get label() { return translate('ledger.currency.MAD'); }, symbol: 'د.م' },
  TND: { get label() { return translate('ledger.currency.TND'); }, symbol: 'د.ت' },
  DZD: { get label() { return translate('ledger.currency.DZD'); }, symbol: 'د.ج' },
  LYD: { get label() { return translate('ledger.currency.LYD'); }, symbol: 'د.ل' },
  SDG: { get label() { return translate('ledger.currency.SDG'); }, symbol: 'ج.س' },
  SYP: { get label() { return translate('ledger.currency.SYP'); }, symbol: 'ل.س' },
  LBP: { get label() { return translate('ledger.currency.LBP'); }, symbol: 'ل.ل' },
  IQD: { get label() { return translate('ledger.currency.IQD'); }, symbol: 'د.ع' },
  YER: { get label() { return translate('ledger.currency.YER'); }, symbol: 'ر.ي' },
  USD: { get label() { return translate('ledger.currency.USD'); }, symbol: '$' },
  BRL: { get label() { return translate('ledger.currency.BRL'); }, symbol: 'R$' },
  EUR: { get label() { return translate('ledger.currency.EUR'); }, symbol: '€' },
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
  get cash() {
    return translate('ledger.payment.cash');
  },
  get card() {
    return translate('ledger.payment.card');
  },
  get wallet() {
    return translate('ledger.payment.wallet');
  },
};

export const ACCOUNT_LABELS: Record<AccountKind, string> = {
  get bank() {
    return translate('ledger.accountKind.bank');
  },
  get cash() {
    return translate('ledger.accountKind.cash');
  },
  get wallet() {
    return translate('ledger.accountKind.wallet');
  },
  get savings() {
    return translate('ledger.accountKind.savings');
  },
  get credit() {
    return translate('ledger.accountKind.credit');
  },
};

export const DEBT_KIND_LABELS: Record<DebtKind, string> = {
  get debt() {
    return translate('ledger.debtKind.debt');
  },
  get loan() {
    return translate('ledger.debtKind.loan');
  },
  get advance() {
    return translate('ledger.debtKind.advance');
  },
  get agreement() {
    return translate('ledger.debtKind.agreement');
  },
  get other() {
    return translate('ledger.debtKind.other');
  },
};

export const BILL_FREQUENCY_LABELS: Record<BillFrequency, string> = {
  get monthly() {
    return translate('bills.freqMonthly');
  },
  get yearly() {
    return translate('bills.freqYearly');
  },
  get once() {
    return translate('bills.freqOnce');
  },
};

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
  try {
    return new Intl.DateTimeFormat(getActiveLang(), {
      month: 'long',
      year: 'numeric',
    }).format(new Date(year, month - 1, 1));
  } catch {
    return key;
  }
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
  if (iso === today) return translate('common.today');
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (iso === toIso(yesterday)) return translate('common.yesterday');
  try {
    return new Intl.DateTimeFormat(getActiveLang(), {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date(`${iso}T12:00:00`));
  } catch {
    return iso;
  }
}

export function shortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(getActiveLang(), {
      day: 'numeric',
      month: 'short',
    }).format(new Date(`${iso}T12:00:00`));
  } catch {
    return iso;
  }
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
  return isolateLtr(`${marker}${body} ${CURRENCIES[currency].symbol}`);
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
  { id: 'cat_food', get name() { return translate('ledger.category.food'); }, type: 'expense', icon: 'utensils', color: '#C2563C', budget: 6000 },
  { id: 'cat_transport', get name() { return translate('ledger.category.transport'); }, type: 'expense', icon: 'bus', color: '#3E6F8E', budget: 1800 },
  { id: 'cat_home', get name() { return translate('ledger.category.home'); }, type: 'expense', icon: 'home', color: '#145043', budget: 4500 },
  { id: 'cat_bills', get name() { return translate('ledger.category.bills'); }, type: 'expense', icon: 'receipt', color: '#C08A2E', budget: 2200 },
  { id: 'cat_telecom', get name() { return translate('ledger.category.telecom'); }, type: 'expense', icon: 'wifi', color: '#2C7A8C', budget: 900 },
  { id: 'cat_health', get name() { return translate('ledger.category.health'); }, type: 'expense', icon: 'heart', color: '#B2483A', budget: 1000 },
  { id: 'cat_education', get name() { return translate('ledger.category.education'); }, type: 'expense', icon: 'graduation', color: '#4A7C59', budget: null },
  { id: 'cat_loans', get name() { return translate('ledger.category.loans'); }, type: 'expense', icon: 'landmark', color: '#4A5D8A', budget: null },
  { id: 'cat_fun', get name() { return translate('ledger.category.fun'); }, type: 'expense', icon: 'popcorn', color: '#8A5A9B', budget: 1200 },
  { id: 'cat_clothes', get name() { return translate('ledger.category.clothes'); }, type: 'expense', icon: 'shirt', color: '#A9713F', budget: 800 },
  { id: 'cat_gifts', get name() { return translate('ledger.category.gifts'); }, type: 'expense', icon: 'gift', color: '#2F7D5F', budget: 500 },
  { id: 'cat_other', get name() { return translate('ledger.category.other'); }, type: 'expense', icon: 'dots', color: '#6B7A75', budget: 700 },
  { id: 'cat_salary', get name() { return translate('ledger.category.salary'); }, type: 'income', icon: 'wallet', color: '#145043', budget: null },
  { id: 'cat_freelance', get name() { return translate('ledger.category.freelance'); }, type: 'income', icon: 'laptop', color: '#3E6F8E', budget: null },
  { id: 'cat_extra', get name() { return translate('ledger.category.extra'); }, type: 'income', icon: 'trending', color: '#2F7D5F', budget: null },
];

export const DEFAULT_CATEGORY_IDS = DEFAULT_CATEGORIES.map((category) => category.id);

/** Translation key of every built-in category, keyed by its stable id. */
const CATEGORY_KEY_BY_ID: Record<string, MessageKey> = {
  cat_food: 'ledger.category.food',
  cat_transport: 'ledger.category.transport',
  cat_home: 'ledger.category.home',
  cat_bills: 'ledger.category.bills',
  cat_telecom: 'ledger.category.telecom',
  cat_health: 'ledger.category.health',
  cat_education: 'ledger.category.education',
  cat_loans: 'ledger.category.loans',
  cat_fun: 'ledger.category.fun',
  cat_clothes: 'ledger.category.clothes',
  cat_gifts: 'ledger.category.gifts',
  cat_other: 'ledger.category.other',
  cat_salary: 'ledger.category.salary',
  cat_freelance: 'ledger.category.freelance',
  cat_extra: 'ledger.category.extra',
};

/**
 * Known default category names (current + legacy variants) that were stored as
 * plain text before categories became translatable. Matching them by name lets
 * older ledgers show a translated label even when their ids are not the ones
 * used today. Anything not listed here is treated as a custom category and
 * keeps the name the user typed.
 */
const CATEGORY_KEY_BY_NAME: Record<string, MessageKey> = {
  'طعام وشرب': 'ledger.category.food',
  'طعام': 'ledger.category.food',
  'طعام وشراب': 'ledger.category.food',
  'مطاعم': 'ledger.category.food',
  'أكل': 'ledger.category.food',
  'مواصلات': 'ledger.category.transport',
  'نقل': 'ledger.category.transport',
  'بنزين': 'ledger.category.transport',
  'سكن وإيجار': 'ledger.category.home',
  'سكن': 'ledger.category.home',
  'إيجار': 'ledger.category.home',
  'منزل': 'ledger.category.home',
  'فواتير ومرافق': 'ledger.category.bills',
  'فواتير': 'ledger.category.bills',
  'مرافق': 'ledger.category.bills',
  'اتصالات وإنترنت': 'ledger.category.telecom',
  'اتصالات': 'ledger.category.telecom',
  'إنترنت': 'ledger.category.telecom',
  'صحة': 'ledger.category.health',
  'علاج': 'ledger.category.health',
  'تعليم': 'ledger.category.education',
  'دراسة': 'ledger.category.education',
  'أقساط وقروض': 'ledger.category.loans',
  'قروض': 'ledger.category.loans',
  'أقساط': 'ledger.category.loans',
  'ترفيه وخروج': 'ledger.category.fun',
  'ترفيه': 'ledger.category.fun',
  'ملابس': 'ledger.category.clothes',
  'لبس': 'ledger.category.clothes',
  'هدايا وصدقات': 'ledger.category.gifts',
  'هدايا': 'ledger.category.gifts',
  'صدقات': 'ledger.category.gifts',
  'أخرى': 'ledger.category.other',
  'اخرى': 'ledger.category.other',
  'متنوع': 'ledger.category.other',
  'راتب': 'ledger.category.salary',
  'رواتب': 'ledger.category.salary',
  'عمل حر': 'ledger.category.freelance',
  'دخل إضافي': 'ledger.category.extra',
  'إيرادات أخرى': 'ledger.category.extra',
  'ضرائب': 'ledger.category.taxes',
  'ضرائب ورسوم': 'ledger.category.taxes',
  'تسوق': 'ledger.category.shopping',
  'مشتريات': 'ledger.category.shopping',
  'استثمار': 'ledger.category.investment',
  'استثمارات': 'ledger.category.investment',
  'food and drink': 'ledger.category.food',
  'food': 'ledger.category.food',
  'transport': 'ledger.category.transport',
  'housing and rent': 'ledger.category.home',
  'bills and utilities': 'ledger.category.bills',
  'telecom and internet': 'ledger.category.telecom',
  'health': 'ledger.category.health',
  'education': 'ledger.category.education',
  'instalments and loans': 'ledger.category.loans',
  'leisure and outings': 'ledger.category.fun',
  'clothing': 'ledger.category.clothes',
  'gifts and charity': 'ledger.category.gifts',
  'other': 'ledger.category.other',
  'salary': 'ledger.category.salary',
  'freelance': 'ledger.category.freelance',
  'extra income': 'ledger.category.extra',
  'taxes': 'ledger.category.taxes',
  'shopping': 'ledger.category.shopping',
  'investment': 'ledger.category.investment',
  'investments': 'ledger.category.investment',
};

/** Trimmed, diacritic-free, unified-letter form used for alias matching. */
function normalizeLabel(value: string): string {
  return value
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const CATEGORY_KEY_BY_NORMALIZED_NAME: Record<string, MessageKey> = Object.fromEntries(
  Object.entries(CATEGORY_KEY_BY_NAME).map(([name, key]) => [normalizeLabel(name), key]),
);

/**
 * Readable name of a category in the active language. Built-in categories are
 * recognised by their stable id or by a known default name and translated;
 * custom categories keep the exact name the user typed.
 */
export function getCategoryDisplayName(
  category: Category | string | null | undefined,
  fallbackKey: MessageKey = 'common.uncategorized',
): string {
  if (!category) return translate(fallbackKey);
  const id = typeof category === 'string' ? '' : category.id;
  const name = (typeof category === 'string' ? category : category.name).trim();
  const key = CATEGORY_KEY_BY_ID[id] ?? CATEGORY_KEY_BY_NORMALIZED_NAME[normalizeLabel(name)];
  return key ? translate(key) : name;
}

/**
 * Income category used for automatic opening-balance movements: prefers the
 * default extra-income category, then falls back to the first income category.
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
    get name() {
      return translate('ledger.defaultAccount.cashName');
    },
    kind: 'cash',
    openingBalance: 0,
    color: '#145043',
    get note() {
      return translate('ledger.defaultAccount.cashNote');
    },
  },
  {
    id: 'acc_bank',
    get name() {
      return translate('ledger.defaultAccount.bankName');
    },
    kind: 'bank',
    openingBalance: 0,
    color: '#3E6F8E',
    get note() {
      return translate('ledger.defaultAccount.bankNote');
    },
  },
];

/** Translation key of every built-in account, keyed by its stable id. */
const ACCOUNT_KEY_BY_ID: Record<string, MessageKey> = {
  acc_cash: 'ledger.defaultAccount.cashName',
  acc_bank: 'ledger.defaultAccount.bankName',
};

/** Known default account names stored before accounts became translatable. */
const ACCOUNT_KEY_BY_NAME: Record<string, MessageKey> = {
  'نقدي': 'ledger.defaultAccount.cashName',
  'نقدية': 'ledger.defaultAccount.cashName',
  'كاش': 'ledger.defaultAccount.cashName',
  'cash': 'ledger.defaultAccount.cashName',
  'الحساب البنكي': 'ledger.defaultAccount.bankName',
  'حساب بنكي': 'ledger.defaultAccount.bankName',
  'بنك': 'ledger.defaultAccount.bankName',
  'bank': 'ledger.defaultAccount.bankName',
  'bank account': 'ledger.defaultAccount.bankName',
};

const ACCOUNT_KEY_BY_NORMALIZED_NAME: Record<string, MessageKey> = Object.fromEntries(
  Object.entries(ACCOUNT_KEY_BY_NAME).map(([name, key]) => [normalizeLabel(name), key]),
);

/**
 * Readable name of an account in the active language. The built-in accounts are
 * recognised by id or by their known default name; custom accounts keep the
 * exact name the user typed.
 */
export function getAccountDisplayName(
  account: Account | string | null | undefined,
  fallbackKey: MessageKey = 'common.uncategorized',
): string {
  if (!account) return translate(fallbackKey);
  const id = typeof account === 'string' ? '' : account.id;
  const name = (typeof account === 'string' ? account : account.name).trim();
  if (typeof account !== "string" && account.customName) return name;
  const key = ACCOUNT_KEY_BY_ID[id] ?? ACCOUNT_KEY_BY_NORMALIZED_NAME[normalizeLabel(name)];
  return key ? translate(key) : name;
}

export const DEFAULT_SETTINGS: Settings = {
  get appName() {
    return translate('common.appDefaultName');
  },
  ownerName: '',
  currency: 'EGP',
  hasDemoData: false,
  onboarded: false,
  alerts: DEFAULT_ALERT_SETTINGS,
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
  bills: [],
};