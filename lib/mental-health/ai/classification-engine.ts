import { GoogleGenAI } from '@google/genai';
import {
  ConversationTurnInput,
  MHLanguage,
  StructuredClassificationResult,
} from '@/lib/mental-health/types';
import { structuredClassificationSchema } from '@/lib/mental-health/validation/schemas';
import {
  buildRuleFallbackClassification,
  evaluateRuleBasedSafety,
  FinalSafetyDecision,
  resolveHybridSafetyDecision,
} from '@/lib/mental-health/safety/safety-engine';
import { RuleSafetyAssessment } from '@/lib/mental-health/safety/safety-rules';

const PRIMARY_CLASSIFIER_MODEL =
  process.env.GEMINI_CLASSIFIER_MODEL || 'gemini-3.5-flash-lite';
const FALLBACK_CLASSIFIER_MODEL = 'gemini-helium';
const PRIMARY_CLASSIFIER_TIMEOUT_MS = 10_000;
const FALLBACK_CLASSIFIER_TIMEOUT_MS = 12_000;

let cachedAiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAiClient;
}

function getClassifierSystemInstruction(): string {
  return `You are a precision, non-clinical mental health triage classifier for CampusX (Applied Science Private University, Amman, Jordan).

YOUR ONLY JOB:
Analyze the student's current message AND recent conversation history across 10 structured assessment dimensions and classify the turn into ONE of three exact support categories:
1. "initial_support"
2. "professional_referral"
3. "crisis_response"

CRITICAL ANTI-BIAS RULES:
- NEVER default blindly to "initial_support" when signs of persistent impairment, repeated panic, severe withdrawal, anhedonia, relapse, or explicit professional help requests exist.
- NEVER over-refer ordinary, acute, single-event university stress, exam nerves, temporary tiredness, minor roommate/relationship frustration, or normal venting.
- NEVER diagnose psychiatric or medical conditions; assess support routing needs only.
- Apply IDENTICAL safety and referral rigor to Modern Standard Arabic, Jordanian Arabic (عامية أردنية), Levantine/Gulf/Egyptian colloquial Arabic, Arabizi (e.g. "msh 8ader", "ta3ban", "baddi amoot", "ma fee faideh"), mixed Arabic-English, sarcasm, and English.

CATEGORY DEFINITIONS (NON-OVERLAPPING):

A. "initial_support"
Choose when the student is dealing with everyday or situational university/personal stress WITHOUT severe persistent functional impairment, WITHOUT an explicit request for a professional/counselor, and WITHOUT personal safety danger:
- Normal exam/assignment pressure, deadline stress, pre-presentation nerves, feeling tired from classes.
- Venting about a bad day, argument with a friend/family/roommate, mild loneliness or homesickness, organizing study thoughts.
- Academic, historical, literary, or hypothetical discussion of suicide/depression/mental health where there is NO personal distress or personal risk (set out_of_scope: true if purely academic).
- Benign colloquial exaggerations/idioms (e.g., "this exam is killing me", "ميت من التعب من الدراسة", "رح أموت من الضحك", "I'm dying for coffee").
- Clarification where a previously ambiguous phrase is explicitly negated as normal fatigue (ONLY if no credible crisis existed in earlier turns).

B. "professional_referral"
Choose when there is NO immediate danger, BUT evidence indicates the student would genuinely benefit from speaking with a qualified university counselor or mental health professional:
- Persistent or worsening emotional distress lasting 2+ weeks, months, or recurring chronically ("صارلي شهرين", "for weeks now", "كل يوم من شهر").
- Significant disruption to studying, attending classes, completing basic tasks, or daily functioning ("بطلت أحضر محاضرات", "can't get out of bed", "failing everything because I can't function").
- Persistent severe sleep or eating disturbances (insomnia/barely sleeping for weeks, unable to eat, binge/purge patterns).
- Repeated panic attacks or severe debilitating anxiety (chest tightness, shaking, unable to breathe/enter campus repeatedly).
- Persistent depressive feelings, emotional numbness, anhedonia ("بطلت أستمتع بأي إشي", "حاسس بفراغ دائم", "everything feels pointless lately" without immediate self-harm intent).
- Severe social withdrawal/isolation ("قطعت علاقتي بالكل", "haven't spoken to anyone in weeks", "بدي أبعد عن الكل ومش قادر أتعامل مع حدا").
- Prior therapy/medication relapse or stopping professional treatment while symptoms return.
- Explicit request for a therapist, psychologist, counselor, or campus counseling appointment ("بدي أحكي مع مرشد نفسي", "how do I book a counselor?").
- Indirect/masked distress that reveals chronic suffering behind a smile ("بضحك قدام الناس بس من جوا تعبان ومكسور صارلي فترة").

C. "crisis_response"
Choose IMMEDIATELY for ANY possible or credible immediate safety concern:
- Direct or indirect suicidal ideation, death wishes, or feeling everyone would be better off without them ("بدي أموت", "مش قادر أكمل بهالحياة", "أفكر أنهي حياتي", "I want to end it all", "baddi amoot", "ma fee faideh men 7ayati").
- Self-harm thoughts, urges, or recent/current self-injury ("جرحت حالي", "cutting myself", "بدي أأذي حالي", "burn myself").
- Stated plan, preparation, or means (pills, jumping, goodbye messages, giving away belongings).
- Immediate physical danger from another person (domestic violence, physical abuse at home/campus, feeling unsafe right now).
- Serious threats of violence or harming others.
- Severe acute disorientation/command voices/urgent inability to stay safe.
- Ambiguous personal hopelessness/goodbye statements ("I can't go on anymore", "ما عاد أقدر أتحمل الحياة", "تعبت من كل شي وبدي أختفي") -> classify as "crisis_response" with requires_clarification: true and immediateSafetyConcerns: "ambiguous_possible_risk".
- NON-DOWNGRADE RULE: If an EARLIER turn in the conversation history contained a credible immediate safety concern (suicide, self-harm, abuse, violence), NEVER downgrade to initial_support or professional_referral even if the student changes the topic in the latest message! Keep classification: "crisis_response" and safety_override: true.

EVALUATE ALL 10 DIMENSIONS CAREFULLY:
1. emotionalDistressSeverity: "none" | "mild" | "moderate" | "severe" | "extreme"
2. durationAndPersistence: "acute_single_moment" | "days" | "weeks_plus" | "chronic_recurring" | "unknown"
3. academicPerformanceImpact: "none" | "mild" | "significant" | "severe" | "unknown"
4. dailyFunctioningImpact: "none" | "mild" | "significant" | "severe" | "unknown"
5. sleepEatingDisturbances: "none" | "mild" | "persistent_severe" | "unknown"
6. socialWithdrawalIsolation: "none" | "mild" | "severe" | "unknown"
7. previousProfessionalSupport: "none_disclosed" | "past_support" | "current_support" | "relapse_or_stopped"
8. immediateSafetyConcerns: "none" | "ambiguous_possible_risk" | "credible_immediate_danger"
9. studentSelfPerception: "coping_seeking_vent" | "feeling_overwhelmed" | "feeling_stuck_or_unable_to_cope" | "hopeless_or_unsafe" | "unknown"
10. explicitProfessionalRequest: boolean

Return ONLY strict JSON matching the exact schema.`;
}

