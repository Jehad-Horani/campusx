import { ASU_BUILDINGS } from '@/lib/asu-campus';

const ACADEMIC_FACULTIES = ASU_BUILDINGS.filter((b) => b.category === 'academic');

export function normalizeArabicDigits(input: string): string {
  return (input || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

/**
 * Matches an extracted Arabic or English faculty name (and optional major fallback)
 * to the exact official ASU faculty name from `ASU_BUILDINGS`.
 *
 * Official ASU Building Codes in `lib/asu-campus.ts`:
 *  - Bldg 1:  Faculty of Information Technology
 *  - Bldg 2:  Faculty of Law and Sciences
 *  - Bldg 4:  Faculty of Pharmacy
 *  - Bldg 5:  Faculty of Business
 *  - Bldg 7:  Faculty of Nursing
 *  - Bldg 8:  Faculty of Arts (Arts & Design)
 *  - Bldg 9:  Engineering, Arts and Sharia Colleges
 *  - Bldg 14: Faculty of Allied Medical Sciences
 *  - Bldg 21: Faculty of Dentistry
 */
export function matchOfficialAsuFaculty(rawFaculty: string, rawMajor?: string): string {
  const facultyText = (rawFaculty || '').trim();
  const majorText = (rawMajor || '').trim();

  // Order matters: IT / Software / CS MUST be checked before general Engineering
  // so "Software Engineering / هندسة البرمجيات" maps to Faculty of IT (Bldg 1), not Bldg 9.
  const rules: Array<{ pattern: RegExp; buildingCode: string }> = [
    {
      pattern:
        /تكنولوجيا\s*المعلومات|تقنية\s*المعلومات|نظم\s*المعلومات|هندسة\s*البرمجيات|علوم?\s*الحاسوب|علم\s*الحاسوب|الذكاء\s*الاصطناعي|الأمن\s*السيبراني|الامن\s*السيبراني|علم\s*البيانات|الشبكات|information\s*technology|computer\s*science|software\s*engineering|cyber\s*security|cybersecurity|artificial\s*intelligence|data\s*science|\bit\b/i,
      buildingCode: '1',
    },
    {
      pattern:
        /طب\s*الأسنان|طب\s*الاسنان|الأسنان|الاسنان|dentistry|dental/i,
      buildingCode: '21',
    },
    {
      pattern:
        /العلوم\s*الطبية\s*المساندة|الطبية\s*المساندة|التغذية|العلاج\s*الطبيعي|التحاليل\s*الطبية|المختبرات\s*الطبية|البصريات|allied\s*medical|medical\s*sciences|nutrition|physiotherapy|physical\s*therapy|medical\s*lab/i,
      buildingCode: '14',
    },
    {
      pattern: /الصيدلة|صيدلة|pharmacy|pharmaceutical/i,
      buildingCode: '4',
    },
    {
      pattern: /التمريض|تمريض|nursing/i,
      buildingCode: '7',
    },
    {
      pattern:
        /الأعمال|الاعمال|أعمال|اعمال|إدارة\s*الأعمال|ادارة\s*الاعمال|اقتصاد|محاسبة|مالية|مصرفية|تسويق|business|finance|accounting|marketing|economics|management/i,
      buildingCode: '5',
    },
    {
      pattern:
        /الحقوق|حقوق|قانون|القانون|العلوم\s*الأساسية|law\s*and\s*sciences|\blaw\b/i,
      buildingCode: '2',
    },
    {
      pattern:
        /الفنون\s*والتصميم|الفنون|التصميم\s*الجرافيكي|التصميم\s*الداخلي|تصميم|fine\s*arts|art\s*and\s*design|graphic\s*design|interior\s*design|faculty\s*of\s*arts$/i,
      buildingCode: '8',
    },
    {
      pattern:
        /الهندسة|هندسة|العمارة|معماري|الشريعة|شريعة|الدراسات\s*الإسلامية|الآداب|الاداب|آداب|اداب|اللغة\s*الإنجليزية|اللغة\s*العربية|engineering|architecture|sharia|islamic\s*studies|humanities|arts\s*and\s*humanities/i,
      buildingCode: '9',
    },
  ];

  const findByRules = (text: string): string => {
    if (!text) return '';
    for (const rule of rules) {
      if (rule.pattern.test(text)) {
        const matched = ACADEMIC_FACULTIES.find((b) => b.code === rule.buildingCode);
        if (matched) return matched.nameEn;
      }
    }
    const lower = text.toLowerCase();
    const fuzzy = ACADEMIC_FACULTIES.find(
      (b) =>
        b.nameEn.toLowerCase() === lower ||
        b.nameEn.toLowerCase().includes(lower) ||
        lower.includes(b.nameEn.toLowerCase()) ||
        b.shortName.toLowerCase() === lower
    );
    return fuzzy ? fuzzy.nameEn : '';
  };

  // 1. Try explicit faculty string first (most authoritative)
  const fromFaculty = findByRules(facultyText);
  if (fromFaculty) return fromFaculty;

  // 2. Fallback to inferring faculty from major if card only clearly showed major
  const fromMajor = findByRules(majorText);
  if (fromMajor) return fromMajor;

  return '';
}

export interface AcademicYearComputation {
  academicYear: number | null;
  registrationYear: number | null;
  registrationDateNormalized: string;
  source: 'registration_date' | 'university_id' | 'model_estimate' | 'none';
}

interface ParsedEnrollmentDate {
  academicStartYear: number;
  calendarYear: number;
  normalized: string;
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1, january: 1, كانون: 1, يناير: 1,
  feb: 2, february: 2, شباط: 2, فبراير: 2,
  mar: 3, march: 3, آذار: 3, اذار: 3, مارس: 3,
  apr: 4, april: 4, نيسان: 4, أبريل: 4, ابريل: 4,
  may: 5, أيار: 5, ايار: 5, مايو: 5,
  jun: 6, june: 6, حزيران: 6, يونيو: 6,
  jul: 7, july: 7, تموز: 7, يوليو: 7,
  aug: 8, august: 8, آب: 8, اب: 8, أغسطس: 8, اغسطس: 8,
  sep: 9, sept: 9, september: 9, أيلول: 9, ايلول: 9, سبتمبر: 9,
  oct: 10, october: 10, تشرين: 10, أكتوبر: 10, اكتوبر: 10,
  nov: 11, november: 11, نوفمبر: 11,
  dec: 12, december: 12, ديسمبر: 12,
};

function parseEnrollmentDate(rawDate: string): ParsedEnrollmentDate | null {
  const clean = normalizeArabicDigits((rawDate || '').trim());
  if (!clean) return null;

  // 1. Academic year span: e.g. "2023/2024" or "2023-2024" or "2024/2023"
  const spanMatch = clean.match(/\b(20\d{2})\s*[/\-–]\s*(20\d{2})\b/);
  if (spanMatch) {
    const y1 = Number(spanMatch[1]);
    const y2 = Number(spanMatch[2]);
    const startYear = Math.min(y1, y2);
    if (startYear >= 2010 && startYear <= 2035) {
      return {
        academicStartYear: startYear,
        calendarYear: startYear,
        normalized: `${startYear}/${startYear + 1}`,
      };
    }
  }

  // 2. ISO date: YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = clean.match(/\b(20\d{2})[/\-.](\d{1,2})(?:[/\-.](\d{1,2}))?\b/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    if (year >= 2010 && year <= 2035 && month >= 1 && month <= 12) {
      // In Jordan universities, Fall starts Sep (9). Jan..Aug belongs to academic year that started in (year - 1).
      const academicStartYear = month >= 9 ? year : year - 1;
      const dayPart = isoMatch[3] ? `-${isoMatch[3].padStart(2, '0')}` : '';
      return {
        academicStartYear,
        calendarYear: year,
        normalized: `${year}-${String(month).padStart(2, '0')}${dayPart}`,
      };
    }
  }

  // 3. DD/MM/YYYY or MM/DD/YYYY or MM/YYYY
  const dmyMatch = clean.match(/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](20\d{2})\b/);
  if (dmyMatch) {
    const first = Number(dmyMatch[1]);
    const second = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    if (year >= 2010 && year <= 2035) {
      // In Jordan, DD/MM/YYYY is standard; if second > 12, swap.
      const month = second <= 12 ? second : first <= 12 ? first : 9;
      const day = second <= 12 ? first : second;
      const academicStartYear = month >= 9 ? year : year - 1;
      return {
        academicStartYear,
        calendarYear: year,
        normalized: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      };
    }
  }

  const myMatch = clean.match(/\b(\d{1,2})[/\-.](20\d{2})\b/);
  if (myMatch) {
    const month = Number(myMatch[1]);
    const year = Number(myMatch[2]);
    if (year >= 2010 && year <= 2035 && month >= 1 && month <= 12) {
      const academicStartYear = month >= 9 ? year : year - 1;
      return {
        academicStartYear,
        calendarYear: year,
        normalized: `${year}-${String(month).padStart(2, '0')}`,
      };
    }
  }

  // 4. Text month + year (e.g. "Oct 2022", "September 2023", "أيلول 2023")
  const yearOnlyMatch = clean.match(/\b(20\d{2})\b/);
  if (yearOnlyMatch) {
    const year = Number(yearOnlyMatch[1]);
    if (year >= 2010 && year <= 2035) {
      const lower = clean.toLowerCase();
      let detectedMonth: number | null = null;
      for (const [token, m] of Object.entries(MONTH_NAME_MAP)) {
        if (lower.includes(token)) {
          detectedMonth = m;
          break;
        }
      }
      const academicStartYear =
        detectedMonth !== null ? (detectedMonth >= 9 ? year : year - 1) : year;
      return {
        academicStartYear,
        calendarYear: year,
        normalized: detectedMonth
          ? `${year}-${String(detectedMonth).padStart(2, '0')}`
          : String(year),
      };
    }
  }

  return null;
}

