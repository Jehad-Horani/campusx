'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useStore } from '@/lib/store';

function scrollPageToTop() {
  if (typeof window === 'undefined') return;
  try {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  } catch {
    window.scrollTo(0, 0);
  }
  if (document.documentElement) {
    document.documentElement.scrollTop = 0;
  }
  if (document.body) {
    document.body.scrollTop = 0;
  }
}

export function ScrollToTop() {
  const pathname = usePathname();
  const { activeView, isAuthenticated, isAuthReady, student } = useStore();
  const onboardingCompleted = student.onboardingCompleted;

  useEffect(() => {
    if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
      try {
        window.history.scrollRestoration = 'manual';
      } catch {
        // ignore browser restrictions
      }
    }
  }, []);

  useEffect(() => {
    scrollPageToTop();
    const rafId = window.requestAnimationFrame(() => {
      scrollPageToTop();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [pathname, activeView, isAuthenticated, isAuthReady, onboardingCompleted]);

  return null;
}
