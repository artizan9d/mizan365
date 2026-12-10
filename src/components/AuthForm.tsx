import { useEffect, useState } from 'react';
import { ArrowLeft, Check, KeyRound, Loader2, Mail, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { useLocalAccount } from '@/state/LocalAccountContext';
import { AccountError, isEmailValid, isPinValid, loadAccount } from '@/lib/localAccount';
import { useI18n, type MessageKey } from '@/i18n';

export type AuthMode = 'signin' | 'register' | 'recover';

const AUTH_TITLE_KEYS: Record<AuthMode, MessageKey> = {
  signin: 'authForm.title.signin',
  register: 'authForm.title.register',
  recover: 'authForm.title.recover',
};

interface Props {
  initialMode?: AuthMode;
  /** Set false when the surrounding surface already renders its own heading. */
  showHeader?: boolean;
  reason?: string;
  onDone?: () => void;
}

/**
 * Single login surface shared by the profile page and the login modal:
 * email + PIN, PIN recovery, and the optional Google cloud-sync path.
 */
export function AuthForm({ initialMode = 'signin', showHeader = true, reason, onDone }: Props) {
  const { register, signIn, recover, account } = useLocalAccount();
  const { t } = useI18n();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [email, setEmail] = useState(account?.email ?? '');
  const [pin, setPin] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [newPin, setNewPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    setEmail((prev) => prev || account?.email || '');
  }, [account?.email]);

  const submit = async () => {
    setError('');
    setBusy(true);
    try {
      if (mode === 'register') {
        if (!isEmailValid(email)) throw new AccountError(t('authForm.error.email'));
        if (!isPinValid(pin)) throw new AccountError(t('authForm.error.pin'));
        await register(email, pin, name);
        const created = loadAccount();
        toast.success(
          created
            ? t('authForm.toast.createdWithCode', { code: created.recoveryCode })
            : t('authForm.toast.created'),
        );
        onDone?.();
      } else if (mode === 'signin') {
        const ok = await signIn(email, pin);
        if (!ok) throw new AccountError(t('authForm.error.invalid'));
        toast.success(t('authForm.toast.welcomeBack'));
        onDone?.();
      } else {
        if (!isPinValid(newPin)) throw new AccountError(t('authForm.error.pin'));
        await recover(email, code, newPin);
        toast.success(t('authForm.toast.pinUpdated'));
        onDone?.();
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : t('authForm.error.generic'));
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
  };

  return (
    <div className="space-y-4">
      {showHeader && (
        <div>
          <h2 className="text-[17px] font-semibold text-foreground">{t(AUTH_TITLE_KEYS[mode])}</h2>
          <p className="mt-1 text-[12px] leading-6 text-muted-foreground">
            {reason ?? t('authForm.defaultReason')}
          </p>
        </div>
      )}

      {mode === 'register' && (
        <div className="space-y-1.5">
          <Label htmlFor="auth-name" className="text-[13px] text-muted-foreground">
            {t('authForm.nameLabel')}
          </Label>
          <Input
            id="auth-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('authForm.namePlaceholder')}
            className="h-11 rounded-xl"
          />
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="auth-email" className="text-[13px] text-muted-foreground">
          {t('authForm.emailLabel')}
        </Label>
        <div className="relative">
          <Mail
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            id="auth-email"
            type="email"
            inputMode="email"
            dir="ltr"
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              setError('');
            }}
            placeholder="you@example.com"
            className="h-11 rounded-xl pl-10 pr-3 text-left"
          />
        </div>
      </div>

      {mode !== 'recover' ? (
        <div className="space-y-1.5">
          <Label htmlFor="auth-pin" className="text-[13px] text-muted-foreground">
            {t('authForm.pinLabel')}
          </Label>
          <div className="relative">
            <KeyRound
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="auth-pin"
              type="password"
              inputMode="numeric"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              value={pin}
              onChange={(event) => {
                setPin(event.target.value.replace(/\D/g, '').slice(0, 8));
                setError('');
              }}
              placeholder="••••"
              className="num h-11 rounded-xl pl-10 pr-3 text-left tracking-[0.4em]"
            />
          </div>
        </div>
      ) : (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="auth-code" className="text-[13px] text-muted-foreground">
              {t('authForm.recoveryCodeLabel')}
            </Label>
            <Input
              id="auth-code"
              inputMode="numeric"
              value={code}
              onChange={(event) => {
                setCode(event.target.value.replace(/\D/g, '').slice(0, 6));
                setError('');
              }}
              placeholder="000000"
              className="num h-11 rounded-xl text-start tracking-[0.3em]"
            />
            <p className="text-[11px] leading-5 text-muted-foreground">
              {t('authForm.recoveryCodeHint')}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="auth-newpin" className="text-[13px] text-muted-foreground">
              {t('authForm.newPinLabel')}
            </Label>
            <Input
              id="auth-newpin"
              type="password"
              inputMode="numeric"
              value={newPin}
              onChange={(event) => {
                setNewPin(event.target.value.replace(/\D/g, '').slice(0, 8));
                setError('');
              }}
              placeholder="••••"
              className="num h-11 rounded-xl text-start tracking-[0.4em]"
            />
          </div>
        </>
      )}

      {error && (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-[12.5px] leading-6 text-destructive">
          {error}
        </p>
      )}

      <Button onClick={submit} disabled={busy} className="h-11 w-full gap-2 rounded-xl text-sm font-semibold">
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Check className="h-4 w-4" strokeWidth={2.3} />
        )}
        {mode === 'register'
          ? t('authForm.submit.register')
          : mode === 'recover'
            ? t('authForm.submit.recover')
            : t('authForm.submit.signin')}
      </Button>

      <div className="flex items-center justify-between gap-2 text-[12px]">
        {mode === 'signin' ? (
          <>
            <button
              type="button"
              onClick={() => switchMode('recover')}
              className="font-medium text-primary hover:underline"
            >
              {t('authForm.forgot')}
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className="text-muted-foreground hover:text-foreground"
            >
              {t('authForm.newAccount')}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => switchMode('signin')}
            className="flex items-center gap-1 font-medium text-primary hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2.1} />
            {t('authForm.backToSignin')}
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        <span className="h-px flex-1 bg-border" />
        <span className="text-[11px] text-muted-foreground">{t('authForm.or')}</span>
        <span className="h-px flex-1 bg-border" />
      </div>

      <GoogleSignInButton className="w-full" />
      <p className="flex items-start gap-1.5 text-center text-[10.5px] leading-5 text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" strokeWidth={2} />
        {t('authForm.googleNote')}
      </p>
    </div>
  );
}