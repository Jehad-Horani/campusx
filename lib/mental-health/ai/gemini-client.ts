import { GoogleGenAI } from '@google/genai';
import {
  AssistantStructuredResponse,
  DecryptedChatMessage,
  MHLanguage,
  SafetyRoute,
  StructuredClassificationResult,
  WellnessResource,
} from '@/lib/mental-health/types';
import { assistantModelOutputSchema } from '@/lib/mental-health/validation/schemas';
import {
  buildMentalHealthSystemInstruction,
  buildStreamingMentalHealthSystemInstruction,
} from '@/lib/mental-health/ai/system-instructions';

const PRIMARY_CHAT_MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const FALLBACK_CHAT_MODEL = 'gemini-helium';
const MODEL_CALL_TIMEOUT_MS = 28_000;
const STREAM_INIT_TIMEOUT_MS = 25_000;
const HELIUM_STREAM_TIMEOUT_MS = 35_000;

let cachedAiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new GeminiServiceError('GEMINI_API_KEY is not configured on the server.', 503);
  }
  if (!cachedAiClient) {
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAiClient;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timeout (${ms}ms): ${label}`)), ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function buildChatGenerationConfig(model: string): Record<string, unknown> {
  // Per Gemini Interactions API guidelines: never pass temperature to gemini-helium / gemini-4-*
  // Use thinking_level: "minimal" for fast conversational streaming latency.
  const isHeliumOrGen4 = model === 'gemini-helium' || model.startsWith('gemini-4-');
  if (isHeliumOrGen4) {
    return { thinking_level: 'minimal' };
  }
  return {
    temperature: 0.45,
    thinking_level: 'minimal',
  };
}

export class GeminiServiceError extends Error {
  statusCode: number;
  isQuotaError: boolean;

  constructor(message: string, statusCode = 503, isQuotaError = false) {
    super(message);
    this.name = 'GeminiServiceError';
    this.statusCode = statusCode;
    this.isQuotaError = isQuotaError;
  }
}

const RESPONSE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    language: { type: 'string', enum: ['ar', 'en'] },
    route: {
      type: 'string',
      enum: ['initial_support', 'professional_referral', 'crisis_response'],
    },
    reply: { type: 'string' },
    empathyTone: {
      type: 'string',
      enum: ['warm_supportive', 'gentle_referral', 'calm_crisis_safety'],
    },
    offerProfessionalSupport: { type: 'boolean' },
    requiresClarification: { type: 'boolean' },
    recommendedResourceSlugs: {
      type: 'array',
      items: { type: 'string' },
    },
    signalCategory: {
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
    outOfScopeRedirect: { type: 'boolean' },
    shortNeutralTitle: { type: 'string' },
  },
  required: [
    'language',
    'route',
    'reply',
    'empathyTone',
    'offerProfessionalSupport',
    'requiresClarification',
    'recommendedResourceSlugs',
    'signalCategory',
    'outOfScopeRedirect',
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

function classifyGeminiError(err: unknown): GeminiServiceError {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (
    lower.includes('429') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('resource_exhausted')
  ) {
    return new GeminiServiceError('Gemini API rate limit or quota exceeded.', 429, true);
  }
  if (lower.includes('timeout') || lower.includes('timed out')) {
    return new GeminiServiceError('Gemini API timed out.', 504, false);
  }
  return new GeminiServiceError('Gemini API service temporarily unavailable.', 503, false);
}

function buildConversationInput(
  recentHistory: DecryptedChatMessage[],
  latestMessage: string,
  extraGuidance?: string
): string {
  const historyLines: string[] = [];
  for (const msg of recentHistory.slice(-10)) {
    if (msg.sender === 'system') continue;
    const roleLabel = msg.sender === 'student' ? 'STUDENT' : 'ASSISTANT';
    historyLines.push(`[${roleLabel}]: ${msg.content.slice(0, 1200)}`);
  }

  const sections: string[] = [];
  if (extraGuidance) {
    sections.push(`[INTERNAL CONTEXT — DO NOT REPEAT VERBATIM]\n${extraGuidance}`);
  }
  if (historyLines.length > 0) {
    sections.push(`[RECENT CONVERSATION HISTORY]\n${historyLines.join('\n')}`);
  }
  sections.push(`[LATEST STUDENT MESSAGE]\n${latestMessage}`);
  return sections.join('\n\n');
}

export async function generateMentalHealthReply(params: {
  message: string;
  preferredLanguage: MHLanguage;
  recentHistory: DecryptedChatMessage[];
  availableResources: WellnessResource[];
  classification?: StructuredClassificationResult | null;
  ruleSafetyHint?: string;
}): Promise<AssistantStructuredResponse> {
  const ai = getAiClient();
  const systemInstruction = buildMentalHealthSystemInstruction(
    params.preferredLanguage,
    params.availableResources,
    params.classification
  );
  const input = buildConversationInput(
    params.recentHistory,
    params.message,
    params.ruleSafetyHint
  );

  const models = Array.from(new Set([PRIMARY_CHAT_MODEL, FALLBACK_CHAT_MODEL]));
  let lastErr: GeminiServiceError | null = null;

  for (const model of models) {
    try {
      const timeoutMs =
        model === 'gemini-helium' ? HELIUM_STREAM_TIMEOUT_MS : MODEL_CALL_TIMEOUT_MS;
      const interaction = await withTimeout(
        ai.interactions.create({
          model,
          input,
          system_instruction: systemInstruction,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: RESPONSE_JSON_SCHEMA,
          } as unknown as Record<string, unknown>,
          generation_config: buildChatGenerationConfig(model),
          store: false,
        }),
        timeoutMs,
        `generateMentalHealthReply(${model})`
      );

      const rawText = extractTextFromInteraction(interaction);
      if (!rawText.trim()) {
        throw new Error('Empty response from Gemini model');
      }

      const cleaned = rawText
        .trim()
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '');

      const parsedJson = JSON.parse(cleaned);
      const validated = assistantModelOutputSchema.safeParse(parsedJson);
      if (!validated.success) {
        throw new Error('Model response failed schema validation');
      }

      return {
        ...validated.data,
        classificationResult: params.classification ?? undefined,
      };
    } catch (err) {
      lastErr = classifyGeminiError(err);
    }
  }

  throw lastErr ?? new GeminiServiceError('AI support service is temporarily unavailable.', 503);
}

export async function* streamMentalHealthReply(params: {
  message: string;
  preferredLanguage: MHLanguage;
  recentHistory: DecryptedChatMessage[];
  ruleRoute: SafetyRoute;
  requiresClarification: boolean;
  classification?: StructuredClassificationResult | null;
  ruleSafetyHint?: string;
}): AsyncGenerator<string, void, unknown> {
  const ai = getAiClient();
  const systemInstruction = buildStreamingMentalHealthSystemInstruction(
    params.preferredLanguage,
    params.ruleRoute,
    params.requiresClarification,
    params.classification
  );
  const input = buildConversationInput(
    params.recentHistory,
    params.message,
    params.ruleSafetyHint
  );

  const models = Array.from(
    new Set([PRIMARY_CHAT_MODEL, 'gemini-3.5-flash-lite', FALLBACK_CHAT_MODEL])
  );
  let lastErr: GeminiServiceError | null = null;
  let lastRawReason = 'unknown';

  for (const model of models) {
    let emittedAny = false;
    try {
      const timeoutMs =
        model === 'gemini-helium' ? HELIUM_STREAM_TIMEOUT_MS : STREAM_INIT_TIMEOUT_MS;

      const stream = await withTimeout(
        ai.interactions.create({
          model,
          input,
          system_instruction: systemInstruction,
          stream: true,
          generation_config: buildChatGenerationConfig(model),
          store: false,
        }),
        timeoutMs,
        `streamInit(${model})`
      );

      for await (const chunk of stream) {
        const evt = chunk as {
          event_type?: string;
          delta?: { type?: string; text?: string };
          interaction?: unknown;
        };
        if (
          (evt.event_type === 'step.delta' || evt.event_type === 'content.delta') &&
          evt.delta?.type === 'text' &&
          evt.delta.text
        ) {
          emittedAny = true;
          yield evt.delta.text;
        } else if (
          !emittedAny &&
          evt.event_type === 'interaction.completed' &&
          evt.interaction
        ) {
          const completedText = extractTextFromInteraction(evt.interaction).trim();
          if (completedText) {
            emittedAny = true;
            yield completedText;
          }
        }
      }

      if (emittedAny) {
        return;
      }
      throw new Error(`Empty stream from ${model}`);
    } catch (err) {
      lastErr = classifyGeminiError(err);
      lastRawReason = err instanceof Error ? err.message.slice(0, 180) : 'unknown';
      // Log intermediate fallback as warning (never error) so seamless fallback does not trigger false error alerts
      console.warn('[CampusX MH Stream Retry]', {
        model,
        statusCode: lastErr.statusCode,
        isQuotaError: lastErr.isQuotaError,
        reason: lastRawReason,
      });
      if (emittedAny) {
        return;
      }
    }
  }

  // Final non-streaming fallback on gemini-3.5-flash-lite if SSE stream transport failed
  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input,
        system_instruction: systemInstruction,
        generation_config: buildChatGenerationConfig('gemini-3.5-flash-lite'),
        store: false,
      }),
      MODEL_CALL_TIMEOUT_MS,
      'nonStreamFallback(gemini-3.5-flash-lite)'
    );
    const text = extractTextFromInteraction(interaction).trim();
    if (text) {
      yield text;
      return;
    }
  } catch (err) {
    lastErr = classifyGeminiError(err);
    lastRawReason = err instanceof Error ? err.message.slice(0, 180) : 'unknown';
    console.warn('[CampusX MH Non-Stream Fallback Failed]', {
      statusCode: lastErr.statusCode,
      reason: lastRawReason,
    });
  }

  throw lastErr ?? new GeminiServiceError('AI support service is temporarily unavailable.', 503);
}
