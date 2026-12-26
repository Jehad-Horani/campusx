'use client';

import React from 'react';
import { useStore } from '@/lib/store';
import { CheckCircle2 } from 'lucide-react';

export function ToastNotification() {
  const { toastMessage } = useStore();

  if (!toastMessage) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 max-w-sm rounded-xl bg-[#0D1628] text-white border border-white/10 px-4 py-3 shadow-lg flex items-center gap-3 animate-in fade-in slide-in-from-bottom-4 duration-200">
      <CheckCircle2 className="w-4 h-4 text-[#38BDF8] shrink-0" />
      <div className="text-xs font-medium leading-relaxed">{toastMessage}</div>
    </div>
  );
}
