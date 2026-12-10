/**
 * محلل عمليات حسابية آمن (بدون eval أو Function).
 * يدعم الجمع والطرح والضرب والقسمة والأقواس، مع تحويل الأرقام العربية
 * الشرقية والفاصلة العشرية العربية تلقائيًا، ومعالجة دقة الكسور العشرية.
 */

const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const EXTENDED_ARABIC_INDIC_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/** يحوّل الأرقام العربية الشرقية (٠-٩) والفارسية (۰-۹) إلى أرقام قياسية. */
export function normalizeDigits(input: string): string {
  let output = '';
  for (const char of input) {
    const arabic = ARABIC_INDIC_DIGITS.indexOf(char);
    if (arabic >= 0) {
      output += String(arabic);
      continue;
    }
    const extended = EXTENDED_ARABIC_INDIC_DIGITS.indexOf(char);
    if (extended >= 0) {
      output += String(extended);
      continue;
    }
    output += char;
  }
  return output;
}

/**
 * يوحّد صيغة العملية: يحوّل الأرقام العربية، ورموز الضرب/القسمة/الطرح
 * الشائعة، والفاصلة العشرية (، أو , أو ٫) إلى صيغة حسابية قياسية.
 */
export function normalizeExpression(input: string): string {
  return normalizeDigits(input)
    .replace(/[×✕✖]/g, '*')
    .replace(/[÷∕]/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/[＋]/g, '+')
    .replace(/[،٫,]/g, '.')
    .replace(/[٬\s]/g, '');
}

/** يقرّب الناتج لإزالة أخطاء دقة الفاصلة العائمة (0.1 + 0.2 = 0.3). */
function roundResult(value: number): number {
  return Math.round((value + Number.EPSILON) * 1e10) / 1e10;
}

class ExpressionParser {
  private position = 0;

  constructor(private readonly source: string) {}

  parse(): number {
    const value = this.parseExpression();
    if (this.position < this.source.length) {
      throw new Error('رموز غير متوقعة');
    }
    return value;
  }

  private peek(): string {
    return this.source[this.position] ?? '';
  }

  private parseExpression(): number {
    let value = this.parseTerm();
    for (;;) {
      const operator = this.peek();
      if (operator === '+') {
        this.position += 1;
        value += this.parseTerm();
      } else if (operator === '-') {
        this.position += 1;
        value -= this.parseTerm();
      } else {
        return value;
      }
    }
  }

  private parseTerm(): number {
    let value = this.parseFactor();
    for (;;) {
      const operator = this.peek();
      if (operator === '*') {
        this.position += 1;
        value *= this.parseFactor();
      } else if (operator === '/') {
        this.position += 1;
        const divisor = this.parseFactor();
        if (divisor === 0) {
          throw new Error('القسمة على صفر');
        }
        value /= divisor;
      } else {
        return value;
      }
    }
  }

  private parseFactor(): number {
    const char = this.peek();
    if (char === '+') {
      this.position += 1;
      return this.parseFactor();
    }
    if (char === '-') {
      this.position += 1;
      return -this.parseFactor();
    }
    return this.parsePrimary();
  }

  private parsePrimary(): number {
    if (this.peek() === '(') {
      this.position += 1;
      const value = this.parseExpression();
      if (this.peek() !== ')') {
        throw new Error('قوس غير مغلق');
      }
      this.position += 1;
      return value;
    }
    return this.parseNumber();
  }

  private parseNumber(): number {
    const start = this.position;
    let hasDot = false;
    while (this.position < this.source.length) {
      const char = this.source[this.position];
      if (char >= '0' && char <= '9') {
        this.position += 1;
        continue;
      }
      if (char === '.' && !hasDot) {
        hasDot = true;
        this.position += 1;
        continue;
      }
      break;
    }
    if (this.position === start) {
      throw new Error('رقم متوقع');
    }
    const value = Number(this.source.slice(start, this.position));
    if (!Number.isFinite(value)) {
      throw new Error('رقم غير صالح');
    }
    return value;
  }
}

/**
 * يقيّم عملية حسابية ويعيد الناتج، أو null إن كانت العملية غير صحيحة
 * (بما في ذلك القسمة على صفر). لا يرمي استثناءات أبدًا.
 */
export function evaluateExpression(input: string): number | null {
  if (!input) return null;
  const normalized = normalizeExpression(input);
  if (!normalized) return null;
  try {
    const value = new ExpressionParser(normalized).parse();
    if (!Number.isFinite(value)) return null;
    return roundResult(value);
  } catch {
    return null;
  }
}

/** يتحقق من احتواء الإدخال على عملية حسابية (وليست مجرد رقم). */
export function containsOperator(input: string): boolean {
  return /[+\-*/()]/.test(normalizeExpression(input));
}

/** ينسّق الناتج للعرض/الكتابة: تقريب لخانتين عشريتين وإزالة الأصفار الزائدة. */
export function formatExpressionResult(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return String(rounded);
}

/**
 * يحلّ الإدخال إلى رقم: يقيّم العملية إن وُجدت، وإلا يقرأ الرقم مباشرة
 * (مع دعم الأرقام العربية). يعيد 0 لأي إدخال غير صالح.
 */
export function resolveAmount(input: string): number {
  const value = input.trim();
  if (!value) return 0;
  if (containsOperator(value)) {
    return evaluateExpression(value) ?? 0;
  }
  const parsed = Number.parseFloat(normalizeExpression(value));
  return Number.isFinite(parsed) ? Math.round(parsed * 100) / 100 : 0;
}
