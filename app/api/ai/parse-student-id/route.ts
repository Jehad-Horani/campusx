import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit } from '@/lib/mental-health/security/rate-limit';
import {
  extractValidatedImageBase64,
  INAPPROPRIATE_IMAGE_WARNING_AR,
  INAPPROPRIATE_IMAGE_WARNING_EN,
} from '@/lib/security/content-moderation';
import { getClientIp, runMultimodalJson } from '@/lib/ai/multimodal';
import { ASU_BUILDINGS } from '@/lib/asu-campus';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ACADEMIC_FACULTIES = ASU_BUILDINGS.filter((b) => b.category === 'academic');

const STUDENT_ID_SCHEMA = {
  type: 'object',
  properties: {
    inappropriateContent: {
      type: 'boolean',
      description:
        'True ONLY if the uploaded image contains nudity, sexual/NSFW content, graphic violence, hate symbols, offensive gestures, or abusive/inappropriate material.',
    },
    inappropriateReason: {
      type: 'string',
      description: 'Brief neutral reason if inappropriateContent is true; otherwise empty string.',
    },
    isStudentIdCard: {
      type: 'boolean',
      description: 'True if the image looks like a university student ID card or official university enrollment card.',
    },
    fullName: {
      type: 'string',
      description: 'Student full name printed on the university ID card, or empty string if unreadable.',
    },
    universityId: {
      type: 'string',
      description: 'Numeric student university ID (e.g. "202110482"), digits only, or empty string.',
    },
    faculty: {
      type: 'string',
      description: 'Faculty or college name shown on the card (Arabic or English), or empty string.',
    },
    major: {
      type: 'string',
      description: 'Major / specialization / department shown on the card, or empty string.',
    },
    email: {
      type: 'string',
      description: 'University email if printed on the card, otherwise empty string.',
    },
    academicYear: {
      type: 'number',
      description: 'Estimated academic year 1..5 if inferable from the ID or enrollment year, or 0 if unknown.',
    },
  },
  required: [
    'inappropriateContent',
    'isStudentIdCard',
    'fullName',
    'universityId',
    'faculty',
    'major',
  ],
};

function matchOfficialAsuFaculty(rawFaculty: string): string {
  const clean = rawFaculty.trim().toLowerCase();
  if (!clean) return '';

  // Direct keyword mapping for Arabic and English ASU faculties
  const rules: Array<{ pattern: RegExp; buildingCode: string }> = [
    { pattern: /تكنولوجيا المعلومات|information technology|\bit\b|computer|حاسوب|ذكاء|برمج/i, buildingCode: '7' },
    { pattern: /الهندسة|هندسة|engineering/i, buildingCode: '1' },
    { pattern: /الصيدلة|صيدلة|pharmacy/i, buildingCode: '5' },
    { pattern: /الأعمال|الاعمال|أعمال|اعمال|اقتصاد|محاسبة|business|finance|accounting|marketing/i, buildingCode: '4' },
    { pattern: /التمريض|تمريض|nursing/i, buildingCode: '6' },
    { pattern: /الآداب|الاداب|آداب|علوم|arts|sciences/i, buildingCode: '2' },
    { pattern: /الحقوق|حقوق|قانون|law/i, buildingCode: '3' },
    { pattern: /الشريعة|شريعة|sharia|islamic/i, buildingCode: '13' },
    { pattern: /الفنون|فنون|تصميم|design|architecture/i, buildingCode: '14' },
    { pattern: /الأسنان|الاسنان|طب أسنان|dentistry/i, buildingCode: '12' },
    { pattern: /الطبية المساندة|العلوم الطبية|allied medical|medical/i, buildingCode: '11' },
  ];

  for (const rule of rules) {
    if (rule.pattern.test(clean)) {
      const matched = ACADEMIC_FACULTIES.find((b) => b.code === rule.buildingCode);
      if (matched) return matched.nameEn;
    }
  }

  const fuzzy = ACADEMIC_FACULTIES.find(
    (b) =>
      b.nameEn.toLowerCase().includes(clean) ||
      clean.includes(b.nameEn.toLowerCase()) ||
      b.shortName.toLowerCase().includes(clean)
  );
  return fuzzy ? fuzzy.nameEn : '';
}

