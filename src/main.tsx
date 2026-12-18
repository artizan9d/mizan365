import './lib/funcsea-runtime-compat';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { getActiveLang, loadLanguage } from './i18n';

async function initializeApp() {
  // Prerendered blog pages are served as pure static HTML for SEO.
  // Intentionally skip React mounting so the crawler-facing markup stays
  // lightweight and self-contained — no client-side hydration needed.
  if (
    document
      .querySelector('meta[name="prerender-static-page"]')
      ?.getAttribute('content') === 'blog'
  ) {
    return;
  }

  await loadLanguage(getActiveLang()).catch(() => {
    console.warn('Language unavailable, using Arabic fallback');
  });
  createRoot(document.getElementById('root')!).render(<App />);

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    const register = async () => {
      try {
        const initialVisit = !navigator.serviceWorker.controller;
        await navigator.serviceWorker.register('/sw.js');
        if (initialVisit) {
          // Requests made before the worker took control cannot trigger fetch events.
          const worker = await navigator.serviceWorker.ready;
          const assets = performance.getEntriesByType('resource').map(entry => entry.name)
            .filter(url => url.startsWith(location.origin + '/assets/'));
          worker.active?.postMessage({ type: 'warm-assets', assets });
        }
      } catch (error) {
        console.warn('Offline cache unavailable', error);
      }
    };
    if (document.readyState === 'complete') void register();
    else window.addEventListener('load', register, { once: true });
  }
}

initializeApp();
