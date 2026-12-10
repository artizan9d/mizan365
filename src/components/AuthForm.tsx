import { useEffect, useState } from 'react';
import { ArrowLeft, Check, KeyRound, Loader2, Mail, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { useLocalAccount } from '@/state/LocalAccountContext';
import { AccountError, isEmailValid, isPinValid, loadAccount } from '@/lib/localAccount';

export type AuthMode = 'signin' | 'register' | 'recover';

export const AUTH_TITLES: Record<AuthMode, string> = {
  signin: 'تسجيل الدخول',
  register: 'أنشئ حسابك',
  recover: 'استعادة الرمز السري',
};

const DEFAULT_REASON = 'حسابك على هذا الجهاز، ومزامنة اختيارية عبر Google بين أجهزتك.';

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
  const { login: googleLogin, loading: authLoading } = useAuth();
  const { register, signIn, recover, account } = useLocalAccount();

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
        if (!isEmailValid(email)) throw new AccountError('اكتب بريدًا إلكترونيًا صحيحًا');
        if (!isPinValid(pin)) throw new AccountError('الرمز السري من 4 إلى 8 أرقام');
        await register(email, pin, name);
        const created = loadAccount();
        toast.success(
          created ? `تم إنشاء حسابك · رمز الاستعادة ${created.recoveryCode}` : 'تم إنشاء حسابك',
        );
        onDone?.();
      } else if (mode === 'signin') {
        const ok = await signIn(email, pin);
        if (!ok) throw new AccountError('البريد أو الرمز السري غير صحيح');
        toast.success('مرحبًا بعودتك');
        onDone?.();
      } else {
        if (!isPinValid(newPin)) throw new AccountError('الرمز السري من 4 إلى 8 أرقام');
        await recover(email, code, newPin);
        toast.success('تم تحديث رمزك السري');
        onDone?.();
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'حدث خطأ، حاول مرة أخرى');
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
          <h2 className="text-[17px] font-semibold text-foreground">{AUTH_TITLES[mode]}</h2>
          <p className="mt-1 text-[12px] leading-6 text-muted-foreground">{reason ?? DEFAULT_REASON}</p>
        </div>
      )}

      {mode === 'register' && (
        <div className="space-y-1.5">
          <Label htmlFor="auth-name" className="text-[13px] text-muted-foreground">
            اسمك (اختياري)
          </Label>
          <Input
            id="auth-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="مثال: أحمد"
            className="h-11 rounded-xl"
          />
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="auth-email" className="text-[13px] text-muted-foreground">
          البريد الإلكتروني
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
            الرمز السري (4–8 أرقام)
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
              رمز الاستعادة (6 أرقام)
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
              رمز الاستعادة يظهر لك عند إنشاء الحساب، وفي بطاقة حسابك.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="auth-newpin" className="text-[13px] text-muted-foreground">
              الرمز السري الجديد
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
        {mode === 'register' ? 'إنشاء الحساب' : mode === 'recover' ? 'تحديث الرمز' : 'دخول'}
      </Button>

      <div className="flex items-center justify-between gap-2 text-[12px]">
        {mode === 'signin' ? (
          <>
            <button
              type="button"
              onClick={() => switchMode('recover')}
              className="font-medium text-primary hover:underline"
            >
              نسيت كلمة السر؟
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className="text-muted-foreground hover:text-foreground"
            >
              حساب جديد
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => switchMode('signin')}
            className="flex items-center gap-1 font-medium text-primary hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2.1} />
            العودة لتسجيل الدخول
          </button>
        )}
      </div>

      <div className="flex items-center gap-2">
        <span className="h-px flex-1 bg-border" />
        <span className="text-[11px] text-muted-foreground">أو</span>
        <span className="h-px flex-1 bg-border" />
      </div>

      <button
        type="button"
        onClick={() => googleLogin()}
        disabled={authLoading}
        className={cn(
          'flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-border bg-card text-[13px] font-semibold text-foreground transition-colors hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60',
        )}
      >
        <span className="grid h-6 w-6 place-items-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
          G
        </span>
        المتابعة باستخدام Google
      </button>
      <p className="flex items-start gap-1.5 text-center text-[10.5px] leading-5 text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" strokeWidth={2} />
        Google لمزامنة دفترك سحابيًا فقط — رمزك السري يبقى على جهازك.
      </p>
    </div>
  );
}