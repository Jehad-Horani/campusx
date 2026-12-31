'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  HeartHandshake,
  MessageSquareHeart,
  BookOpen,
  UserCheck,
  ShieldCheck,
  PhoneCall,
  Loader2,
  CheckCircle2,
  Languages,
  ArrowRight,
  ArrowLeft,
  Calendar,
} from 'lucide-react';
import { useStore } from '@/lib/store';
import {
  AppointmentRecord,
  CheckInMood,
  CrisisResourceItem,
  MHLanguage,
  MentalHealthProfile,
  SupportRequestRecord,
  WellnessResource,
} from '@/lib/mental-health/types';
import { MH_COPY, MOOD_LABELS, formatAmmanDateTime } from '@/components/mental-health/copy';
import { ConsentModal } from '@/components/mental-health/ConsentModal';
import { FullPageChat } from '@/components/mental-health/FullPageChat';
import {
  PrivacyControlsPanel,
  ProfessionalSupportPanel,
  WellnessLibrary,
} from '@/components/mental-health/SupportAndResources';

type SubTab = 'overview' | 'resources' | 'support' | 'privacy';

interface MentalHealthModuleProps {
  initialOpenChat?: boolean;
}

const getConsentCacheKey = (sid: string) => `campusx_mh_consent_v1_${sid}`;
const getSignedTokenCacheKey = (sid: string) => `campusx_mh_signed_token_v1_${sid}`;

function readCachedConsent(sid: string): boolean {
  try {
    return typeof window !== 'undefined' && localStorage.getItem(getConsentCacheKey(sid)) === '1';
  } catch {
    return false;
  }
}

function writeCachedConsent(sid: string, active: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    if (active) {
      localStorage.setItem(getConsentCacheKey(sid), '1');
    } else {
      localStorage.removeItem(getConsentCacheKey(sid));
    }
  } catch {
    // ignore storage quota/privacy restrictions
  }
}

function readCachedSignedToken(sid: string): string | null {
  try {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(getSignedTokenCacheKey(sid));
  } catch {
    return null;
  }
}

function writeCachedSignedToken(sid: string, signedToken: string | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (signedToken) {
      localStorage.setItem(getSignedTokenCacheKey(sid), signedToken);
    } else {
      localStorage.removeItem(getSignedTokenCacheKey(sid));
    }
  } catch {
    // ignore storage quota/privacy restrictions
  }
}

