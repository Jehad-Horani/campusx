import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit } from '@/lib/mental-health/security/rate-limit';
import {
  extractValidatedImageBase64,
  INAPPROPRIATE_IMAGE_WARNING_AR,
  INAPPROPRIATE_IMAGE_WARNING_EN,
} from '@/lib/security/content-moderation';
import { getClientIp, runMultimodalJson } from '@/lib/ai/multimodal';
import {
  decodeAsuClassroom,
  normalizeTimeHHMM,
  parseTimeToMinutes,
} from '@/lib/asu-campus';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SCHEDULE_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    inappropriateContent: {
      type: 'boolean',
      description:
        'True ONLY if the uploaded image contains nudity, sexual/NSFW content, graphic violence, hate symbols, offensive gestures, or abusive/inappropriate material.',
    },
    inappropriateReason: {
      type: 'string',
      description: 'Brief neutral explanation if inappropriateContent is true; otherwise empty string.',
    },
    isScheduleImage: {
      type: 'boolean',
      description: 'True if the image appears to be a university course schedule, timetable, or registration slip.',
    },
    courses: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          courseCode: {
            type: 'string',
            description: 'Course number or code if visible (e.g. "CS412", "1301211"), or empty string.',
          },
          courseName: {
            type: 'string',
            description: 'Full course name as shown on the schedule (Arabic or English).',
          },
          classroom: {
            type: 'string',
            description: 'Room/hall code (e.g. "7106", "1B12", "14203", "Online") or "TBD" if unclear.',
          },
          days: {
            type: 'array',
            items: {
              type: 'string',
              enum: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'],
            },
            description: 'Lecture days mapped strictly to Sun, Mon, Tue, Wed, Thu.',
          },
          startTime: {
            type: 'string',
            description: '24-hour start time in HH:MM format (e.g. "08:00", "13:30").',
          },
          endTime: {
            type: 'string',
            description: '24-hour end time in HH:MM format (e.g. "09:00", "15:00").',
          },
          instructorName: {
            type: 'string',
            description: 'Instructor name if printed on the schedule, or empty string.',
          },
          creditHours: {
            type: 'number',
            description: 'Credit hours integer (1 to 6), defaulting to 3 if not shown.',
          },
        },
        required: ['courseName', 'classroom', 'days', 'startTime', 'endTime'],
      },
    },
  },
  required: ['inappropriateContent', 'isScheduleImage', 'courses'],
};

const VALID_DAYS = new Set(['Sun', 'Mon', 'Tue', 'Wed', 'Thu']);

function normalizeDays(rawDays: unknown): string[] {
  const result = new Set<string>();
  const list = Array.isArray(rawDays)
    ? rawDays.map((d) => String(d).trim())
    : typeof rawDays === 'string'
    ? rawDays.split(/[\s,/\\-]+/)
    : [];

  for (const token of list) {
    if (!token) continue;
    if (VALID_DAYS.has(token)) {
      result.add(token);
      continue;
    }
    const lower = token.toLowerCase();
    if (/^(sun|su|u|الأحد|الاحد|أحد|احد|ح)$/.test(lower)) result.add('Sun');
    if (/^(mon|mo|m|الإثنين|الاثنين|إثنين|اثنين|ن)$/.test(lower)) result.add('Mon');
    if (/^(tue|tu|t|الثلاثاء|ثلاثاء|ث)$/.test(lower)) result.add('Tue');
    if (/^(wed|we|w|الأربعاء|الاربعاء|أربعاء|اربعاء|ر)$/.test(lower)) result.add('Wed');
    if (/^(thu|th|r|الخميس|خميس|خ)$/.test(lower)) result.add('Thu');
  }

  return result.size > 0 ? Array.from(result) : ['Sun', 'Tue', 'Thu'];
}

