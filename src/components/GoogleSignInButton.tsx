import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { initializeGoogleIdentity, renderGoogleButton } from '@/lib/auth';
import { cn } from '@/lib/utils';

interface Props {
  /** Rendered width of the official Google button (200–400px). */
  width?: number;
  className?: string;
}

/**
 * Renders Google's official sign-in button inside a real, visible container.
 *
 * Using `renderButton` (instead of a hidden programmatic click or `prompt()`)
 * means the visitor taps Google's own widget, which works consistently across
 * Safari, Edge, Firefox, Brave and Chrome.
 */
export function GoogleSignInButton({ width = 280, className }: Props) {
  const { completeGoogleLogin } = useAuth();
  const holderRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    setStatus('loading');
    initializeGoogleIdentity(completeGoogleLogin)
      .then(() => {
        if (active) setStatus('ready');
      })
      .catch((error: unknown) => {
        if (!active) return;
        setStatus('error');
        setMessage(
          error instanceof Error ? error.message : 'تعذّر تحميل خدمة تسجيل الدخول من Google',
        );
      });
    return () => {
      active = false;
    };
  }, [completeGoogleLogin]);

  useEffect(() => {
    if (status !== 'ready' || !holderRef.current) return;
    const holder = holderRef.current;
    holder.innerHTML = '';
    const rendered = renderGoogleButton(holder, { width });
    if (!rendered) {
      setStatus('error');
      setMessage('تعذّر عرض زر تسجيل الدخول من Google');
      return;
    }
    // If Google never injects its widget (e.g. a misconfigured client id),
    // surface a clear fallback instead of an empty box.
    const timer = window.setTimeout(() => {
      if (!holder.childElementCount) {
        setStatus('error');
        setMessage('تعذّر عرض زر تسجيل الدخول من Google، تحقّق من إعداد VITE_GOOGLE_CLIENT_ID');
      }
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [status, width]);

  if (status === 'error') {
    return (
      <p
        className={cn(
          'rounded-xl border border-border bg-secondary/60 px-3 py-2 text-[11.5px] leading-5 text-muted-foreground',
          className,
        )}
      >
        {message}
      </p>
    );
  }

  return (
    <div className={cn('flex flex-col items-center', className)}>
      <div ref={holderRef} style={{ minHeight: 44 }} />
      {status === 'loading' && (
        <span className="flex items-center gap-2 py-3 text-[12px] text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          جارٍ تحميل زر Google...
        </span>
      )}
    </div>
  );
}