function inferAcademicYear(universityId: string, modelYear: unknown): number | null {
  const numYear = Number(modelYear);
  if (Number.isInteger(numYear) && numYear >= 1 && numYear <= 5) {
    return numYear;
  }
  const yearPrefixMatch = universityId.match(/^(20\d{2})/);
  if (yearPrefixMatch) {
    const enrollYear = Number(yearPrefixMatch[1]);
    const currentYear = new Date().getFullYear();
    const diff = currentYear - enrollYear + 1;
    if (diff >= 1 && diff <= 5) {
      return diff;
    }
  }
  return null;
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`parse_student_id:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: 'Too many ID card scan attempts. Please wait a moment and try again.',
        errorAr: 'تم إجراء عدة محاولات لقراءة الهوية. يرجى الانتظار لحظات والمحاولة مجدداً.',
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

    const facultyListText = ACADEMIC_FACULTIES.map((b) => b.nameEn).join(', ');

    const systemInstruction = `You are the CampusX University Student ID Card OCR & Safety Engine for Applied Science Private University (ASU) in Amman, Jordan.
FIRST, check if the image contains any inappropriate, explicit/NSFW, nude, graphic violent, hateful, abusive, or offensive content. If YES, set inappropriateContent=true and leave all student fields empty.
SECOND, if safe, read the university student ID card (Arabic and/or English text) and accurately extract:
- fullName: Full student name printed on the card.
- universityId: Numeric student ID digits only (e.g. 202110482, 202310123). Convert Arabic-Indic numerals (٠١٢٣٤٥٦٧٨٩) to Western digits (0123456789).
- faculty: Match to one of ASU's faculties if applicable: ${facultyListText}.
- major: Academic major / specialization printed on the card.
- email: University email if printed; otherwise "".
- academicYear: 1..5 if printed or inferable from enrollment year, otherwise 0.
Do NOT fabricate student data that is not visible on the card. Return ONLY valid JSON matching the schema.`;

    const parsed = await runMultimodalJson({
      label: 'ParseStudentID',
      systemInstruction,
      userPrompt:
        'Safety-check this image first. If safe, read the student university ID card and extract the student full name, university ID number, faculty, major, email, and academic year.',
      imageBase64: validated.data,
      mimeType: validated.mimeType,
      schema: STUDENT_ID_SCHEMA,
      timeoutMs: 20_000,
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

    const rawId = typeof parsed.universityId === 'string' ? parsed.universityId : '';
    // Normalize Arabic-Indic digits to ASCII digits
    const asciiId = rawId
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[^0-9]/g, '')
      .slice(0, 15);

    const fullName =
      typeof parsed.fullName === 'string' ? parsed.fullName.trim().slice(0, 100) : '';
    const rawFaculty = typeof parsed.faculty === 'string' ? parsed.faculty.trim() : '';
    const matchedFaculty = matchOfficialAsuFaculty(rawFaculty);
    const major = typeof parsed.major === 'string' ? parsed.major.trim().slice(0, 100) : '';
    const rawEmail = typeof parsed.email === 'string' ? parsed.email.trim().toLowerCase() : '';
    const email =
      rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
        ? rawEmail
        : asciiId.length >= 6
        ? `${asciiId}@students.asu.edu.jo`
        : '';
    const academicYear = inferAcademicYear(asciiId, parsed.academicYear);

    return NextResponse.json({
      isStudentIdCard: Boolean(parsed.isStudentIdCard),
      extracted: {
        fullName,
        universityId: asciiId,
        faculty: matchedFaculty,
        major,
        email,
        academicYear,
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === 'AI_NOT_CONFIGURED') {
      return NextResponse.json(
        {
          error: 'University ID reading service is not configured on the server.',
          errorAr: 'خدمة قراءة الهوية الجامعية غير مفعّلة حالياً على الخادم.',
        },
        { status: 503 }
      );
    }
    const isQuota =
      msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.toLowerCase().includes('quota');
    return NextResponse.json(
      {
        error: isQuota
          ? 'ID card reader is temporarily busy. Please try again in a moment or fill in the form manually.'
          : 'Could not read the university ID card clearly. Please try a clearer, well-lit photo or enter your details manually.',
        errorAr: isQuota
          ? 'خدمة قراءة الهوية مشغولة حالياً. يرجى المحاولة بعد لحظات أو تعبئة البيانات يدوياً.'
          : 'تعذّر قراءة بيانات الهوية الجامعية بوضوح. يرجى رفع صورة أوضح أو تعبئة الحقول يدوياً.',
      },
      { status: isQuota ? 429 : 503 }
    );
  }
}
