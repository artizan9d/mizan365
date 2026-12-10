import { CURRENCIES, shortDate, type CurrencyCode } from './ledger';
import type { StatementEntry, StatementResult } from './statement';

/** Data model for the printable statement preview rendered inside the app. */
export interface StatementPdfMeta {
  accountName: string;
  rangeLabel: string;
  filterLabel: string;
  currency: CurrencyCode;
  appName?: string;
  appUrl?: string;
}

export interface StatementPdfRow {
  id: string;
  date: string;
  label: string;
  detail: string;
  kind: StatementEntry['kind'];
  amount: number;
  balance: number;
}

export interface StatementPdfPage {
  number: number;
  rows: StatementPdfRow[];
}

export interface StatementPdfModel {
  appName: string;
  appUrl: string;
  accountName: string;
  currencyLabel: string;
  currency: CurrencyCode;
  rangeLabel: string;
  filterLabel: string;
  issueDate: string;
  pages: StatementPdfPage[];
  opening: number;
  inflow: number;
  outflow: number;
  closing: number;
  count: number;
}

/** Rows per A4 sheet; the print CSS keeps every row intact across pages. */
export const ROWS_PER_PAGE = 12;

export const KIND_LABELS: Record<StatementEntry['kind'], string> = {
  income: 'دخل',
  expense: 'مصروف',
  transfer: 'تحويل',
};

export interface AmountParts {
  /** Leading sign, rendered before the digits in an LTR run. */
  sign: string;
  /** Grouped absolute value, always Western digits. */
  digits: string;
  /** Currency symbol of the ledger. */
  currency: string;
}

/**
 * Splits an amount so the sign, the grouped digits and the currency keep a
 * stable order in every row: `− 4,200 ج.م`.
 */
export function amountParts(value: number, currency: CurrencyCode, signed = false): AmountParts {
  const digits = Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return {
    sign: value < 0 ? '−' : signed && value > 0 ? '+' : '',
    digits,
    currency: CURRENCIES[currency].symbol,
  };
}

function issueDate(): string {
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

/** Chronological rows with a running balance that starts from the opening balance. */
function buildRows(result: StatementResult): StatementPdfRow[] {
  const ordered = [...result.entries].sort((a, b) => a.date.localeCompare(b.date));
  let running = result.openingBalance;
  return ordered.map((entry) => {
    running += entry.amount;
    return {
      id: entry.id,
      date: entry.date,
      label: entry.label,
      detail: entry.detail,
      kind: entry.kind,
      amount: entry.amount,
      balance: running,
    };
  });
}

function paginate(rows: StatementPdfRow[]): StatementPdfPage[] {
  if (rows.length === 0) return [{ number: 1, rows: [] }];
  const pages: StatementPdfPage[] = [];
  for (let index = 0; index < rows.length; index += ROWS_PER_PAGE) {
    pages.push({
      number: pages.length + 1,
      rows: rows.slice(index, index + ROWS_PER_PAGE),
    });
  }
  return pages;
}

export function buildStatementPdf(result: StatementResult, meta: StatementPdfMeta): StatementPdfModel {
  return {
    appName: meta.appName?.trim() || 'ميزان',
    appUrl: meta.appUrl?.trim() || 'mizan365.com',
    accountName: meta.accountName,
    currencyLabel: CURRENCIES[meta.currency].label,
    currency: meta.currency,
    rangeLabel: meta.rangeLabel,
    filterLabel: meta.filterLabel,
    issueDate: issueDate(),
    pages: paginate(buildRows(result)),
    opening: result.openingBalance,
    inflow: result.summary.inflow,
    outflow: result.summary.outflow,
    closing: result.closingBalance,
    count: result.summary.count,
  };
}

export function rowDate(date: string): string {
  return shortDate(date);
}