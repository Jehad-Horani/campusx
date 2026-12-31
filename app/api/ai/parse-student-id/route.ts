import { NextRequest, NextResponse } from 'next/server';
import { checkRateLimit } from '@/lib/mental-health/security/rate-limit';
import {
  extractValidatedImageBase64,
  INAPPROPRIATE_IMAGE_WARNING_AR,
  INAPPROPRIATE_IMAGE_WARNING_EN,
} from '@/lib/security/content-moderation';
import { getClientIp, runMultimodalJson } from '@/lib/ai/multimodal';
import { ASU_BUILDINGS } from '@/lib/asu-campus';
import {
  computeAcademicYearFromRegistration,
  matchOfficialAsuFaculty,
  normalizeArabicDigits,
} from '@/lib/ai/student-id-utils';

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
      description:
        'Exact faculty or college name printed on the card (in Arabic or English, e.g. "كلية تكنولوجيا المعلومات", "Faculty of Information Technology", "كلية الهندسة", "كلية الصيدلة", "كلية الأعمال", "كلية التمريض", "كلية الحقوق", "كلية الفنون والتصميم", "كلية طب الأسنان", "كلية العلوم الطبية المساندة"). Return empty string if not visible.',
    },
    major: {
      type: 'string',
      description: 'Major / specialization / department shown on the card, or empty string.',
    },
    registrationDate: {
      type: 'string',
      description:
        'Registration, enrollment, admission, or issue date printed on the student ID card (e.g. "تاريخ التسجيل", "تاريخ القبول", "تاريخ الإصدار", "Registration Date", "Issue Date", "2023/2024", "15/09/2022", "2022-10-01"). Convert Arabic-Indic numerals to Western digits. Return empty string if no date is printed.',
    },
    email: {
      type: 'string',
      description: 'University email if printed on the card, otherwise empty string.',
    },
    academicYear: {
      type: 'number',
      description: 'Academic year 1..6 ONLY if explicitly printed on the card; otherwise 0.',
    },
  },
  required: [
    'inappropriateContent',
    'isStudentIdCard',
    'fullName',
    'universityId',
    'faculty',
    'major',
    'registrationDate',
  ],
};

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

    const facultyListText = ACADEMIC_FACULTIES.map((b) => `${b.nameEn} (Bldg ${b.code})`).join(', ');

    const systemInstruction = `You are the CampusX University Student ID Card OCR & Safety Engine for Applied Science Private University (ASU — جامعة العلوم التطبيقية الخاصة) in Amman, Jordan.
FIRST, check if the image contains any inappropriate, explicit/NSFW, nude, graphic violent, hateful, abusive, or offensive content. If YES, set inappropriateContent=true and leave all student fields empty.
SECOND, if safe, carefully read ALL Arabic and English text printed on the student university ID card:
- fullName: Full student name printed on the card.
- universityId: Numeric student ID digits only (e.g. 202110482, 202310123). Convert Arabic-Indic numerals (٠١٢٣٤٥٦٧٨٩) to Western digits (0123456789).
- faculty: Read the exact college/faculty line on the card (e.g., "كلية تكنولوجيا المعلومات" -> "Faculty of Information Technology", "كلية الصيدلة" -> "Faculty of Pharmacy", "كلية التمريض" -> "Faculty of Nursing", "كلية الأعمال" -> "Faculty of Business", "كلية الحقوق" -> "Faculty of Law and Sciences", "كلية الفنون والتصميم" -> "Faculty of Arts", "كلية الهندسة" / "كلية الشريعة" / "كلية الآداب" -> "Engineering, Arts and Sharia Colleges", "كلية العلوم الطبية المساندة" -> "Faculty of Allied Medical Sciences", "كلية طب الأسنان" -> "Faculty of Dentistry"). Official ASU list: ${facultyListText}.
- major: Academic major / specialization / department printed on the card (e.g. Software Engineering, Computer Science, Pharmacy, Nursing, Accounting, etc.).
- registrationDate: VERY IMPORTANT — Look carefully for the Registration Date / Admission Date / Enrollment Date / Issue Date ("تاريخ التسجيل" / "سنة القبول" / "تاريخ الإصدار" / "Registration Date" / "Enrollment Date" / "Date of Issue", e.g. "10/2023", "15/09/2022", "2023/2024", "2022-10-01"). Convert Arabic-Indic digits to Western digits. Do NOT confuse with date of birth or expiry date! If expiry date is the only date, leave registrationDate empty.
- email: University email if printed; otherwise "".
- academicYear: 1..6 ONLY if explicitly printed on the card, otherwise 0 (the server will compute the exact current academic year from registrationDate).
Do NOT fabricate data not visible on the card. Return ONLY valid JSON matching the schema.`;

    const parsed = await runMultimodalJson({
      label: 'ParseStudentID',
      systemInstruction,
      userPrompt:
        'Safety-check this image first. If safe, accurately read the ASU university student ID card and extract fullName, universityId, exact faculty, major, registrationDate (تاريخ التسجيل / القبول / الإصدار), and email.',
      imageBase64: validated.data,
      mimeType: validated.mimeType,
      schema: STUDENT_ID_SCHEMA,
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

    const rawId = typeof parsed.universityId === 'string' ? parsed.universityId : '';
    const asciiId = normalizeArabicDigits(rawId)
      .replace(/[^0-9]/g, '')
      .slice(0, 15);

    const fullName =
      typeof parsed.fullName === 'string' ? parsed.fullName.trim().slice(0, 100) : '';
    const rawFaculty = typeof parsed.faculty === 'string' ? parsed.faculty.trim() : '';
    const major = typeof parsed.major === 'string' ? parsed.major.trim().slice(0, 100) : '';
    const matchedFaculty = matchOfficialAsuFaculty(rawFaculty, major);
    const rawRegistrationDate =
      typeof parsed.registrationDate === 'string' ? parsed.registrationDate.trim().slice(0, 40) : '';

    const rawEmail = typeof parsed.email === 'string' ? parsed.email.trim().toLowerCase() : '';
    const email =
      rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
        ? rawEmail
        : asciiId.length >= 6
        ? `${asciiId}@students.asu.edu.jo`
        : '';

    const yearCalc = computeAcademicYearFromRegistration(
      rawRegistrationDate,
      asciiId,
      parsed.academicYear
    );

    return NextResponse.json({
      isStudentIdCard: Boolean(parsed.isStudentIdCard),
      extracted: {
        fullName,
        universityId: asciiId,
        faculty: matchedFaculty,
        rawFaculty,
        major,
        email,
        registrationDate: yearCalc.registrationDateNormalized || rawRegistrationDate,
        academicYear: yearCalc.academicYear,
        academicYearSource: yearCalc.source,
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
