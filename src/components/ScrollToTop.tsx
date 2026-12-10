import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Instantly jump every scrollable surface back to the very top. */
function resetScrollPosition(): void {
  try {
    // `instant` overrides any CSS `scroll-behavior: smooth`.
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  } catch {
    window.scrollTo(0, 0);
  }

  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;

  // Any scrollable container in the shell (e.g. <main> with overflow-y-auto).
  const containers = document.querySelectorAll<HTMLElement>(
    'main, [data-scroll-container], .overflow-y-auto, .overflow-auto',
  );
  containers.forEach((element) => {
    if (element.scrollTop !== 0) element.scrollTop = 0;
  });
}

/**
 * Resets the scroll position to the top on every route (and query) change, so
 * navigating between pages or tabs never leaves the user at the bottom.
 */
export function ScrollToTop() {
  const location = useLocation();

  useEffect(() => {
    // Stop the browser from restoring the previous (possibly bottom) offset.
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    resetScrollPosition();
  }, [location.pathname, location.search, location.key]);

  return null;
}
