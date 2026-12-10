import { useEffect, useState } from 'react';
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
import { cn } from '@/lib/utils';
import { useLedger } from '@/state/LedgerContext';
import { categoryIcon, CATEGORY_ICON_OPTIONS } from '@/lib/icons';
import { useI18n } from '@/i18n';
import { type Category, type TxType } from '@/lib/ledger';

const PALETTE = [
  '#C2563C',
  '#3E6F8E',
  '#C08A2E',
  '#145043',
  '#8A5A9B',
  '#4A7C59',
  '#A9713F',
  '#6B7A75',
  '#B2483A',
  '#2C7A8C',
];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Type the new category belongs to (fixed to the active tab). */
  type: TxType;
  /** Existing category to edit; omit to create a new one. */
  category?: Category | null;
  /** Called with the created/updated category, e.g. to auto-select it. */
  onSaved?: (category: Category) => void;
}

export function CategoryFormDialog({ open, onOpenChange, type, category = null, onSaved }: Props) {
  const { t } = useI18n();
  const { data, addCategory, updateCategory } = useLedger();
  const effectiveType: TxType = category?.type ?? type;

  const [name, setName] = useState('');
  const [icon, setIcon] = useState('dots');
  const [color, setColor] = useState(PALETTE[0]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(category?.name ?? '');
    setIcon(category?.icon ?? 'dots');
    setColor(category?.color ?? PALETTE[0]);
    setError('');
  }, [open, category]);

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t('common.categoryNameRequired'));
      return;
    }
    const duplicate = data.categories.some(
      (item) => item.id !== category?.id && item.type === effectiveType && item.name === trimmed,
    );
    if (duplicate) {
      setError(t('common.categoryExists'));
      return;
    }
    if (category) {
      const patch = { name: trimmed, icon, color };
      updateCategory(category.id, patch);
      onSaved?.({ ...category, ...patch });
      toast.success(t('common.categoryUpdated'));
    } else {
      const created = addCategory({
        name: trimmed,
        type: effectiveType,
        icon,
        color,
        budget: null,
      });
      onSaved?.(created);
      toast.success(t('common.categoryAdded'));
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] w-[calc(100vw-1.5rem)] max-w-md overflow-x-hidden overflow-y-auto rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle className="text-lg font-semibold">
            {category ? t('common.editCategory') : t('common.newCategory')}
          </DialogTitle>
          <DialogDescription className="text-[13px]">
            {effectiveType === 'expense'
              ? t('common.expenseCategoryDesc')
              : t('common.incomeCategoryDesc')}
          </DialogDescription>
        </DialogHeader>

        <div className="min-w-0 max-w-full space-y-4 pt-2 text-foreground">
          <div className="space-y-2">
            <Label htmlFor="cat-form-name" className="text-[13px] text-muted-foreground">
              {t('common.name')}
            </Label>
            <Input
              id="cat-form-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setError('');
              }}
              placeholder={t('common.categoryNamePlaceholder')}
              className="h-11 rounded-xl"
            />
            {error && <p className="text-[13px] text-destructive">{error}</p>}
          </div>

          <div className="space-y-2">
            <span className="block text-[13px] text-muted-foreground">{t('common.icon')}</span>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_ICON_OPTIONS.map((option) => {
                const Icon = categoryIcon(option.value);
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setIcon(option.value)}
                    aria-label={option.label}
                    title={option.label}
                    aria-pressed={icon === option.value}
                    className={cn(
                      'grid h-10 w-10 place-items-center rounded-lg border transition-colors',
                      icon === option.value
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border text-muted-foreground hover:bg-secondary',
                    )}
                  >
                    <Icon className="h-4 w-4" strokeWidth={1.8} />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-[13px] text-muted-foreground">{t('common.color')}</span>
            <div className="flex flex-wrap gap-2">
              {PALETTE.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setColor(item)}
                  aria-label={t('common.colorAria', { color: item })}
                  aria-pressed={color === item}
                  className={cn(
                    'h-8 w-8 rounded-full ring-offset-2 ring-offset-card transition-shadow',
                    color === item ? 'ring-2 ring-ring' : '',
                  )}
                  style={{ backgroundColor: item }}
                />
              ))}
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <Button onClick={submit} className="h-11 min-w-0 flex-1 rounded-xl text-sm font-semibold">
              {category ? t('common.saveEdit') : t('common.addCategory')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-11 shrink-0 rounded-xl px-4 text-muted-foreground"
            >
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
