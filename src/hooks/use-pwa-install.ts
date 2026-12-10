import { useCallback, useEffect, useState } from 'react';

/** The (non-standard) event Chromium fires when the app becomes installable. */
interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const iosStandalone =
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return window.matchMedia('(display-mode: standalone)').matches || iosStandalone;
}

function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const iOS = /iPad|iPhone|iPod/.test(ua);
  // iPadOS 13+ reports itself as a Mac, so fall back to touch capability.
  const iPadOs = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return iOS || iPadOs;
}

export type InstallOutcome = 'prompted' | 'ios-hint' | 'unavailable';

/**
 * Drives the "install as an app" flow: captures Chromium's
 * `beforeinstallprompt` (Chrome / Edge / Android) and detects when the page is
 * already running as an installed app, so the button can hide itself.
 */
export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(() => isStandalone());
  const [isIOS] = useState(() => isIosDevice());

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<InstallOutcome> => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') setInstalled(true);
      } finally {
        setDeferredPrompt(null);
      }
      return 'prompted';
    }
    if (isIOS) return 'ios-hint';
    return 'unavailable';
  }, [deferredPrompt, isIOS]);

  const hasPrompt = Boolean(deferredPrompt);
  return {
    /** Show the button only when installable and not already installed. */
    canInstall: !installed && (hasPrompt || isIOS),
    installed,
    isIOS,
    hasPrompt,
    promptInstall,
  };
}
