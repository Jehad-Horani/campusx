'use client';

import React, { useState } from 'react';
import { ShieldCheck, Globe, Loader2, ShieldAlert } from 'lucide-react';
import { MHLanguage } from '@/lib/mental-health/types';
import { MH_COPY } from './copy';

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
  const c = MH_COPY[language];
  const isRtl = language === 'ar';

  const [checkScope, setCheckScope] = useState(false);
  const [checkPrivacy, setCheckPrivacy] = useState(false);
  const [checkPurposeOnly, setCheckPurposeOnly] = useState(false);
  const [allowLongTermSummary, setAllowLongTermSummary] = useState(false);

  const canSubmit = checkScope && checkPrivacy && checkPurposeOnly && !isSubmitting;

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="max-w-2xl mx-auto my-6 sm:my-10">
      <div className="bg-white rounded-2xl border border-[#E5EAF1] overflow-hidden">
        <div className="px-6 py-5 border-b border-[#EEF2F6] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[#F0F9FF] text-[#0284C7] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-[#0F172A] leading-snug">
                {c.consent.title}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">{c.consent.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleLanguage}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE4EF] hover:bg-[#F8FAFC] text-xs font-medium text-[#334155] transition-colors cursor-pointer shrink-0"
          >
            <Globe className="w-3.5 h-3.5 text-[#0284C7]" />
            <span>{language === 'ar' ? 'English' : 'العربية'}</span>
          </button>
        </div>

        <div className="p-6 space-y-5">
          <ul className="space-y-3">
            {c.consent.points.map((point, idx) => {
              const isPolicyWarning = idx === c.consent.points.length - 1;
              return (
                <li
                  key={idx}
                  className={
                    isPolicyWarning
                      ? 'flex items-start gap-2.5 text-xs sm:text-sm leading-relaxed p-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-[#9F1239]'
                      : 'flex items-start gap-3 text-xs sm:text-sm text-[#334155] leading-relaxed'
                  }
                >
                  {isPolicyWarning ? (
                    <ShieldAlert className="w-4 h-4 text-[#BE123C] shrink-0 mt-0.5" />
                  ) : (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#0284C7] mt-2 shrink-0" />
                  )}
                  <span className={isPolicyWarning ? 'font-medium' : ''}>{point}</span>
                </li>
              );
            })}
          </ul>

          <div className="space-y-3 pt-4 border-t border-[#EEF2F6]">
            <label className="flex items-start gap-3 cursor-pointer p-3 rounded-xl hover:bg-[#F8FAFC] transition-colors">
              <input
                type="checkbox"
                checked={checkScope}
                onChange={(e) => setCheckScope(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-[#CBD5E1] accent-[#0F1F38] shrink-0"
              />
              <span className="text-xs sm:text-sm font-medium text-[#0F172A] leading-relaxed">
                {c.consent.checkScope}
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer p-3 rounded-xl hover:bg-[#F8FAFC] transition-colors">
              <input
                type="checkbox"
                checked={checkPrivacy}
                onChange={(e) => setCheckPrivacy(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-[#CBD5E1] accent-[#0F1F38] shrink-0"
              />
              <span className="text-xs sm:text-sm font-medium text-[#0F172A] leading-relaxed">
                {c.consent.checkPrivacy}
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer p-3 rounded-xl bg-[#FFFBEB]/70 border border-[#FDE68A] hover:bg-[#FFFBEB] transition-colors">
              <input
                type="checkbox"
                checked={checkPurposeOnly}
                onChange={(e) => setCheckPurposeOnly(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-[#F59E0B] accent-[#B45309] shrink-0"
              />
              <span className="text-xs sm:text-sm font-semibold text-[#78350F] leading-relaxed">
                {c.consent.checkPurposeOnly}
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer p-3 rounded-xl hover:bg-[#F8FAFC] transition-colors">
              <input
                type="checkbox"
                checked={allowLongTermSummary}
                onChange={(e) => setAllowLongTermSummary(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-[#CBD5E1] accent-[#0F1F38] shrink-0"
              />
              <span className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                {c.consent.checkMemory}
              </span>
            </label>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#BE123C]">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => void onAccept(allowLongTermSummary)}
            className="w-full h-11 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{language === 'ar' ? 'جاري الحفظ...' : 'Saving...'}</span>
              </>
            ) : (
              <span>{c.consent.acceptBtn}</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