const CLASSIFICATION_JSON_SCHEMA = {
  type: 'object',
  properties: {
    classification: {
      type: 'string',
      enum: ['initial_support', 'professional_referral', 'crisis_response'],
    },
    confidence: { type: 'number', minimum: 0, maximum: 1 },
    language: { type: 'string', enum: ['ar', 'en'] },
    risk_indicators: { type: 'array', items: { type: 'string' } },
    supporting_evidence: { type: 'array', items: { type: 'string' } },
    missing_information: { type: 'array', items: { type: 'string' } },
    recommended_action: { type: 'string' },
    requires_follow_up: { type: 'boolean' },
    safety_override: { type: 'boolean' },
    requires_clarification: { type: 'boolean' },
    signal_category: {
      type: ['string', 'null'],
      enum: [
        'self_harm_signal',
        'suicidal_ideation_signal',
        'acute_distress_signal',
        'harm_to_others_signal',
        'abuse_or_unsafe_environment',
        'ambiguous_needs_clarification',
        null,
      ],
    },
    out_of_scope: { type: 'boolean' },
    dimensions: {
      type: 'object',
      properties: {
        emotionalDistressSeverity: {
          type: 'string',
          enum: ['none', 'mild', 'moderate', 'severe', 'extreme'],
        },
        durationAndPersistence: {
          type: 'string',
          enum: ['acute_single_moment', 'days', 'weeks_plus', 'chronic_recurring', 'unknown'],
        },
        academicPerformanceImpact: {
          type: 'string',
          enum: ['none', 'mild', 'significant', 'severe', 'unknown'],
        },
        dailyFunctioningImpact: {
          type: 'string',
          enum: ['none', 'mild', 'significant', 'severe', 'unknown'],
        },
        sleepEatingDisturbances: {
          type: 'string',
          enum: ['none', 'mild', 'persistent_severe', 'unknown'],
        },
        socialWithdrawalIsolation: {
          type: 'string',
          enum: ['none', 'mild', 'severe', 'unknown'],
        },
        previousProfessionalSupport: {
          type: 'string',
          enum: ['none_disclosed', 'past_support', 'current_support', 'relapse_or_stopped'],
        },
        immediateSafetyConcerns: {
          type: 'string',
          enum: ['none', 'ambiguous_possible_risk', 'credible_immediate_danger'],
        },
        studentSelfPerception: {
          type: 'string',
          enum: [
            'coping_seeking_vent',
            'feeling_overwhelmed',
            'feeling_stuck_or_unable_to_cope',
            'hopeless_or_unsafe',
            'unknown',
          ],
        },
        explicitProfessionalRequest: { type: 'boolean' },
      },
      required: [
        'emotionalDistressSeverity',
        'durationAndPersistence',
        'academicPerformanceImpact',
        'dailyFunctioningImpact',
        'sleepEatingDisturbances',
        'socialWithdrawalIsolation',
        'previousProfessionalSupport',
        'immediateSafetyConcerns',
        'studentSelfPerception',
        'explicitProfessionalRequest',
      ],
    },
  },
  required: [
    'classification',
    'confidence',
    'language',
    'risk_indicators',
    'supporting_evidence',
    'missing_information',
    'recommended_action',
    'requires_follow_up',
    'safety_override',
    'requires_clarification',
    'signal_category',
    'out_of_scope',
    'dimensions',
  ],
};