/**
 * Computes the student's current academic year (1..6) based on the registration/enrollment
 * date printed on the ASU student ID card (primary) or the 4-digit year prefix of the
 * university ID (fallback), aligned with Jordan's September–August university academic year.
 */
export function computeAcademicYearFromRegistration(
  registrationDate: string,
  universityId?: string,
  modelEstimate?: unknown,
  now: Date = new Date()
): AcademicYearComputation {
  // Academic year starts in September (month index 8 in 0-based Date.getMonth())
  const currentAcademicStartYear =
    now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;

  // 1. Primary: registrationDate extracted directly from the university ID card
  const parsedReg = parseEnrollmentDate(registrationDate);
  if (parsedReg) {
    const rawYear = currentAcademicStartYear - parsedReg.academicStartYear + 1;
    const clamped = Math.min(6, Math.max(1, rawYear));
    return {
      academicYear: clamped,
      registrationYear: parsedReg.calendarYear,
      registrationDateNormalized: parsedReg.normalized,
      source: 'registration_date',
    };
  }

  // 2. Fallback: 4-digit enrollment year prefix in ASU University ID (e.g. 202310455 -> 2023)
  const asciiId = normalizeArabicDigits(universityId || '').replace(/[^0-9]/g, '');
  const idPrefix = asciiId.match(/^(20\d{2})/);
  if (idPrefix) {
    const enrollYear = Number(idPrefix[1]);
    if (enrollYear >= 2010 && enrollYear <= now.getFullYear() + 1) {
      const rawYear = currentAcademicStartYear - enrollYear + 1;
      const clamped = Math.min(6, Math.max(1, rawYear));
      return {
        academicYear: clamped,
        registrationYear: enrollYear,
        registrationDateNormalized: String(enrollYear),
        source: 'university_id',
      };
    }
  }

  // 3. Last resort: model estimate if valid 1..6
  const numYear = Number(modelEstimate);
  if (Number.isInteger(numYear) && numYear >= 1 && numYear <= 6) {
    return {
      academicYear: numYear,
      registrationYear: null,
      registrationDateNormalized: '',
      source: 'model_estimate',
    };
  }

  return {
    academicYear: null,
    registrationYear: null,
    registrationDateNormalized: '',
    source: 'none',
  };
}
