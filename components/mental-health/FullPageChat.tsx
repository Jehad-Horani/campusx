'use client';

import React, { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import {
  Send,
  ArrowLeft,
  ArrowRight,
  PhoneCall,
  UserCheck,
  BookOpen,
  RotateCcw,
  Languages,
  HeartHandshake,
  AlertTriangle,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import {
  DecryptedChatMessage,
  MHLanguage,
  SafetyRoute,
} from '@/lib/mental-health/types';
import { MH_COPY } from '@/components/mental-health/copy';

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
  const c = MH_COPY[language].chat;
  const isRtl = language === 'ar';

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DecryptedChatMessage[]>([]);
  const [streamingBubble, setStreamingBubble] = useState<StreamingBubble | null>(null);
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedDraft, setLastFailedDraft] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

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
    setLastFailedDraft(null);
    setIsSending(false);
  };

  const sendText = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || isSending) return;

    setIsSending(true);
    setErrorMsg(null);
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
      }, 30_000);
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
        try {
          const errData = await res.json();
          serverError =
            (language === 'ar' ? errData.errorAr || errData.error : errData.error) || serverError;
        } catch {
          // keep default
        }
        setMessages((prev) => prev.filter((m) => m.id !== optimisticStudentId));
        setStreamingBubble(null);
        setDraft(clean);
        setLastFailedDraft(clean);
        setErrorMsg(serverError);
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
            if (payload.session?.id) setSessionId(payload.session.id);
            setMessages((prev) => {
              const withoutTemp = prev.filter((m) => m.id !== optimisticStudentId);
              return [...withoutTemp, payload.studentMessage, payload.assistantMessage];
            });
            setStreamingBubble(null);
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

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 bg-[#F4F6F9] text-[#0F172A] flex flex-col h-[100dvh] w-full"
    >
      {/* Clean White Header */}
      <header className="shrink-0 h-16 border-b border-[#E5EAF1] bg-white px-3 sm:px-6 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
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
          {messages.length > 0 && (
            <button
              type="button"
              onClick={resetConversation}
              className="h-9 px-3 rounded-xl hover:bg-[#F4F6F9] text-xs font-medium text-[#475569] hover:text-[#0F172A] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              title={c.newConversation}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{c.newConversation}</span>
            </button>
          )}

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
          {messages.length === 0 && !streamingBubble ? (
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
  );
}