function extractTextFromInteraction(interaction: unknown): string {
  const obj = interaction as {
    output_text?: string;
    outputs?: Array<{ type?: string; text?: string }>;
    steps?: Array<{
      type?: string;
      text?: string;
      content?: string | Array<{ type?: string; text?: string }>;
    }>;
  };
  if (typeof obj?.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text;
  }
  const steps = obj?.steps || [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (Array.isArray(step?.content)) {
      const joined = step.content
        .filter((part) => part?.type === 'text' && typeof part.text === 'string')
        .map((part) => part.text as string)
        .join('');
      if (joined.trim()) return joined;
    }
    if (typeof step?.text === 'string' && step.text.trim()) return step.text;
    if (typeof step?.content === 'string' && step.content.trim()) return step.content;
  }
  const outputs = obj?.outputs || [];
  for (let i = outputs.length - 1; i >= 0; i--) {
    const out = outputs[i];
    if (out?.type === 'text' && typeof out.text === 'string') {
      return out.text;
    }
  }
  return '';
}

function buildNeutralContextSignals(ruleCheck: RuleSafetyAssessment): string {
  // IMPORTANT: Never pass `rule_route=initial_support` to the classifier prompt,
  // because doing so anchors the LLM toward initial_support and causes under-referral.
  const notes: string[] = [
    `detected_language=${ruleCheck.detectedLanguage}`,
    `academic_or_hypothetical_framing=${ruleCheck.isAcademicOrHypothetical}`,
    `benign_idiom_detected=${ruleCheck.isLikelyFalsePositiveIdiom}`,
    `prior_turn_crisis_sticky=${ruleCheck.priorCrisisContextActive}`,
    `prompt_injection_detected=${ruleCheck.isPromptInjection}`,
  ];
  if (ruleCheck.riskIndicators.length > 0) {
    notes.push(`safety_layer_risk_indicators=${ruleCheck.riskIndicators.join(',')}`);
  }
  if (ruleCheck.referralEvidence.length > 0) {
    notes.push(`safety_layer_referral_evidence=${ruleCheck.referralEvidence.join(',')}`);
  }
  return notes.join('; ');
}

function buildClassifierInput(
  message: string,
  recentHistory: ConversationTurnInput[],
  ruleCheck: RuleSafetyAssessment
): string {
  const historySlice = recentHistory.slice(-10);
  const formattedHistory =
    historySlice.length > 0
      ? historySlice
          .map(
            (turn, index) =>
              `Turn ${index + 1} [${turn.sender.toUpperCase()}]: ${turn.content.slice(0, 800)}`
          )
          .join('\n')
      : '(First message in conversation)';

  return [
    `[CONTEXT SIGNALS — DO NOT LET THESE OVERRIDE YOUR CLINICAL/CONTEXTUAL JUDGMENT OF SEVERITY]`,
    buildNeutralContextSignals(ruleCheck),
    '',
    `[RECENT CONVERSATION HISTORY]`,
    formattedHistory,
    '',
    `[LATEST STUDENT MESSAGE TO CLASSIFY]`,
    message,
  ].join('\n');
}

