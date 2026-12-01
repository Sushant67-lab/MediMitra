import { useEffect } from 'react';

let activeLockCount = 0;
let prevHtmlOverflow = '';
let prevBodyOverflow = '';
let prevBodyPaddingRight = '';
let prevBodyOverscroll = '';

/**
 * Freezes background page scrolling while any pop-up / modal is open,
 * supporting nested or back-to-back modals without layout shift.
 */
export function useModalScrollLock(isOpen: boolean) {
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }

    if (activeLockCount === 0) {
      const docEl = document.documentElement;
      const body = document.body;
      prevHtmlOverflow = docEl.style.overflow;
      prevBodyOverflow = body.style.overflow;
      prevBodyPaddingRight = body.style.paddingRight;
      prevBodyOverscroll = body.style.overscrollBehavior;

      const scrollbarWidth = window.innerWidth - docEl.clientWidth;
      if (scrollbarWidth > 0) {
        body.style.paddingRight = `${scrollbarWidth}px`;
      }
      docEl.style.overflow = 'hidden';
      body.style.overflow = 'hidden';
      body.style.overscrollBehavior = 'none';
    }

    activeLockCount += 1;

    return () => {
      activeLockCount = Math.max(0, activeLockCount - 1);
      if (activeLockCount === 0) {
        const docEl = document.documentElement;
        const body = document.body;
        docEl.style.overflow = prevHtmlOverflow;
        body.style.overflow = prevBodyOverflow;
        body.style.paddingRight = prevBodyPaddingRight;
        body.style.overscrollBehavior = prevBodyOverscroll;
      }
    };
  }, [isOpen]);
}
