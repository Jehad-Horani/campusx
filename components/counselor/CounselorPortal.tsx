'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ShieldCheck,
  Users,
  Calendar,
  AlertTriangle,
  BookOpen,
  LogOut,
  Search,
  CheckCircle2,
  Plus,
  Loader2,
  Lock,
  ArrowLeft,
  Languages,
  X,
  AlertCircle,
  Eye,
  EyeOff,
  Mail,
  Shield,
  RefreshCw,
  MapPin,
  Briefcase,
} from 'lucide-react';
import {
  AppointmentRecord,
  CounselorPublicProfile,
  MHLanguage,
  ResourceCategory,
  SafetyEventRecord,
  SafetyWorkflowStatus,
  SupportRequestRecord,
  SupportRequestStatus,
  WellnessResource,
} from '@/lib/mental-health/types';
import {
  TOPIC_LABELS,
  REQUEST_STATUS_LABELS,
  APPOINTMENT_STATUS_LABELS,
  formatAmmanDateTime,
} from '@/components/mental-health/copy';

type CounselorTab = 'overview' | 'requests' | 'appointments' | 'resources';

const SIGNAL_CATEGORY_LABELS: Record<string, { ar: string; en: string }> = {
  suicidal_ideation_signal: {
    ar: 'مؤشر عاجل لإيذاء النفس أو الانتحار',
    en: 'Urgent Self-Harm / Suicidal Signal',
  },
  self_harm_signal: {
    ar: 'مؤشر لاحتمال إيذاء النفس',
    en: 'Self-Harm Risk Signal',
  },
  acute_crisis_signal: {
    ar: 'حالة ضيق نفسي حاد تحتاج متابعة',
    en: 'Acute Psychological Distress',
  },
  ambiguous_needs_clarification: {
    ar: 'رسالة غير واضحة تحتاج مراجعة احترازية',
    en: 'Ambiguous Message — Needs Review',
  },
  severe_distress: {
    ar: 'ضغط نفسي شديد',
    en: 'Severe Distress',
  },
};

const SAFETY_WORKFLOW_LABELS: Record<SafetyWorkflowStatus, { ar: string; en: string }> = {
  detected: { ar: 'جديد', en: 'New' },
  awaiting_clarification: { ar: 'بانتظار التوضيح', en: 'Awaiting Clarification' },
  human_review_required: { ar: 'بانتظار المراجعة', en: 'Needs Review' },
  acknowledged: { ar: 'تم الاستلام', en: 'Acknowledged' },
  escalated: { ar: 'تم التصعيد', en: 'Escalated' },
  resolved: { ar: 'تمت المعالجة', en: 'Resolved' },
  false_positive_after_review: { ar: 'غير حرج', en: 'Non-Critical' },
};

const URGENCY_LABELS: Record<SupportRequestRecord['urgencyLevel'], { ar: string; en: string }> = {
  urgent_safety_review: { ar: 'مراجعة سلامة عاجلة', en: 'Urgent Safety Review' },
  priority: { ar: 'أولوية عالية', en: 'Priority' },
  standard: { ar: 'اعتيادي', en: 'Standard' },
};