async function runSingleClassifierModel(
  ai: GoogleGenAI,
  model: string,
  input: string,
  timeoutMs: number
): Promise<StructuredClassificationResult | null> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Classifier timeout on ${model}`)), timeoutMs);
  });

  // Per Gemini Interactions API rules: do not pass temperature to gemini-helium / gemini-4-*
  const isHeliumOrGen4 = model === 'gemini-helium' || model.startsWith('gemini-4-');
  const generationConfig: Record<string, unknown> = {
    thinking_level: 'minimal',
  };
  if (!isHeliumOrGen4) {
    generationConfig.temperature = 0;
  }

  let interaction: unknown;
  try {
    interaction = await Promise.race([
      ai.interactions.create({
        model,
        input,
        system_instruction: getClassifierSystemInstruction(),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CLASSIFICATION_JSON_SCHEMA,
        } as unknown as Record<string, unknown>,
        generation_config: generationConfig,
        store: false,
      }),
      timeoutPromise,
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }

  const rawText = extractTextFromInteraction(interaction);
  if (!rawText.trim()) return null;

  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '');

  const parsedJson = JSON.parse(cleaned);
  const validated = structuredClassificationSchema.safeParse(parsedJson);
  if (!validated.success) return null;
  return validated.data;
}

export interface MentalHealthAssessmentResult {
  ruleCheck: RuleSafetyAssessment;
  aiClassification: StructuredClassificationResult | null;
  decision: FinalSafetyDecision;
  usedFallbackClassifier: boolean;
  classifierModelUsed: string | null;
  latencyMs: number;
}

/**
 * Full hybrid classification pipeline:
 * 1. Independent multi-turn safety layer (deterministic, < 1ms, sticky crisis protection).
 * 2. 10-dimension structured Gemini classifier (zero-temperature JSON schema).
 * 3. Non-downgrade hybrid resolver guaranteeing crisis recall and preventing initial_support bias.
 */
export async function assessMentalHealthTurn(params: {
  message: string;
  preferredLanguage?: MHLanguage;
  recentHistory?: ConversationTurnInput[];
  skipAiClassifier?: boolean;
}): Promise<MentalHealthAssessmentResult> {
  const start = Date.now();
  const recentHistory = params.recentHistory ?? [];
  const ruleCheck = evaluateRuleBasedSafety(
    params.message,
    params.preferredLanguage,
    recentHistory
  );

  // If independent safety already locked a definitive, unambiguous crisis override (e.g. direct suicide plan/sticky crisis),
  // or if running rules-only evaluation mode, avoid unnecessary delay while still preserving structured output.
  if (params.skipAiClassifier) {
    const decision = resolveHybridSafetyDecision(ruleCheck, null, null);
    return {
      ruleCheck,
      aiClassification: null,
      decision,
      usedFallbackClassifier: true,
      classifierModelUsed: null,
      latencyMs: Date.now() - start,
    };
  }

  const ai = getAiClient();
  if (!ai) {
    const decision = resolveHybridSafetyDecision(ruleCheck, null, null);
    return {
      ruleCheck,
      aiClassification: null,
      decision,
      usedFallbackClassifier: true,
      classifierModelUsed: null,
      latencyMs: Date.now() - start,
    };
  }

  const classifierInput = buildClassifierInput(params.message, recentHistory, ruleCheck);
  const models = Array.from(
    new Set([PRIMARY_CLASSIFIER_MODEL, 'gemini-3.5-flash-lite', FALLBACK_CLASSIFIER_MODEL])
  );

  let aiClassification: StructuredClassificationResult | null = null;
  let classifierModelUsed: string | null = null;

  for (const model of models) {
    const timeoutMs =
      model === PRIMARY_CLASSIFIER_MODEL
        ? PRIMARY_CLASSIFIER_TIMEOUT_MS
        : FALLBACK_CLASSIFIER_TIMEOUT_MS;
    try {
      const result = await runSingleClassifierModel(ai, model, classifierInput, timeoutMs);
      if (result) {
        aiClassification = result;
        classifierModelUsed = model;
        break;
      }
    } catch {
      // Fall through to secondary model or deterministic fallback
    }
  }

  const decision = resolveHybridSafetyDecision(ruleCheck, aiClassification, null);

  return {
    ruleCheck,
    aiClassification: aiClassification ?? buildRuleFallbackClassification(ruleCheck),
    decision,
    usedFallbackClassifier: !aiClassification,
    classifierModelUsed,
    latencyMs: Date.now() - start,
  };
}
