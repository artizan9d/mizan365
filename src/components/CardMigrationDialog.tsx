import { useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, CreditCard } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import { useI18n } from '@/i18n';
import { useLedger } from '@/state/LedgerContext';
import { categoryIcon } from '@/lib/icons';
import { getCategoryDisplayName, type Category } from '@/lib/ledger';
import { isLikelyCardCategoryName } from '@/lib/cardMigration';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface RowConfig {
  selected: boolean;
  closingDay: string;
  dueDay: string;
  fallbackCategoryId: string;
  deleteOld: boolean;
}

const isValidDay = (value: string) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 31;
};

export function CardMigrationDialog({ open, onOpenChange }: Props) {
  const { data, migrateCardCategories } = useLedger();
  const { t } = useI18n();
  const [rows, setRows] = useState<Record<string, RowConfig>>({});
  const [error, setError] = useState('');

  const defaultFallback = (category: Category): string => {
    const others = data.categories.filter((item) => item.id !== category.id);
    const preferredId = category.type === 'expense' ? 'cat_other' : 'cat_extra';
    return (
      others.find((item) => item.id === preferredId && item.type === category.type)?.id ??
      others.find((item) => item.type === category.type)?.id ??
      others[0]?.id ??
      ''
    );
  };

  useEffect(() => {
    if (!open) return;
    const next: Record<string, RowConfig> = {};
    data.categories.forEach((category) => {
      next[category.id] = {
        selected: isLikelyCardCategoryName(getCategoryDisplayName(category)),
        closingDay: '25',
        dueDay: '4',
        fallbackCategoryId: defaultFallback(category),
        deleteOld: true,
      };
    });
    setRows(next);
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, data.categories]);

  const selectedCategories = useMemo(
    () => data.categories.filter((category) => rows[category.id]?.selected),
    [data.categories, rows],
  );

  const updateRow = (id: string, patch: Partial<RowConfig>) => {
    setRows((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
    setError('');
  };

  const submit = () => {
    if (selectedCategories.length === 0) {
      setError(t('migration.errorSelect'));
      return;
    }
    const categoryIds = new Set(data.categories.map((category) => category.id));
    for (const category of selectedCategories) {
      const row = rows[category.id];
      if (!row) continue;
      if (!isValidDay(row.closingDay) || !isValidDay(row.dueDay)) {
        setError(t('migration.errorDays'));
        return;
      }
      if (!row.fallbackCategoryId || !categoryIds.has(row.fallbackCategoryId)) {
        setError(t('migration.errorFallback'));
        return;
      }
      if (row.fallbackCategoryId === category.id) {
        setError(t('migration.errorFallback'));
        return;
      }
    }
    const result = migrateCardCategories(
      selectedCategories.map((category) => {
        const row = rows[category.id];
        return {
          categoryId: category.id,
          statementClosingDay: Number.parseInt(row.closingDay, 10),
          statementDueDay: Number.parseInt(row.dueDay, 10),
          fallbackCategoryId: row.fallbackCategoryId,
          deleteOldCategory: row.deleteOld,
        };
      }),
    );
    toast.success(
      t('migration.success', {
        accounts: result.accountsCreated,
        transactions: result.movedTransactions,
        categories: result.deletedCategories,
      }),
    );
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-xl overflow-y-auto overflow-x-hidden rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
            <ArrowRightLeft className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.9} />
            <span className="min-w-0 truncate">{t('migration.title')}</span>
          </DialogTitle>
          <DialogDescription className="text-[13px] leading-6">
            {t('migration.desc')}
          </DialogDescription>
        </DialogHeader>

        <div className="min-w-0 space-y-3">
          <p className="text-[12.5px] leading-6 text-muted-foreground">{t('migration.selectHint')}</p>

          {data.categories.length === 0 ? (
            <p className="rounded-xl bg-secondary px-3 py-6 text-center text-[13px] text-muted-foreground">
              {t('migration.noCategories')}
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.categories.map((category) => {
                const row = rows[category.id];
                if (!row) return null;
                const Icon = categoryIcon(category.icon);
                const fallbacks = data.categories.filter((item) => item.id !== category.id);
                return (
                  <div
                    key={category.id}
                    className={cn(
                      'rounded-xl border p-3 transition-colors',
                      row.selected ? 'border-primary/40 bg-primary/[0.03]' : 'border-border',
                    )}
                  >
                    <label
                      htmlFor={`mig-${category.id}`}
                      className="flex cursor-pointer items-center gap-3"
                    >
                      <Checkbox
                        id={`mig-${category.id}`}
                        checked={row.selected}
                        onCheckedChange={(value) => updateRow(category.id, { selected: value === true })}
                      />
                      <span
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg"
                        style={{ backgroundColor: `${category.color}14`, color: category.color }}
                        aria-hidden
                      >
                        <Icon className="h-4 w-4" strokeWidth={1.8} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-medium text-foreground">
                          {getCategoryDisplayName(category)}
                        </span>
                        <span className="block text-[11px] text-muted-foreground">
                          {category.type === 'expense' ? t('common.expense') : t('common.income')}
                        </span>
                      </span>
                      {row.selected && (
                        <CreditCard className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.8} />
                      )}
                    </label>

                    {row.selected && (
                      <div className="mt-3 space-y-3 border-t border-border/70 pt-3">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <Label
                              htmlFor={`mig-closing-${category.id}`}
                              className="text-[11.5px] text-muted-foreground"
                            >
                              {t('migration.closingDay')}
                            </Label>
                            <Input
                              id={`mig-closing-${category.id}`}
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={31}
                              value={row.closingDay}
                              onChange={(event) =>
                                updateRow(category.id, { closingDay: event.target.value })
                              }
                              className="num h-10 rounded-lg"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label
                              htmlFor={`mig-due-${category.id}`}
                              className="text-[11.5px] text-muted-foreground"
                            >
                              {t('migration.dueDay')}
                            </Label>
                            <Input
                              id={`mig-due-${category.id}`}
                              type="number"
                              inputMode="numeric"
                              min={1}
                              max={31}
                              value={row.dueDay}
                              onChange={(event) =>
                                updateRow(category.id, { dueDay: event.target.value })
                              }
                              className="num h-10 rounded-lg"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <Label
                            htmlFor={`mig-fallback-${category.id}`}
                            className="text-[11.5px] text-muted-foreground"
                          >
                            {t('migration.fallbackLabel')}
                          </Label>
                          <select
                            id={`mig-fallback-${category.id}`}
                            value={row.fallbackCategoryId}
                            onChange={(event) =>
                              updateRow(category.id, { fallbackCategoryId: event.target.value })
                            }
                            className="flex h-10 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-[13px] text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                          >
                            <option value="" disabled>
                              {t('migration.fallbackPlaceholder')}
                            </option>
                            {fallbacks.map((option) => (
                              <option key={option.id} value={option.id}>
                                {getCategoryDisplayName(option)}
                              </option>
                            ))}
                          </select>
                        </div>

                        <label
                          htmlFor={`mig-delete-${category.id}`}
                          className="flex cursor-pointer items-center gap-2.5"
                        >
                          <Checkbox
                            id={`mig-delete-${category.id}`}
                            checked={row.deleteOld}
                            onCheckedChange={(value) =>
                              updateRow(category.id, { deleteOld: value === true })
                            }
                          />
                          <span className="text-[12.5px] text-foreground">
                            {t('migration.deleteOld')}
                          </span>
                        </label>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {error && <p className="text-[13px] text-destructive">{error}</p>}

          <div className="flex gap-2 pt-1">
            <Button
              onClick={submit}
              disabled={selectedCategories.length === 0}
              className="h-11 min-w-0 flex-1 rounded-xl text-sm font-semibold"
            >
              {t('migration.submit')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-11 shrink-0 rounded-xl px-4 text-muted-foreground"
            >
              {t('migration.cancel')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
