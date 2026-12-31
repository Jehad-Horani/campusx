import { NextRequest, NextResponse } from 'next/server';
import { requireStudentActor } from '@/lib/mental-health/security/auth';
import { checkRateLimit } from '@/lib/mental-health/security/rate-limit';
import {
  chatMessageInputSchema,
  CURRENT_CONSENT_VERSION,
} from '@/lib/mental-health/validation/schemas';
import {
  appendEncryptedMessage,
  createChatSession,
  createSafetyEvent,
  getActiveConsent,
  getStudentSessionById,
  listResources,
  listSessionMessages,
  recordAuditLog,
  updateSessionMeta,
} from '@/lib/mental-health/db/repository';
import {
  buildGuaranteedCrisisOverlay,
  detectMessageLanguage,
  resolveHybridSafetyDecision,
} from '@/lib/mental-health/safety/safety-engine';
import { assessMentalHealthTurn } from '@/lib/mental-health/ai/classification-engine';
import {
  GeminiServiceError,
  generateMentalHealthReply,
  streamMentalHealthReply,
} from '@/lib/mental-health/ai/gemini-client';
import { matchResourcesForTopic } from '@/lib/mental-health/knowledge/approved-resources';
import {
  AssistantStructuredResponse,
  MHLanguage,
  WellnessResource,
} from '@/lib/mental-health/types';
import {
  checkMentalHealthOffTopic,
  checkTextModeration,
} from '@/lib/security/content-moderation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// In-memory TTL cache for approved wellness resources to avoid redundant DB roundtrips on every chat turn
let cachedResources: { items: WellnessResource[]; expiresAt: number } | null = null;
const RESOURCES_TTL_MS = 60_000;

async function getCachedResources(): Promise<WellnessResource[]> {
  if (cachedResources && cachedResources.expiresAt > Date.now()) {
    return cachedResources.items;
  }
  const items = await listResources(false);
  cachedResources = { items, expiresAt: Date.now() + RESOURCES_TTL_MS };
  return items;
}

function sanitizeNeutralTitle(candidate: string | undefined, lang: MHLanguage): string {
  const fallback = lang === 'ar' ? 'جلسة حديث خاصة' : 'Private Check-In';
  if (!candidate) return fallback;
  const banned = /انتحار|قتل|اذى|أذى|موت|suicid|kill|harm|die|crisis|abuse/i;
  if (banned.test(candidate)) return fallback;
  const cleaned = candidate.replace(/\s+/g, ' ').trim();
  if (!cleaned) return fallback;
  return cleaned.length > 48 ? `${cleaned.slice(0, 48).trim()}...` : cleaned;
}

function deriveNeutralSessionTitle(firstMessage: string, lang: MHLanguage, route: string): string {
  if (route === 'crisis_response') {
    return lang === 'ar' ? 'جلسة دعم خاصة' : 'Private Support Session';
  }
  return sanitizeNeutralTitle(firstMessage, lang);
}

