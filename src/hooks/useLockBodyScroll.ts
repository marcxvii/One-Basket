import { useEffect } from 'react';

let activeModalLocks = 0;
let savedBodyOverflow = '';
let savedHtmlOverflow = '';

/**
 * Reference-counted scroll lock for modals so opening any modal (or stacked modals)
 * prevents the background page from scrolling on both desktop and mobile WebViews.
 */
export function useLockBodyScroll(enabled = true) {
  useEffect(() => {
    if (!enabled) return;

    if (activeModalLocks === 0) {
      savedBodyOverflow = document.body.style.overflow;
      savedHtmlOverflow = document.documentElement.style.overflow;
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
    }
    activeModalLocks += 1;

    return () => {
      activeModalLocks = Math.max(0, activeModalLocks - 1);
      if (activeModalLocks === 0) {
        document.body.style.overflow = savedBodyOverflow;
        document.documentElement.style.overflow = savedHtmlOverflow;
      }
    };
  }, [enabled]);
}
