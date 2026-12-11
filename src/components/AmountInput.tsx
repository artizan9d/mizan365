import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n';
import {
  containsOperator,
  evaluateExpression,
  formatExpressionResult,
} from '@/lib/mathEval';

const ALLOWED_CHARS = /[^0-9٠-٩۰-۹.,،٫()+\-*/×÷ ]/g;

const SIZES = {
  sm: { container: 'h-9', input: 'text-[13px] font-medium' },
  md: { container: 'h-11', input: 'text-[15px] font-semibold' },
  lg: { container: 'h-14', input: 'text-2xl font-semibold sm:text-3xl' },
} as const;

const KEYPAD: { label: string; insert: string | null }[] = [
  { label: '+', insert: '+' },
  { label: '−', insert: '-' },
  { label: '×', insert: '×' },
  { label: '÷', insert: '÷' },
  { label: '=', insert: null },
];

export interface AmountInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  /** يُستدعى عند اعتماد القيمة (Enter أو = أو مغادرة الحقل) بالقيمة النهائية. */
  onCommit?: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  variant?: keyof typeof SIZES;
  /** عنصر يُعرض بجانب المبلغ (مثل رمز العملة). */
  suffix?: ReactNode;
  /** إظهار شريط الرموز عند التركيز (الافتراضي: نعم). */
  showKeypad?: boolean;
  className?: string;
  'aria-label'?: string;
}

/**
 * حقل إدخال مبلغ ذكي: يقبل عمليات حسابية (1+2، 150*3) ويعرض معاينة فورية
 * للناتج، ويتيح اعتمادها بمفتاح = أو Enter أو عند مغادرة الحقل.
 */
export function AmountInput({
  id,
  value,
  onChange,
  onCommit,
  placeholder = '0.00',
  autoFocus,
  disabled,
  invalid,
  variant = 'md',
  suffix,
  showKeypad = true,
  className,
  'aria-label': ariaLabel,
}: AmountInputProps) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);

  const evaluated = containsOperator(value) ? evaluateExpression(value) : null;
  const showPreview = evaluated !== null;
  const size = SIZES[variant];

  const commit = () => {
    const finalValue = showPreview ? formatExpressionResult(evaluated) : value;
    if (finalValue !== value) onChange(finalValue);
    onCommit?.(finalValue);
  };

  const handleChange = (next: string) => {
    onChange(next.replace(ALLOWED_CHARS, ''));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === '=') {
      if (showPreview) {
        event.preventDefault();
        commit();
      }
    }
  };

  const insertSymbol = (symbol: string) => {
    const element = inputRef.current;
    const start = element?.selectionStart ?? value.length;
    const end = element?.selectionEnd ?? value.length;
    const next = value.slice(0, start) + symbol + value.slice(end);
    handleChange(next);
    const caret = start + symbol.length;
    requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(caret, caret);
    });
  };

  return (
    <div className={cn('w-full min-w-0 max-w-full', className)}>
      <div
        className={cn(
          'flex w-full min-w-0 max-w-full items-center gap-2 rounded-xl border bg-card px-3 transition-colors focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background',
          invalid ? 'border-destructive' : 'border-input',
          size.container,
        )}
      >
        <input
          id={id}
          ref={inputRef}
          type="text"
          dir="ltr"
          inputMode="decimal"
          autoComplete="off"
          autoFocus={autoFocus}
          disabled={disabled}
          aria-label={ariaLabel}
          aria-invalid={invalid}
          value={value}
          placeholder={placeholder}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            commit();
          }}
          onChange={(event) => handleChange(event.target.value)}
          onKeyDown={handleKeyDown}
          className={cn(
            'num w-full min-w-0 max-w-full flex-1 border-0 bg-transparent px-0 text-left shadow-none outline-none placeholder:text-muted-foreground focus-visible:outline-none',
            size.input,
          )}
        />
        {suffix && (
          <span
            dir="ltr"
            style={{ unicodeBidi: 'isolate' }}
            className="shrink-0 text-sm font-medium text-muted-foreground"
          >
            {suffix}
          </span>
        )}
      </div>

      {showPreview && (
        <p className="num mt-1 text-[12px] font-medium text-primary" dir="ltr">
          (= {formatExpressionResult(evaluated)})
        </p>
      )}

      {focused && showKeypad && (
        <div className="mt-2 flex w-full min-w-0 max-w-full gap-1" dir="ltr">
          {KEYPAD.map((key) => (
            <button
              key={key.label}
              type="button"
              aria-label={key.insert ? t('common.insertKey', { key: key.label }) : t('common.calculateResult')}
              disabled={disabled}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => (key.insert ? insertSymbol(key.insert) : commit())}
              className={cn(
                'num h-9 min-w-0 flex-1 rounded-lg border text-[15px] font-semibold transition-colors',
                key.insert
                  ? 'border-border bg-secondary text-foreground hover:bg-accent'
                  : 'border-primary bg-primary text-primary-foreground hover:opacity-90',
              )}
            >
              {key.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