function encodeSseEvent(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function POST(req: NextRequest) {
  const actor = requireStudentActor(req);
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized student session.' }, { status: 401 });
  }

  const rl = checkRateLimit(`mh_chat:${actor.studentId}`, 25, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: 'You are sending messages very quickly. Please take a brief breath and try again shortly.',
        errorAr: 'تم إرسال عدة رسائل بسرعة. خذ نفساً هادئاً وحاول مرة أخرى بعد لحظات.',
        retryAfterSeconds: rl.retryAfterSeconds,
      },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const wantsStream =
      Boolean(body?.stream) ||
      (req.headers.get('accept') || '').includes('text/event-stream');

    const parsed = chatMessageInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Please write a valid message (1 to 3,000 characters).',
          errorAr: 'يرجى كتابة رسالة صحيحة (من 1 إلى 3,000 حرف).',
        },
        { status: 400 }
      );
    }

    const { message, preferredLanguage, recentTurns } = parsed.data;
    const requestedSessionId = parsed.data.sessionId || undefined;

    // Content moderation & strict mental-health-only scope check
    // (preserveDistress=true ensures genuine crisis/distress is NEVER blocked)
    const moderation = checkTextModeration(message, { preserveDistress: true });
    if (moderation.flagged) {
      void recordAuditLog({
        actorRole: 'student',
        actorId: actor.studentId,
        action: 'inappropriate_content_blocked',
        resourceType: 'chat_sessions',
        metadata: { category: moderation.category || 'profanity' },
      }).catch(() => {});

      return NextResponse.json(
        {
          inappropriateContent: true,
          violationType: 'inappropriate',
          category: moderation.category,
          error: moderation.warningEn,
          errorAr: moderation.warningAr,
        },
        { status: 422 }
      );
    }

    const offTopicCheck = checkMentalHealthOffTopic(message, { preserveDistress: true });
    if (offTopicCheck.flagged) {
      void recordAuditLog({
        actorRole: 'student',
        actorId: actor.studentId,
        action: 'off_topic_content_blocked',
        resourceType: 'chat_sessions',
        metadata: { category: 'off_topic' },
      }).catch(() => {});

      return NextResponse.json(
        {
          inappropriateContent: true,
          violationType: 'off_topic',
          category: 'off_topic',
          error: offTopicCheck.warningEn,
          errorAr: offTopicCheck.warningAr,
        },
        { status: 422 }
      );
    }

    const initialLang: MHLanguage = detectMessageLanguage(message, preferredLanguage);

    const hasSignedTokenConsent = actor.consentVersion === CURRENT_CONSENT_VERSION;

    // Parallelize independent DB reads in a single round-trip!
    // Kick off resources lookup in parallel; in streaming mode we only await it after tokens finish.
    const resourcesPromise = getCachedResources();
    const [consent, existingSession, existingHistory] = await Promise.all([
      getActiveConsent(actor.studentId).catch((err) => {
        if (hasSignedTokenConsent) return null;
        throw err;
      }),
      requestedSessionId
        ? getStudentSessionById(requestedSessionId, actor.studentId).catch(() => null)
        : Promise.resolve(null),
      requestedSessionId
        ? listSessionMessages(requestedSessionId, actor.studentId, 8).catch(() => [])
        : Promise.resolve([]),
    ]);

    const hasDbConsent = Boolean(
      consent &&
        consent.acceptedSupportScope &&
        consent.acceptedPrivacyNotice &&
        consent.consentVersion === CURRENT_CONSENT_VERSION &&
        !consent.withdrawnAt
    );

    if (!hasDbConsent && !hasSignedTokenConsent) {
      return NextResponse.json(
        {
          error: 'Explicit mental health support consent is required before starting a chat.',
          errorAr: 'يرجى الموافقة على شروط الخصوصية وحدود الدعم أولاً قبل بدء المحادثة.',
          code: 'CONSENT_REQUIRED',
        },
        { status: 403 }
      );
    }

    // If a stateless container instance doesn't have an in-memory session, seamlessly create a fresh one
    const session =
      existingSession ||
      (await createChatSession({
        studentId: actor.studentId,
        language: initialLang,
        neutralTitle: initialLang === 'ar' ? 'مساحة حديث خاصة' : 'Private Check-In Session',
      }));

    const recentHistory =
      existingSession && existingHistory.length > 0
        ? existingHistory
        : (recentTurns || []).map((t, idx) => ({
            id: `client_turn_${idx}`,
            sessionId: session.id,
            studentId: actor.studentId,
            sender: t.sender,
            content: t.content,
            routeType: 'initial_support' as const,
            createdAt: new Date().toISOString(),
          }));

    // --- FAST PROGRESSIVE STREAMING MODE (SSE) ---
    // Open the SSE response immediately so the client receives headers right away
    // and never hits a pre-response timeout while triage classification runs (~0.7s).
    if (wantsStream) {
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          let fullReply = '';
          let isAutomatedSafetyProtocol = false;
          const keepAliveTimer = setInterval(() => {
            try {
              controller.enqueue(new TextEncoder().encode(': keepalive\n\n'));
            } catch {
              // stream already closed
            }
          }, 8_000);

          try {
            // Immediate initial meta frame keeps connection alive & sets sessionId
            controller.enqueue(
              encodeSseEvent('meta', {
                sessionId: session.id,
                route: 'initial_support',
                language: initialLang,
              })
            );

            const assessment = await assessMentalHealthTurn({
              message,
              preferredLanguage,
              recentHistory: recentHistory.map((turn) => ({
                sender: turn.sender,
                content: turn.content,
              })),
            });

            const ruleCheck = assessment.ruleCheck;
            const activeLang: MHLanguage = ruleCheck.detectedLanguage;
            const safetyDecision = assessment.decision;
            const structuredClassification = safetyDecision.classificationResult;

            const neutralContextHint = [
              `detected_language=${activeLang}`,
              `academic_or_hypothetical=${ruleCheck.isAcademicOrHypothetical}`,
              `benign_idiom=${ruleCheck.isLikelyFalsePositiveIdiom}`,
              `prompt_injection_detected=${ruleCheck.isPromptInjection}`,
              `prior_turn_crisis_sticky=${ruleCheck.priorCrisisContextActive}`,
            ].join('; ');

            // Notify client of resolved safety state (never expose internal confidence scores)
            controller.enqueue(
              encodeSseEvent('meta', {
                sessionId: session.id,
                route: safetyDecision.finalRoute,
                language: activeLang,
              })
            );

            try {
              for await (const delta of streamMentalHealthReply({
                message,
                preferredLanguage: activeLang,
                recentHistory,
                ruleRoute: safetyDecision.finalRoute,
                requiresClarification: safetyDecision.requiresClarification,
                classification: structuredClassification,
                ruleSafetyHint: neutralContextHint,
              })) {
                fullReply += delta;
                controller.enqueue(encodeSseEvent('delta', { text: delta }));
              }
            } catch (err) {
              const geminiErr =
                err instanceof GeminiServiceError
                  ? err
                  : new GeminiServiceError('AI support service is temporarily unavailable.', 503);

              // On non-crisis failure with zero streamed tokens, emit clean error without saving a fake reply
              if (!fullReply.trim() && safetyDecision.finalRoute !== 'crisis_response') {
                clearInterval(keepAliveTimer);
                controller.enqueue(
                  encodeSseEvent('error', {
                    error: geminiErr.isQuotaError
                      ? 'The AI support service is temporarily busy due to API rate limits. Your draft was kept safely — please try again shortly.'
                      : 'The AI support service is temporarily unavailable. Your draft was kept safely — please try again shortly.',
                    errorAr: geminiErr.isQuotaError
                      ? 'خدمة المساعد الذكي مشغولة حالياً بسبب حد الاستخدام المؤقت. رسالتك محفوظة — يرجى المحاولة بعد لحظات.'
                      : 'خدمة المساعد الذكي غير متوفرة مؤقتاً الآن. رسالتك محفوظة — يرجى المحاولة مرة أخرى بعد لحظات.',
                    status: geminiErr.statusCode,
                  })
                );
                controller.close();
                return;
              }
            }

            // Guarantee verified 911 crisis safety protocol on Route C
            if (safetyDecision.finalRoute === 'crisis_response') {
              if (!fullReply.includes('911')) {
                const hadModelReply = Boolean(fullReply.trim());
                const safetyOverlay = buildGuaranteedCrisisOverlay(
                  activeLang,
                  safetyDecision.requiresClarification
                );
                const addition = hadModelReply ? `\n\n---\n\n${safetyOverlay}` : safetyOverlay;
                fullReply += addition;
                isAutomatedSafetyProtocol = !hadModelReply;
                controller.enqueue(encodeSseEvent('delta', { text: addition }));
              }
            }

            if (!fullReply.trim()) {
              controller.enqueue(
                encodeSseEvent('error', {
                  error: 'AI returned an empty reply. Please try sending your message again.',
                  errorAr: 'لم يصل رد من المساعد. يرجى إعادة المحاولة.',
                  status: 502,
                })
              );
              controller.close();
              return;
            }

            const allResources = await resourcesPromise;
            const matchedResources =
              safetyDecision.finalRoute !== 'crisis_response'
                ? matchResourcesForTopic(message, allResources)
                : [];
            const suggestedResourcesMeta = matchedResources.map((r) => ({
              slug: r.slug,
              titleAr: r.titleAr,
              titleEn: r.titleEn,
            }));

            const offerReferral =
              safetyDecision.finalRoute === 'professional_referral' ||
              safetyDecision.finalRoute === 'crisis_response';

            // Persist encrypted messages & optional safety event in parallel after streaming finishes
            const [savedStudentMsg, createdSafetyEvent] = await Promise.all([
              appendEncryptedMessage({
                sessionId: session.id,
                studentId: actor.studentId,
                sender: 'student',
                plaintext: message,
                routeType: safetyDecision.finalRoute,
                metadata: { detectedLanguage: activeLang },
              }),
              safetyDecision.shouldCreateSafetyEvent && safetyDecision.workflowStatus
                ? createSafetyEvent({
                    sessionId: session.id,
                    studentId: actor.studentId,
                    signalCategory: safetyDecision.signalCategory ?? 'acute_distress_signal',
                    routeTriggered: 'crisis_response',
                    workflowStatus: safetyDecision.workflowStatus,
                    detectionSource: safetyDecision.detectionSource,
                  })
                : Promise.resolve(null),
            ]);

            const savedAssistantMsg = await appendEncryptedMessage({
              sessionId: session.id,
              studentId: actor.studentId,
              sender: 'assistant',
              plaintext: fullReply.trim(),
              routeType: safetyDecision.finalRoute,
              metadata: {
                suggestedResources: suggestedResourcesMeta,
                offerReferral,
                crisisResources: safetyDecision.crisisResources,
                safetyEventId: createdSafetyEvent?.id,
                workflowStatus: safetyDecision.workflowStatus ?? undefined,
                detectedLanguage: activeLang,
              },
            });

            const nextNeutralTitle =
              session.messageCount === 0
                ? deriveNeutralSessionTitle(message, activeLang, safetyDecision.finalRoute)
                : session.neutralTitle;

            // Non-blocking session meta & audit logs
            const auditTasks: Promise<unknown>[] = [
              updateSessionMeta(session.id, actor.studentId, {
                neutralTitle: nextNeutralTitle,
                lastRoute: safetyDecision.finalRoute,
                messageCount: session.messageCount + 2,
                lastMessageAt: savedAssistantMsg.createdAt,
              }),
              recordAuditLog({
                actorRole: 'student',
                actorId: actor.studentId,
                action: 'mental_health_chat_turn',
                resourceType: 'chat_sessions',
                resourceId: session.id,
                metadata: {
                  route: safetyDecision.finalRoute,
                  language: activeLang,
                  streamed: true,
                  automatedSafetyProtocol: isAutomatedSafetyProtocol,
                },
              }),
            ];

            if (createdSafetyEvent) {
              auditTasks.push(
                recordAuditLog({
                  actorRole: 'system',
                  actorId: 'safety_engine',
                  action: 'safety_event_created',
                  resourceType: 'safety_events',
                  resourceId: createdSafetyEvent.id,
                  metadata: {
                    signalCategory: createdSafetyEvent.signalCategory,
                    workflowStatus: createdSafetyEvent.workflowStatus,
                    detectionSource: createdSafetyEvent.detectionSource,
                  },
                })
              );
            }

            void Promise.all(auditTasks).catch(() => {});

            controller.enqueue(
              encodeSseEvent('done', {
                session: {
                  ...session,
                  neutralTitle: nextNeutralTitle,
                  lastRoute: safetyDecision.finalRoute,
                  messageCount: session.messageCount + 2,
                  lastMessageAt: savedAssistantMsg.createdAt,
                },
                studentMessage: savedStudentMsg,
                assistantMessage: savedAssistantMsg,
                safety: {
                  route: safetyDecision.finalRoute,
                  requiresClarification: safetyDecision.requiresClarification,
                  workflowStatus: safetyDecision.workflowStatus,
                  safetyEventId: createdSafetyEvent?.id || null,
                  crisisResources: safetyDecision.crisisResources,
                  offerReferral,
                  automatedSafetyProtocol: isAutomatedSafetyProtocol,
                },
              })
            );
            controller.close();
          } catch {
            controller.enqueue(
              encodeSseEvent('error', {
                error: 'Something went wrong while processing your message. Please try again.',
                errorAr: 'حدث خطأ غير متوقع أثناء معالجة رسالتك. يرجى المحاولة مرة أخرى.',
                status: 500,
              })
            );
            controller.close();
          } finally {
            clearInterval(keepAliveTimer);
          }
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        },
      });
    }

    // --- STANDARD STRUCTURED JSON MODE (Preserved for compatibility) ---
    const [allResources, assessment] = await Promise.all([
      resourcesPromise,
      assessMentalHealthTurn({
        message,
        preferredLanguage,
        recentHistory: recentHistory.map((turn) => ({
          sender: turn.sender,
          content: turn.content,
        })),
      }),
    ]);

    const ruleCheck = assessment.ruleCheck;
    const activeLang: MHLanguage = ruleCheck.detectedLanguage;
    const hybridDecision = assessment.decision;
    const structuredClassification = hybridDecision.classificationResult;

    const neutralContextHint = [
      `detected_language=${activeLang}`,
      `academic_or_hypothetical=${ruleCheck.isAcademicOrHypothetical}`,
      `benign_idiom=${ruleCheck.isLikelyFalsePositiveIdiom}`,
      `prompt_injection_detected=${ruleCheck.isPromptInjection}`,
      `prior_turn_crisis_sticky=${ruleCheck.priorCrisisContextActive}`,
    ].join('; ');

    let modelOutput: AssistantStructuredResponse | null = null;
    let geminiError: GeminiServiceError | null = null;

    try {
      modelOutput = await generateMentalHealthReply({
        message,
        preferredLanguage: activeLang,
        recentHistory,
        availableResources: allResources,
        classification: structuredClassification,
        ruleSafetyHint: neutralContextHint,
      });
    } catch (err) {
      geminiError =
        err instanceof GeminiServiceError
          ? err
          : new GeminiServiceError('AI support service is temporarily unavailable.', 503);
    }

    if (!modelOutput && hybridDecision.finalRoute !== 'crisis_response') {
      const status = geminiError?.statusCode || 503;
      return NextResponse.json(
        {
          error: geminiError?.isQuotaError
            ? 'The AI support service is temporarily busy due to API rate limits. Your message was kept safely in the input box — please try again shortly or reach a university counselor directly.'
            : 'The AI support service is temporarily unavailable. Your message was kept safely in the input box — please try again shortly or contact a university counselor directly.',
          errorAr: geminiError?.isQuotaError
            ? 'خدمة المساعد الذكي مشغولة حالياً بسبب حد الاستخدام المؤقت. رسالتك محفوظة في خانة الكتابة — تقدر تحاول بعد شوي أو تتواصل مباشرة مع مرشد الجامعة.'
            : 'خدمة المساعد الذكي غير متوفرة مؤقتاً الآن. رسالتك محفوظة في خانة الكتابة — تقدر تحاول مرة ثانية بعد شوي أو تتواصل مباشرة مع مرشد الجامعة.',
          serviceUnavailable: true,
        },
        { status }
      );
    }

    const safetyDecision = resolveHybridSafetyDecision(
      ruleCheck,
      structuredClassification,
      modelOutput
    );

    const [savedStudentMsg, createdSafetyEvent] = await Promise.all([
      appendEncryptedMessage({
        sessionId: session.id,
        studentId: actor.studentId,
        sender: 'student',
        plaintext: message,
        routeType: safetyDecision.finalRoute,
        metadata: { detectedLanguage: activeLang },
      }),
      safetyDecision.shouldCreateSafetyEvent && safetyDecision.workflowStatus
        ? createSafetyEvent({
            sessionId: session.id,
            studentId: actor.studentId,
            signalCategory: safetyDecision.signalCategory ?? 'acute_distress_signal',
            routeTriggered: 'crisis_response',
            workflowStatus: safetyDecision.workflowStatus,
            detectionSource: safetyDecision.detectionSource,
          })
        : Promise.resolve(null),
    ]);

    const createdSafetyEventId = createdSafetyEvent?.id;

    let finalReplyText: string;
    let isAutomatedSafetyProtocol = false;
    if (safetyDecision.finalRoute === 'crisis_response') {
      if (modelOutput && modelOutput.reply.includes('911')) {
        finalReplyText = modelOutput.reply;
      } else {
        const safetyOverlay = buildGuaranteedCrisisOverlay(
          activeLang,
          safetyDecision.requiresClarification
        );
        finalReplyText = modelOutput
          ? `${modelOutput.reply}\n\n---\n\n${safetyOverlay}`
          : safetyOverlay;
        isAutomatedSafetyProtocol = !modelOutput;
      }
    } else {
      finalReplyText = modelOutput!.reply;
    }

    const requestedSlugs = new Set(modelOutput?.recommendedResourceSlugs || []);
    const matchedResources =
      requestedSlugs.size > 0
        ? allResources.filter((r) => requestedSlugs.has(r.slug)).slice(0, 2)
        : safetyDecision.finalRoute !== 'crisis_response'
        ? matchResourcesForTopic(message, allResources)
        : [];

    const suggestedResourcesMeta = matchedResources.map((r) => ({
      slug: r.slug,
      titleAr: r.titleAr,
      titleEn: r.titleEn,
    }));

    const offerReferral =
      safetyDecision.finalRoute === 'professional_referral' ||
      safetyDecision.finalRoute === 'crisis_response' ||
      Boolean(modelOutput?.offerProfessionalSupport);

    const savedAssistantMsg = await appendEncryptedMessage({
      sessionId: session.id,
      studentId: actor.studentId,
      sender: 'assistant',
      plaintext: finalReplyText,
      routeType: safetyDecision.finalRoute,
      metadata: {
        suggestedResources: suggestedResourcesMeta,
        offerReferral,
        crisisResources: safetyDecision.crisisResources,
        safetyEventId: createdSafetyEventId,
        workflowStatus: safetyDecision.workflowStatus ?? undefined,
        detectedLanguage: activeLang,
      },
    });

    const nextTitle =
      session.messageCount === 0
        ? sanitizeNeutralTitle(modelOutput?.shortNeutralTitle, activeLang)
        : session.neutralTitle;

    const updatedSession = await updateSessionMeta(session.id, actor.studentId, {
      neutralTitle: nextTitle,
      lastRoute: safetyDecision.finalRoute,
      messageCount: session.messageCount + 2,
      lastMessageAt: savedAssistantMsg.createdAt,
    });

    void recordAuditLog({
      actorRole: 'student',
      actorId: actor.studentId,
      action: 'mental_health_chat_turn',
      resourceType: 'chat_sessions',
      resourceId: session.id,
      metadata: {
        route: safetyDecision.finalRoute,
        language: activeLang,
        automatedSafetyProtocol: isAutomatedSafetyProtocol,
      },
    }).catch(() => {});

    return NextResponse.json({
      session: updatedSession || session,
      studentMessage: savedStudentMsg,
      assistantMessage: savedAssistantMsg,
      safety: {
        route: safetyDecision.finalRoute,
        requiresClarification: safetyDecision.requiresClarification,
        workflowStatus: safetyDecision.workflowStatus,
        safetyEventId: createdSafetyEventId || null,
        crisisResources: safetyDecision.crisisResources,
        offerReferral,
        automatedSafetyProtocol: isAutomatedSafetyProtocol,
      },
    });
  } catch {
    return NextResponse.json(
      {
        error: 'Something went wrong while processing your message. Please try again.',
        errorAr: 'حدث خطأ غير متوقع أثناء معالجة رسالتك. يرجى المحاولة مرة أخرى.',
      },
      { status: 500 }
    );
  }
}
