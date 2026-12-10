import { useCallback, useEffect, useState } from 'react';

/** The (non-standard) event Chromium fires when the app becomes installable. */
export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

declare global {
  interface Window {
    /**
     * Set by the inline script in index.html as early as possible, so the
     * `beforeinstallprompt` event is never lost while React is still loading.
     */
    __deferredInstallPrompt?: BeforeInstallPromptEvent | null;
  }
}

/** Fired when one consumer uses the shared prompt, so every hook resets. */
const CONSUMED_EVENT = 'mizan:install-prompt-consumed';

function readGlobalPrompt(): BeforeInstallPromptEvent | null {
  if (typeof window === 'undefined') return null;
  return window.__deferredInstallPrompt ?? null;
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
 * Drives the "install as an app" flow: reads the `beforeinstallprompt` event
 * captured early by index.html (Chrome / Edge / Android) and detects when the
 * page is already running as an installed app, so the UI can hide itself.
 */
export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    readGlobalPrompt(),
  );
  const [installed, setInstalled] = useState(() => isStandalone());
  const [isIOS] = useState(() => isIosDevice());

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      const promptEvent = event as BeforeInstallPromptEvent;
      window.__deferredInstallPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };
    const onConsumed = () => setDeferredPrompt(null);
    const onInstalled = () => {
      window.__deferredInstallPrompt = null;
      setInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener(CONSUMED_EVENT, onConsumed);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener(CONSUMED_EVENT, onConsumed);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<InstallOutcome> => {
    const prompt = deferredPrompt ?? readGlobalPrompt();
    if (prompt) {
      try {
        await prompt.prompt();
        const choice = await prompt.userChoice;
        if (choice.outcome === 'accepted') setInstalled(true);
      } finally {
        window.__deferredInstallPrompt = null;
        setDeferredPrompt(null);
        window.dispatchEvent(new Event(CONSUMED_EVENT));
      }
      return 'prompted';
    }
    if (isIOS) return 'ios-hint';
    return 'unavailable';
  }, [deferredPrompt, isIOS]);

  const hasPrompt = Boolean(deferredPrompt) || Boolean(readGlobalPrompt());
  return {
    /** Show the install UI only when installable and not already installed. */
    canInstall: !installed && (hasPrompt || isIOS),
    installed,
    isIOS,
    hasPrompt,
    promptInstall,
  };
}
