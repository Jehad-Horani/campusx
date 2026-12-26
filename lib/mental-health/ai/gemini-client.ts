import { GoogleGenAI } from '@google/genai';
import {
  AssistantStructuredResponse,
  DecryptedChatMessage,
  MHLanguage,
  WellnessResource,
} from '@/lib/mental-health/types';
import { assistantModelOutputSchema } from '@/lib/mental-health/validation/schemas';
import {
  buildMentalHealthSystemInstruction,
  buildStreamingMentalHealthSystemInstruction,
} from '@/lib/mental-health/ai/system-instructions';

// Ultra-fast, low-latency Gemini models with minimal thinking stall for real-time student chat
const FAST_CHAT_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_CHAT_MODEL = 'gemini-helium';
const ALLOWED_FAST_MODELS = new Set<string>([
  'gemini-3.5-flash-lite',
  'gemini-helium',
  'gemini-3.5-flash',
]);

const FIRST_CHUNK_TIMEOUT_MS = 10_000;
const CHUNK_IDLE_TIMEOUT_MS = 12_000;
const NON_STREAM_TIMEOUT_MS = 15_000;

function resolvePrimaryChatModel(): string {
  const configured = process.env.GEMINI_MODEL?.trim();
  // Guard against unvalidated or hanging environment model overrides (e.g. gemini-3.8-flash)
  if (configured && ALLOWED_FAST_MODELS.has(configured)) {
    return configured;
  }
  return FAST_CHAT_MODEL;
}

function getModelFallbackOrder(): string[] {
  const primary = resolvePrimaryChatModel();
  if (primary === FALLBACK_CHAT_MODEL) {
    return [FALLBACK_CHAT_MODEL, FAST_CHAT_MODEL];
  }
  return [primary, FALLBACK_CHAT_MODEL];
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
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
    'outOfScopeRedirect',
  ],
};

export class GeminiServiceError extends Error {
  public readonly statusCode: number;
  public readonly isQuotaError: boolean;

  constructor(message: string, statusCode = 503, isQuotaError = false) {
    super(message);
    this.name = 'GeminiServiceError';
    this.statusCode = statusCode;
    this.isQuotaError = isQuotaError;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiServiceError('GEMINI_API_KEY is not configured on the server.', 503);
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

function buildDeidentifiedTranscript(
  recentHistory: DecryptedChatMessage[],
  currentMessage: string,
  ruleSafetyHint: string
): string {
  // Never pass student PII (name, university ID, email, phone) to Gemini.
  const bounded = recentHistory.slice(-10).map((msg) => ({
    role: msg.sender === 'student' ? 'student' : 'assistant',
    text: msg.content.slice(0, 1200),
  }));

  const historyLines =
    bounded.length > 0
      ? bounded.map((m) => `${m.role === 'student' ? 'Student' : 'Assistant'}: ${m.text}`).join('\n')
      : '(New conversation)';

  return [
    `[SAFETY_PRECHECK_NOTE]: ${ruleSafetyHint}`,
    '',
    '[RECENT_CONVERSATION_CONTEXT]',
    historyLines,
    '',
    '[CURRENT_STUDENT_MESSAGE]',
    currentMessage,
  ].join('\n');
}

function extractJsonObject(rawText: string): unknown {
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('Model returned non-JSON payload');
  }
}

export async function generateMentalHealthReply(params: {
  message: string;
  preferredLanguage: MHLanguage;
  recentHistory: DecryptedChatMessage[];
  availableResources: WellnessResource[];
  ruleSafetyHint: string;
}): Promise<AssistantStructuredResponse> {
  const ai = getGeminiClient();
  const modelsToTry = getModelFallbackOrder();
  const systemInstruction = buildMentalHealthSystemInstruction({
    preferredLanguage: params.preferredLanguage,
    availableResources: params.availableResources,
  });

  const input = buildDeidentifiedTranscript(
    params.recentHistory,
    params.message,
    params.ruleSafetyHint
  );

  let lastError: unknown = null;

  for (const model of modelsToTry) {
    try {
      // Interactions API with store: false so sensitive student messages are NOT stored on Google servers.
      const interaction = await withTimeout(
        ai.interactions.create({
          model,
          system_instruction: systemInstruction,
          input,
          store: false,
          ...(model === 'gemini-helium'
            ? { generation_config: { thinking_level: 'minimal' as const } }
            : {}),
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: RESPONSE_JSON_SCHEMA,
          },
        }),
        NON_STREAM_TIMEOUT_MS,
        `Gemini JSON (${model})`
      );

      const rawText = interaction.output_text;
      if (!rawText || !rawText.trim()) {
        throw new GeminiServiceError('AI service returned an empty response.', 502);
      }

      const parsedJson = extractJsonObject(rawText);
      const validated = assistantModelOutputSchema.safeParse(parsedJson);
      if (!validated.success) {
        throw new GeminiServiceError('AI service returned an invalid structured response.', 502);
      }

      return {
        ...validated.data,
        reply: validated.data.reply.trim(),
      };
    } catch (err: unknown) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error(`[MentalHealth Gemini JSON Error (${model})]:`, errMsg);
    }
  }

  if (lastError instanceof GeminiServiceError) {
    throw lastError;
  }
  const errMsg = lastError instanceof Error ? lastError.message : String(lastError || '');
  const isQuota =
    errMsg.includes('429') ||
    errMsg.includes('RESOURCE_EXHAUSTED') ||
    errMsg.toLowerCase().includes('quota');
  throw new GeminiServiceError(
    isQuota
      ? 'AI support is temporarily busy due to API rate limits.'
      : 'AI support service is temporarily unavailable.',
    isQuota ? 429 : 503,
    isQuota
  );
}

