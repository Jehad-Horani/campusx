'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import {
  Send,
  ArrowLeft,
  ArrowRight,
  PhoneCall,
  UserCheck,
  BookOpen,
  Languages,
  HeartHandshake,
  AlertTriangle,
  ShieldAlert,
  RefreshCw,
  Loader2,
  Plus,
  MessageSquare,
  History,
  Trash2,
  X,
  Bell,
} from 'lucide-react';
import {
  ChatSessionItem,
  DecryptedChatMessage,
  MHLanguage,
  SafetyRoute,
} from '@/lib/mental-health/types';
import { MH_COPY, formatAmmanDateTime } from '@/components/mental-health/copy';
import { useStore } from '@/lib/store';
import { NotificationItem } from '@/types/campusx';

interface FullPageChatProps {
  language: MHLanguage;
  onToggleLanguage: () => void;
  token: string;
  onBack: () => void;
  onOpenSupportRequest: (sessionId?: string | null, urgent?: boolean) => void;
  onOpenResourceSlug: (slug: string) => void;
}

interface StreamingBubble {
  tempId: string;
  content: string;
  route: SafetyRoute;
}

let chatTempCounter = 0;
function createTempId(prefix: string): string {
  chatTempCounter += 1;
  return `${prefix}_${chatTempCounter}`;
}