function normalizeExtractedTime(raw: unknown, fallback: string): string {
  const str = String(raw || '').trim();
  if (!str) return fallback;
  const normalized = normalizeTimeHHMM(str);
  if (parseTimeToMinutes(normalized) >= 0) {
    return normalized;
  }
  return fallback;
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`parse_schedule:${ip}`, 12, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: 'Too many schedule scans. Please wait a moment and try again.',
        errorAr: 'تم إجراء عدة محاولات قراءة بسرعة. يرجى الانتظار لحظات ثم المحاولة مجدداً.',
      },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const rawImage = typeof body?.imageBase64 === 'string' ? body.imageBase64 : '';
    const rawMime = typeof body?.mimeType === 'string' ? body.mimeType : 'image/jpeg';

    const validated = extractValidatedImageBase64(rawImage, rawMime);
    if (!validated.ok) {
      return NextResponse.json(
        { error: validated.error, errorAr: validated.errorAr },
        { status: 400 }
      );
    }

    const systemInstruction = `You are the CampusX University Schedule OCR & Safety Engine for Applied Science Private University (ASU) in Amman, Jordan.
FIRST, check if the image contains any inappropriate, explicit/NSFW, nude, graphic violent, hateful, abusive, or offensive content. If YES, set inappropriateContent=true and return an empty courses array.
SECOND, if safe, extract EVERY single course row from the university schedule image (supports Arabic and English ASU registration schedules and timetables).
Important ASU Jordan conventions:
- Arabic day abbreviations: ح = Sun, ن = Mon, ث = Tue, ر = Wed, خ = Thu. "ح ث خ" = ["Sun","Tue","Thu"], "ن ر" = ["Mon","Wed"].
- English abbreviations: STT / Sun Tue Thu = ["Sun","Tue","Thu"], MW / Mon Wed = ["Mon","Wed"].
- University lectures run from 08:00 to 20:00. Convert 12-hour times like "1:00 - 2:30" or "2:00 PM" into 24-hour HH:MM ("13:00", "14:30"). Morning times 8:00-11:59 stay 08:00-11:59; afternoon times 1:00-7:59 become 13:00-19:59.
- Extract classroom / hall numbers accurately (e.g. "7106", "1B12", "14203", "2104").
- Do NOT invent courses that are not visible in the image. Return ONLY valid JSON matching the schema.`;

    const parsed = await runMultimodalJson({
      label: 'ParseSchedule',
      systemInstruction,
      userPrompt:
        'Safety-check this image first. If safe, read the university course schedule and extract all courses with their codes, names, classrooms, days, start/end times in 24-hour HH:MM format, instructors, and credit hours.',
      imageBase64: validated.data,
      mimeType: validated.mimeType,
      schema: SCHEDULE_RESPONSE_SCHEMA,
      timeoutMs: 22_000,
    });

    if (parsed.inappropriateContent === true) {
      return NextResponse.json(
        {
          inappropriateContent: true,
          error: INAPPROPRIATE_IMAGE_WARNING_EN,
          errorAr: INAPPROPRIATE_IMAGE_WARNING_AR,
        },
        { status: 422 }
      );
    }

    const rawCourses = Array.isArray(parsed.courses) ? parsed.courses : [];
    const palette = ['#0F1F38', '#0284C7', '#047857', '#7C3AED', '#B45309', '#BE123C'];

    const normalizedCourses = rawCourses
      .map((item, idx) => {
        if (!item || typeof item !== 'object') return null;
        const row = item as Record<string, unknown>;
        const courseName = typeof row.courseName === 'string' ? row.courseName.trim().slice(0, 120) : '';
        if (!courseName) return null;

        const courseCode = typeof row.courseCode === 'string' ? row.courseCode.trim().slice(0, 24) : '';
        const classroomRaw = typeof row.classroom === 'string' ? row.classroom.trim().slice(0, 32) : '';
        const classroom = classroomRaw || 'TBD';
        const decoded = decodeAsuClassroom(classroom);
        const days = normalizeDays(row.days);

        const startTime = normalizeExtractedTime(row.startTime, '09:00');
        let endTime = normalizeExtractedTime(row.endTime, '10:00');
        const startM = parseTimeToMinutes(startTime);
        const endM = parseTimeToMinutes(endTime);
        if (endM <= startM) {
          const fallbackEnd = Math.min(startM + 60, 20 * 60);
          const hh = String(Math.floor(fallbackEnd / 60)).padStart(2, '0');
          const mm = String(fallbackEnd % 60).padStart(2, '0');
          endTime = `${hh}:${mm}`;
        }

        const rawCredits = Number(row.creditHours);
        const creditHours =
          Number.isFinite(rawCredits) && rawCredits >= 1 && rawCredits <= 6
            ? Math.round(rawCredits)
            : 3;

        return {
          courseId: `crs_scan_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
          courseCode,
          courseName,
          creditHours,
          instructorName:
            typeof row.instructorName === 'string' ? row.instructorName.trim().slice(0, 80) : '',
          instructorEmail: '',
          classroom,
          building: decoded.isValid ? decoded.buildingNameEn : 'ASU Campus',
          days,
          startTime,
          endTime,
          color: palette[idx % palette.length],
          syllabus: '',
        };
      })
      .filter((c): c is NonNullable<typeof c> => c !== null);

    return NextResponse.json({
      isScheduleImage: Boolean(parsed.isScheduleImage),
      courses: normalizedCourses,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === 'AI_NOT_CONFIGURED') {
      return NextResponse.json(
        {
          error: 'Schedule scanning service is not configured on the server.',
          errorAr: 'خدمة قراءة الجدول غير مفعّلة حالياً على الخادم.',
        },
        { status: 503 }
      );
    }
    const isQuota =
      msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.toLowerCase().includes('quota');
    return NextResponse.json(
      {
        error: isQuota
          ? 'Schedule scanner is temporarily busy. Please try again in a few moments.'
          : 'Could not read the schedule image clearly. Please upload a clearer photo or add courses manually.',
        errorAr: isQuota
          ? 'خدمة قراءة الجدول مشغولة حالياً. يرجى المحاولة بعد لحظات.'
          : 'تعذّر قراءة صورة الجدول بوضوح. يرجى رفع صورة أوضح أو إضافة المواد يدوياً.',
      },
      { status: isQuota ? 429 : 503 }
    );
  }
}
