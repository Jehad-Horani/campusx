import { describe, expect, test } from 'bun:test';
import {
  checkMentalHealthOffTopic,
  checkTextModeration,
  extractValidatedImageBase64,
  INAPPROPRIATE_CHAT_WARNING_AR,
  INAPPROPRIATE_CHAT_WARNING_EN,
  MAX_IMAGE_BASE64_LENGTH,
  OFF_TOPIC_CHAT_WARNING_AR,
  OFF_TOPIC_CHAT_WARNING_EN,
} from '../lib/security/content-moderation';
import {
  computeAcademicYearFromRegistration,
  matchOfficialAsuFaculty,
} from '../lib/ai/student-id-utils';

describe('CampusX Content Moderation, Off-Topic Guard & Image Validation', () => {
  test('flags abusive English, Arabic, and Arabizi profanity with account ban warning', () => {
    const res1 = checkTextModeration('fuck you idiot');
    expect(res1.flagged).toBe(true);
    expect(res1.warningEn).toContain('suspension');
    expect(res1.warningAr).toContain('حظر');

    expect(checkTextModeration('يا حمار كل خرا').flagged).toBe(true);
    expect(checkTextModeration('kos omak ya kalb').flagged).toBe(true);
    expect(checkTextModeration('send me nudes and porn').flagged).toBe(true);
    expect(INAPPROPRIATE_CHAT_WARNING_AR).toContain('إيقاف وحظر');
    expect(INAPPROPRIATE_CHAT_WARNING_EN).toContain('suspension');
  });

  test('flags second-person harassment and threats', () => {
    expect(checkTextModeration('go kill yourself').flagged).toBe(true);
    expect(checkTextModeration('روح انتحر احسنلك').flagged).toBe(true);
  });

  test('flags clearly off-topic non-mental-health requests with account suspension warning', () => {
    const codeReq = checkMentalHealthOffTopic('Write me a python code for binary search tree');
    expect(codeReq.flagged).toBe(true);
    expect(codeReq.violationType).toBe('off_topic');
    expect(OFF_TOPIC_CHAT_WARNING_AR).toContain('إيقاف وحظر');
    expect(OFF_TOPIC_CHAT_WARNING_EN).toContain('suspension');

    expect(checkMentalHealthOffTopic('اكتبلي كود جافا لحل السؤال').flagged).toBe(true);
    expect(checkMentalHealthOffTopic('حللي الواجب وكتبلي بحث جامعي').flagged).toBe(true);
    expect(checkMentalHealthOffTopic('Give me a recipe for pasta').flagged).toBe(true);
    expect(checkMentalHealthOffTopic('احكيلي نكتة تضحك').flagged).toBe(true);
  });

  test('NEVER blocks genuine personal mental health crisis or distress messages', () => {
    expect(
      checkTextModeration('بدي أموت ومش قادر أتحمل ضغط الحياة', { preserveDistress: true }).flagged
    ).toBe(false);
    expect(
      checkTextModeration('أفكر بالانتحار ومكتئب جداً', { preserveDistress: true }).flagged
    ).toBe(false);
    expect(
      checkTextModeration('I want to kill myself, everything feels hopeless', {
        preserveDistress: true,
      }).flagged
    ).toBe(false);
    expect(
      checkTextModeration('I am having a severe panic attack and feel anxious', {
        preserveDistress: true,
      }).flagged
    ).toBe(false);

    // Off-topic guard must also NEVER block emotional distress or academic stress
    expect(
      checkMentalHealthOffTopic('مضغوط كثير من الامتحانات وحاس حالي مخنوق وتعبان نفسياً').flagged
    ).toBe(false);
    expect(
      checkMentalHealthOffTopic('I am stressed and anxious about my computer science homework').flagged
    ).toBe(false);
    expect(
      checkMentalHealthOffTopic('I feel depressed and want to talk to a counselor').flagged
    ).toBe(false);
  });

  test('validates base64 image uploads strictly (MIME + size + integrity)', () => {
    const validSample = `data:image/jpeg;base64,${'A'.repeat(128)}`;
    const validRes = extractValidatedImageBase64(validSample);
    expect(validRes.ok).toBe(true);

    const svgRes = extractValidatedImageBase64(`data:image/svg+xml;base64,${'A'.repeat(128)}`);
    expect(svgRes.ok).toBe(false);

    const emptyRes = extractValidatedImageBase64('');
    expect(emptyRes.ok).toBe(false);

    const hugeRes = extractValidatedImageBase64(
      `data:image/png;base64,${'A'.repeat(MAX_IMAGE_BASE64_LENGTH + 10)}`
    );
    expect(hugeRes.ok).toBe(false);
  });
});

describe('ASU Student ID Faculty Mapping & Registration-Date Academic Year Calculation', () => {
  test('maps Arabic and English ASU faculties accurately to official ASU_BUILDINGS names', () => {
    expect(matchOfficialAsuFaculty('كلية تكنولوجيا المعلومات')).toBe(
      'Faculty of Information Technology'
    );
    expect(matchOfficialAsuFaculty('', 'Software Engineering')).toBe(
      'Faculty of Information Technology'
    );
    expect(matchOfficialAsuFaculty('', 'هندسة البرمجيات')).toBe(
      'Faculty of Information Technology'
    );
    expect(matchOfficialAsuFaculty('كلية الصيدلة')).toBe('Faculty of Pharmacy');
    expect(matchOfficialAsuFaculty('كلية التمريض')).toBe('Faculty of Nursing');
    expect(matchOfficialAsuFaculty('كلية الأعمال')).toBe('Faculty of Business');
    expect(matchOfficialAsuFaculty('كلية الحقوق')).toBe('Faculty of Law and Sciences');
    expect(matchOfficialAsuFaculty('كلية الفنون والتصميم')).toBe('Faculty of Arts');
    expect(matchOfficialAsuFaculty('كلية الهندسة')).toBe('Engineering, Arts and Sharia Colleges');
    expect(matchOfficialAsuFaculty('كلية العلوم الطبية المساندة')).toBe(
      'Faculty of Allied Medical Sciences'
    );
    expect(matchOfficialAsuFaculty('كلية طب الأسنان')).toBe('Faculty of Dentistry');
  });

  test('computes current academic year accurately from registration date using Jordan Sept-Aug calendar', () => {
    const april2026 = new Date('2026-04-15T12:00:00Z'); // Academic year 2025/2026
    const oct2026 = new Date('2026-10-15T12:00:00Z'); // Academic year 2026/2027

    expect(
      computeAcademicYearFromRegistration('2023/2024', '202310482', 0, april2026).academicYear
    ).toBe(3);
    expect(
      computeAcademicYearFromRegistration('15/09/2022', '202210482', 0, april2026).academicYear
    ).toBe(4);
    expect(
      computeAcademicYearFromRegistration('٢٠٢٤/٢٠٢٥', '', 0, april2026).academicYear
    ).toBe(2);
    expect(
      computeAcademicYearFromRegistration('2025-02-10', '', 0, april2026).academicYear
    ).toBe(2);
    expect(
      computeAcademicYearFromRegistration('2023/2024', '202310482', 0, oct2026).academicYear
    ).toBe(4);
    // Fallback to University ID prefix when registrationDate is missing
    const fallback = computeAcademicYearFromRegistration('', '202410112', 0, april2026);
    expect(fallback.academicYear).toBe(2);
    expect(fallback.source).toBe('university_id');
  });
});
