import {
  CURRENCIES,
  getAccountDisplayName,
  getCategoryDisplayName,
  shortDate,
  type Account,
  type Category,
  type CurrencyCode,
  type Transaction,
} from './ledger';
import { formatCurrencyText, getActiveLang, isolateLtr, translate } from '@/i18n';
import { dirFor } from '@/i18n/locales';

const SIZE = 1080;
const PAD = 72;
const PAPER = '#FFFFFF';

const INK = '#105e59';
const TEXT = '#101e34';
const MUTED = '#475d70';
const LINE = '#dce7ee';
const INCOME = '#2F7D5F';
const EXPENSE = '#b3432b';

export interface ShareCardRow {
  label: string;
  value: string;
  tone?: 'default' | 'income' | 'expense' | 'muted';
  hint?: string;
}

export interface ShareCardOptions {
  title: string;
  subtitle?: string;
  /** Big headline number, already formatted. */
  headline?: string;
  headlineCaption?: string;
  headlineTone?: 'default' | 'income' | 'expense';
  /** Small chips under the headline, e.g. account type and currency. */
  badges?: string[];
  rows?: ShareCardRow[];
  /** Footer detail line, e.g. "12 transactions". */
  meta?: string;
  appName?: string;
  appUrl?: string;
  exportDate?: string;
}

const FONT_STACK = "'IBM Plex Sans Arabic', 'Segoe UI', system-ui, sans-serif";

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

async function ensureFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  try {
    await document.fonts.ready;
    await Promise.all([
      document.fonts.load(`600 54px 'IBM Plex Sans Arabic'`),
      document.fonts.load(`500 30px 'IBM Plex Sans Arabic'`),
      document.fonts.load(`400 26px 'IBM Plex Sans Arabic'`),
    ]);
  } catch {
    /* fall back to system font */
  }
}

/** Draws the Mizan scale mark (balance) with strokes. */
function drawScaleMark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2.5, size * 0.062);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(cx, cy - size * 0.42);
  ctx.lineTo(cx, cy + size * 0.34);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - size * 0.2, cy + size * 0.4);
  ctx.lineTo(cx + size * 0.2, cy + size * 0.4);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx - size * 0.4, cy - size * 0.3);
  ctx.lineTo(cx + size * 0.4, cy - size * 0.3);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy - size * 0.44, size * 0.065, 0, Math.PI * 2);
  ctx.stroke();

  [-1, 1].forEach((dir) => {
    const px = cx + dir * size * 0.4;
    const py = cy - size * 0.3;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px, py + size * 0.14);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px, py + size * 0.14, size * 0.17, 0, Math.PI);
    ctx.stroke();
  });

  ctx.restore();
}

function toneColor(tone: ShareCardRow['tone'] | ShareCardOptions['headlineTone']): string {
  if (tone === 'income') return INCOME;
  if (tone === 'expense') return EXPENSE;
  if (tone === 'muted') return MUTED;
  return TEXT;
}

function formatExportDate(value?: string): string {
  const date = value ? new Date(value) : new Date();
  try {
    return new Intl.DateTimeFormat(getActiveLang(), {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return shortDate(date.toISOString().slice(0, 10));
  }
}

function formatRowDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(getActiveLang(), {
      day: 'numeric',
      month: 'short',
    }).format(new Date(`${iso}T12:00:00`));
  } catch {
    return shortDate(iso);
  }
}

