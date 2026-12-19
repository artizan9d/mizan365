import { Bell, Image as ImageIcon, MoreHorizontal, Pencil, Star, Trash2 } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { categoryIcon } from '@/lib/icons';
import { useI18n } from '@/i18n';
import {
  getAccountDisplayName,
  getCategoryDisplayName,
  type Account,
  type Category,
  type CurrencyCode,
  type Transaction,
} from '@/lib/ledger';

interface Props {
  transaction: Transaction;
  category: Category | undefined;
  account?: Account | undefined;
  currency: CurrencyCode;
  onEdit: () => void;
  onDelete: () => void;
  onShare?: () => void;
  showDate?: boolean;
}

export function TransactionRow({
  transaction,
  category,
  account,
  currency,
  onEdit,
  onDelete,
  onShare,
  showDate = false,
}: Props) {
  const { t, formatCurrency, formatDate } = useI18n();
  const Icon = categoryIcon(category?.icon ?? 'dots');
  const isIncome = transaction.type === 'income';
  const color = category?.color ?? '#6B7A75';

  return (
    <div className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 sm:flex sm:gap-3 rounded-xl px-1 py-2.5 transition-colors duration-150 hover:bg-secondary/60">
      <span
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
        style={{ backgroundColor: `${color}14`, color }}
        aria-hidden
      >
        <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <p className="min-w-0 line-clamp-2 [overflow-wrap:anywhere] text-[15px] font-medium text-foreground">
            {transaction.note || getCategoryDisplayName(category, 'common.movement')}
          </p>
          {transaction.isImportant && (
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-primary/10 px-1.5 py-px text-[10px] font-semibold text-primary">
              <Star className="h-2.5 w-2.5" strokeWidth={2} />
              {t('common.importantBadge')}
            </span>
          )}
          {transaction.remindByEmail && (
            <span
              title={t('common.remindByEmailLabel')}
              className="inline-flex shrink-0 items-center rounded-full bg-secondary p-1 text-muted-foreground"
            >
              <Bell className="h-2.5 w-2.5" strokeWidth={2} />
              <span className="sr-only">{t('common.remindBadge')}</span>
            </span>
          )}
        </div>
        <p className="mt-0.5 flex items-center flex-wrap gap-x-1.5 gap-y-1 [overflow-wrap:anywhere] text-[12px] text-muted-foreground">
          <span>{getCategoryDisplayName(category)}</span>
          {account && (
            <>
              <span aria-hidden>·</span>
              <span className="min-w-0">{getAccountDisplayName(account)}</span>
              {account.includeInTotal === false && (
                <span className="shrink-0 rounded-full bg-secondary px-1.5 py-px text-[10px] font-medium text-muted-foreground">
                  {t('accounts.excludedBadge')}
                </span>
              )}
            </>
          )}
          {showDate && (
            <>
              <span aria-hidden>·</span>
              <span>{formatDate(new Date(`${transaction.date}T12:00:00`), { day: 'numeric', month: 'short' })}</span>
            </>
          )}
        </p>
      </div>

      <p
        dir="ltr"
        style={{ unicodeBidi: 'isolate' }}
        className={cn(
          'num col-start-2 row-start-2 justify-self-start [overflow-wrap:anywhere] sm:shrink-0 text-[15px] font-semibold',
          isIncome ? 'text-[hsl(var(--income))]' : 'text-foreground',
        )}
      >
        {isIncome ? '+' : '−'}
        {formatCurrency(transaction.amount, currency)}
      </p>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={t('common.rowOptions', {
              name: transaction.note || getCategoryDisplayName(category, 'common.movement'),
            })}
            className="col-start-3 row-start-1 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          {onShare && (
            <DropdownMenuItem onClick={onShare} className="gap-2">
              <ImageIcon className="h-4 w-4" strokeWidth={1.8} />
              {t('common.shareAsImage')}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={onEdit} className="gap-2">
            <Pencil className="h-4 w-4" strokeWidth={1.8} />
            {t('common.edit')}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={onDelete}
            className="gap-2 text-destructive focus:text-destructive"
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.8} />
            {t('common.delete')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}