async function* streamWithModel(
  ai: GoogleGenAI,
  model: string,
  systemInstruction: string,
  input: string
): AsyncGenerator<string, void, unknown> {
  const stream = await withTimeout(
    ai.interactions.create({
      model,
      system_instruction: systemInstruction,
      input,
      store: false,
      stream: true,
      ...(model === 'gemini-helium'
        ? { generation_config: { thinking_level: 'minimal' as const } }
        : {}),
    }),
    FIRST_CHUNK_TIMEOUT_MS,
    `Gemini stream open (${model})`
  );

  const iterator = (stream as AsyncIterable<Record<string, unknown>>)[Symbol.asyncIterator]();
  let yieldedAny = false;
  let completedOutputText = '';

  try {
    while (true) {
      const nextChunk = await withTimeout(
        iterator.next(),
        yieldedAny ? CHUNK_IDLE_TIMEOUT_MS : FIRST_CHUNK_TIMEOUT_MS,
        `Gemini stream chunk (${model})`
      );
      if (nextChunk.done) break;

      const chunk = nextChunk.value;
      const eventType = chunk?.event_type;
      if (eventType === 'step.delta' || eventType === 'content.delta') {
        const delta = chunk.delta as { type?: string; text?: string } | undefined;
        if (delta?.type === 'text' && typeof delta.text === 'string' && delta.text.length > 0) {
          yieldedAny = true;
          yield delta.text;
        }
      } else if (eventType === 'interaction.completed') {
        const interactionObj = chunk.interaction as { output_text?: string } | undefined;
        if (typeof interactionObj?.output_text === 'string' && interactionObj.output_text.trim()) {
          completedOutputText = interactionObj.output_text;
        }
      }
    }
  } finally {
    if (typeof iterator.return === 'function') {
      void Promise.resolve(iterator.return()).catch(() => {});
    }
  }

  if (!yieldedAny && completedOutputText) {
    yield completedOutputText;
  }
}

export async function* streamMentalHealthReply(params: {
  message: string;
  preferredLanguage: MHLanguage;
  recentHistory: DecryptedChatMessage[];
  ruleRoute: 'initial_support' | 'professional_referral' | 'crisis_response';
  requiresClarification: boolean;
  ruleSafetyHint: string;
}): AsyncGenerator<string, void, unknown> {
  const ai = getGeminiClient();
  const modelsToTry = getModelFallbackOrder();

  const systemInstruction = buildStreamingMentalHealthSystemInstruction({
    preferredLanguage: params.preferredLanguage,
    ruleRoute: params.ruleRoute,
    requiresClarification: params.requiresClarification,
  });

  // Compact bounded history (last 8 messages) to keep latency snappy and private
  const bounded = params.recentHistory.slice(-8).map((msg) => ({
    role: msg.sender === 'student' ? 'Student' : 'Assistant',
    text: msg.content.slice(0, 900),
  }));

  const historyLines =
    bounded.length > 0
      ? bounded.map((m) => `${m.role}: ${m.text}`).join('\n')
      : '(New conversation)';

  const input = [
    `[SAFETY_PRECHECK]: ${params.ruleSafetyHint}`,
    '',
    '[RECENT_CONTEXT]',
    historyLines,
    '',
    '[STUDENT_MESSAGE]',
    params.message,
  ].join('\n');

  let lastError: unknown = null;

  for (const model of modelsToTry) {
    let emitted = false;
    try {
      for await (const delta of streamWithModel(ai, model, systemInstruction, input)) {
        emitted = true;
        yield delta;
      }
      if (emitted) return;
    } catch (err: unknown) {
      lastError = err;
      const errMsg = err instanceof Error ? err.message : String(err);
      console.error(`[MentalHealth Gemini Stream Error (${model})]:`, errMsg);
      if (emitted) {
        // Already streamed partial tokens to the student; stop gracefully
        return;
      }
      // Try next fallback model if available
    }
  }

  if (lastError instanceof GeminiServiceError) throw lastError;
  const errMsg = lastError instanceof Error ? lastError.message : String(lastError || '');
  const isQuota =
    errMsg.includes('429') ||
    errMsg.includes('RESOURCE_EXHAUSTED') ||
    errMsg.toLowerCase().includes('quota');
  throw new GeminiServiceError(
    isQuota
      ? 'AI support is temporarily busy due to API rate limits.'
      : 'AI support service is temporarily unavailable.',
    isQuota ? 429 : 503,
    isQuota
  );
}
