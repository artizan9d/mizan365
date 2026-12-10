import {
  AR_MONTHS,
  DEFAULT_CATEGORIES,
  monthKeyOf,
  todayIso,
  type Category,
  type RecurringRule,
  type Transaction,
  type TxType,
} from './ledger';
import { recurringTransactionId } from './recurring';

interface Blueprint {
  categoryId: string;
  type: TxType;
  note: string;
  min: number;
  max: number;
  accountId: string;
  perMonth: number;
}

const BLUEPRINTS: Blueprint[] = [
  { categoryId: 'cat_salary', type: 'income', note: 'الراتب الشهري', min: 14500, max: 14500, accountId: 'acc_bank', perMonth: 1 },
  { categoryId: 'cat_freelance', type: 'income', note: 'مشروع تصميم', min: 1200, max: 3800, accountId: 'acc_bank', perMonth: 1 },
  { categoryId: 'cat_loans', type: 'expense', note: 'قسط القرض الشخصي', min: 850, max: 850, accountId: 'acc_bank', perMonth: 1 },
  { categoryId: 'cat_home', type: 'expense', note: 'إيجار الشقة', min: 4200, max: 4200, accountId: 'acc_cash', perMonth: 1 },
  { categoryId: 'cat_food', type: 'expense', note: 'بقالة الأسبوع', min: 380, max: 720, accountId: 'acc_cash', perMonth: 3 },
  { categoryId: 'cat_food', type: 'expense', note: 'غداء خارج المنزل', min: 70, max: 180, accountId: 'acc_cash', perMonth: 4 },
  { categoryId: 'cat_transport', type: 'expense', note: 'بنزين', min: 220, max: 400, accountId: 'acc_bank', perMonth: 2 },
  { categoryId: 'cat_transport', type: 'expense', note: 'مشاوير ومواصلات', min: 45, max: 130, accountId: 'acc_cash', perMonth: 3 },
  { categoryId: 'cat_bills', type: 'expense', note: 'فاتورة الكهرباء', min: 260, max: 430, accountId: 'acc_bank', perMonth: 1 },
  { categoryId: 'cat_bills', type: 'expense', note: 'الإنترنت', min: 180, max: 180, accountId: 'acc_bank', perMonth: 1 },
  { categoryId: 'cat_health', type: 'expense', note: 'دواء من الصيدلية', min: 60, max: 240, accountId: 'acc_cash', perMonth: 1 },
  { categoryId: 'cat_fun', type: 'expense', note: 'خروجة مع الأصدقاء', min: 120, max: 350, accountId: 'acc_cash', perMonth: 2 },
  { categoryId: 'cat_clothes', type: 'expense', note: 'ملابس', min: 250, max: 650, accountId: 'acc_bank', perMonth: 1 },
  { categoryId: 'cat_gifts', type: 'expense', note: 'هدية عائلية', min: 100, max: 300, accountId: 'acc_cash', perMonth: 1 },
];

function round(value: number): number {
  return Math.round(value / 5) * 5;
}

export function buildDemoTransactions(monthsBack = 6): Transaction[] {
  const result: Transaction[] = [];
  const today = todayIso();
  const [year, month, day] = today.split('-').map(Number);

  for (let offset = monthsBack - 1; offset >= 0; offset -= 1) {
    const cursor = new Date(year, month - 1 - offset, 1);
    const days = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
    const maxDay = offset === 0 ? Math.min(day, days) : days;
    let counter = 0;

    BLUEPRINTS.forEach((bp) => {
      for (let i = 0; i < bp.perMonth; i += 1) {
        counter += 1;
        const spread = Math.max(Math.floor(maxDay / (bp.perMonth + 1)), 1);
        const dayOfMonth = Math.min(Math.max(spread * (i + 1) + (counter % 3) - 1, 1), maxDay);
        if (dayOfMonth > maxDay) continue;
        const value = round(bp.min + Math.random() * (bp.max - bp.min));
        result.push({
          id: `demo_${cursor.getFullYear()}${cursor.getMonth()}_${counter}`,
          type: bp.type,
          amount: value,
          categoryId: bp.categoryId,
          accountId: bp.accountId,
          date: `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(
            dayOfMonth,
          ).padStart(2, '0')}`,
          note: bp.note,
        });
      }
    });
  }

  return result.sort((a, b) => a.date.localeCompare(b.date));
}

export function buildDemoRecurring(): RecurringRule[] {
  const startMonth = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 6);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  })();

  return [
    {
      id: 'rec_demo_rent',
      type: 'expense',
      amount: 4200,
      categoryId: 'cat_home',
      accountId: 'acc_cash',
      note: 'إيجار الشقة',
      intervalMonths: 1,
      dayOfMonth: 1,
      startMonth,
      occurrences: null,
      active: true,
    },
    {
      id: 'rec_demo_internet',
      type: 'expense',
      amount: 180,
      categoryId: 'cat_bills',
      accountId: 'acc_bank',
      note: 'اشتراك الإنترنت',
      intervalMonths: 1,
      dayOfMonth: 5,
      startMonth,
      occurrences: null,
      active: true,
    },
    {
      id: 'rec_demo_installment',
      type: 'expense',
      amount: 850,
      categoryId: 'cat_loans',
      accountId: 'acc_bank',
      note: 'قسط القرض الشخصي',
      intervalMonths: 1,
      dayOfMonth: 12,
      startMonth,
      occurrences: 18,
      active: true,
    },
    {
      id: 'rec_demo_school',
      type: 'expense',
      amount: 2400,
      categoryId: 'cat_education',
      accountId: 'acc_bank',
      note: 'مصاريف مدرسة (كل 3 أشهر)',
      intervalMonths: 3,
      dayOfMonth: 20,
      startMonth,
      occurrences: null,
      active: true,
    },
  ];
}

export function demoLedgerPayload() {
  const transactions = buildDemoTransactions(6);
  const recurring = buildDemoRecurring();
  const today = todayIso();
  const seeded: Transaction[] = [...transactions];

  recurring.forEach((rule) => {
    // Keep the demo consistent: mark this month's occurrences as generated rows.
    const key = monthKeyOf(today);
    const day = Math.min(rule.dayOfMonth, 28);
    const iso = `${key}-${String(day).padStart(2, '0')}`;
    if (iso > today) return;
    const id = recurringTransactionId(rule.id, iso);
    if (seeded.some((tx) => tx.id === id)) return;
    seeded.push({
      id,
      type: rule.type,
      amount: rule.amount,
      categoryId: rule.categoryId,
      accountId: rule.accountId,
      date: iso,
      note: rule.note,
    });
  });

  return { transactions: seeded, recurring };
}

export function demoMonthName(key: string): string {
  const [, m] = key.split('-').map(Number);
  return AR_MONTHS[m - 1] ?? key;
}

export function categoryName(categories: Category[], id: string): string {
  return categories.find((c) => c.id === id)?.name ?? DEFAULT_CATEGORIES[0].name;
}