/** Draws one text line, shrinking the font until it fits the given width. */
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  weight = 600,
  minSize = 34,
): number {
  let size = startSize;
  do {
    ctx.font = `${weight} ${size}px ${FONT_STACK}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 4;
  } while (size > minSize);
  return size;
}

/** Renders the share card at a dynamic height (never clipped) and returns a PNG blob. */
export async function renderShareCard(options: ShareCardOptions): Promise<Blob> {
  await ensureFonts();

  const lang = getActiveLang();
  const dir = dirFor(lang);
  const rtl = dir === 'rtl';
  const startAlign: CanvasTextAlign = rtl ? 'right' : 'left';
  const endAlign: CanvasTextAlign = rtl ? 'left' : 'right';

  const rows = (options.rows ?? []).slice(0, 4);
  const badges = (options.badges ?? []).slice(0, 3);

  // Dynamic layout: square as a baseline, taller when the table needs the room.
  const HEADER_BOTTOM = PAD + 174;
  const TITLE_TOP = HEADER_BOTTOM + 56;
  const HEAD_TOP = TITLE_TOP + 34;
  const HEAD_HEIGHT = 254;
  const TABLE_TOP = HEAD_TOP + HEAD_HEIGHT + 52;
  const ROW_HEIGHT = rows.some(row => row.hint) ? 98 : 72;
  const TABLE_BOTTOM = TABLE_TOP + rows.length * ROW_HEIGHT;
  const FOOTER_GAP = 44;
  const FOOTER_TOP = TABLE_BOTTOM + FOOTER_GAP;
  const FOOTER_BOTTOM_PAD = 128;
  const height = Math.max(SIZE, FOOTER_TOP + FOOTER_BOTTOM_PAD);

  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas-unavailable');

  ctx.direction = dir;
  ctx.textAlign = startAlign;
  ctx.textBaseline = 'alphabetic';

  const appName = options.appName?.trim() || translate('common.appDefaultName');
  const appUrl = options.appUrl?.trim() || 'mizan365.com';
  const tagline = translate('share.tagline');

  // Paper
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, SIZE, height);

  /* ---------------------------------- Header --------------------------------- */
  ctx.save();
  const theme = getComputedStyle(document.documentElement);
  const bottom = HEAD_TOP + HEAD_HEIGHT;
  const surface = ctx.createLinearGradient(0, 0, SIZE, bottom);
  surface.addColorStop(0, theme.getPropertyValue('--finance-teal').trim() || '#11756d');
  surface.addColorStop(0.52, theme.getPropertyValue('--finance-mid').trim() || '#103747');
  surface.addColorStop(1, theme.getPropertyValue('--finance-navy').trim() || '#101e34');
  roundedRect(ctx, PAD, PAD, SIZE - PAD * 2, bottom - PAD, 52);
  ctx.clip();
  ctx.fillStyle = surface;
  ctx.fillRect(0, 0, SIZE, bottom);
  ctx.strokeStyle = 'rgba(116,240,216,0.12)';
  ctx.lineWidth = 2;
  for (let radius = 32; radius < SIZE; radius += 32) {
    ctx.beginPath();
    ctx.ellipse(0, bottom, radius, radius * 1.18, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(PAD + 44, HEADER_BOTTOM, SIZE - 2 * (PAD + 44), 2);
  ctx.restore();

  // Logo badge sits on the reading-start side.
  const badgeSize = 92;
  const badgeX = rtl ? SIZE - PAD - 44 - badgeSize : PAD + 44;
  const badgeY = PAD + 44;
  ctx.fillStyle = 'rgba(251, 247, 239, 0.14)';
  roundedRect(ctx, badgeX, badgeY, badgeSize, badgeSize, 28);
  ctx.fill();
  drawScaleMark(ctx, badgeX + badgeSize / 2, badgeY + badgeSize / 2, badgeSize * 0.62, PAPER);

  // Export date chip on the opposite corner of the same row.
  ctx.font = `500 24px ${FONT_STACK}`;
  const dateText = formatExportDate(options.exportDate);
  const dateLabel = translate('share.exportDate', { date: dateText });
  const maxDateWidth = SIZE - PAD * 2 - 88 - badgeSize - 60 - 220;
  const dateWidth = Math.min(ctx.measureText(dateLabel).width + 44, maxDateWidth);
  const dateX = rtl ? PAD + 44 : SIZE - PAD - 44 - dateWidth;
  ctx.fillStyle = 'rgba(251, 247, 239, 0.12)';
  roundedRect(ctx, dateX, badgeY + 20, dateWidth, 54, 27);
  ctx.fill();
  ctx.fillStyle = 'rgba(251, 247, 239, 0.86)';
  ctx.textAlign = rtl ? 'right' : 'left';
  ctx.fillText(dateLabel, rtl ? dateX + dateWidth - 22 : dateX + 22, badgeY + 55, dateWidth - 44);

  // Name + slogan next to the badge, never crossing the date chip.
  const nameX = rtl ? badgeX - 26 : badgeX + badgeSize + 26;
  const brandMax = rtl
    ? badgeX - 26 - (dateX + dateWidth + 24)
    : dateX - 24 - (badgeX + badgeSize + 26);
  ctx.textAlign = startAlign;
  ctx.fillStyle = PAPER;
  const nameSize = fitText(ctx, appName, brandMax, 54, 600, 26);
  ctx.font = `600 ${nameSize}px ${FONT_STACK}`;
  ctx.fillText(appName, nameX, badgeY + 52);

  const taglineSize = fitText(ctx, tagline, brandMax, 25, 400, 14);
  ctx.font = `400 ${taglineSize}px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(251, 247, 239, 0.72)';
  ctx.fillText(tagline, nameX, badgeY + 94);

  /* -------------------------------- Title line ------------------------------- */
  const titleY = TITLE_TOP;
  const titleX = rtl ? SIZE - PAD - 44 : PAD + 44;
  ctx.textAlign = startAlign;
  ctx.fillStyle = PAPER;
  const titleSize = fitText(
    ctx,
    options.title,
    SIZE - (PAD + 44) * 2 - (options.subtitle ? 330 : 0),
    42,
    600,
    28,
  );
  ctx.font = `600 ${titleSize}px ${FONT_STACK}`;
  ctx.fillText(options.title, titleX, titleY, SIZE - (PAD + 44) * 2 - (options.subtitle ? 330 : 0));

  if (options.subtitle) {
    const subtitleX = rtl ? PAD + 44 : SIZE - PAD - 44;
    const subtitleSize = fitText(ctx, options.subtitle, 300, 24, 400, 15);
    ctx.textAlign = endAlign;
    ctx.font = `400 ${subtitleSize}px ${FONT_STACK}`;
    ctx.fillStyle = '#d8eef2';
    ctx.fillText(options.subtitle, subtitleX, titleY - 6, 300);
    ctx.textAlign = startAlign;
  }

  /* ------------------------------ Headline card ------------------------------ */
  const headTop = HEAD_TOP;
  const headHeight = HEAD_HEIGHT;
  const cardPad = 44;
  const cardTextX = rtl ? SIZE - PAD - cardPad : PAD + cardPad;
  ctx.textAlign = startAlign;
  ctx.font = `500 30px ${FONT_STACK}`;
  ctx.fillStyle = '#d8eef2';
  ctx.fillText(
    options.headlineCaption ?? translate('share.amountCaption'),
    cardTextX,
    headTop + 34, SIZE - 2 * (PAD + cardPad),
  );

  if (options.headline) {
    const size = fitText(
      ctx,
      options.headline,
      SIZE - PAD * 2 - cardPad * 2,
      82,
      600,
      40,
    );
    ctx.font = `600 ${size}px ${FONT_STACK}`;
    ctx.fillStyle = options.headlineTone === 'expense' ? '#ffb9a4' : options.headlineTone === 'income' ? '#70f4d7' : PAPER;
    ctx.fillText(options.headline, cardTextX, headTop + 132, SIZE - 2 * (PAD + cardPad));
  }

  // Badge chips flow from the reading-start side.
  let chipCursor = cardTextX;
  const chipY = headTop + headHeight - 86;
  badges.forEach((label) => {
    ctx.font = `500 23px ${FONT_STACK}`;
    const width = ctx.measureText(label).width + 42;
    const fits = rtl
      ? chipCursor - width >= PAD + cardPad
      : chipCursor + width <= SIZE - PAD - cardPad;
    if (!fits) return;
    const boxX = rtl ? chipCursor - width : chipCursor;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    roundedRect(ctx, boxX, chipY, width, 46, 23);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.5;
    roundedRect(ctx, boxX, chipY, width, 46, 23);
    ctx.stroke();
    ctx.fillStyle = PAPER;
    ctx.textAlign = 'center';
    ctx.fillText(label, boxX + width / 2, chipY + 31);
    ctx.textAlign = startAlign;
    chipCursor = rtl ? chipCursor - width - 14 : chipCursor + width + 14;
  });

  /* ---------------------------------- Table --------------------------------- */
  const tableTop = TABLE_TOP;
  const rowHeight = ROW_HEIGHT;
  const labelX = rtl ? SIZE - PAD - 8 : PAD + 8;
  const valueX = rtl ? PAD + 8 : SIZE - PAD - 8;

  rows.forEach((row, index) => {
    const baseline = tableTop + index * rowHeight + 42;

    ctx.textAlign = startAlign;
    ctx.font = `500 30px ${FONT_STACK}`;
    ctx.fillStyle = MUTED;
    ctx.fillText(row.label, labelX, baseline, 410);

    ctx.textAlign = endAlign;
    ctx.font = `600 34px ${FONT_STACK}`;
    ctx.fillStyle = toneColor(row.tone);
    ctx.fillText(row.value, valueX, baseline, 480);

    if (row.hint) {
      ctx.textAlign = startAlign;
      ctx.font = `400 21px ${FONT_STACK}`;
      ctx.fillStyle = MUTED;
      ctx.fillText(row.hint, labelX, baseline + 30, 900);
    }

    ctx.textAlign = startAlign;
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD + 8, tableTop + (index + 1) * rowHeight - 6);
    ctx.lineTo(SIZE - PAD - 8, tableTop + (index + 1) * rowHeight - 6);
    ctx.stroke();
  });

  /* --------------------------------- Footer --------------------------------- */
  const footerTop = FOOTER_TOP;
  ctx.strokeStyle = 'rgba(20, 80, 67, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAD, footerTop);
  ctx.lineTo(SIZE - PAD, footerTop);
  ctx.stroke();

  // Brand + scale mark on the reading-start side (mirrored in LTR).
  const markSize = 26;
  const markX = rtl ? SIZE - PAD - 12 : PAD + 12;
  drawScaleMark(ctx, markX, footerTop + 44, markSize, INK);
  const brandTextX = rtl ? SIZE - PAD - 34 : PAD + 34;
  ctx.textAlign = startAlign;
  ctx.fillStyle = INK;
  ctx.font = `600 27px ${FONT_STACK}`;
  ctx.fillText(appName, brandTextX, footerTop + 54);

  if (options.meta) {
    ctx.font = `500 24px ${FONT_STACK}`;
    ctx.fillStyle = MUTED;
    ctx.fillText(options.meta, brandTextX, footerTop + 88);
  }

  // Platform link on the opposite side, aligned with the brand baseline.
  ctx.textAlign = endAlign;
  ctx.font = `500 25px ${FONT_STACK}`;
  ctx.fillStyle = MUTED;
  ctx.fillText(appUrl, rtl ? PAD : SIZE - PAD, footerTop + 54);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('encode-failed'));
    }, 'image/png');
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function canShareFiles(file: File): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  );
}

