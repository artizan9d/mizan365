import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  KIND_LABELS,
  amountParts,
  rowDate,
  type StatementPdfModel,
  type StatementPdfRow,
} from '@/lib/statementPdf';

interface Props {
  model: StatementPdfModel;
  onClose: () => void;
}

/**
 * Print stylesheet for a clean RTL document: no browser headers/footers, the
 * app shell removed with display:none (no stray blank pages), a real table with
 * a repeated header row, and rows that never split across pages.
 */
const PRINT_CSS = `
@media print {
  @page { size: A4; margin: 12mm; }

  html, body {
    height: auto !important;
    min-height: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
    background: #ffffff !important;
    overflow: visible !important;
  }

  /* Remove the app shell entirely so the browser prints only the statement. */
  #root { display: none !important; }
  .statement-toolbar { display: none !important; }

  .statement-overlay {
    position: static !important;
    inset: auto !important;
    display: block !important;
    height: auto !important;
    padding: 0 !important;
    margin: 0 !important;
    background: #ffffff !important;
    backdrop-filter: none !important;
  }
  .statement-card {
    display: block !important;
    width: auto !important;
    max-width: none !important;
    height: auto !important;
    max-height: none !important;
    overflow: visible !important;
    border: none !important;
    border-radius: 0 !important;
    box-shadow: none !important;
    background: #ffffff !important;
  }
  #mizan-statement-print {
    display: block !important;
    height: auto !important;
    max-height: none !important;
    overflow: visible !important;
    padding: 0 !important;
    background: #ffffff !important;
  }

  #mizan-statement-print .statement-sheet {
    width: 100% !important;
    max-width: none !important;
    min-height: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
    border: none !important;
    border-radius: 0 !important;
    box-shadow: none !important;
    background: #ffffff !important;
    break-after: page;
    page-break-after: always;
  }
  #mizan-statement-print .statement-sheet:last-child {
    break-after: auto;
    page-break-after: auto;
  }

  #mizan-statement-print table { width: 100% !important; }
  #mizan-statement-print thead { display: table-header-group; }
  #mizan-statement-print tr,
  #mizan-statement-print td,
  #mizan-statement-print th {
    break-inside: avoid;
    page-break-inside: avoid;
  }
}
`;

