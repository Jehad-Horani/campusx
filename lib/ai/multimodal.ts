import { NextRequest } from 'next/server';
import { ai } from '@/lib/gemini';

export const MULTIMODAL_MODELS = ['gemini-3.5-flash-lite', 'gemini-helium'] as const;
const DEFAULT_TIMEOUT_MS = 18_000;

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  return realIp || 'local-client';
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

function extractInteractionText(interaction: unknown): string {
  if (!interaction || typeof interaction !== 'object') return '';
  const obj = interaction as Record<string, unknown>;
  if (typeof obj.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text.trim();
  }
  const steps = Array.isArray(obj.steps) ? obj.steps : [];
  const parts: string[] = [];
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const content = (step as Record<string, unknown>).content;
    if (Array.isArray(content)) {
      for (const item of content) {
        if (item && typeof item === 'object' && typeof (item as Record<string, unknown>).text === 'string') {
          parts.push(String((item as Record<string, unknown>).text));
        }
      }
    }
  }
  return parts.join('').trim();
}

export function parseJsonObject(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('Model returned non-JSON payload');
  }
}

export async function runMultimodalJson(params: {
  label: string;
  systemInstruction: string;
  userPrompt: string;
  imageBase64: string;
  mimeType: string;
  schema: Record<string, unknown>;
  timeoutMs?: number;
}): Promise<Record<string, unknown>> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('AI_NOT_CONFIGURED');
  }

  let lastError: unknown = null;
  const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  for (const model of MULTIMODAL_MODELS) {
    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model,
          system_instruction: params.systemInstruction,
          input: [
            {
              type: 'image',
              mime_type: params.mimeType,
              data: params.imageBase64,
            },
            {
              type: 'text',
              text: params.userPrompt,
            },
          ],
          store: false,
          generation_config:
            model === 'gemini-helium'
              ? { thinking_level: 'minimal' as const }
              : { temperature: 0, thinking_level: 'minimal' as const },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: params.schema,
          },
        }),
        timeoutMs,
        `${params.label} (${model})`
      );

      const rawText = extractInteractionText(interaction);
      if (!rawText) {
        throw new Error(`Empty response from ${model}`);
      }
      return parseJsonObject(rawText);
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Multimodal AI request failed');
}