export function FullPageChat({
  language,
  onToggleLanguage,
  token,
  onBack,
  onOpenSupportRequest,
  onOpenResourceSlug,
}: FullPageChatProps) {
  const { notifications, setIsNotificationDrawerOpen, pushNotification } = useStore();
  const unreadCount = notifications.filter((n: NotificationItem) => !n.isRead).length;

  const c = MH_COPY[language].chat;
  const isRtl = language === 'ar';

  const [sessions, setSessions] = useState<ChatSessionItem[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(true);
  const [isLoadingSessionMessages, setIsLoadingSessionMessages] = useState(false);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const [isMobileHistoryOpen, setIsMobileHistoryOpen] = useState(false);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DecryptedChatMessage[]>([]);
  const [streamingBubble, setStreamingBubble] = useState<StreamingBubble | null>(null);
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inappropriateWarning, setInappropriateWarning] = useState<string | null>(null);
  const [warningType, setWarningType] = useState<'inappropriate' | 'off_topic'>('inappropriate');
  const [lastFailedDraft, setLastFailedDraft] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const fetchSessionsList = useCallback(async () => {
    try {
      const res = await fetch('/api/mental-health/sessions', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.sessions)) {
        setSessions(data.sessions as ChatSessionItem[]);
      }
    } catch {
      // silent refresh failure
    } finally {
      setIsLoadingSessions(false);
    }
  }, [token]);

  useEffect(() => {
    let active = true;
    async function loadInitialSessions() {
      try {
        const res = await fetch('/api/mental-health/sessions', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!res.ok || !active) return;
        const data = await res.json();
        if (active && Array.isArray(data.sessions)) {
          setSessions(data.sessions as ChatSessionItem[]);
        }
      } catch {
        // silent initial fetch failure
      } finally {
        if (active) setIsLoadingSessions(false);
      }
    }
    void loadInitialSessions();
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, streamingBubble?.content, isSending]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleTextareaChange = (val: string) => {
    setDraft(val);
    if (inappropriateWarning) setInappropriateWarning(null);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  };

  const resetConversation = () => {
    abortControllerRef.current?.abort();
    setSessionId(null);
    setMessages([]);
    setStreamingBubble(null);
    setErrorMsg(null);
    setInappropriateWarning(null);
    setLastFailedDraft(null);
    setIsSending(false);
    setIsMobileHistoryOpen(false);
  };

  const handleSelectSession = async (targetSessionId: string) => {
    if (isSending || isLoadingSessionMessages) return;
    if (targetSessionId === sessionId && messages.length > 0) {
      setIsMobileHistoryOpen(false);
      return;
    }

    abortControllerRef.current?.abort();
    setIsLoadingSessionMessages(true);
    setErrorMsg(null);
    setInappropriateWarning(null);
    setLastFailedDraft(null);
    setStreamingBubble(null);

    try {
      const res = await fetch(`/api/mental-health/sessions/${encodeURIComponent(targetSessionId)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!res.ok) {
        setErrorMsg(
          language === 'ar'
            ? 'تعذّر تحميل هذه المحادثة السابقة.'
            : 'Could not load that previous conversation.'
        );
        return;
      }
      const data = await res.json();
      setSessionId(targetSessionId);
      setMessages(Array.isArray(data.messages) ? (data.messages as DecryptedChatMessage[]) : []);
      setIsMobileHistoryOpen(false);
    } catch {
      setErrorMsg(
        language === 'ar'
          ? 'حدث خطأ أثناء فتح المحادثة السابقة.'
          : 'Network error while opening previous conversation.'
      );
    } finally {
      setIsLoadingSessionMessages(false);
    }
  };

  const handleDeleteSession = async (
    e: React.MouseEvent,
    targetSessionId: string
  ) => {
    e.stopPropagation();
    if (deletingSessionId) return;
    setDeletingSessionId(targetSessionId);
    try {
      const res = await fetch(`/api/mental-health/sessions/${encodeURIComponent(targetSessionId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setSessions((prev) => prev.filter((s) => s.id !== targetSessionId));
        if (sessionId === targetSessionId) {
          resetConversation();
        }
      }
    } finally {
      setDeletingSessionId(null);
    }
  };

  const sendText = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || isSending) return;

    setIsSending(true);
    setErrorMsg(null);
    setInappropriateWarning(null);
    setLastFailedDraft(null);
    setDraft('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    const optimisticStudentId = createTempId('temp_std');
    const optimisticStudent: DecryptedChatMessage = {
      id: optimisticStudentId,
      sessionId: sessionId || 'pending',
      studentId: 'current_student',
      sender: 'student',
      content: clean,
      routeType: 'initial_support',
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticStudent]);
    setStreamingBubble({
      tempId: createTempId('stream'),
      content: '',
      route: 'initial_support',
    });

    const controller = new AbortController();
    abortControllerRef.current = controller;
    let timedOut = false;
    let idleTimer: ReturnType<typeof setTimeout> | null = null;

    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        timedOut = true;
        controller.abort();
      }, 65_000);
    };

    resetIdleTimer();

    try {
      const recentTurns = messages
        .filter((m) => m.sender === 'student' || m.sender === 'assistant')
        .slice(-6)
        .map((m) => ({
          sender: m.sender as 'student' | 'assistant',
          content: m.content.slice(0, 2800),
        }));

      const res = await fetch('/api/mental-health/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...(sessionId ? { sessionId } : {}),
          message: clean,
          preferredLanguage: language,
          stream: true,
          ...(recentTurns.length > 0 ? { recentTurns } : {}),
        }),
        signal: controller.signal,
      });

      resetIdleTimer();

      if (!res.ok || !res.body) {
        let serverError =
          language === 'ar'
            ? 'تعذر الاتصال بالمساعد حالياً. تم حفظ رسالتك — حاول مرة أخرى.'
            : 'Unable to reach the wellbeing assistant right now. Your message was preserved.';
        let isInappropriate = false;
        let vType: 'inappropriate' | 'off_topic' = 'inappropriate';
        try {
          const errData = await res.json();
          isInappropriate = Boolean(errData?.inappropriateContent);
          if (errData?.violationType === 'off_topic') vType = 'off_topic';
          serverError =
            (language === 'ar' ? errData.errorAr || errData.error : errData.error) || serverError;
        } catch {
          // keep default
        }
        setMessages((prev) => prev.filter((m) => m.id !== optimisticStudentId));
        setStreamingBubble(null);
        if (isInappropriate) {
          setWarningType(vType);
          setInappropriateWarning(serverError);
          pushNotification({
            title:
              vType === 'off_topic'
                ? language === 'ar'
                  ? 'تنبيه: استخدام خارج نطاق الصحة النفسية'
                  : 'Warning: Non-Mental-Health Misuse'
                : language === 'ar'
                ? 'تحذير: محتوى غير لائق — خطر حظر الحساب'
                : 'Warning: Inappropriate Content — Account Ban Risk',
            message: serverError,
            category: 'system',
            targetView: 'mental-health',
            severity: 'error',
          });
        } else {
          setDraft(clean);
          setLastFailedDraft(clean);
          setErrorMsg(serverError);
        }
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let receivedDone = false;
      let streamedText = '';

      const processSseBlock = (block: string) => {
        const lines = block.split('\n');
        let eventName = 'message';
        const dataLines: string[] = [];
        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trim());
          }
        }
        const dataStr = dataLines.join('\n');
        if (!dataStr) return;

        try {
          const payload = JSON.parse(dataStr);
          if (eventName === 'meta') {
            if (payload.sessionId) setSessionId(payload.sessionId);
            if (payload.route) {
              setStreamingBubble((prev) => (prev ? { ...prev, route: payload.route } : prev));
            }
          } else if (eventName === 'delta' && typeof payload.text === 'string') {
            const nextContent = `${streamedText}${payload.text}`;
            streamedText = nextContent;
            setStreamingBubble((prev) =>
              prev
                ? { ...prev, content: nextContent }
                : { tempId: createTempId('stream'), content: nextContent, route: 'initial_support' }
            );
          } else if (eventName === 'error') {
            const errText =
              (language === 'ar' ? payload.errorAr || payload.error : payload.error) ||
              c.retryHint;
            setMessages((prev) => prev.filter((m) => m.id !== optimisticStudentId));
            setStreamingBubble(null);
            setDraft(clean);
            setLastFailedDraft(clean);
            setErrorMsg(errText);
            receivedDone = true;
          } else if (eventName === 'done') {
            receivedDone = true;
            if (payload.session?.id) {
              const updatedSession = payload.session as ChatSessionItem;
              setSessionId(updatedSession.id);
              setSessions((prev) => {
                const others = prev.filter((s) => s.id !== updatedSession.id);
                return [updatedSession, ...others];
              });
            }
            setMessages((prev) => {
              const withoutTemp = prev.filter((m) => m.id !== optimisticStudentId);
              return [...withoutTemp, payload.studentMessage, payload.assistantMessage];
            });
            setStreamingBubble(null);
            void fetchSessionsList();
          }
        } catch {
          // ignore partial JSON frames
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          break;
        }
        resetIdleTimer();
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

        const rawEvents = buffer.split('\n\n');
        buffer = rawEvents.pop() || '';
        for (const block of rawEvents) {
          if (block.trim()) processSseBlock(block);
        }
      }

      if (buffer.trim()) {
        processSseBlock(buffer);
      }

      if (!receivedDone && streamedText.trim()) {
        const finalText = streamedText.trim();
        setMessages((prev) => [
          ...prev,
          {
            id: createTempId('asst'),
            sessionId: sessionId || 'active',
            studentId: 'current_student',
            sender: 'assistant',
            content: finalText,
            routeType: 'initial_support',
            createdAt: new Date().toISOString(),
          },
        ]);
        setStreamingBubble(null);
        void fetchSessionsList();
      } else if (!receivedDone) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticStudentId));
        setStreamingBubble(null);
        setDraft(clean);
        setLastFailedDraft(clean);
        setErrorMsg(c.retryHint);
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError' && !timedOut) return;
      setMessages((prev) => prev.filter((m) => m.id !== optimisticStudentId));
      setStreamingBubble(null);
      setDraft(clean);
      setLastFailedDraft(clean);
      setErrorMsg(
        timedOut
          ? language === 'ar'
            ? 'استغرق الرد وقتاً أطول من المعتاد. تم حفظ رسالتك — يرجى المحاولة مرة أخرى.'
            : 'The reply took longer than expected. Your draft was kept safely — please try again.'
          : language === 'ar'
          ? 'انقطع الاتصال بالشبكة أثناء إرسال رسالتك. تم الاحتفاظ بالرسالة لتتمكن من المحاولة مجدداً.'
          : 'Network connection interrupted. Your draft was kept safely so you can retry.'
      );
    } finally {
      if (idleTimer) clearTimeout(idleTimer);
      setIsSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendText(draft);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendText(draft);
    }
  };

  const renderHistorySidebarContent = (isMobileOverlay = false) => (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="flex flex-col h-full bg-white text-[#0F172A]"
    >
      <div className="h-16 px-4 border-b border-[#E5EAF1] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <History className="w-4 h-4 text-[#0284C7] shrink-0" />
          <span className="text-xs font-bold text-[#0F172A] truncate">
            {language === 'ar' ? 'سجل المحادثات' : 'Chat History'}
          </span>
        </div>
        {isMobileOverlay && (
          <button
            type="button"
            onClick={() => setIsMobileHistoryOpen(false)}
            aria-label="Close history"
            className="p-1.5 rounded-lg hover:bg-[#F1F5F9] text-[#64748B] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="p-3 border-b border-[#EEF2F6] shrink-0">
        <button
          type="button"
          onClick={resetConversation}
          className="w-full h-10 px-3.5 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{c.newConversation}</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {isLoadingSessions ? (
          <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-[#64748B]">
            <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
            <span>{language === 'ar' ? 'جاري تحميل السجل...' : 'Loading chats...'}</span>
          </div>
        ) : sessions.length === 0 ? (
          <div className="py-10 px-3 text-center space-y-1.5">
            <MessageSquare className="w-6 h-6 text-[#CBD5E1] mx-auto" />
            <div className="text-xs font-medium text-[#475569]">
              {language === 'ar' ? 'لا توجد محادثات سابقة بعد' : 'No previous chats yet'}
            </div>
            <p className="text-[11px] text-[#94A3B8] leading-relaxed">
              {language === 'ar'
                ? 'ستظهر محادثاتك الخاصة هنا تلقائياً لتتمكن من الرجوع إليها ومتابعتها بأي وقت.'
                : 'Your private conversations will appear here so you can reopen and continue anytime.'}
            </p>
          </div>
        ) : (
          sessions.map((sess) => {
            const active = sess.id === sessionId;
            return (
              <div
                key={sess.id}
                onClick={() => void handleSelectSession(sess.id)}
                className={`group rounded-xl p-2.5 transition-colors cursor-pointer border ${
                  active
                    ? 'bg-[#F0F9FF] border-[#BAE6FD]'
                    : 'bg-white border-transparent hover:bg-[#F8FAFC] hover:border-[#E5EAF1]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-xs font-semibold truncate ${
                        active ? 'text-[#0369A1]' : 'text-[#0F172A]'
                      }`}
                    >
                      {sess.neutralTitle ||
                        (language === 'ar' ? 'جلسة حديث خاصة' : 'Private Check-In')}
                    </div>
                    <div className="text-[10px] text-[#64748B] mt-1 flex items-center gap-1.5 tabular-nums">
                      <span>{formatAmmanDateTime(sess.lastMessageAt, language)}</span>
                      <span>·</span>
                      <span>
                        {sess.messageCount} {language === 'ar' ? 'رسالة' : 'msgs'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => void handleDeleteSession(e, sess.id)}
                    disabled={deletingSessionId === sess.id}
                    aria-label={language === 'ar' ? 'حذف المحادثة' : 'Delete conversation'}
                    className="p-1 rounded-md opacity-60 group-hover:opacity-100 hover:bg-[#FFF1F2] text-[#94A3B8] hover:text-[#BE123C] transition-colors cursor-pointer shrink-0"
                  >
                    {deletingSessionId === sess.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="px-4 py-3 border-t border-[#EEF2F6] text-[10px] text-[#64748B] text-center shrink-0">
        {language === 'ar'
          ? 'محادثات مشفّرة بالكامل (AES-256)'
          : 'End-to-end encrypted chat history'}
      </div>
    </div>
  );

  return (
    /* Outer LTR container guarantees the Chat History Sidebar sits firmly on the LEFT side */
    <div
      dir="ltr"
      className="fixed inset-0 z-50 bg-[#F4F6F9] text-[#0F172A] flex h-[100dvh] w-full overflow-hidden"
    >
      {/* Desktop Left-Side Chat History Sidebar */}
      <aside className="hidden lg:flex w-72 shrink-0 border-r border-[#E5EAF1] bg-white flex-col">
        {renderHistorySidebarContent(false)}
      </aside>

      {/* Mobile Left-Side Slide-Over History Drawer */}
      {isMobileHistoryOpen && (
        <div
          onClick={() => setIsMobileHistoryOpen(false)}
          className="lg:hidden fixed inset-0 z-[60] bg-[#0F172A]/40 backdrop-blur-xs flex justify-start"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-80 max-w-[85vw] h-full bg-white border-r border-[#E5EAF1] shadow-2xl"
          >
            {renderHistorySidebarContent(true)}
          </div>
        </div>
      )}

      {/* Main Chat Workspace Column */}
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="flex-1 min-w-0 flex flex-col h-full bg-[#F4F6F9]"
      >
        {/* Clean White Header */}
        <header className="shrink-0 h-16 border-b border-[#E5EAF1] bg-white px-3 sm:px-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {/* Mobile Left-History Toggle */}
            <button
              type="button"
              onClick={() => setIsMobileHistoryOpen(true)}
              className="lg:hidden h-9 px-2.5 rounded-xl bg-[#F4F6F9] hover:bg-[#E9EEF5] text-[#0F172A] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              aria-label={language === 'ar' ? 'فتح سجل المحادثات' : 'Open chat history'}
            >
              <History className="w-4 h-4 text-[#0284C7]" />
              <span className="hidden xs:inline">
                {language === 'ar' ? 'السجل' : 'History'}
              </span>
            </button>

            <button
              type="button"
              onClick={onBack}
              className="h-9 px-3 rounded-xl hover:bg-[#F4F6F9] text-[#334155] hover:text-[#0F172A] text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              {isRtl ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
              <span className="hidden sm:inline">{c.backLabel}</span>
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#0F1F38] text-[#38BDF8] flex items-center justify-center shrink-0">
                <HeartHandshake className="w-4 h-4" />
              </div>
              <h1 className="text-sm font-semibold text-[#0F172A] truncate">{c.title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsNotificationDrawerOpen(true)}
              className="relative h-9 w-9 rounded-xl bg-[#F4F6F9] hover:bg-[#E9EEF5] flex items-center justify-center text-[#475569] hover:text-[#0F172A] transition-colors cursor-pointer"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 bg-[#0284C7] text-white text-[10px] font-semibold rounded-full flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleLanguage}
              className="h-9 px-3 rounded-xl bg-[#F4F6F9] hover:bg-[#E9EEF5] text-xs font-medium text-[#0F172A] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5 text-[#0284C7]" />
              <span>{language === 'ar' ? 'English' : 'العربية'}</span>
            </button>

            <a
              href="tel:911"
              className="h-9 px-3 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] hover:bg-[#FFE4E6] text-xs font-semibold text-[#BE123C] inline-flex items-center gap-1.5 transition-colors"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span className="tabular-nums">911</span>
            </a>
          </div>
        </header>

        {/* Scrollable Conversation Area */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 sm:py-8">
          <div className="max-w-3xl mx-auto space-y-6">
            {isLoadingSessionMessages ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2.5 text-xs text-[#64748B]">
                <Loader2 className="w-6 h-6 animate-spin text-[#0284C7]" />
                <span>
                  {language === 'ar'
                    ? 'جاري استرجاع رسائل المحادثة...'
                    : 'Loading conversation history...'}
                </span>
              </div>
            ) : messages.length === 0 && !streamingBubble ? (
              <div className="py-6 sm:py-10 space-y-8">
                <div className="text-center space-y-2.5 max-w-lg mx-auto">
                  <div className="w-11 h-11 rounded-full bg-white border border-[#E5EAF1] text-[#0284C7] flex items-center justify-center mx-auto">
                    <HeartHandshake className="w-5 h-5" />
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold text-[#0F172A] tracking-tight">
                    {c.welcomeTitle}
                  </h2>
                  <p className="text-sm text-[#64748B] leading-relaxed">{c.welcomeBody}</p>
                </div>

                <div className="max-w-xl mx-auto bg-white rounded-2xl border border-[#E5EAF1] divide-y divide-[#EEF2F6] overflow-hidden">
                  {c.starterPrompts.map((prompt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => void sendText(prompt)}
                      className="w-full text-start py-3.5 px-4 hover:bg-[#F8FAFC] text-xs sm:text-sm text-[#0F172A] font-medium leading-relaxed transition-colors cursor-pointer flex items-center justify-between gap-3 group"
                    >
                      <span>{prompt}</span>
                      {isRtl ? (
                        <ArrowLeft className="w-4 h-4 text-[#94A3B8] group-hover:text-[#0284C7] shrink-0 transition-colors" />
                      ) : (
                        <ArrowRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#0284C7] shrink-0 transition-colors" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {messages.map((msg) => {
                  const isStudent = msg.sender === 'student';
                  const isCrisis = msg.routeType === 'crisis_response' && !isStudent;
                  const offerReferral = Boolean(msg.metadata?.offerReferral) && !isStudent;
                  const suggested = msg.metadata?.suggestedResources || [];

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isStudent ? 'items-end' : 'items-start'}`}
                    >
                      <div className="text-[11px] font-medium text-[#64748B] mb-1 px-1">
                        {isStudent ? c.youLabel : c.assistantLabel}
                      </div>

                      {isStudent ? (
                        <div className="max-w-[88%] sm:max-w-[75%] rounded-2xl rounded-ee-sm px-4 py-3 text-sm leading-relaxed bg-[#0F1F38] text-white">
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                        </div>
                      ) : (
                        <div
                          className={`max-w-[94%] sm:max-w-[84%] rounded-2xl px-4 sm:px-5 py-3.5 text-sm leading-relaxed bg-white border ${
                            isCrisis ? 'border-[#FECDD3]' : 'border-[#E5EAF1]'
                          } text-[#1E293B]`}
                        >
                          <div className="space-y-2.5 [&_p]:leading-relaxed [&_ul]:list-disc [&_ul]:ps-5 [&_ol]:list-decimal [&_ol]:ps-5 [&_strong]:font-semibold [&_strong]:text-[#0F172A]">
                            <Markdown>{msg.content}</Markdown>
                          </div>
                        </div>
                      )}

                      {/* Route C: Crisis Safety Card */}
                      {isCrisis && (
                        <div className="mt-3 w-full max-w-[92%] sm:max-w-[82%] p-4 rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] space-y-2.5">
                          <div className="flex items-center gap-2 text-sm font-semibold text-[#BE123C]">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>{c.crisisBannerTitle}</span>
                          </div>
                          <p className="text-xs sm:text-sm text-[#881337] leading-relaxed">
                            {c.crisisBannerBody}
                          </p>
                          <div className="flex flex-wrap gap-2.5 pt-1">
                            <a
                              href="tel:911"
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#BE123C] hover:bg-[#9F1239] text-white text-xs font-semibold transition-colors"
                            >
                              <PhoneCall className="w-3.5 h-3.5" />
                              <span>{c.crisisCallBtn}</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => onOpenSupportRequest(sessionId, true)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-[#FFF5F5] border border-[#FECDD3] text-[#BE123C] text-xs font-semibold transition-colors cursor-pointer"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>{c.crisisRequestBtn}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Route B: Gentle Referral Card */}
                      {offerReferral && !isCrisis && (
                        <div className="mt-3 w-full max-w-[92%] sm:max-w-[82%] p-4 rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] space-y-2">
                          <div className="text-xs sm:text-sm font-semibold text-[#0F172A]">
                            {c.referralBannerTitle}
                          </div>
                          <p className="text-xs text-[#475569] leading-relaxed">
                            {c.referralBannerBody}
                          </p>
                          <button
                            type="button"
                            onClick={() => onOpenSupportRequest(sessionId, false)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] text-white text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>{c.referralBannerBtn}</span>
                          </button>
                        </div>
                      )}

                      {/* Suggested Approved Guides */}
                      {suggested.length > 0 && !isCrisis && (
                        <div className="mt-2 flex flex-wrap gap-3 max-w-[92%] sm:max-w-[82%] px-1">
                          {suggested.map((resItem) => (
                            <button
                              key={resItem.slug}
                              type="button"
                              onClick={() => onOpenResourceSlug(resItem.slug)}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0284C7] hover:underline transition-colors cursor-pointer"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              <span>{language === 'ar' ? resItem.titleAr : resItem.titleEn}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Progressive Live Streaming Response */}
                {streamingBubble && (
                  <div className="flex flex-col items-start">
                    <div className="text-[11px] font-medium text-[#64748B] mb-1 px-1">
                      {c.assistantLabel}
                    </div>
                    <div className="max-w-[94%] sm:max-w-[84%] rounded-2xl px-4 sm:px-5 py-3.5 bg-white border border-[#E5EAF1] text-sm text-[#1E293B] leading-relaxed">
                      {streamingBubble.content ? (
                        <div className="space-y-2.5 [&_p]:leading-relaxed [&_ul]:list-disc [&_ul]:ps-5 [&_strong]:font-semibold [&_strong]:text-[#0F172A]">
                          <Markdown>{streamingBubble.content}</Markdown>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-xs text-[#64748B]">
                          <Loader2 className="w-4 h-4 animate-spin text-[#0284C7]" />
                          <span>{c.thinking}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div ref={scrollEndRef} />
              </div>
            )}
          </div>
        </div>

        {/* Bottom Composer */}
        <footer className="shrink-0 bg-white border-t border-[#E5EAF1] px-3 sm:px-6 py-3">
          <div className="max-w-3xl mx-auto space-y-2">
            {/* Inappropriate / Off-Topic Misuse & Account Ban Warning */}
            {inappropriateWarning && (
              <div className="p-3.5 rounded-xl border-2 border-[#FECDD3] bg-[#FFF1F2] text-xs text-[#9F1239] flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-[#BE123C] shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="font-bold">
                      {warningType === 'off_topic'
                        ? language === 'ar'
                          ? 'تحذير: استخدام المحادثة لغير الصحة النفسية قد يؤدي لإيقاف وحظر الحساب'
                          : 'Warning: Non-Mental-Health Misuse May Result in Account Suspension/Ban'
                        : language === 'ar'
                        ? 'تحذير: محتوى غير لائق أو مسيء قد يؤدي لإيقاف وحظر الحساب'
                        : 'Warning: Inappropriate Content May Result in Account Suspension/Ban'}
                    </div>
                    <p className="leading-relaxed">{inappropriateWarning}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInappropriateWarning(null)}
                  className="text-[#9F1239] hover:text-[#881337] p-1 cursor-pointer shrink-0"
                  aria-label="Dismiss warning"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] text-xs text-[#BE123C] flex flex-wrap items-center justify-between gap-2">
                <span>{errorMsg}</span>
                <div className="flex items-center gap-2">
                  {lastFailedDraft && (
                    <button
                      type="button"
                      onClick={() => void sendText(lastFailedDraft)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F1F38] text-white font-semibold cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>{c.retryBtn}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenSupportRequest(sessionId, false)}
                    className="underline font-semibold text-[#9F1239] cursor-pointer"
                  >
                    {c.referralBannerBtn}
                  </button>
                </div>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="flex items-end gap-2 bg-[#F8FAFC] border border-[#DCE4EF] focus-within:bg-white focus-within:border-[#0284C7] rounded-2xl p-1.5 transition-colors"
            >
              <textarea
                ref={textareaRef}
                rows={1}
                value={draft}
                onChange={(e) => handleTextareaChange(e.target.value)}
                onKeyDown={handleKeyDown}
                maxLength={3000}
                placeholder={c.placeholder}
                disabled={isSending}
                className="flex-1 min-h-[42px] max-h-[160px] resize-none bg-transparent focus:outline-none px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] leading-relaxed"
              />
              <button
                type="submit"
                disabled={isSending || !draft.trim()}
                className="h-10 px-4 rounded-xl bg-[#0F1F38] hover:bg-[#192F52] disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
                aria-label={c.send}
              >
                {isSending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span className="hidden sm:inline">{c.send}</span>
              </button>
            </form>
          </div>
        </footer>
      </div>
    </div>
  );
}