export async function shareCard(
  blob: Blob,
  filename: string,
  text: string,
): Promise<'shared' | 'unsupported'> {
  const file = new File([blob], filename, { type: 'image/png' });
  if (!canShareFiles(file)) return 'unsupported';
  try {
    await navigator.share({ files: [file], title: translate('common.appDefaultName'), text });
    return 'shared';
  } catch (error) {
    const aborted = error instanceof Error && error.name === 'AbortError';
    if (aborted) return 'shared';
    return 'unsupported';
  }
}

/** Builds share-card content for a single transaction. */
export function transactionShareOptions(
  transaction: Transaction,
  category: Category | undefined,
  account: Account | undefined,
  currency: CurrencyCode,
  appName: string,
): ShareCardOptions {
  const isIncome = transaction.type === 'income';
  const incomeLabel = translate('share.incomeTitle');
  const expenseLabel = translate('share.expenseTitle');
  const typeLabel = isIncome ? incomeLabel : expenseLabel;
  const title = transaction.note || (category ? getCategoryDisplayName(category) : typeLabel);

  return {
    appName,
    title,
    subtitle: translate(
      isIncome ? 'share.transactionIncomeSubtitle' : 'share.transactionExpenseSubtitle',
    ),
    headline: moneyText(isIncome ? transaction.amount : -transaction.amount, currency, {
      sign: true,
    }),
    headlineCaption: translate('share.transactionAmountCaption'),
    headlineTone: isIncome ? 'income' : 'expense',
    badges: [typeLabel, CURRENCIES[currency].label],
    rows: [
      { label: translate('common.category'), value: getCategoryDisplayName(category) },
      {
        label: translate('share.accountLabel'),
        value: getAccountDisplayName(account, 'share.accountUnset'),
      },
      { label: translate('common.date'), value: formatRowDate(transaction.date), tone: 'muted' },
      {
        label: translate('share.typeLabel'),
        value: typeLabel,
        tone: isIncome ? 'income' : 'expense',
      },
    ],
    meta: translate('share.transactionMeta', { app: appName }),
  };
}

/**
 * Currency text for the canvas: Intl keeps the symbol on the correct side in
 * every locale (e.g. "R$ 9,543" instead of "$R 9,543").
 */
export function moneyText(
  amount: number,
  currency: CurrencyCode,
  options?: { sign?: boolean },
): string {
  const absolute = Math.abs(amount);
  const hasFraction = absolute % 1 !== 0;
  // formatCurrencyText already isolates the amount; strip those markers and
  // isolate the sign together with the number so canvas text keeps "−R$ 9,543".
  const text = formatCurrencyText(absolute, currency, {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).replace(/[\u2066\u2069]/g, '');
  const marker = options?.sign ? (amount < 0 ? '−' : '+') : amount < 0 ? '−' : '';
  return isolateLtr(`${marker}${text}`);
}