/** A4-like preview of the statement with an in-app print/save-PDF action. */
export function StatementPdfDialog({ model, onClose }: Props) {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = `كشف حساب ميزان - ${model.accountName}`;
    return () => {
      document.title = previousTitle;
    };
  }, [model.accountName]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return createPortal(
    <>
      <style>{PRINT_CSS}</style>
      <div
        className="statement-overlay fixed inset-0 z-[80] flex flex-col bg-foreground/45 p-0 backdrop-blur-sm sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label="معاينة كشف الحساب"
      >
        <div className="statement-card mx-auto flex h-full w-full max-w-[880px] flex-col overflow-hidden rounded-none border border-border bg-card shadow-2xl sm:rounded-3xl">
          <div className="statement-toolbar flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-4 py-3">
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-foreground">معاينة كشف الحساب</h2>
              <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">
                {model.accountName} · {model.rangeLabel} · {model.count} حركة
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-[13px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Printer className="h-4 w-4" strokeWidth={2} />
                حفظ PDF / طباعة
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-[13px] font-medium text-foreground transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-4 w-4" strokeWidth={2.1} />
                إغلاق
              </button>
            </div>
          </div>

          <div id="mizan-statement-print" className="flex-1 overflow-y-auto bg-secondary/40 p-3 sm:p-5">
            {model.pages.map((page) => (
              <Sheet
                key={page.number}
                model={model}
                pageNumber={page.number}
                total={model.pages.length}
                rows={page.rows}
                first={page.number === 1}
              />
            ))}
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}

function Sheet({
  model,
  pageNumber,
  total,
  rows,
  first,
}: {
  model: StatementPdfModel;
  pageNumber: number;
  total: number;
  rows: StatementPdfRow[];
  first: boolean;
}) {
  return (
    <section className="statement-sheet mx-auto mb-4 flex w-full max-w-[740px] flex-col rounded-xl border border-border bg-white p-6 text-[#12211c] shadow-sm last:mb-0 sm:p-8">
      {first ? (
        <>
          <header className="border-b-2 border-primary/25 pb-4">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 text-start">
                <p className="text-[22px] font-semibold leading-tight text-primary">{model.appName}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  إدارة مالية ذكية لحياتك اليومية
                </p>
              </div>
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
                <svg
                  viewBox="0 0 48 48"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-7 w-7"
                  aria-hidden="true"
                >
                  <path d="M24 9v26" />
                  <path d="M18 39h12" />
                  <path d="M10 16h28" />
                  <circle cx="24" cy="8" r="2" />
                  <path d="M10 16v6" />
                  <path d="M4 22a6 6 0 0 0 12 0" />
                  <path d="M38 16v6" />
                  <path d="M32 22a6 6 0 0 0 12 0" />
                </svg>
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2">
              <h1 className="text-[18px] font-semibold text-[#12211c]">كشف حساب</h1>
              <Ltr className="text-[11px] text-muted-foreground">{model.appUrl}</Ltr>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <MetaItem label="الحساب" value={model.accountName} />
              <MetaItem label="العملة" value={model.currencyLabel} />
              <MetaItem label="الفترة" value={model.rangeLabel} />
              <MetaItem label="نوع الحركات" value={model.filterLabel} />
            </dl>
          </header>

          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <SummaryCell label="الرصيد الافتتاحي" value={model.opening} model={model} />
            <SummaryCell label="إجمالي الداخل" value={model.inflow} model={model} tone="income" />
            <SummaryCell label="إجمالي الخارج" value={model.outflow} model={model} tone="expense" />
            <SummaryCell
              label="الرصيد النهائي"
              value={model.closing}
              model={model}
              tone={model.closing < 0 ? 'expense' : 'ink'}
            />
          </div>
        </>
      ) : (
        <header className="flex items-baseline justify-between gap-3 border-b border-[#e3dacb] pb-2">
          <p className="text-[12px] font-semibold text-primary">
            {model.appName} — كشف حساب تابع
          </p>
          <Ltr className="text-[10.5px] text-muted-foreground">{model.appUrl}</Ltr>
        </header>
      )}

      {rows.length === 0 ? (
        <p className="py-14 text-center text-[13px] text-muted-foreground">
          لا توجد حركات مطابقة للفلترة في هذه الفترة.
        </p>
      ) : (
        <table
          dir="rtl"
          className="mt-4 w-full table-fixed border-collapse text-[11.5px]"
          style={{ tableLayout: 'fixed' }}
        >
          <colgroup>
            <col style={{ width: '76px' }} />
            <col />
            <col style={{ width: '58px' }} />
            <col style={{ width: '112px' }} />
            <col style={{ width: '120px' }} />
          </colgroup>
          <thead>
            <tr className="border-b-[1.5px] border-[#e3dacb]">
              <th className="pb-2 pe-1 text-start text-[10.5px] font-semibold text-muted-foreground">
                التاريخ
              </th>
              <th className="pb-2 pe-2 text-start text-[10.5px] font-semibold text-muted-foreground">
                البيان / الفئة
              </th>
              <th className="pb-2 text-center text-[10.5px] font-semibold text-muted-foreground">
                النوع
              </th>
              <th className="pb-2 ps-1 text-start text-[10.5px] font-semibold text-muted-foreground">
                المبلغ
              </th>
              <th className="pb-2 ps-1 text-start text-[10.5px] font-semibold text-muted-foreground">
                الرصيد التراكمي
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-[#e3dacb] align-top">
                <td className="py-2 pe-1 text-start">
                  <span className="num whitespace-nowrap text-[10.5px] text-muted-foreground">
                    {rowDate(row.date)}
                  </span>
                </td>
                <td className="py-2 pe-2">
                  <span className="block break-words font-semibold leading-5 text-[#12211c]">
                    {row.label}
                  </span>
                  <span className="mt-0.5 block break-words text-[10px] leading-4 text-muted-foreground">
                    {row.detail}
                  </span>
                </td>
                <td className="py-2 text-center">
                  <span
                    className={cn(
                      'inline-block rounded-full px-2 py-0.5 text-[9.5px] font-semibold',
                      row.kind === 'income'
                        ? 'bg-[hsl(var(--income))]/12 text-[hsl(var(--income))]'
                        : row.kind === 'expense'
                          ? 'bg-[hsl(var(--expense))]/12 text-[hsl(var(--expense))]'
                          : 'bg-primary/10 text-primary',
                    )}
                  >
                    {KIND_LABELS[row.kind]}
                  </span>
                </td>
                <td className="py-2 pe-1 text-start">
                  <Money
                    value={row.amount}
                    currency={model.currency}
                    signed
                    tone={row.amount > 0 ? 'income' : row.amount < 0 ? 'expense' : 'default'}
                  />
                </td>
                <td className="py-2 ps-1 text-start">
                  <Money value={row.balance} currency={model.currency} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <footer className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t-[1.5px] border-[#e3dacb] pt-2.5 text-[10px] text-muted-foreground">
        <span dir="rtl" className="min-w-0 break-words">
          {model.accountName} • <span dir="ltr" style={{ whiteSpace: 'nowrap' }}>{model.appUrl}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          <Ltr style={{ whiteSpace: 'nowrap' }}>
            صفحة {pageNumber} من {total}
          </Ltr>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap">{model.issueDate}</span>
        </span>
      </footer>
    </section>
  );
}

/** Isolated LTR run: keeps Latin/URL text from being reordered in RTL flow. */
function Ltr({
  children,
  className,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <span
      dir="ltr"
      className={cn('num', className)}
      style={{ display: 'inline-block', unicodeBidi: 'isolate', ...style }}
    >
      {children}
    </span>
  );
}

/**
 * Amount cell: sign, digits and currency in one isolated LTR run so the order is
 * always `- 2,800 د.إ` with no symbol flipping.
 */
function Money({
  value,
  currency,
  signed = false,
  tone = 'default',
}: {
  value: number;
  currency: StatementPdfModel['currency'];
  signed?: boolean;
  tone?: 'default' | 'income' | 'expense';
}) {
  const parts = amountParts(value, currency, signed);
  const text = `${parts.sign ? `${parts.sign} ` : ''}${parts.digits} ${parts.currency}`;

  return (
    <span
      dir="ltr"
      className={cn(
        'num whitespace-nowrap text-[11.5px] font-semibold [font-variant-numeric:tabular-nums]',
        tone === 'income'
          ? 'text-[hsl(var(--income))]'
          : tone === 'expense'
            ? 'text-[hsl(var(--expense))]'
            : 'text-[#12211c]',
      )}
      style={{ display: 'inline-block', unicodeBidi: 'isolate' }}
    >
      {text}
    </span>
  );
}

function MetaItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-primary/[0.06] px-2.5 py-2">
      <dt className="text-[9.5px] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words text-[11px] font-semibold text-[#12211c]">{value}</dd>
    </div>
  );
}

function SummaryCell({
  label,
  value,
  model,
  tone = 'default',
}: {
  label: string;
  value: number;
  model: StatementPdfModel;
  tone?: 'default' | 'income' | 'expense' | 'ink';
}) {
  const parts = amountParts(value, model.currency);
  const text = `${parts.sign ? `${parts.sign} ` : ''}${parts.digits} ${parts.currency}`;

  return (
    <div className="min-w-0 rounded-lg border border-[#e3dacb] bg-[#fdfaf3] px-2.5 py-2.5">
      <p className="text-[9.5px] text-muted-foreground">{label}</p>
      <p
        dir="ltr"
        className={cn(
          'num mt-1 whitespace-nowrap text-[12px] font-semibold [font-variant-numeric:tabular-nums]',
          tone === 'income'
            ? 'text-[hsl(var(--income))]'
            : tone === 'expense'
              ? 'text-[hsl(var(--expense))]'
              : tone === 'ink'
                ? 'text-primary'
                : 'text-[#12211c]',
        )}
        style={{ display: 'inline-block', unicodeBidi: 'isolate' }}
      >
        {text}
      </p>
    </div>
  );
}