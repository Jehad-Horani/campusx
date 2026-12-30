'use client';

import React from 'react';
import { useStore } from '@/lib/store';
import { CheckCircle2, AlertTriangle, ShieldAlert, Info, X } from 'lucide-react';

export function ToastNotification() {
  const { toastMessage, toastSeverity, clearToast } = useStore();

  if (!toastMessage) return null;

  const isWarning = toastSeverity === 'warning';
  const isError = toastSeverity === 'error';
  const isInfo = toastSeverity === 'info';

  const containerClass = isError
    ? 'bg-[#7F1D1D] text-white border-[#FCA5A5]/30'
    : isWarning
    ? 'bg-[#78350F] text-white border-[#FCD34D]/30'
    : 'bg-[#0D1628] text-white border-white/10';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-[80] max-w-md rounded-xl border px-4 py-3 shadow-xl flex items-start gap-3 animate-in fade-in slide-in-from-bottom-4 duration-200 ${containerClass}`}
    >
      {isError ? (
        <ShieldAlert className="w-4 h-4 text-[#FCA5A5] shrink-0 mt-0.5" />
      ) : isWarning ? (
        <AlertTriangle className="w-4 h-4 text-[#FCD34D] shrink-0 mt-0.5" />
      ) : isInfo ? (
        <Info className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
      ) : (
        <CheckCircle2 className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
      )}
      <div className="text-xs font-medium leading-relaxed flex-1 break-words">{toastMessage}</div>
      <button
        type="button"
        onClick={clearToast}
        aria-label="Dismiss notification"
        className="text-white/70 hover:text-white transition-colors shrink-0 cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
