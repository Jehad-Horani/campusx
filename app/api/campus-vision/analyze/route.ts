import { NextRequest, NextResponse } from 'next/server';
import { ai } from '@/lib/gemini';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VISION_MODELS = ['gemini-3.5-flash-lite', 'gemini-helium'] as const;
const VISION_TIMEOUT_MS = 12_000;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const ANALYSIS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    detectedObject: {
      type: 'string',
      description: 'Concise 3-7 word identification of the damaged object, equipment, or campus issue.',
    },
    category: {
      type: 'string',
      enum: ['Maintenance', 'Electrical', 'Cleaning', 'IT Support', 'Facilities', 'Safety', 'Other'],
    },
    priority: {
      type: 'string',
      enum: ['Low', 'Medium', 'High', 'Critical'],
    },
    recommendedDepartment: {
      type: 'string',
      description: 'Target ASU university department responsible for resolving the issue.',
    },
    confidence: {
      type: 'number',
      description: 'Confidence score between 0.5 and 0.99.',
    },
    reasoning: {
      type: 'string',
      description: '1-2 concise sentences describing what is visible in the photo and why this category/priority fits.',
    },
    detectedRoom: {
      type: 'string',
      description: 'Visible classroom or room code if shown on a sign/door (e.g. "7106" or "1B12"), or empty string if none visible.',
    },
  },
  required: [
    'detectedObject',
    'category',
    'priority',
    'recommendedDepartment',
    'confidence',
    'reasoning',
  ],
};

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

function extractBase64AndMime(imageBase64: string, fallbackMime?: string): {
  data: string;
  mimeType: string;
} {
  let detectedMime = (fallbackMime || 'image/jpeg').toLowerCase().trim();
  let cleanData = imageBase64.trim();

  const dataUrlMatch = cleanData.match(/^data:([^;]+);base64,(.+)$/i);
  if (dataUrlMatch) {
    detectedMime = dataUrlMatch[1].toLowerCase().trim();
    cleanData = dataUrlMatch[2].trim();
  } else {
    const commaIdx = cleanData.indexOf(',');
    if (commaIdx !== -1 && cleanData.slice(0, commaIdx).includes('base64')) {
      cleanData = cleanData.slice(commaIdx + 1).trim();
    }
  }

  if (detectedMime === 'image/jpg') detectedMime = 'image/jpeg';
  const safeMime = ALLOWED_MIME_TYPES.has(detectedMime) ? detectedMime : 'image/jpeg';
  return { data: cleanData, mimeType: safeMime };
}

function parseJsonPayload(rawText: string): Record<string, unknown> {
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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const imageBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64 : '';
    const rawMimeType = typeof body?.mimeType === 'string' ? body.mimeType : 'image/jpeg';
    const userPrompt =
      typeof body?.userPrompt === 'string' && body.userPrompt.trim()
        ? body.userPrompt.trim().slice(0, 500)
        : 'Analyze this campus photograph and identify the maintenance, IT, safety, or facility issue.';

    if (!imageBase64) {
      return NextResponse.json({ error: 'Missing image data.' }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return NextResponse.json(
        { error: 'Vision analysis service is not configured on the server.' },
        { status: 503 }
      );
    }

    const { data: cleanBase64, mimeType } = extractBase64AndMime(imageBase64, rawMimeType);
    if (!cleanBase64 || cleanBase64.length < 32) {
      return NextResponse.json({ error: 'Invalid or corrupted image payload.' }, { status: 400 });
    }

    const systemInstruction = `You are the CampusX Intelligent Incident Vision Classifier for Applied Science Private University (ASU) in Amman, Jordan.
Inspect the campus photograph carefully and diagnose any visible facility, equipment, maintenance, electrical, IT, cleaning, or safety problem.
If a classroom/room number or sign is visible (such as 7106, 1B12, etc.), extract it into detectedRoom; otherwise return "".
If the image shows no obvious physical damage, clearly describe what is shown in the photo so the student can refine the report.
Return ONLY valid JSON matching the requested schema.`;

    let lastError: unknown = null;

    for (const model of VISION_MODELS) {
      try {
        const interaction = await withTimeout(
          ai.interactions.create({
            model,
            system_instruction: systemInstruction,
            input: [
              {
                type: 'image',
                mime_type: mimeType,
                data: cleanBase64,
              },
              {
                type: 'text',
                text: userPrompt,
              },
            ],
            store: false,
            ...(model === 'gemini-helium'
              ? { generation_config: { thinking_level: 'minimal' as const } }
              : {}),
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: ANALYSIS_RESPONSE_SCHEMA,
            },
          }),
          VISION_TIMEOUT_MS,
          `CampusVision (${model})`
        );

        const rawText = interaction.output_text;
        if (!rawText || !rawText.trim()) {
          throw new Error(`Empty response from ${model}`);
        }

        const parsed = parseJsonPayload(rawText);
        return NextResponse.json({
          detectedObject:
            typeof parsed.detectedObject === 'string' && parsed.detectedObject.trim()
              ? parsed.detectedObject.trim()
              : 'Campus Facility Issue',
          category: typeof parsed.category === 'string' ? parsed.category : 'Maintenance',
          priority: typeof parsed.priority === 'string' ? parsed.priority : 'Medium',
          recommendedDepartment:
            typeof parsed.recommendedDepartment === 'string' && parsed.recommendedDepartment.trim()
              ? parsed.recommendedDepartment.trim()
              : 'Campus Facilities & Maintenance Dept',
          confidence:
            typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
              ? Math.max(0.5, Math.min(0.99, parsed.confidence))
              : 0.88,
          reasoning:
            typeof parsed.reasoning === 'string' && parsed.reasoning.trim()
              ? parsed.reasoning.trim()
              : '',
          detectedRoom:
            typeof parsed.detectedRoom === 'string' ? parsed.detectedRoom.trim() : '',
        });
      } catch (err: unknown) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[CampusVision Error (${model})]:`, msg);
      }
    }

    const errMsg = lastError instanceof Error ? lastError.message : String(lastError || '');
    const isQuota =
      errMsg.includes('429') ||
      errMsg.includes('RESOURCE_EXHAUSTED') ||
      errMsg.toLowerCase().includes('quota');

    return NextResponse.json(
      {
        error: isQuota
          ? 'Image analysis is temporarily busy due to API rate limits. You can fill in the details manually.'
          : 'Could not analyze the image right now. You can still enter the details manually and submit.',
      },
      { status: isQuota ? 429 : 503 }
    );
  } catch (err: unknown) {
    console.error('[CampusVision Route Error]:', err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: 'Failed to process image analysis request.' },
      { status: 500 }
    );
  }
}
