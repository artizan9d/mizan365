import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/i18n';
import { getAccountDisplayName, type Account, type Debt } from '@/lib/ledger';
import { useLedger } from '@/state/LedgerContext';

export function RenameButton({ item }: { item: Account | Debt }) {
  const { data, updateAccount, updateDebt } = useLedger();
  const { t } = useI18n();
  const account = 'name' in item;
  const current = account ? getAccountDisplayName(item) : item.counterparty;
  const title = t(account ? 'accounts.rename' : 'commitments.rename');
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(current);
  const name = value.trim();
  const duplicate = open && account && data.accounts.some(other =>
    other.id !== item.id && getAccountDisplayName(other).toLowerCase() === name.toLowerCase());
  const disabled = !name || name === current || duplicate;
  return (
    <Dialog open={open} onOpenChange={next => {
      if (next) setValue(current);
      setOpen(next);
    }}>
      <DialogTrigger asChild>
        <button type="button" title={title} aria-label={title + ' — ' + current}
          className="grid size-9 shrink-0 place-items-center rounded-lg opacity-80 hover:bg-secondary hover:text-primary hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring">
          <Pencil size={16} />
        </button>
      </DialogTrigger>
      <DialogContent className="w-[calc(100vw-32px)] max-w-sm rounded-2xl">
        <DialogTitle>{title}</DialogTitle>
        <form className="space-y-4" onSubmit={event => {
          event.preventDefault();
          if (disabled) return;
          if (account) updateAccount(item.id, { name, customName: true });
          else updateDebt(item.id, { counterparty: name });
          setOpen(false);
        }}>
          <Input autoFocus dir="auto" aria-label={title} value={value}
            onFocus={event => event.target.select()} onChange={event => setValue(event.target.value)} />
          {duplicate && <p role="alert" className="text-sm text-destructive">{t('accounts.errorNameTaken')}</p>}
          <div className="flex gap-2">
            <Button className="flex-1" disabled={disabled}>{t('common.saveEdit')}</Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
