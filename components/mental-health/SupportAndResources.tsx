'use client';

import React, { useState } from 'react';
import Markdown from 'react-markdown';
import {
  BookOpen,
  Clock,
  ArrowLeft,
  ArrowRight,
  Calendar,
  ShieldCheck,
  Lock,
  Trash2,
  CheckCircle2,
  PhoneCall,
  AlertTriangle,
} from 'lucide-react';
import {
  AppointmentRecord,
  CrisisResourceItem,
  MHLanguage,
  ResourceCategory,
  SupportContactMethod,
  SupportRequestRecord,
  SupportTopicCategory,
  SupportUrgencyLevel,
  WellnessResource,
} from '@/lib/mental-health/types';
import {
  APPOINTMENT_STATUS_LABELS,
  MH_COPY,
  REQUEST_STATUS_LABELS,
  RESOURCE_CATEGORY_LABELS,
  TOPIC_LABELS,
  formatAmmanDateTime,
} from '@/components/mental-health/copy';

interface WellnessLibraryProps {
  language: MHLanguage;
  resources: WellnessResource[];
  selectedSlug: string | null;
  onSelectSlug: (slug: string | null) => void;
}

export function WellnessLibrary({
  language,
  resources,
  selectedSlug,
  onSelectSlug,
}: WellnessLibraryProps) {
  const isRtl = language === 'ar';
  const [categoryFilter, setCategoryFilter] = useState<ResourceCategory | 'all'>('all');

  const activeArticle = selectedSlug
    ? resources.find((r) => r.slug === selectedSlug) || null
    : null;

  const filtered =
    categoryFilter === 'all'
      ? resources
      : resources.filter((r) => r.category === categoryFilter);

  if (activeArticle) {
    return (
      <article
        dir={isRtl ? 'rtl' : 'ltr'}
        className="max-w-3xl mx-auto bg-white rounded-2xl border border-[#E5EAF1] p-6 sm:p-8 space-y-6"
      >
        <button
          type="button"
          onClick={() => onSelectSlug(null)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0284C7] hover:underline cursor-pointer"
        >
          {isRtl ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
          <span>{language === 'ar' ? 'العودة إلى مكتبة العافية' : 'Back to Wellness Library'}</span>
        </button>

        <div className="space-y-2 border-b border-[#EEF2F6] pb-5">
          <div className="flex items-center gap-2.5 text-xs text-[#64748B]">
            <span className="text-[#0284C7] font-medium">
              {RESOURCE_CATEGORY_LABELS[activeArticle.category][language]}
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              {activeArticle.readingMinutes}{' '}
              {language === 'ar' ? 'دقائق قراءة' : 'min read'}
            </span>
          </div>
          <h2 className="text-2xl font-bold text-[#0F172A] tracking-tight">
            {language === 'ar' ? activeArticle.titleAr : activeArticle.titleEn}
          </h2>
        </div>

        <div className="space-y-3.5 text-sm sm:text-base leading-relaxed text-[#334155] [&_h1]:text-lg [&_h1]:font-bold [&_h1]:text-[#0F172A] [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-[#0F172A] [&_h3]:text-sm [&_h3]:font-bold [&_h3]:text-[#0F172A] [&_ul]:list-disc [&_ul]:ps-5 [&_ol]:list-decimal [&_ol]:ps-5 [&_strong]:font-semibold [&_strong]:text-[#0F172A]">
          <Markdown>
            {language === 'ar' ? activeArticle.contentAr : activeArticle.contentEn}
          </Markdown>
        </div>

        {activeArticle.reviewStatus === 'pending_clinical_review' && (
          <div className="bg-[#F8FAFC] border border-[#E5EAF1] px-4 py-3 rounded-xl text-xs text-[#475569]">
            {language === 'ar'
              ? 'محتوى توعوي تأسيسي — قيد المراجعة والاعتماد الرسمي من وحدة الإرشاد الطلابي في الجامعة.'
              : 'Educational wellness guide — reviewed in collaboration with the university counseling unit.'}
          </div>
        )}
      </article>
    );
  }

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="bg-white rounded-2xl border border-[#E5EAF1] p-6 space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setCategoryFilter('all')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            categoryFilter === 'all'
              ? 'bg-[#0F1F38] text-white'
              : 'bg-[#F4F6F9] text-[#475569] hover:bg-[#E9EEF5]'
          }`}
        >
          {language === 'ar' ? 'الكل' : 'All'}
        </button>
        {(Object.keys(RESOURCE_CATEGORY_LABELS) as ResourceCategory[]).map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              categoryFilter === cat
                ? 'bg-[#0F1F38] text-white'
                : 'bg-[#F4F6F9] text-[#475569] hover:bg-[#E9EEF5]'
            }`}
          >
            {RESOURCE_CATEGORY_LABELS[cat][language]}
          </button>
        ))}
      </div>

      <div className="divide-y divide-[#EEF2F6]">
        {filtered.map((res) => (
          <button
            key={res.id}
            type="button"
            onClick={() => onSelectSlug(res.slug)}
            className="w-full text-start py-4 first:pt-2 last:pb-1 hover:bg-[#F8FAFC] px-2 -mx-2 rounded-xl transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer group"
          >
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#64748B]">
                <span className="text-[#0284C7] font-medium">
                  {RESOURCE_CATEGORY_LABELS[res.category][language]}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Clock className="w-3 h-3" />
                  {res.readingMinutes} {language === 'ar' ? 'د' : 'min'}
                </span>
              </div>
              <h3 className="text-sm sm:text-base font-semibold text-[#0F172A] group-hover:text-[#0284C7] transition-colors">
                {language === 'ar' ? res.titleAr : res.titleEn}
              </h3>
              <p className="text-xs text-[#64748B] leading-relaxed max-w-2xl">
                {language === 'ar' ? res.summaryAr : res.summaryEn}
              </p>
            </div>

            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0284C7] shrink-0">
              <BookOpen className="w-3.5 h-3.5" />
              <span>{language === 'ar' ? 'اقرأ الدليل' : 'Read'}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

interface ProfessionalSupportPanelProps {
  language: MHLanguage;
  token: string;
  prefillSessionId: string | null;
  defaultUrgent: boolean;
  requests: SupportRequestRecord[];
  appointments: AppointmentRecord[];
  crisisResources: CrisisResourceItem[];
  onSubmitted: () => Promise<void>;
}

export function ProfessionalSupportPanel({
  language,
  token,
  prefillSessionId,
  defaultUrgent,
  requests,
  appointments,
  crisisResources,
  onSubmitted,
}: ProfessionalSupportPanelProps) {
  const c = MH_COPY[language].support;
  const isRtl = language === 'ar';

  const [topicCategory, setTopicCategory] = useState<SupportTopicCategory>(
    defaultUrgent ? 'personal_crisis_followup' : 'academic_stress'
  );
  const [urgencyLevel, setUrgencyLevel] = useState<SupportUrgencyLevel>(
    defaultUrgent ? 'urgent_safety_review' : 'standard'
  );
  const [contactMethod, setContactMethod] = useState<SupportContactMethod>('in_person_campus');
  const [timeWindow, setTimeWindow] = useState(
    language === 'ar' ? 'صباحاً (09:00 - 12:00 بتوقيت عمّان)' : 'Morning (09:00 - 12:00 Asia/Amman)'
  );
  const [studentMessage, setStudentMessage] = useState('');
  const [consentShareSummary, setConsentShareSummary] = useState(false);
  const [sharedSummary, setSharedSummary] = useState('');
  const [consentShareContact, setConsentShareContact] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consentShareContact || studentMessage.trim().length < 5) {
      setError(
        language === 'ar'
          ? 'يرجى كتابة رسالة قصيرة والموافقة على مشاركة بيانات التواصل مع وحدة الإرشاد.'
          : 'Please write a short message and confirm consent to share your contact details with the counseling unit.'
      );
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch('/api/mental-health/support-requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          sessionId: prefillSessionId,
          topicCategory,
          urgencyLevel,
          preferredContactMethod: contactMethod,
          preferredTimeWindow: timeWindow,
          studentMessage: studentMessage.trim(),
          sharedSummary: consentShareSummary ? sharedSummary.trim() || null : null,
          consentShareContact: true,
          consentShareSummary,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error ||
            (language === 'ar' ? 'تعذر إرسال الطلب.' : 'Failed to submit request.')
        );
        return;
      }

      setStudentMessage('');
      setSharedSummary('');
      setConsentShareSummary(false);
      setSuccess(c.successMsg);
      await onSubmitted();
    } catch {
      setError(
        language === 'ar' ? 'تعذر إرسال الطلب حالياً.' : 'Unable to submit request right now.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Request Form Card */}
      <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E5EAF1] p-6 space-y-5">
        <div className="space-y-1">
          <h3 className="text-lg font-bold text-[#0F172A]">{c.title}</h3>
          <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">{c.subtitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                {c.topicLabel}
              </label>
              <select
                value={topicCategory}
                onChange={(e) => setTopicCategory(e.target.value as SupportTopicCategory)}
                className="w-full h-10 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] px-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0284C7] focus:outline-none"
              >
                {(Object.keys(TOPIC_LABELS) as SupportTopicCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {TOPIC_LABELS[k][language]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                {c.urgencyLabel}
              </label>
              <select
                value={urgencyLevel}
                onChange={(e) => setUrgencyLevel(e.target.value as SupportUrgencyLevel)}
                className="w-full h-10 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] px-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0284C7] focus:outline-none"
              >
                <option value="standard">
                  {language === 'ar' ? 'عادي — خلال أيام الدوام' : 'Standard — Regular hours'}
                </option>
                <option value="priority">
                  {language === 'ar' ? 'أولوية — أحتاج تواصل قريب' : 'Priority — Soon please'}
                </option>
                <option value="urgent_safety_review">
                  {language === 'ar' ? 'مستعجل — مراجعة سلامة' : 'Urgent — Safety review'}
                </option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                {c.methodLabel}
              </label>
              <select
                value={contactMethod}
                onChange={(e) => setContactMethod(e.target.value as SupportContactMethod)}
                className="w-full h-10 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] px-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0284C7] focus:outline-none"
              >
                <option value="in_person_campus">
                  {language === 'ar' ? 'جلسة وجاهية بالحرم الجامعي' : 'In-person on campus'}
                </option>
                <option value="online_session">
                  {language === 'ar' ? 'جلسة أونلاين سرّية' : 'Confidential online session'}
                </option>
                <option value="university_email">
                  {language === 'ar' ? 'عبر البريد الجامعي' : 'University email'}
                </option>
                <option value="phone_callback">
                  {language === 'ar' ? 'مكالمة هاتفية' : 'Phone callback'}
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                {c.timeLabel}
              </label>
              <input
                type="text"
                value={timeWindow}
                onChange={(e) => setTimeWindow(e.target.value)}
                required
                maxLength={120}
                className="w-full h-10 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] px-3 text-sm text-[#0F172A] focus:bg-white focus:border-[#0284C7] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#334155] mb-1.5">
              {c.messageLabel}
            </label>
            <textarea
              value={studentMessage}
              onChange={(e) => setStudentMessage(e.target.value)}
              rows={4}
              required
              maxLength={2000}
              placeholder={c.messagePlaceholder}
              className="w-full rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#0284C7] focus:outline-none"
            />
          </div>

          <label className="flex items-start gap-2.5 py-2.5 px-3 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] cursor-pointer">
            <input
              type="checkbox"
              checked={consentShareSummary}
              onChange={(e) => setConsentShareSummary(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#0F1F38]"
            />
            <span className="text-xs text-[#334155]">{c.shareSummaryToggle}</span>
          </label>

          {consentShareSummary && (
            <div>
              <label className="block text-xs font-medium text-[#334155] mb-1.5">
                {c.summaryLabel}
              </label>
              <textarea
                value={sharedSummary}
                onChange={(e) => setSharedSummary(e.target.value)}
                rows={3}
                maxLength={2000}
                placeholder={c.summaryPlaceholder}
                className="w-full rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#0284C7] focus:outline-none"
              />
            </div>
          )}

          <label className="flex items-start gap-2.5 py-3 px-3.5 rounded-xl bg-white border border-[#DCE4EF] cursor-pointer">
            <input
              type="checkbox"
              checked={consentShareContact}
              onChange={(e) => setConsentShareContact(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#0F1F38]"
            />
            <span className="text-xs text-[#0F172A] leading-relaxed font-medium">
              {c.consentContactLabel}
            </span>
          </label>

          {error && (
            <div className="p-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#BE123C]">
              {error}
            </div>
          )}
          {success && (
            <div className="p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#047857] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || !consentShareContact}
            className="w-full h-11 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] disabled:opacity-40 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {isSubmitting ? c.submitting : c.submitBtn}
          </button>
        </form>
      </div>

      {/* Right Column: Urgent Contacts + Appointments + Requests */}
      <div className="lg:col-span-5 space-y-6">
        <div className="bg-white rounded-2xl border border-[#FECDD3] p-6 space-y-3">
          <div className="flex items-center gap-2 text-[#BE123C] font-semibold text-sm">
            <AlertTriangle className="w-4 h-4" />
            <span>
              {language === 'ar'
                ? 'أرقام الدعم العاجل (الأردن)'
                : 'Urgent Support Contacts (Jordan)'}
            </span>
          </div>
          <div className="divide-y divide-[#FEE2E2]">
            {crisisResources.map((item) => (
              <div key={item.id} className="py-3 first:pt-1 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    {language === 'ar' ? item.labelAr : item.labelEn}
                  </span>
                  {item.contact === '911' && (
                    <a
                      href="tel:911"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#BE123C] text-white text-xs font-semibold tabular-nums"
                    >
                      <PhoneCall className="w-3 h-3" />
                      911
                    </a>
                  )}
                </div>
                {item.contact !== '911' && (
                  <div className="text-xs font-medium text-[#BE123C] mt-1">{item.contact}</div>
                )}
                <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                  {language === 'ar' ? item.descriptionAr : item.descriptionEn}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#E5EAF1] p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
              <Calendar className="w-4 h-4 text-[#0284C7]" />
              <span>{c.myAppointmentsTitle}</span>
            </div>
            {appointments.length > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-[#F0F9FF] border border-[#BAE6FD] text-[11px] font-bold text-[#0369A1] tabular-nums">
                {appointments.length}
              </span>
            )}
          </div>
          {appointments.length === 0 ? (
            <p className="text-xs text-[#64748B]">{c.noAppointments}</p>
          ) : (
            <div className="space-y-2.5">
              {appointments.map((appt) => (
                <div
                  key={appt.id}
                  className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between text-xs gap-2">
                    <span className="font-bold text-[#0F172A] tabular-nums">
                      {formatAmmanDateTime(appt.scheduledStart, language)}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                        appt.status === 'cancelled' || appt.status === 'no_show'
                          ? 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]'
                          : appt.status === 'completed'
                          ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                          : 'bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]'
                      }`}
                    >
                      {APPOINTMENT_STATUS_LABELS[appt.status]?.[language] || appt.status}
                    </span>
                  </div>
                  <div className="text-xs text-[#334155] leading-snug break-words">
                    <span className="font-semibold">
                      {appt.modality === 'online_session'
                        ? language === 'ar'
                          ? 'أونلاين'
                          : 'Online'
                        : language === 'ar'
                        ? 'وجاهي بالحرم الجامعي'
                        : 'On-Campus'}
                    </span>
                    {' · '}
                    {appt.locationOrLink}
                  </div>
                  {appt.studentVisibleNotes && (
                    <p className="text-xs text-[#64748B] leading-relaxed break-words">
                      {appt.studentVisibleNotes}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-[#E5EAF1] p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
            <ShieldCheck className="w-4 h-4 text-[#0284C7]" />
            <span>{c.myRequestsTitle}</span>
          </div>
          {requests.length === 0 ? (
            <p className="text-xs text-[#64748B]">{c.noRequests}</p>
          ) : (
            <div className="divide-y divide-[#EEF2F6]">
              {requests.map((reqItem) => (
                <div key={reqItem.id} className="py-3 first:pt-1 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0F172A]">
                      {TOPIC_LABELS[reqItem.topicCategory][language]}
                    </span>
                    <span className="text-[11px] text-[#0284C7] font-medium">
                      {REQUEST_STATUS_LABELS[reqItem.status]?.[language] || reqItem.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569] line-clamp-2">{reqItem.studentMessage}</p>
                  <div className="text-[11px] text-[#64748B] tabular-nums">
                    {formatAmmanDateTime(reqItem.createdAt, language)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface PrivacyControlsProps {
  language: MHLanguage;
  onDeleteAllSessions: () => Promise<void>;
  onWithdrawConsent: (deleteHistory: boolean) => Promise<void>;
}

export function PrivacyControlsPanel({
  language,
  onDeleteAllSessions,
  onWithdrawConsent,
}: PrivacyControlsProps) {
  const c = MH_COPY[language].privacy;
  const isRtl = language === 'ar';
  const [confirmAction, setConfirmAction] = useState<'delete_all' | 'withdraw' | null>(null);
  const [busy, setBusy] = useState(false);

  const executeConfirmed = async () => {
    setBusy(true);
    try {
      if (confirmAction === 'delete_all') {
        await onDeleteAllSessions();
      } else if (confirmAction === 'withdraw') {
        await onWithdrawConsent(false);
      }
      setConfirmAction(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="max-w-3xl mx-auto bg-white rounded-2xl border border-[#E5EAF1] p-6 sm:p-8 space-y-6"
    >
      <div className="pb-4 border-b border-[#EEF2F6]">
        <h3 className="text-lg font-bold text-[#0F172A]">{c.title}</h3>
        <p className="text-xs sm:text-sm text-[#64748B] mt-1">{c.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 divide-y md:divide-y-0 md:divide-x md:rtl:divide-x-reverse divide-[#EEF2F6]">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-[#0F172A] text-sm font-semibold">
            <Lock className="w-4 h-4 text-[#0284C7]" />
            <span>{c.encryptionTitle}</span>
          </div>
          <p className="text-xs text-[#64748B] leading-relaxed">{c.encryptionDesc}</p>
        </div>
        <div className="pt-5 md:pt-0 md:ps-6 space-y-2">
          <div className="flex items-center gap-2 text-[#0F172A] text-sm font-semibold">
            <ShieldCheck className="w-4 h-4 text-[#0284C7]" />
            <span>{c.aiPrivacyTitle}</span>
          </div>
          <p className="text-xs text-[#64748B] leading-relaxed">{c.aiPrivacyDesc}</p>
        </div>
      </div>

      <div className="pt-5 border-t border-[#EEF2F6]">
        {confirmAction ? (
          <div className="p-4 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] space-y-3">
            <p className="text-xs sm:text-sm text-[#9F1239] font-medium">
              {confirmAction === 'delete_all' ? c.confirmDeleteAll : c.confirmWithdraw}
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void executeConfirmed()}
                className="px-4 py-2 rounded-xl bg-[#BE123C] hover:bg-[#9F1239] text-white text-xs font-semibold cursor-pointer"
              >
                {busy
                  ? language === 'ar'
                    ? 'جاري التنفيذ...'
                    : 'Processing...'
                  : language === 'ar'
                  ? 'نعم، تأكيد'
                  : 'Yes, confirm'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-xl bg-white border border-[#DCE4EF] text-[#334155] text-xs font-semibold cursor-pointer"
              >
                {language === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setConfirmAction('delete_all')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-[#FECDD3] text-[#BE123C] text-xs font-semibold transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>{c.deleteAllBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmAction('withdraw')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#DCE4EF] text-[#0F172A] text-xs font-semibold transition-colors cursor-pointer"
            >
              <span>{c.withdrawBtn}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