export function CounselorPortal() {
  const [lang, setLang] = useState<MHLanguage>('ar');
  const isRtl = lang === 'ar';

  const [token, setToken] = useState<string | null>(null);
  const [counselor, setCounselor] = useState<CounselorPublicProfile | null>(null);

  // Login-only auth form fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<CounselorTab>('overview');
  const [metrics, setMetrics] = useState({
    pendingRequests: 0,
    urgentRequests: 0,
    openSafetyEvents: 0,
    upcomingAppointments: 0,
    activeFollowUps: 0,
    totalResources: 0,
  });
  const [requests, setRequests] = useState<SupportRequestRecord[]>([]);
  const [safetyEvents, setSafetyEvents] = useState<SafetyEventRecord[]>([]);
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [resources, setResources] = useState<WellnessResource[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Requests filters & drawer
  const [statusFilter, setStatusFilter] = useState('all');
  const [urgencyFilter, setUrgencyFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRequest, setSelectedRequest] = useState<SupportRequestRecord | null>(null);
  const [drawerNotes, setDrawerNotes] = useState('');
  const [drawerStatus, setDrawerStatus] = useState<SupportRequestStatus>('in_review');
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [updatingApptId, setUpdatingApptId] = useState<string | null>(null);
  const [updatingSafetyId, setUpdatingSafetyId] = useState<string | null>(null);

  // Appointment creation form
  const [apptStudentId, setApptStudentId] = useState('');
  const [apptRequestId, setApptRequestId] = useState<string | null>(null);
  const [apptDate, setApptDate] = useState('');
  const [apptStartTime, setApptStartTime] = useState('10:00');
  const [apptEndTime, setApptEndTime] = useState('10:45');
  const [apptModality, setApptModality] = useState<'in_person_campus' | 'online_session'>('in_person_campus');
  const [apptLocation, setApptLocation] = useState('Building 10 — Counseling Unit');
  const [apptNotes, setApptNotes] = useState('');
  const [apptError, setApptError] = useState<string | null>(null);

  // New resource form
  const [newResSlug, setNewResSlug] = useState('');
  const [newResCategory, setNewResCategory] = useState<ResourceCategory>('exam_stress');
  const [newResTitleAr, setNewResTitleAr] = useState('');
  const [newResTitleEn, setNewResTitleEn] = useState('');
  const [newResSummaryAr, setNewResSummaryAr] = useState('');
  const [newResSummaryEn, setNewResSummaryEn] = useState('');
  const [newResContentAr, setNewResContentAr] = useState('');
  const [newResContentEn, setNewResContentEn] = useState('');

  const notify = (msg: string) => {
    setActionError(null);
    setActionToast(msg);
    setTimeout(() => setActionToast((prev) => (prev === msg ? null : prev)), 3500);
  };

  const notifyError = (msg: string) => {
    setActionToast(null);
    setActionError(msg);
    setTimeout(() => setActionError((prev) => (prev === msg ? null : prev)), 5000);
  };

  const refreshDashboard = useCallback(
    async (authToken: string) => {
      setLoadingData(true);
      setLoadError(null);
      const headers = { Authorization: `Bearer ${authToken}` };
      try {
        const [ovRes, reqRes, apptRes, fuRes, resRes] = await Promise.all([
          fetch('/api/counselor/overview', { headers, cache: 'no-store' }),
          fetch(
            `/api/counselor/requests?status=${encodeURIComponent(statusFilter)}&urgency=${encodeURIComponent(
              urgencyFilter
            )}&q=${encodeURIComponent(searchQuery)}`,
            { headers, cache: 'no-store' }
          ),
          fetch('/api/counselor/appointments', { headers, cache: 'no-store' }),
          fetch('/api/counselor/follow-ups', { headers, cache: 'no-store' }),
          fetch('/api/counselor/resources', { headers, cache: 'no-store' }),
        ]);

        const responses = [ovRes, reqRes, apptRes, fuRes, resRes];
        const authFailure = responses.find((r) => r.status === 401 || r.status === 403);
        if (authFailure) {
          const errData = await authFailure.json().catch(() => ({}));
          setToken(null);
          setCounselor(null);
          setAuthError(
            lang === 'ar'
              ? errData.errorAr ||
                  errData.error ||
                  'انتهت صلاحية الجلسة أو تم تعطيل الحساب. يرجى تسجيل الدخول مجدداً.'
              : errData.error || 'Your session expired or account is inactive. Please sign in again.'
          );
          return;
        }

        const failedErrors: string[] = [];

        if (ovRes.ok) {
          const d = await ovRes.json().catch(() => null);
          if (d?.metrics) setMetrics(d.metrics);
          if (d?.counselor) setCounselor(d.counselor as CounselorPublicProfile);
        } else {
          const errData = await ovRes.json().catch(() => ({}));
          failedErrors.push(errData.error || `Overview (${ovRes.status})`);
        }

        if (reqRes.ok) {
          const d = await reqRes.json().catch(() => null);
          setRequests(Array.isArray(d?.requests) ? d.requests : []);
        } else {
          const errData = await reqRes.json().catch(() => ({}));
          failedErrors.push(errData.error || `Requests (${reqRes.status})`);
        }

        if (apptRes.ok) {
          const d = await apptRes.json().catch(() => null);
          setAppointments(Array.isArray(d?.appointments) ? d.appointments : []);
        } else {
          const errData = await apptRes.json().catch(() => ({}));
          failedErrors.push(errData.error || `Appointments (${apptRes.status})`);
        }

        if (fuRes.ok) {
          const d = await fuRes.json().catch(() => null);
          setSafetyEvents(Array.isArray(d?.safetyEvents) ? d.safetyEvents : []);
        } else {
          const errData = await fuRes.json().catch(() => ({}));
          failedErrors.push(errData.error || `Safety alerts (${fuRes.status})`);
        }

        if (resRes.ok) {
          const d = await resRes.json().catch(() => null);
          setResources(Array.isArray(d?.resources) ? d.resources : []);
        } else {
          const errData = await resRes.json().catch(() => ({}));
          failedErrors.push(errData.error || `Resources (${resRes.status})`);
        }

        if (failedErrors.length > 0) {
          setLoadError(
            lang === 'ar'
              ? `تعذر تحميل بعض بيانات المرشد من قاعدة البيانات: ${failedErrors[0]}`
              : `Could not load some counselor data from database: ${failedErrors[0]}`
          );
        }
      } catch {
        setLoadError(
          lang === 'ar'
            ? 'تعذر الاتصال بالخادم لتحميل بيانات المرشد. يرجى المحاولة مجدداً.'
            : 'Unable to reach the server to load counselor data. Please try again.'
        );
      } finally {
        setLoadingData(false);
      }
    },
    [statusFilter, urgencyFilter, searchQuery, lang]
  );

  useEffect(() => {
    if (!token) return;
    const timer = setTimeout(() => {
      void refreshDashboard(token);
    }, 0);
    return () => clearTimeout(timer);
  }, [token, refreshDashboard]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authBusy) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/counselor/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'login',
          email: email.trim(),
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg =
          lang === 'ar'
            ? data.errorAr || data.error || 'البريد الإلكتروني أو كلمة المرور غير صحيحة.'
            : data.error || 'Invalid counselor email or password.';
        setAuthError(msg);
        return;
      }

      setToken(data.token);
      setCounselor(data.counselor);
      setPassword('');
    } catch {
      setAuthError(lang === 'ar' ? 'خطأ في الشبكة أثناء تسجيل الدخول.' : 'Network error during sign-in.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUpdateRequest = async () => {
    if (!token || !selectedRequest) return;
    const res = await fetch(`/api/counselor/requests/${selectedRequest.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        status: drawerStatus,
        assignToSelf: true,
        counselorInternalNotes: drawerNotes,
      }),
    });
    if (res.ok) {
      notify(lang === 'ar' ? 'تم تحديث حالة الطلب بنجاح.' : 'Support request updated.');
      setSelectedRequest(null);
      await refreshDashboard(token);
    }
  };

  const handleScheduleAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !apptStudentId || !apptDate) return;
    setApptError(null);

    const scheduledStart = `${apptDate}T${apptStartTime}:00+03:00`;
    const scheduledEnd = `${apptDate}T${apptEndTime}:00+03:00`;

    const res = await fetch('/api/counselor/appointments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        supportRequestId: apptRequestId,
        studentId: apptStudentId.trim(),
        scheduledStart,
        scheduledEnd,
        timezone: 'Asia/Amman',
        modality: apptModality,
        locationOrLink: apptLocation.trim(),
        studentVisibleNotes: apptNotes.trim() || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setApptError(data.error || 'Could not schedule appointment.');
      return;
    }

    notify(lang === 'ar' ? 'تم جدولة الموعد بتوقيت عمّان.' : 'Appointment scheduled (Asia/Amman).');
    setApptNotes('');
    setApptRequestId(null);
    await refreshDashboard(token);
  };

  const handleAppointmentStatus = async (id: string, status: AppointmentRecord['status']) => {
    if (!token || updatingApptId) return;
    setUpdatingApptId(id);
    setActionError(null);
    try {
      const res = await fetch(`/api/counselor/appointments/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        notifyError(
          data?.error ||
            (lang === 'ar'
              ? 'تعذر تحديث حالة الموعد، يرجى المحاولة مرة أخرى.'
              : 'Could not update appointment status.')
        );
        return;
      }

      setAppointments((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status: data?.appointment?.status || status } : a))
      );
      notify(
        status === 'completed'
          ? lang === 'ar'
            ? 'تم تعليم الموعد كمكتمل.'
            : 'Appointment marked as completed.'
          : status === 'cancelled'
          ? lang === 'ar'
            ? 'تم إلغاء الموعد.'
            : 'Appointment cancelled.'
          : lang === 'ar'
          ? 'تم تحديث الموعد.'
          : 'Appointment updated.'
      );
      await refreshDashboard(token);
    } catch {
      notifyError(
        lang === 'ar'
          ? 'حدث خطأ في الاتصال أثناء تحديث الموعد.'
          : 'Network error while updating appointment.'
      );
    } finally {
      setUpdatingApptId(null);
    }
  };

  const handleUpdateSafetyEvent = async (
    safetyEventId: string,
    workflowStatus: SafetyWorkflowStatus
  ) => {
    if (!token || updatingSafetyId) return;
    setUpdatingSafetyId(safetyEventId);
    setActionError(null);
    try {
      const res = await fetch('/api/counselor/follow-ups', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ safetyEventId, workflowStatus }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        notifyError(
          data?.error ||
            (lang === 'ar' ? 'تعذر تحديث حالة التنبيه.' : 'Could not update safety alert.')
        );
        return;
      }
      setSafetyEvents((prev) =>
        prev.map((ev) => (ev.id === safetyEventId ? { ...ev, workflowStatus } : ev))
      );
      notify(lang === 'ar' ? 'تم تحديث حالة التنبيه.' : 'Safety alert updated.');
      await refreshDashboard(token);
    } catch {
      notifyError(
        lang === 'ar'
          ? 'حدث خطأ في الاتصال أثناء تحديث التنبيه.'
          : 'Network error while updating alert.'
      );
    } finally {
      setUpdatingSafetyId(null);
    }
  };

  const handleApproveResource = async (resItem: WellnessResource) => {
    if (!token) return;
    const nextStatus = resItem.reviewStatus === 'approved' ? 'pending_clinical_review' : 'approved';
    const res = await fetch(`/api/counselor/resources/${resItem.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ reviewStatus: nextStatus }),
    });
    if (res.ok) {
      notify(lang === 'ar' ? 'تم تحديث حالة اعتماد الدليل.' : 'Resource review status updated.');
      await refreshDashboard(token);
    }
  };

  const handleCreateResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const res = await fetch('/api/counselor/resources', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        slug: newResSlug.trim().toLowerCase(),
        category: newResCategory,
        titleAr: newResTitleAr.trim(),
        titleEn: newResTitleEn.trim(),
        summaryAr: newResSummaryAr.trim(),
        summaryEn: newResSummaryEn.trim(),
        contentAr: newResContentAr.trim(),
        contentEn: newResContentEn.trim(),
        readingMinutes: 3,
        reviewStatus: 'approved',
        isPublished: true,
      }),
    });
    if (res.ok) {
      setNewResSlug('');
      setNewResTitleAr('');
      setNewResTitleEn('');
      setNewResSummaryAr('');
      setNewResSummaryEn('');
      setNewResContentAr('');
      setNewResContentEn('');
      notify(lang === 'ar' ? 'تم إضافة دليل العافية بنجاح.' : 'Wellness resource added.');
      await refreshDashboard(token);
    }
  };

  // ISOLATED COUNSELOR SIGN-IN ONLY (Accounts are created & managed from /admin)
  if (!token || !counselor) {
    return (
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="min-h-screen bg-[#F7F9FC] text-[#0F172A] flex flex-col lg:grid lg:grid-cols-12"
      >
        {/* Desktop Brand & Privacy Panel */}
        <aside className="hidden lg:flex lg:col-span-5 bg-[#0D1628] text-white p-10 xl:p-14 flex-col justify-between relative overflow-hidden">
          <div className="space-y-10 relative z-10">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl overflow-hidden ring-1 ring-white/20 shadow-sm shrink-0">
                  <Image
                    src="/assets/aistudio/CampusX_Logo_8K_7deff48f.png"
                    alt="CampusX Logo"
                    width={88}
                    height={88}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                    priority
                  />
                </div>
                <div>
                  <div className="text-sm font-bold tracking-tight">CampusX</div>
                  <div className="text-[11px] text-[#94A3B8]">
                    {lang === 'ar'
                      ? 'جامعة العلوم التطبيقية الخاصة'
                      : 'Applied Science Private University'}
                  </div>
                </div>
              </div>
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#94A3B8] hover:text-white transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'الرئيسية' : 'Home'}</span>
              </Link>
            </div>

            <div className="space-y-4 pt-6">
              <div className="text-xs font-semibold uppercase tracking-[0.14em] text-[#38BDF8]">
                {lang === 'ar' ? 'بوابة الإرشاد الجامعي' : 'University Counseling Workspace'}
              </div>
              <h1 className="text-3xl xl:text-4xl font-extrabold leading-tight tracking-tight">
                {lang === 'ar'
                  ? 'مساحة آمنة ومنظّمة لمتابعة دعم الطلبة.'
                  : 'A calm, secure workspace for student support.'}
              </h1>
              <p className="text-sm text-[#CBD5E1] leading-relaxed max-w-md">
                {lang === 'ar'
                  ? 'مراجعة طلبات الدعم المعتمدة من الطلبة، جدولة المواعيد الجامعية، ومتابعة تنبيهات السلامة بخصوصية تامة.'
                  : 'Review student-consented support requests, schedule campus appointments, and respond to safety alerts with strict privacy isolation.'}
              </p>
            </div>

            <div className="space-y-4 pt-4 border-t border-white/10">
              <div className="flex items-start gap-3">
                <Shield className="w-4 h-4 text-[#38BDF8] shrink-0 mt-1" />
                <div>
                  <div className="text-sm font-semibold text-white">
                    {lang === 'ar' ? 'حسابات معتمدة من الإدارة فقط' : 'Admin-Issued Accounts Only'}
                  </div>
                  <p className="text-xs text-[#94A3B8] leading-relaxed mt-0.5">
                    {lang === 'ar'
                      ? 'يتم إنشاء وتعديل حسابات المرشدين حصرياً من لوحة إدارة CampusX لضمان الموثوقية.'
                      : 'Counselor credentials are created and managed exclusively through the CampusX Admin Console.'}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Lock className="w-4 h-4 text-[#38BDF8] shrink-0 mt-1" />
                <div>
                  <div className="text-sm font-semibold text-white">
                    {lang === 'ar' ? 'خصوصية كاملة للمحادثات' : 'Strict Conversation Privacy'}
                  </div>
                  <p className="text-xs text-[#94A3B8] leading-relaxed mt-0.5">
                    {lang === 'ar'
                      ? 'لا تُعرض المحادثات الخاصة للطلاب أبداً — فقط الطلبات التي يختار الطالب مشاركتها وتنبيهات السلامة.'
                      : 'Private student chats are never exposed — only student-approved support requests and safety workflow alerts.'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="text-[11px] text-[#64748B] relative z-10">
            {lang === 'ar'
              ? 'عمادة شؤون الطلبة · وحدة الإرشاد الجامعي'
              : 'Deanship of Student Affairs · Counseling Unit'}
          </div>
        </aside>

        {/* Right / Main Sign-In Area */}
        <div className="flex-1 lg:col-span-7 flex flex-col justify-between p-4 sm:p-8 lg:p-12">
          {/* Top Bar */}
          <header className="w-full max-w-md mx-auto lg:max-w-xl flex items-center justify-between gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] hover:text-[#0F172A] transition-colors py-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{lang === 'ar' ? 'العودة إلى CampusX' : 'Back to CampusX'}</span>
            </Link>

            <button
              type="button"
              onClick={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-white hover:bg-[#EEF3F9] text-xs font-semibold text-[#0F172A] border border-[#DCE4EF] transition-colors cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5 text-[#0284C7]" />
              <span>{lang === 'ar' ? 'English' : 'العربية'}</span>
            </button>
          </header>

          {/* Compact Mobile Header + Sign-In Card */}
          <main className="w-full max-w-md mx-auto my-6 sm:my-10 space-y-5">
            {/* Mobile-only compact identity bar */}
            <div className="lg:hidden rounded-2xl bg-[#0D1628] text-white px-4 py-3.5 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl overflow-hidden ring-1 ring-white/20 shadow-xs shrink-0">
                <Image
                  src="/assets/aistudio/CampusX_Logo_8K_7deff48f.png"
                  alt="CampusX Logo"
                  width={80}
                  height={80}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                  priority
                />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold leading-snug">
                  {lang === 'ar' ? 'بوابة المرشدين · CampusX' : 'CampusX Counselor Portal'}
                </div>
                <div className="text-[11px] text-[#94A3B8] leading-snug">
                  {lang === 'ar'
                    ? 'دخول المرشدين المعتمدين · جامعة العلوم التطبيقية'
                    : 'Authorized Counselors · ASU'}
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 sm:p-8 shadow-sm space-y-6">
              <div className="space-y-1.5">
                <div className="hidden lg:inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#0284C7]">
                  <ShieldCheck className="w-4 h-4" />
                  <span>{lang === 'ar' ? 'تسجيل دخول المرشد' : 'Counselor Sign In'}</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tracking-tight">
                  {lang === 'ar' ? 'تسجيل الدخول لبوابة المرشدين' : 'Sign In to Counselor Portal'}
                </h2>
                <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
                  {lang === 'ar'
                    ? 'أدخل البريد الإلكتروني وكلمة المرور المعتمدين من إدارة الجامعة للمتابعة.'
                    : 'Enter your university-issued counselor email and password to continue.'}
                </p>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#BE123C] font-medium flex items-start gap-2.5 leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{authError}</span>
                </div>
              )}

              <form onSubmit={handleAuthSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="counselor-email"
                    className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                  >
                    {lang === 'ar' ? 'البريد الإلكتروني للمرشد' : 'Counselor Email'}
                  </label>
                  <div className="relative">
                    <Mail
                      className={`w-4 h-4 text-[#64748B] absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                        isRtl ? 'right-3.5' : 'left-3.5'
                      }`}
                    />
                    <input
                      id="counselor-email"
                      type="email"
                      required
                      autoComplete="email"
                      dir="ltr"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="counselor@asu.edu.jo"
                      className={`w-full h-12 sm:h-11 rounded-xl bg-white border border-[#DCE4EF] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/15 focus:outline-none transition-colors ${
                        isRtl ? 'pr-10 pl-3.5 text-left' : 'pl-10 pr-3.5'
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="counselor-password"
                    className="block text-xs font-semibold text-[#0F172A] mb-1.5"
                  >
                    {lang === 'ar' ? 'كلمة المرور' : 'Password'}
                  </label>
                  <div className="relative">
                    <Lock
                      className={`w-4 h-4 text-[#64748B] absolute top-1/2 -translate-y-1/2 pointer-events-none ${
                        isRtl ? 'right-3.5' : 'left-3.5'
                      }`}
                    />
                    <input
                      id="counselor-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="current-password"
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className={`w-full h-12 sm:h-11 rounded-xl bg-white border border-[#DCE4EF] text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0284C7] focus:ring-2 focus:ring-[#0284C7]/15 focus:outline-none transition-colors ${
                        isRtl ? 'pr-10 pl-11 text-left' : 'pl-10 pr-11'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? lang === 'ar'
                            ? 'إخفاء كلمة المرور'
                            : 'Hide password'
                          : lang === 'ar'
                          ? 'إظهار كلمة المرور'
                          : 'Show password'
                      }
                      className={`w-11 h-11 flex items-center justify-center absolute top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer ${
                        isRtl ? 'left-0' : 'right-0'
                      }`}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full h-12 sm:h-11 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  {authBusy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{lang === 'ar' ? 'جاري التحقق...' : 'Signing In...'}</span>
                    </>
                  ) : (
                    <span>{lang === 'ar' ? 'تسجيل الدخول' : 'Sign In'}</span>
                  )}
                </button>
              </form>

              <div className="pt-4 border-t border-[#E2E8F0] space-y-2 text-[11px] text-[#64748B] leading-relaxed">
                <p>
                  {lang === 'ar'
                    ? 'لا يمكن إنشاء حساب مرشد جديد من هذه الصفحة. لإنشاء حساب أو إعادة تعيين كلمة المرور، يرجى التواصل مع مسؤول النظام في لوحة إدارة CampusX.'
                    : 'Self-registration is disabled. New counselor accounts and password resets are managed exclusively by CampusX Administration.'}
                </p>
              </div>
            </div>
          </main>

          <footer className="text-center text-[11px] text-[#64748B] py-2">
            {lang === 'ar'
              ? 'CampusX · بوابة الإرشاد الجامعي · جامعة العلوم التطبيقية الخاصة'
              : 'CampusX Counseling Portal · Applied Science Private University'}
          </footer>
        </div>
      </div>
    );
  }

  // AUTHENTICATED COUNSELOR WORKSPACE
  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="min-h-screen bg-[#F7F9FC] text-[#0F172A]">
      {/* Top Bar */}
      <header className="bg-[#F7F9FC] border-b border-[#E2E8F0] text-[#0F172A] px-4 sm:px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl overflow-hidden ring-1 ring-[#0F172A]/10 shadow-xs shrink-0">
              <Image
                src="/assets/aistudio/CampusX_Logo_8K_7deff48f.png"
                alt="CampusX Logo"
                width={88}
                height={88}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
                priority
              />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold text-[#0F172A] tracking-tight">
                {lang === 'ar' ? 'لوحة تحكم الإرشاد النفسي — CampusX' : 'CampusX Counselor Operations'}
              </h1>
              <p className="text-xs text-[#475569]">
                {counselor.fullName} · {counselor.displayTitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loadingData}
              onClick={() => token && void refreshDashboard(token)}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-white hover:bg-[#EEF3F9] border border-[#DCE4EF] text-xs font-semibold text-[#0F172A] cursor-pointer transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#0284C7] ${loadingData ? 'animate-spin' : ''}`} />
              <span>{lang === 'ar' ? 'تحديث' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-white hover:bg-[#EEF3F9] border border-[#DCE4EF] text-xs font-semibold text-[#0F172A] cursor-pointer transition-colors"
            >
              <Languages className="w-3.5 h-3.5 text-[#0284C7]" />
              <span>{lang === 'ar' ? 'English' : 'العربية'}</span>
            </button>
            <Link
              href="/"
              className="h-10 px-3.5 rounded-xl bg-white hover:bg-[#EEF3F9] border border-[#DCE4EF] text-xs font-semibold text-[#0F172A] flex items-center transition-colors"
            >
              CampusX
            </Link>
            <button
              type="button"
              onClick={() => {
                setToken(null);
                setCounselor(null);
                setLoadError(null);
              }}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#0D1628] hover:bg-[#16233E] text-white text-xs font-bold cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>{lang === 'ar' ? 'خروج' : 'Sign Out'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {actionToast && (
          <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs font-semibold text-[#047857] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionToast}</span>
          </div>
        )}
        {actionError && (
          <div className="p-3.5 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-xs font-semibold text-[#BE123C] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}
        {loadError && (
          <div className="p-4 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-xs font-medium text-[#BE123C] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2 leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{loadError}</span>
            </div>
            <button
              type="button"
              onClick={() => token && void refreshDashboard(token)}
              className="h-8 px-3 rounded-lg bg-white border border-[#FECDD3] text-[#BE123C] font-semibold shrink-0 cursor-pointer hover:bg-[#FFE4E6]"
            >
              {lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}
            </button>
          </div>
        )}

        {/* Counselor Navigation Tabs */}
        <nav className="flex items-center gap-2 overflow-x-auto pb-2 border-b border-[#E2E8F0]">
          {[
            { id: 'overview' as const, label: lang === 'ar' ? 'نظرة عامة' : 'Overview', icon: ShieldCheck },
            {
              id: 'requests' as const,
              label:
                lang === 'ar'
                  ? `طلبات الدعم (${requests.length})`
                  : `Support Requests (${requests.length})`,
              icon: Users,
            },
            {
              id: 'appointments' as const,
              label:
                lang === 'ar'
                  ? `المواعيد (${appointments.length})`
                  : `Appointments (${appointments.length})`,
              icon: Calendar,
            },
            {
              id: 'resources' as const,
              label:
                lang === 'ar'
                  ? `مكتبة العافية (${resources.length})`
                  : `Wellness Resources (${resources.length})`,
              icon: BookOpen,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 h-10 px-4 rounded-xl text-xs font-semibold border whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0284C7] border-[#0284C7] text-white'
                    : 'bg-white border-[#E2E8F0] text-[#475569] hover:text-[#0F172A] hover:border-[#DCE4EF]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
          {loadingData && <Loader2 className="w-4 h-4 animate-spin text-[#0F172A] ms-2 shrink-0" />}
        </nav>

        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Counselor Account Profile Summary */}
            <div className="p-5 rounded-2xl bg-white border border-[#E2E8F0] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-extrabold text-[#0F172A] break-words">
                    {counselor.fullName}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-[#F0F9FF] text-[#0369A1] border border-[#BAE6FD]">
                    {counselor.role === 'supervisor'
                      ? lang === 'ar'
                        ? 'مشرف إرشاد نفسي'
                        : 'Counseling Supervisor'
                      : lang === 'ar'
                      ? 'مرشد نفسي'
                      : 'University Counselor'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#475569]">
                  <span className="inline-flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                    <span>
                      {counselor.displayTitle} · {counselor.specialization}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#0284C7] shrink-0" />
                    <span>{counselor.officeLocation}</span>
                  </span>
                </div>
              </div>
              <div className="text-xs text-[#475569] font-mono bg-[#F7F9FC] border border-[#E2E8F0] px-3.5 py-2 rounded-xl self-start md:self-center break-all">
                {counselor.email}
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  label: lang === 'ar' ? 'طلبات بانتظار المراجعة' : 'Pending Requests',
                  value: metrics.pendingRequests,
                  tone: 'text-[#0F172A]',
                },
                {
                  label: lang === 'ar' ? 'طلبات سلامة مستعجلة' : 'Urgent Safety Requests',
                  value: metrics.urgentRequests,
                  tone: 'text-[#BE123C]',
                },
                {
                  label: lang === 'ar' ? 'تنبيهات سلامة مفتوحة' : 'Open Safety Events',
                  value: metrics.openSafetyEvents,
                  tone: 'text-[#B45309]',
                },
                {
                  label: lang === 'ar' ? 'مواعيد قادمة' : 'Upcoming Appointments',
                  value: metrics.upcomingAppointments,
                  tone: 'text-[#047857]',
                },
              ].map((kpi, idx) => (
                <div
                  key={idx}
                  className="p-5 rounded-2xl bg-white border border-[#E2E8F0] space-y-1.5"
                >
                  <div className="text-xs font-medium text-[#64748B]">{kpi.label}</div>
                  <div className={`text-3xl font-extrabold font-mono tabular-nums ${kpi.tone}`}>
                    {kpi.value}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#BE123C] shrink-0" />
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    {lang === 'ar' ? 'تنبيهات السلامة' : 'Safety Alerts'}
                  </h2>
                </div>
                <p className="text-xs text-[#64748B]">
                  {lang === 'ar'
                    ? 'تنبيهات تلقائية عند رصد إشارات تحتاج انتباه المرشد، مع الحفاظ على سرية محادثات الطلاب.'
                    : 'Automatic alerts when a message needs counselor attention — private chat text stays hidden.'}
                </p>
              </div>
              {safetyEvents.length === 0 ? (
                <p className="text-xs text-[#64748B] py-4">
                  {lang === 'ar' ? 'لا توجد تنبيهات سلامة حالياً.' : 'No safety alerts at this time.'}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {safetyEvents.slice(0, 8).map((ev) => {
                    const matchedReq = requests.find((r) => r.studentId === ev.studentId);
                    const studentDisplay = matchedReq?.studentContact?.fullName
                      ? `${matchedReq.studentContact.fullName} (${matchedReq.studentContact.universityId || ev.studentId})`
                      : ev.studentId;
                    const signalText =
                      SIGNAL_CATEGORY_LABELS[ev.signalCategory]?.[lang] ||
                      (lang === 'ar' ? 'تنبيه سلامة يحتاج مراجعة' : ev.signalCategory);
                    const isClosed =
                      ev.workflowStatus === 'resolved' ||
                      ev.workflowStatus === 'false_positive_after_review';
                    const isBusy = updatingSafetyId === ev.id;
                    return (
                      <div
                        key={ev.id}
                        className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E5EAF1] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-xs sm:text-sm font-bold leading-snug break-words ${
                                isClosed ? 'text-[#475569]' : 'text-[#BE123C]'
                              }`}
                            >
                              {signalText}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md border font-semibold text-[11px] shrink-0 ${
                                isClosed
                                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                                  : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
                              }`}
                            >
                              {SAFETY_WORKFLOW_LABELS[ev.workflowStatus]?.[lang] || ev.workflowStatus}
                            </span>
                          </div>
                          <div className="text-xs text-[#64748B] leading-snug break-words tabular-nums">
                            {lang === 'ar' ? 'الطالب:' : 'Student:'}{' '}
                            <span className="font-medium text-[#334155]">{studentDisplay}</span>
                            {' · '}
                            {formatAmmanDateTime(ev.createdAt, lang)}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            aria-label={lang === 'ar' ? 'تغيير حالة التنبيه' : 'Update alert status'}
                            disabled={isBusy}
                            value={ev.workflowStatus}
                            onChange={(e) =>
                              void handleUpdateSafetyEvent(
                                ev.id,
                                e.target.value as SafetyWorkflowStatus
                              )
                            }
                            className="h-9 rounded-lg bg-white border border-[#DCE4EF] px-2.5 text-xs font-medium text-[#0F172A] focus:outline-none focus:border-[#0284C7] disabled:opacity-50"
                          >
                            {(
                              [
                                'human_review_required',
                                'acknowledged',
                                'escalated',
                                'resolved',
                                'false_positive_after_review',
                              ] as SafetyWorkflowStatus[]
                            ).map((st) => (
                              <option key={st} value={st}>
                                {SAFETY_WORKFLOW_LABELS[st][lang]}
                              </option>
                            ))}
                          </select>

                          {!isClosed && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleUpdateSafetyEvent(ev.id, 'resolved')}
                              className="h-9 px-3 rounded-lg bg-[#0F1F38] hover:bg-[#192F52] text-white text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 whitespace-nowrap"
                            >
                              {lang === 'ar' ? 'تمت المعالجة' : 'Resolve'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* SUPPORT REQUESTS TAB */}
        {activeTab === 'requests' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-[#64748B] absolute top-1/2 -translate-y-1/2 start-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={lang === 'ar' ? 'بحث في الطلبات...' : 'Search requests...'}
                  className="w-full h-10 rounded-xl bg-white border border-[#DCE4EF] ps-9 pe-3 text-xs text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-10 rounded-xl bg-white border border-[#DCE4EF] px-3 text-xs text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
              >
                <option value="all">{lang === 'ar' ? 'كل الحالات' : 'All statuses'}</option>
                {(['pending_review', 'in_review', 'scheduled', 'follow_up_active', 'closed'] as SupportRequestStatus[]).map(
                  (st) => (
                    <option key={st} value={st}>
                      {REQUEST_STATUS_LABELS[st][lang]}
                    </option>
                  )
                )}
              </select>
              <select
                value={urgencyFilter}
                onChange={(e) => setUrgencyFilter(e.target.value)}
                className="h-10 rounded-xl bg-white border border-[#DCE4EF] px-3 text-xs text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
              >
                <option value="all">{lang === 'ar' ? 'كل الأولويات' : 'All urgencies'}</option>
                <option value="urgent_safety_review">{URGENCY_LABELS.urgent_safety_review[lang]}</option>
                <option value="priority">{URGENCY_LABELS.priority[lang]}</option>
                <option value="standard">{URGENCY_LABELS.standard[lang]}</option>
              </select>
            </div>

            <div className="rounded-2xl bg-white border border-[#E2E8F0] overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="bg-[#F7F9FC] text-[#475569] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="p-3.5 text-start font-semibold">{lang === 'ar' ? 'الطالب (بموافقته)' : 'Student (Consented)'}</th>
                    <th className="p-3.5 text-start font-semibold">{lang === 'ar' ? 'الموضوع' : 'Topic'}</th>
                    <th className="p-3.5 text-start font-semibold">{lang === 'ar' ? 'الأولوية' : 'Urgency'}</th>
                    <th className="p-3.5 text-start font-semibold">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                    <th className="p-3.5 text-start font-semibold">{lang === 'ar' ? 'التاريخ' : 'Submitted'}</th>
                    <th className="p-3.5 text-start font-semibold">{lang === 'ar' ? 'إجراء' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {requests.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-[#64748B]">
                        {lang === 'ar' ? 'لا توجد طلبات دعم مطابقة.' : 'No support requests found.'}
                      </td>
                    </tr>
                  ) : (
                    requests.map((r) => (
                      <tr key={r.id} className="hover:bg-[#F7F9FC]">
                        <td className="p-3.5">
                          <div className="font-semibold text-[#0F172A]">
                            {r.studentContact?.fullName || r.studentId}
                          </div>
                          <div className="text-[11px] text-[#64748B] font-mono">
                            {r.studentContact?.universityId || ''} {r.studentContact?.email || ''}
                          </div>
                        </td>
                        <td className="p-3.5 text-[#0F172A]">{TOPIC_LABELS[r.topicCategory][lang]}</td>
                        <td className="p-3.5">
                          <span
                            className={`font-semibold ${
                              r.urgencyLevel === 'urgent_safety_review'
                                ? 'text-[#BE123C]'
                                : r.urgencyLevel === 'priority'
                                ? 'text-[#B45309]'
                                : 'text-[#475569]'
                            }`}
                          >
                            {URGENCY_LABELS[r.urgencyLevel][lang]}
                          </span>
                        </td>
                        <td className="p-3.5">
                          <span className="px-2 py-0.5 rounded-md bg-[#EEF3F9] text-[#0F172A] font-semibold text-[11px]">
                            {REQUEST_STATUS_LABELS[r.status]?.[lang] || r.status}
                          </span>
                        </td>
                        <td className="p-3.5 text-[#64748B] tabular-nums">
                          {formatAmmanDateTime(r.createdAt, lang)}
                        </td>
                        <td className="p-3.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRequest(r);
                              setDrawerStatus(r.status === 'cancelled_by_student' ? 'closed' : r.status);
                              setDrawerNotes(r.counselorInternalNotes || '');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold cursor-pointer transition-colors"
                          >
                            {lang === 'ar' ? 'مراجعة' : 'Review'}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* APPOINTMENTS TAB */}
        {activeTab === 'appointments' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleScheduleAppointment}
              className="lg:col-span-5 rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-3.5"
            >
              <h3 className="text-sm font-bold text-[#0F172A]">
                {lang === 'ar'
                  ? 'جدولة موعد جديد (بتوقيت عمّان — مع منع التعارض)'
                  : 'Schedule Appointment (Asia/Amman — Overlap Protected)'}
              </h3>
              {requests.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    {lang === 'ar' ? 'اختر طالباً من طلبات الدعم' : 'Select Student from Support Requests'}
                  </label>
                  <select
                    value={apptRequestId || ''}
                    onChange={(e) => {
                      const reqId = e.target.value || null;
                      setApptRequestId(reqId);
                      const chosen = requests.find((r) => r.id === reqId);
                      if (chosen) {
                        setApptStudentId(chosen.studentId);
                      }
                    }}
                    className="w-full h-10 rounded-xl bg-white border border-[#DCE4EF] px-3 text-xs text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                  >
                    <option value="">
                      {lang === 'ar' ? '— اختيار سريع من الطلبات —' : '— Quick select from requests —'}
                    </option>
                    {requests.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.studentContact?.fullName
                          ? `${r.studentContact.fullName} (${r.studentContact.universityId || r.studentId})`
                          : r.studentId}{' '}
                        · {TOPIC_LABELS[r.topicCategory][lang]}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  {lang === 'ar' ? 'معرّف الطالب أو الرقم الجامعي' : 'Student ID or University ID'}
                </label>
                <input
                  type="text"
                  required
                  value={apptStudentId}
                  onChange={(e) => setApptStudentId(e.target.value)}
                  placeholder="std_... / 202210482"
                  className="w-full h-10 rounded-xl bg-white border border-[#DCE4EF] px-3 text-xs text-[#0F172A] focus:outline-none focus:border-[#0284C7]"
                />
                {apptStudentId && (() => {
                  const matched = requests.find(
                    (r) =>
                      r.studentId === apptStudentId.trim() ||
                      r.studentContact?.universityId === apptStudentId.trim()
                  );
                  return matched?.studentContact?.fullName ? (
                    <p className="text-[11px] text-[#047857] mt-1 font-medium">
                      {lang === 'ar' ? 'الطالب:' : 'Student:'} {matched.studentContact.fullName}
                    </p>
                  ) : null;
                })()}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    {lang === 'ar' ? 'التاريخ' : 'Date'}
                  </label>
                  <input
                    type="date"
                    required
                    value={apptDate}
                    onChange={(e) => setApptDate(e.target.value)}
                    className="w-full h-10 rounded-xl bg-white border border-[#DCE4EF] px-2.5 text-xs text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    {lang === 'ar' ? 'البداية' : 'Start'}
                  </label>
                  <input
                    type="time"
                    required
                    value={apptStartTime}
                    onChange={(e) => setApptStartTime(e.target.value)}
                    className="w-full h-10 rounded-xl bg-white border border-[#DCE4EF] px-2.5 text-xs text-[#0F172A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                    {lang === 'ar' ? 'النهاية' : 'End'}
                  </label>
                  <input
                    type="time"
                    required
                    value={apptEndTime}
                    onChange={(e) => setApptEndTime(e.target.value)}
                    className="w-full h-10 rounded-xl bg-white border border-[#DCE4EF] px-2.5 text-xs text-[#0F172A]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  {lang === 'ar' ? 'طريقة الجلسة' : 'Modality'}
                </label>
                <select
                  value={apptModality}
                  onChange={(e) =>
                    setApptModality(e.target.value as 'in_person_campus' | 'online_session')
                  }
                  className="w-full h-10 rounded-xl bg-white border border-[#DCE4EF] px-3 text-xs text-[#0F172A]"
                >
                  <option value="in_person_campus">
                    {lang === 'ar' ? 'وجاهي داخل الحرم الجامعي' : 'In-Person (Campus)'}
                  </option>
                  <option value="online_session">
                    {lang === 'ar' ? 'جلسة خاصة عن بُعد' : 'Online Confidential Session'}
                  </option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  {lang === 'ar' ? 'القاعة أو رابط الجلسة الآمن' : 'Room or Secure Link'}
                </label>
                <input
                  type="text"
                  required
                  value={apptLocation}
                  onChange={(e) => setApptLocation(e.target.value)}
                  className="w-full h-10 rounded-xl bg-white border border-[#DCE4EF] px-3 text-xs text-[#0F172A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1">
                  {lang === 'ar' ? 'ملاحظات تظهر للطالب' : 'Student-Visible Notes'}
                </label>
                <textarea
                  rows={2}
                  value={apptNotes}
                  onChange={(e) => setApptNotes(e.target.value)}
                  className="w-full rounded-xl bg-white border border-[#DCE4EF] p-3 text-xs text-[#0F172A]"
                />
              </div>
              {apptError && (
                <div className="p-2.5 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#BE123C]">
                  {apptError}
                </div>
              )}
              <button
                type="submit"
                className="w-full h-11 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                {lang === 'ar' ? 'تأكيد جدولة الموعد' : 'Confirm Appointment'}
              </button>
            </form>

            <div className="lg:col-span-7 rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#0F172A]">
                {lang === 'ar' ? 'المواعيد المجدولة' : 'Scheduled Appointments'}
              </h3>
              {appointments.length === 0 ? (
                <p className="text-xs text-[#64748B] py-6">
                  {lang === 'ar' ? 'لا توجد مواعيد حالياً.' : 'No appointments scheduled.'}
                </p>
              ) : (
                <div className="space-y-2.5">
                  {appointments.map((a) => {
                    const matchedReq = requests.find(
                      (r) =>
                        (a.supportRequestId && r.id === a.supportRequestId) ||
                        r.studentId === a.studentId
                    );
                    const studentLabel = matchedReq?.studentContact?.fullName
                      ? `${matchedReq.studentContact.fullName} (${matchedReq.studentContact.universityId || a.studentId})`
                      : a.studentId;
                    const isUpdating = updatingApptId === a.id;
                    const statusBadgeClass =
                      a.status === 'completed'
                        ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                        : a.status === 'cancelled' || a.status === 'no_show'
                        ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#BE123C]'
                        : 'bg-[#F0F9FF] border-[#BAE6FD] text-[#0369A1]';
                    return (
                      <div
                        key={a.id}
                        className="p-4 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-[#0F172A] tabular-nums">
                              {formatAmmanDateTime(a.scheduledStart, lang)} ({a.timezone})
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${statusBadgeClass}`}
                            >
                              {APPOINTMENT_STATUS_LABELS[a.status]?.[lang] || a.status}
                            </span>
                          </div>
                          <div className="text-xs text-[#475569] leading-snug break-words">
                            {lang === 'ar' ? 'الطالب:' : 'Student:'} {studentLabel} · {a.locationOrLink}
                          </div>
                          {a.studentVisibleNotes && (
                            <p className="text-[11px] text-[#64748B] leading-snug break-words">
                              {a.studentVisibleNotes}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={isUpdating || a.status === 'completed'}
                            onClick={() => void handleAppointmentStatus(a.id, 'completed')}
                            className="h-8 px-3 rounded-lg bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] text-[#047857] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            {isUpdating && <Loader2 className="w-3 h-3 animate-spin" />}
                            <span>{lang === 'ar' ? 'مكتمل' : 'Complete'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isUpdating || a.status === 'cancelled'}
                            onClick={() => void handleAppointmentStatus(a.id, 'cancelled')}
                            className="h-8 px-3 rounded-lg bg-[#FFF1F2] hover:bg-[#FFE4E6] border border-[#FECDD3] text-[#BE123C] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            {isUpdating && <Loader2 className="w-3 h-3 animate-spin" />}
                            <span>{lang === 'ar' ? 'إلغاء' : 'Cancel'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* RESOURCES MANAGEMENT TAB */}
        {activeTab === 'resources' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreateResource}
              className="lg:col-span-5 rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-3"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                <Plus className="w-4 h-4" />
                <span>{lang === 'ar' ? 'إضافة دليل عافية معتمد' : 'Publish Bilingual Wellness Guide'}</span>
              </div>
              <input
                type="text"
                required
                value={newResSlug}
                onChange={(e) => setNewResSlug(e.target.value)}
                placeholder="slug-like-this"
                className="w-full h-10 rounded-xl bg-white border border-[#DCE4EF] px-3 text-xs text-[#0F172A]"
              />
              <select
                value={newResCategory}
                onChange={(e) => setNewResCategory(e.target.value as ResourceCategory)}
                className="w-full h-10 rounded-xl bg-white border border-[#DCE4EF] px-3 text-xs text-[#0F172A]"
              >
                <option value="exam_stress">{lang === 'ar' ? 'ضغط الامتحانات' : 'Exam Stress'}</option>
                <option value="academic_burnout">{lang === 'ar' ? 'الإرهاق الدراسي' : 'Academic Burnout'}</option>
                <option value="anxiety_breathing">{lang === 'ar' ? 'تمارين التنفس والقلق' : 'Anxiety & Breathing'}</option>
                <option value="sleep_routine">{lang === 'ar' ? 'النوم والروتين' : 'Sleep & Routine'}</option>
                <option value="loneliness_adjustment">{lang === 'ar' ? 'التأقلم الجامعي' : 'Campus Adjustment'}</option>
                <option value="university_counseling">{lang === 'ar' ? 'الإرشاد الجامعي' : 'University Counseling'}</option>
              </select>
              <input
                type="text"
                required
                value={newResTitleAr}
                onChange={(e) => setNewResTitleAr(e.target.value)}
                placeholder="العنوان بالعربية"
                className="w-full h-10 rounded-xl bg-white border border-[#DCE4EF] px-3 text-xs text-[#0F172A]"
              />
              <input
                type="text"
                required
                value={newResTitleEn}
                onChange={(e) => setNewResTitleEn(e.target.value)}
                placeholder="English Title"
                className="w-full h-10 rounded-xl bg-white border border-[#DCE4EF] px-3 text-xs text-[#0F172A]"
              />
              <input
                type="text"
                required
                value={newResSummaryAr}
                onChange={(e) => setNewResSummaryAr(e.target.value)}
                placeholder="ملخص قصير بالعربية"
                className="w-full h-10 rounded-xl bg-white border border-[#DCE4EF] px-3 text-xs text-[#0F172A]"
              />
              <input
                type="text"
                required
                value={newResSummaryEn}
                onChange={(e) => setNewResSummaryEn(e.target.value)}
                placeholder="Short English summary"
                className="w-full h-10 rounded-xl bg-white border border-[#DCE4EF] px-3 text-xs text-[#0F172A]"
              />
              <textarea
                rows={3}
                required
                value={newResContentAr}
                onChange={(e) => setNewResContentAr(e.target.value)}
                placeholder="المحتوى الكامل بالعربية..."
                className="w-full rounded-xl bg-white border border-[#DCE4EF] p-3 text-xs text-[#0F172A]"
              />
              <textarea
                rows={3}
                required
                value={newResContentEn}
                onChange={(e) => setNewResContentEn(e.target.value)}
                placeholder="Full English content..."
                className="w-full rounded-xl bg-white border border-[#DCE4EF] p-3 text-xs text-[#0F172A]"
              />
              <button
                type="submit"
                className="w-full h-11 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                {lang === 'ar' ? 'نشر الدليل' : 'Publish Guide'}
              </button>
            </form>

            <div className="lg:col-span-7 rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#0F172A]">
                {lang === 'ar' ? 'الأدلة والمقالات الحالية' : 'Current Wellness Resources'}
              </h3>
              <div className="space-y-2.5">
                {resources.map((r) => (
                  <div
                    key={r.id}
                    className="p-4 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#0F172A] leading-snug break-words">
                        {lang === 'ar' ? r.titleAr : r.titleEn}
                      </div>
                      <div className="text-[11px] text-[#64748B] mt-0.5">
                        {r.category} · {r.reviewStatus === 'approved' ? (lang === 'ar' ? 'معتمد' : 'Approved') : (lang === 'ar' ? 'بانتظار المراجعة' : 'Pending Review')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleApproveResource(r)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer border ${
                        r.reviewStatus === 'approved'
                          ? 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]'
                          : 'bg-[#0284C7] text-white border-[#0284C7]'
                      }`}
                    >
                      {r.reviewStatus === 'approved'
                        ? lang === 'ar'
                          ? 'معتمد'
                          : 'Approved'
                        : lang === 'ar'
                        ? 'اعتماد الدليل'
                        : 'Mark Approved'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* REQUEST DETAILS DRAWER (Shows ONLY student-consented fields) */}
      {selectedRequest && (
        <div
          onClick={() => setSelectedRequest(null)}
          className="fixed inset-0 z-50 bg-[#0D1628]/45 backdrop-blur-xs flex justify-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white border-s border-[#E2E8F0] h-full overflow-y-auto p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3.5">
              <h3 className="text-base font-bold text-[#0F172A]">
                {lang === 'ar'
                  ? 'تفاصيل طلب الدعم (البيانات الموافق عليها فقط)'
                  : 'Support Request Details (Consented Fields Only)'}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedRequest(null)}
                className="p-2 rounded-lg hover:bg-[#E6EEF8] text-[#64748B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              {selectedRequest.studentContact && (
                <div className="p-4 rounded-xl bg-[#EEF3F9] border border-[#E2E8F0] space-y-1">
                  <div className="font-bold text-[#0F172A]">
                    {selectedRequest.studentContact.fullName} ({selectedRequest.studentContact.universityId})
                  </div>
                  <div className="text-[#475569] font-mono">{selectedRequest.studentContact.email}</div>
                  {selectedRequest.studentContact.phoneNumber && (
                    <div className="text-[#64748B] font-mono">{selectedRequest.studentContact.phoneNumber}</div>
                  )}
                </div>
              )}

              <div className="p-4 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] space-y-1.5">
                <div className="text-[#64748B] font-medium">
                  {TOPIC_LABELS[selectedRequest.topicCategory][lang]} · {selectedRequest.preferredContactMethod} ·{' '}
                  {selectedRequest.preferredTimeWindow}
                </div>
                <p className="text-sm text-[#0F172A] leading-relaxed">{selectedRequest.studentMessage}</p>
              </div>

              {selectedRequest.consentShareSummary && selectedRequest.sharedSummary && (
                <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] space-y-1">
                  <div className="text-[#047857] font-bold">
                    {lang === 'ar' ? 'الملخص الذي وافق الطالب على مشاركته' : 'Student-Approved Shared Summary'}
                  </div>
                  <p className="text-[#0F172A] leading-relaxed">{selectedRequest.sharedSummary}</p>
                </div>
              )}

              <div>
                <label className="block font-semibold text-[#0F172A] mb-1">
                  {lang === 'ar' ? 'الحالة' : 'Status'}
                </label>
                <select
                  value={drawerStatus}
                  onChange={(e) => setDrawerStatus(e.target.value as SupportRequestStatus)}
                  className="w-full h-10 rounded-xl bg-white border border-[#DCE4EF] px-3 text-[#0F172A]"
                >
                  {(['pending_review', 'in_review', 'scheduled', 'follow_up_active', 'closed'] as SupportRequestStatus[]).map(
                    (st) => (
                      <option key={st} value={st}>
                        {REQUEST_STATUS_LABELS[st][lang]}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#0F172A] mb-1">
                  {lang === 'ar' ? 'ملاحظات المرشد الداخلية (سرية)' : 'Counselor Internal Notes (Private)'}
                </label>
                <textarea
                  rows={4}
                  value={drawerNotes}
                  onChange={(e) => setDrawerNotes(e.target.value)}
                  className="w-full rounded-xl bg-white border border-[#DCE4EF] p-3 text-[#0F172A]"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => void handleUpdateRequest()}
                  className="flex-1 h-11 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] text-white font-semibold cursor-pointer transition-colors"
                >
                  {lang === 'ar' ? 'حفظ التحديث' : 'Save Update'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setApptStudentId(selectedRequest.studentId);
                    setApptRequestId(selectedRequest.id);
                    setSelectedRequest(null);
                    setActiveTab('appointments');
                  }}
                  className="flex-1 h-11 rounded-xl bg-[#EEF3F9] hover:bg-[#1E2F4C] text-[#0F172A] font-semibold cursor-pointer transition-colors"
                >
                  {lang === 'ar' ? 'جدولة موعد' : 'Schedule Slot'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
