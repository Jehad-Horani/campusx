'use client';

import React, { useState } from 'react';
import { Lock, HeartHandshake, PhoneCall, CheckCircle2, Languages } from 'lucide-react';
import { MHLanguage } from '@/lib/mental-health/types';
import { MH_COPY } from '@/components/mental-health/copy';

interface ConsentModalProps {
  language: MHLanguage;
  onToggleLanguage: () => void;
  onAccept: (allowLongTermSummary: boolean) => Promise<void>;
  isSubmitting: boolean;
  error: string | null;
}

export function ConsentModal({
  language,
  onToggleLanguage,
  onAccept,
  isSubmitting,
  error,
}: ConsentModalProps) {
  const c = MH_COPY[language].consent;
  const isRtl = language === 'ar';

  const [acceptedScope, setAcceptedScope] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [allowLongTermSummary, setAllowLongTermSummary] = useState(false);

  const canSubmit = acceptedScope && acceptedPrivacy && !isSubmitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    await onAccept(allowLongTermSummary);
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="max-w-2xl mx-auto my-4 bg-white rounded-2xl border border-[#E5EAF1] p-6 sm:p-8 space-y-6"
    >
      <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#EEF2F6]">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-[#0F172A] tracking-tight">{c.title}</h2>
          <p className="text-xs sm:text-sm text-[#64748B]">{c.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={onToggleLanguage}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[#F4F6F9] hover:bg-[#E9EEF5] text-[#0F172A] transition-colors cursor-pointer shrink-0"
        >
          <Languages className="w-3.5 h-3.5 text-[#0284C7]" />
          <span>{language === 'ar' ? 'English' : 'العربية'}</span>
        </button>
      </div>

      <div className="divide-y divide-[#EEF2F6]">
        {c.points.map((point, idx) => {
          const Icon =
            idx === 0 ? HeartHandshake : idx === 1 ? Lock : idx === 2 ? CheckCircle2 : PhoneCall;
          const isCrisis = idx === 3;
          return (
            <div
              key={idx}
              className={`flex items-start gap-3 py-3.5 ${
                isCrisis ? 'bg-[#FFF1F2] border border-[#FECDD3] px-4 rounded-xl mt-2' : ''
              }`}
            >
              <Icon
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  isCrisis ? 'text-[#BE123C]' : 'text-[#0284C7]'
                }`}
              />
              <p
                className={`text-xs sm:text-sm leading-relaxed ${
                  isCrisis ? 'text-[#9F1239] font-medium' : 'text-[#334155]'
                }`}
              >
                {point}
              </p>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 pt-2 border-t border-[#EEF2F6]">
        <label className="flex items-start gap-3 py-3 px-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] cursor-pointer hover:border-[#0284C7] transition-colors">
          <input
            type="checkbox"
            checked={acceptedScope}
            onChange={(e) => setAcceptedScope(e.target.checked)}
            className="mt-1 w-4 h-4 accent-[#0F1F38] rounded cursor-pointer"
          />
          <span className="text-xs sm:text-sm text-[#0F172A] leading-relaxed">{c.checkScope}</span>
        </label>

        <label className="flex items-start gap-3 py-3 px-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] cursor-pointer hover:border-[#0284C7] transition-colors">
          <input
            type="checkbox"
            checked={acceptedPrivacy}
            onChange={(e) => setAcceptedPrivacy(e.target.checked)}
            className="mt-1 w-4 h-4 accent-[#0F1F38] rounded cursor-pointer"
          />
          <span className="text-xs sm:text-sm text-[#0F172A] leading-relaxed">{c.checkPrivacy}</span>
        </label>

        <label className="flex items-start gap-3 py-3 px-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] cursor-pointer hover:border-[#CBD5E1] transition-colors">
          <input
            type="checkbox"
            checked={allowLongTermSummary}
            onChange={(e) => setAllowLongTermSummary(e.target.checked)}
            className="mt-1 w-4 h-4 accent-[#0F1F38] rounded cursor-pointer"
          />
          <span className="text-xs sm:text-sm text-[#475569] leading-relaxed">{c.checkMemory}</span>
        </label>

        {error && (
          <div className="p-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#BE123C]">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={!canSubmit}
          className="w-full h-11 px-5 rounded-xl text-sm font-semibold bg-[#0F1F38] hover:bg-[#192F52] disabled:opacity-40 disabled:cursor-not-allowed text-white transition-colors cursor-pointer mt-2"
        >
          {isSubmitting ? (language === 'ar' ? 'جاري الحفظ...' : 'Saving...') : c.acceptBtn}
        </button>
      </form>
    </div>
  );
}
