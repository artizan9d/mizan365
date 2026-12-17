import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { AmountInput } from '@/components/AmountInput';
import { useLedger } from '@/state/LedgerContext';
import { useI18n } from '@/i18n';
import { CURRENCIES, getAccountDisplayName, todayIso, type Transfer } from '@/lib/ledger';
import { resolveAmount } from '@/lib/mathEval';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (input: Omit<Transfer, 'id'>) => void;
  /** Account preselected in the "from" field whenever the dialog opens. */
  defaultFromAccountId?: string | null;
  /** Account preselected in the "to" field whenever the dialog opens. */
  defaultToAccountId?: string | null;
}

export function TransferDialog({
  open,
  onOpenChange,
  onSubmit,
  defaultFromAccountId,
  defaultToAccountId,
}: Props) {
  const { t } = useI18n();
  const { data } = useLedger();
  const [from, setFrom] = useState(data.accounts[0]?.id ?? '');
  const [to, setTo] = useState(data.accounts[1]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  // Re-seed the fields on every open, honouring the requested source account.
  useEffect(() => {
    if (!open) return;
    const accounts = data.accounts;
    const nextFrom =
      defaultFromAccountId && accounts.some((account) => account.id === defaultFromAccountId)
        ? defaultFromAccountId
        : accounts[0]?.id ?? '';
    setFrom(nextFrom);
    const nextTo =
      defaultToAccountId &&
      defaultToAccountId !== nextFrom &&
      accounts.some((account) => account.id === defaultToAccountId)
        ? defaultToAccountId
        : accounts.find((account) => account.id !== nextFrom)?.id ?? '';
    setTo(nextTo);
    setAmount('');
    setNote('');
    setDate(todayIso());
    setError('');
  }, [open, defaultFromAccountId, defaultToAccountId, data.accounts]);

  const reset = () => {
    setAmount('');
    setNote('');
    setDate(todayIso());
    setError('');
  };

  const submit = () => {
    const parsed = resolveAmount(amount);
    if (!from || !to) {
      setError(t('common.chooseTwoAccounts'));
      return;
    }
    if (from === to) {
      setError(t('common.transferSameAccount'));
      return;
    }
    if (parsed <= 0) {
      setError(t('common.enterPositiveAmount'));
      return;
    }
    onSubmit({ fromAccountId: from, toAccountId: to, amount: parsed, date, note: note.trim() });
    reset();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <DialogContent className="w-[calc(100vw-24px)] max-w-md rounded-2xl">
        <DialogHeader className="text-start">
          <DialogTitle className="text-lg font-semibold">{t('common.transferBetweenAccounts')}</DialogTitle>
          <DialogDescription className="text-[13px]">
            {t('common.transferDesc')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="from" className="text-[13px] text-muted-foreground">
                {t('common.from')}
              </Label>
              <select
                id="from"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                className="h-11 w-full rounded-xl border border-input bg-card px-3 text-[13px]"
              >
                {data.accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {getAccountDisplayName(account)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="to" className="text-[13px] text-muted-foreground">
                {t('common.to')}
              </Label>
              <select
                id="to"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                className="h-11 w-full rounded-xl border border-input bg-card px-3 text-[13px]"
              >
                {data.accounts.map((account) => (
                  <option key={account.id} value={account.id}>
                    {getAccountDisplayName(account)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="trf-amount" className="text-[13px] text-muted-foreground">
              {t('common.amount')}
            </Label>
            <AmountInput
              id="trf-amount"
              value={amount}
              onChange={(next) => {
                setAmount(next);
                setError('');
              }}
              placeholder="0.00"
              suffix={CURRENCIES[data.settings.currency].symbol}
              invalid={Boolean(error) && resolveAmount(amount) <= 0}
              aria-label={t('common.transferAmountAria')}
            />
            {error && <p className="text-[13px] text-destructive">{error}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="trf-date" className="text-[13px] text-muted-foreground">
                {t('common.date')}
              </Label>
              <Input
                id="trf-date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value || todayIso())}
                className="num h-11 rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="trf-note" className="text-[13px] text-muted-foreground">
                {t('common.note')}
              </Label>
              <Input
                id="trf-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={t('common.optional')}
                className="h-11 rounded-xl"
              />
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <Button onClick={submit} className="h-11 flex-1 rounded-xl text-sm font-semibold">
              {t('common.transfer')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-11 rounded-xl px-4 text-muted-foreground"
            >
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