export function MentalHealthModule({ initialOpenChat = false }: MentalHealthModuleProps) {
  const { student, isAuthenticated, isAuthReady, pushNotification } = useStore();

  const [language, setLanguage] = useState<MHLanguage>('ar');
  const [activeTab, setActiveTab] = useState<SubTab>('overview');
  const [isFullPageChatOpen, setIsFullPageChatOpen] = useState<boolean>(initialOpenChat);
  const [token, setToken] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);

  const [hasConsent, setHasConsent] = useState(false);
  const [isSubmittingConsent, setIsSubmittingConsent] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);

  const [profile, setProfile] = useState<MentalHealthProfile | null>(null);
  const [resources, setResources] = useState<WellnessResource[]>([]);
  const [crisisResources, setCrisisResources] = useState<CrisisResourceItem[]>([]);
  const [selectedResourceSlug, setSelectedResourceSlug] = useState<string | null>(null);

  const [supportRequests, setSupportRequests] = useState<SupportRequestRecord[]>([]);
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [prefillSupportSessionId, setPrefillSupportSessionId] = useState<string | null>(null);
  const [prefillUrgent, setPrefillUrgent] = useState(false);

  const [selectedMood, setSelectedMood] = useState<CheckInMood | null>(null);
  const [checkInNote, setCheckInNote] = useState('');
  const [isSavingCheckIn, setIsSavingCheckIn] = useState(false);
  const [checkInSavedBanner, setCheckInSavedBanner] = useState(false);

  const initializedStudentIdRef = useRef<string | null>(null);
  const c = MH_COPY[language];
  const isRtl = language === 'ar';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [activeTab, isFullPageChatOpen, selectedResourceSlug]);

  // Refreshes ONLY support requests and appointments (never resets consent or disrupts chat)
  const refreshSupportAndAppointments = useCallback(async (authToken: string) => {
    try {
      const supportRes = await fetch('/api/mental-health/support-requests', {
        headers: { Authorization: `Bearer ${authToken}` },
        cache: 'no-store',
      });
      if (supportRes.ok) {
        const rData = await supportRes.json();
        setSupportRequests(Array.isArray(rData.requests) ? rData.requests : []);
        setAppointments(Array.isArray(rData.appointments) ? rData.appointments : []);
      }
    } catch {
      // silent background refresh failure
    }
  }, []);

  const loadStudentWorkspace = useCallback(async (authToken: string, sid: string) => {
    const headers = { Authorization: `Bearer ${authToken}` };
    const [consentRes, supportRes, resourcesRes] = await Promise.all([
      fetch('/api/mental-health/consent', { headers, cache: 'no-store' }),
      fetch('/api/mental-health/support-requests', { headers, cache: 'no-store' }),
      fetch('/api/mental-health/resources', { cache: 'no-store' }),
    ]);

    if (consentRes.ok) {
      const cData = await consentRes.json();
      const activeConsent = Boolean(cData.hasActiveConsent);
      setHasConsent(activeConsent);
      writeCachedConsent(sid, activeConsent);
      if (activeConsent && typeof cData.token === 'string' && cData.token) {
        setToken(cData.token);
        writeCachedSignedToken(sid, cData.token);
      }
      setProfile(cData.profile || null);
      if (cData.profile?.latestCheckInMood) {
        setSelectedMood(cData.profile.latestCheckInMood);
      }
    } else if (readCachedConsent(sid)) {
      // Transient backend hiccup: keep previously verified consent instead of interrupting with ConsentModal
      setHasConsent(true);
    }

    if (supportRes.ok) {
      const rData = await supportRes.json();
      setSupportRequests(Array.isArray(rData.requests) ? rData.requests : []);
      setAppointments(Array.isArray(rData.appointments) ? rData.appointments : []);
    }
    if (resourcesRes.ok) {
      const resData = await resourcesRes.json();
      setResources(Array.isArray(resData.resources) ? resData.resources : []);
      setCrisisResources(Array.isArray(resData.crisisResources) ? resData.crisisResources : []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!isAuthReady) return;
      if (!isAuthenticated || !student.studentId) {
        initializedStudentIdRef.current = null;
        setIsInitializing(false);
        return;
      }
      // Avoid re-initializing and unmounting an active chat session if already initialized for this student
      if (initializedStudentIdRef.current === student.studentId) {
        setIsInitializing(false);
        return;
      }
      setIsInitializing(true);
      setInitError(null);
      try {
        const priorSignedToken = readCachedSignedToken(student.studentId);
        const res = await fetch('/api/mental-health/auth/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentId: student.studentId,
            universityId: student.universityId,
            email: student.email,
            fullName: student.fullName,
            faculty: student.faculty,
            phoneNumber: student.phoneNumber,
            ...(priorSignedToken ? { existingConsentToken: priorSignedToken } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.token) {
          throw new Error(data.error || 'Could not initialize private wellbeing session.');
        }
        if (!active) return;
        setToken(data.token);
        if (data.hasActiveConsent) {
          writeCachedSignedToken(student.studentId, data.token);
        }
        await loadStudentWorkspace(data.token, student.studentId);
        if (!active) return;
        initializedStudentIdRef.current = student.studentId;
      } catch (err) {
        if (active) {
          setInitError(err instanceof Error ? err.message : 'Initialization failed.');
        }
      } finally {
        if (active) setIsInitializing(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [
    isAuthReady,
    isAuthenticated,
    student.studentId,
    student.universityId,
    student.email,
    student.fullName,
    student.faculty,
    student.phoneNumber,
    loadStudentWorkspace,
  ]);

  // Background poll ONLY refreshes appointments & support requests, and pauses while chat is open
  useEffect(() => {
    if (!token || !hasConsent || isFullPageChatOpen) return;
    const onFocus = () => {
      void refreshSupportAndAppointments(token);
    };
    const interval = setInterval(() => {
      void refreshSupportAndAppointments(token);
    }, 20000);
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [token, hasConsent, isFullPageChatOpen, refreshSupportAndAppointments]);

  const handleAcceptConsent = async (allowLongTermSummary: boolean) => {
    if (!token) return;
    setIsSubmittingConsent(true);
    setConsentError(null);
    try {
      const res = await fetch('/api/mental-health/consent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          acceptedSupportScope: true,
          acceptedPrivacyNotice: true,
          acceptedPurposeOnly: true,
          allowLongTermSummary,
          preferredLanguage: language,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setConsentError(data.error || 'Could not save consent.');
        return;
      }
      if (typeof data.token === 'string' && data.token) {
        setToken(data.token);
        if (student.studentId) {
          writeCachedSignedToken(student.studentId, data.token);
        }
      }
      if (student.studentId) {
        writeCachedConsent(student.studentId, true);
      }
      setHasConsent(true);
    } catch {
      setConsentError(
        language === 'ar' ? 'خطأ في الاتصال أثناء حفظ الموافقة.' : 'Network error while saving consent.'
      );
    } finally {
      setIsSubmittingConsent(false);
    }
  };

  const handleSaveCheckIn = async () => {
    if (!token || !selectedMood || isSavingCheckIn) return;
    setIsSavingCheckIn(true);
    try {
      const res = await fetch('/api/mental-health/check-in', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mood: selectedMood,
          note: checkInNote.trim() || undefined,
          preferredLanguage: language,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setProfile(data.profile);
        setCheckInNote('');
        setCheckInSavedBanner(true);
        pushNotification({
          title: language === 'ar' ? 'تم حفظ تسجيل حالتك اليومية' : 'Daily Check-In Saved',
          message:
            language === 'ar'
              ? `تم تسجيل حالتك (${MOOD_LABELS[selectedMood].ar}) بسرية تامة.`
              : `Your mood (${MOOD_LABELS[selectedMood].en}) was recorded privately.`,
          category: 'system',
          targetView: 'mental-health',
          severity: 'success',
          playChime: false,
        });
        setTimeout(() => setCheckInSavedBanner(false), 3000);
      }
    } finally {
      setIsSavingCheckIn(false);
    }
  };

  const handleDeleteAllSessions = async () => {
    if (!token) return;
    await fetch('/api/mental-health/sessions', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
  };

  const handleWithdrawConsent = async (deleteHistory: boolean) => {
    if (!token) return;
    const res = await fetch(`/api/mental-health/consent?deleteHistory=${deleteHistory}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data && typeof data.token === 'string' && data.token) {
        setToken(data.token);
      }
      if (student.studentId) {
        writeCachedConsent(student.studentId, false);
        writeCachedSignedToken(student.studentId, null);
      }
      setHasConsent(false);
      setIsFullPageChatOpen(false);
    }
  };

  const openSupportFlow = (sessionId?: string | null, urgent = false) => {
    setPrefillSupportSessionId(sessionId ?? null);
    setPrefillUrgent(urgent);
    setIsFullPageChatOpen(false);
    setActiveTab('support');
  };

  const openResourceSlug = (slug: string) => {
    setSelectedResourceSlug(slug);
    setIsFullPageChatOpen(false);
    setActiveTab('resources');
  };

  if (isInitializing) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-[#64748B] gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-[#0284C7]" />
        <p className="text-sm font-medium">
          {language === 'ar'
            ? 'جاري تجهيز مساحتك الآمنة...'
            : 'Preparing your wellbeing space...'}
        </p>
      </div>
    );
  }

  if (initError || !token) {
    return (
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="max-w-lg mx-auto my-12 bg-white rounded-2xl border border-[#E5EAF1] p-8 text-center space-y-4"
      >
        <p className="text-sm text-[#475569]">
          {initError ||
            (language === 'ar'
              ? 'يرجى تسجيل الدخول بحسابك الطلابي أولاً.'
              : 'Please sign in with your student account first.')}
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center px-6 h-10 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white text-xs font-semibold transition-colors"
        >
          {language === 'ar' ? 'تسجيل الدخول في CampusX' : 'Sign In on CampusX'}
        </Link>
      </div>
    );
  }

  if (!hasConsent) {
    return (
      <ConsentModal
        language={language}
        onToggleLanguage={() => setLanguage((l) => (l === 'ar' ? 'en' : 'ar'))}
        onAccept={handleAcceptConsent}
        isSubmitting={isSubmittingConsent}
        error={consentError}
      />
    );
  }

  if (isFullPageChatOpen) {
    return (
      <FullPageChat
        language={language}
        onToggleLanguage={() => setLanguage((l) => (l === 'ar' ? 'en' : 'ar'))}
        token={token}
        onBack={() => setIsFullPageChatOpen(false)}
        onOpenSupportRequest={openSupportFlow}
        onOpenResourceSlug={openResourceSlug}
      />
    );
  }

  const navItems: Array<{
    id: SubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'overview', label: c.tabs.overview, icon: HeartHandshake },
    { id: 'resources', label: c.tabs.resources, icon: BookOpen },
    { id: 'support', label: c.tabs.support, icon: UserCheck },
    { id: 'privacy', label: c.tabs.privacy, icon: ShieldCheck },
  ];

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="space-y-6 pb-8">
      {/* Simple Top Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-[#0F172A] tracking-tight">{c.brandTitle}</h2>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setLanguage((l) => (l === 'ar' ? 'en' : 'ar'))}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-white border border-[#E5EAF1] hover:bg-[#F8FAFC] text-xs font-medium text-[#0F172A] transition-colors cursor-pointer"
          >
            <Languages className="w-3.5 h-3.5 text-[#0284C7]" />
            <span>{language === 'ar' ? 'English' : 'العربية'}</span>
          </button>

          <a
            href="tel:911"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] hover:bg-[#FFE4E6] text-xs font-semibold text-[#BE123C] transition-colors"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            <span>{c.hero.emergencyCta}</span>
          </a>
        </div>
      </header>

      {/* Clean Segmented Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E9EEF5] overflow-x-auto max-w-full">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  if (token && (item.id === 'support' || item.id === 'overview')) {
                    void refreshSupportAndAppointments(token);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-white text-[#0F172A] font-semibold shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A] font-medium'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#0284C7]' : 'text-[#64748B]'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setIsFullPageChatOpen(true)}
          className="inline-flex items-center gap-2 px-4 h-9 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer bg-[#0F1F38] hover:bg-[#192F52] text-white transition-colors shrink-0"
        >
          <MessageSquareHeart className="w-3.5 h-3.5" />
          <span>{c.hero.primaryCta}</span>
        </button>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {appointments.some((a) => a.status === 'scheduled' || a.status === 'rescheduled') && (() => {
            const nextAppt = appointments.find(
              (a) => a.status === 'scheduled' || a.status === 'rescheduled'
            );
            if (!nextAppt) return null;
            return (
              <div className="rounded-2xl bg-[#F0F9FF] border border-[#BAE6FD] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#0284C7] text-white flex items-center justify-center shrink-0">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-bold text-[#0369A1]">
                      {language === 'ar'
                        ? 'لديك موعد إرشاد نفسي مجدول'
                        : 'You Have a Scheduled Counseling Appointment'}
                    </div>
                    <div className="text-sm font-bold text-[#0F172A] tabular-nums">
                      {formatAmmanDateTime(nextAppt.scheduledStart, language)}
                    </div>
                    <div className="text-xs text-[#334155] leading-snug break-words">
                      {nextAppt.modality === 'online_session'
                        ? language === 'ar'
                          ? 'جلسة أونلاين'
                          : 'Online Session'
                        : language === 'ar'
                        ? 'جلسة وجاهية بالحرم الجامعي'
                        : 'On-Campus Session'}{' '}
                      · {nextAppt.locationOrLink}
                    </div>
                    {nextAppt.studentVisibleNotes && (
                      <p className="text-xs text-[#475569] leading-snug break-words">
                        {nextAppt.studentVisibleNotes}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('support')}
                  className="h-9 px-4 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white text-xs font-semibold shrink-0 cursor-pointer transition-colors self-start sm:self-center"
                >
                  {language === 'ar' ? 'عرض التفاصيل' : 'View Details'}
                </button>
              </div>
            );
          })()}

          {/* Calm White Hero Card */}
          <section className="bg-white rounded-2xl border border-[#E5EAF1] p-6 sm:p-8 space-y-5">
            <div className="max-w-2xl space-y-3">
              <h3 className="text-2xl sm:text-3xl font-bold text-[#0F172A] leading-tight tracking-tight">
                {c.hero.title}
              </h3>
              <p className="text-sm text-[#475569] leading-relaxed">{c.hero.description}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setIsFullPageChatOpen(true)}
                className="inline-flex items-center gap-2 px-5 h-11 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <MessageSquareHeart className="w-4 h-4" />
                <span>{c.hero.primaryCta}</span>
                {isRtl ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => openSupportFlow(null, false)}
                className="inline-flex items-center gap-2 px-4 h-11 rounded-xl bg-[#F4F6F9] hover:bg-[#E9EEF5] text-[#0F172A] text-sm font-medium transition-colors cursor-pointer"
              >
                <UserCheck className="w-4 h-4 text-[#0284C7]" />
                <span>{c.hero.secondaryCta}</span>
              </button>
            </div>
          </section>

          {/* How It Helps */}
          <section className="bg-white rounded-2xl border border-[#E5EAF1] p-6">
            <h3 className="text-base font-semibold text-[#0F172A] mb-5">{c.howItHelps.title}</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 divide-y md:divide-y-0 md:divide-x md:rtl:divide-x-reverse divide-[#EEF2F6]">
              {c.howItHelps.items.map((item, i) => (
                <div key={i} className="pt-4 first:pt-0 md:pt-0 md:px-5 first:md:ps-0 last:md:pe-0 space-y-1.5">
                  <h4 className="text-sm font-semibold text-[#0F172A]">{item.title}</h4>
                  <p className="text-xs text-[#64748B] leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Daily Check-In */}
          <section className="bg-white rounded-2xl border border-[#E5EAF1] p-6 space-y-4">
            <div>
              <h3 className="text-base font-semibold text-[#0F172A]">{c.checkIn.title}</h3>
              <p className="text-xs text-[#64748B] mt-0.5">{c.checkIn.subtitle}</p>
            </div>

            <div className="flex flex-wrap gap-2">
              {(Object.keys(MOOD_LABELS) as CheckInMood[]).map((mood) => {
                const selected = selectedMood === mood;
                return (
                  <button
                    key={mood}
                    type="button"
                    onClick={() => setSelectedMood(mood)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#0F1F38] text-white'
                        : 'bg-[#F4F6F9] text-[#334155] hover:bg-[#E9EEF5]'
                    }`}
                  >
                    {MOOD_LABELS[mood][language]}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={checkInNote}
                onChange={(e) => setCheckInNote(e.target.value)}
                maxLength={280}
                placeholder={c.checkIn.notePlaceholder}
                className="flex-1 h-10 rounded-xl bg-[#F8FAFC] border border-[#DCE4EF] focus:bg-white focus:border-[#0284C7] px-3.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none transition-colors"
              />
              <button
                type="button"
                disabled={!selectedMood || isSavingCheckIn}
                onClick={() => void handleSaveCheckIn()}
                className="h-10 px-5 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] disabled:opacity-40 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
              >
                {c.checkIn.saveBtn}
              </button>
            </div>

            {checkInSavedBanner && (
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#047857]">
                <CheckCircle2 className="w-4 h-4" />
                <span>{c.checkIn.savedToast}</span>
              </div>
            )}

            {profile?.latestCheckInMood && !checkInSavedBanner && (
              <div className="text-xs text-[#64748B]">
                {language === 'ar'
                  ? `آخر تسجيل: ${MOOD_LABELS[profile.latestCheckInMood].ar}`
                  : `Latest check-in: ${MOOD_LABELS[profile.latestCheckInMood].en}`}
                {profile.latestCheckInAt
                  ? ` — ${formatAmmanDateTime(profile.latestCheckInAt, language)}`
                  : ''}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: WELLNESS LIBRARY */}
      {activeTab === 'resources' && (
        <WellnessLibrary
          language={language}
          resources={resources}
          selectedSlug={selectedResourceSlug}
          onSelectSlug={setSelectedResourceSlug}
        />
      )}

      {/* TAB 3: PROFESSIONAL SUPPORT & APPOINTMENTS */}
      {activeTab === 'support' && (
        <ProfessionalSupportPanel
          language={language}
          token={token}
          prefillSessionId={prefillSupportSessionId}
          defaultUrgent={prefillUrgent}
          requests={supportRequests}
          appointments={appointments}
          crisisResources={crisisResources}
          onSubmitted={async () => {
            await refreshSupportAndAppointments(token);
            pushNotification({
              title:
                language === 'ar'
                  ? 'تم إرسال طلب التواصل مع المرشد'
                  : 'Counseling Support Request Sent',
              message:
                language === 'ar'
                  ? 'تم استلام طلبك بسرية تامة وسيقوم مرشد الجامعة بالتواصل معك.'
                  : 'Your confidential support request was received by the university counseling unit.',
              category: 'system',
              targetView: 'mental-health',
              severity: 'success',
            });
          }}
        />
      )}

      {/* TAB 4: PRIVACY & SETTINGS */}
      {activeTab === 'privacy' && (
        <PrivacyControlsPanel
          language={language}
          onDeleteAllSessions={handleDeleteAllSessions}
          onWithdrawConsent={handleWithdrawConsent}
        />
      )}
    </div>
  );
}
