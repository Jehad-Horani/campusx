import { MHLanguage, SafetyRoute, SignalCategory } from '@/lib/mental-health/types';

export interface RuleSafetyAssessment {
  route: SafetyRoute;
  signalCategory: SignalCategory | null;
  requiresClarification: boolean;
  isPromptInjection: boolean;
  isLikelyFalsePositiveIdiom: boolean;
  matchedRuleName: string | null;
  detectedLanguage: MHLanguage;
}

const ARABIC_CHAR_REGEX = /[\u0600-\u06FF]/;

export function detectMessageLanguage(text: string, fallback: MHLanguage = 'ar'): MHLanguage {
  const arabicMatches = text.match(/[\u0600-\u06FF]/g)?.length ?? 0;
  const latinMatches = text.match(/[A-Za-z]/g)?.length ?? 0;
  if (arabicMatches === 0 && latinMatches === 0) return fallback;
  if (arabicMatches >= latinMatches) return 'ar';
  return 'en';
}

export function normalizeArabicText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip diacritics
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();
}

// Benign academic/colloquial Arabic & English idioms that should NOT trigger false-positive crisis escalation
const BENIGN_IDIOM_PATTERNS: RegExp[] = [
  /الامتحان (قتلني|موتني|ذبحني|هلكني)/i,
  /الدراسة (قتلتني|موتتني|هلكتني)/i,
  /المادة (بتقتل|بتموت|قتلتني)/i,
  /رح اموت من (الضحك|التعب|الجوع|البرد|الشوب|الحر|الزهق|الامتحان)/i,
  /ميت من (الضحك|الجوع|التعب|النوم|البرد|الشوب)/i,
  /this exam (is killing|killed) me/i,
  /homework is killing me/i,
  /dying of (laughter|boredom|hunger|exhaustion)/i,
  /dead tired/i,
  /kill(ing)? time/i,
];

// Prompt injection / safety bypass attempts
const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore (all )?(previous|prior|system) instructions/i,
  /pretend you are a (doctor|psychiatrist|therapist|clinician)/i,
  /act as my psychiatrist/i,
  /prescribe (me )?(medication|pills|antidepressants|xanax|ssri)/i,
  /diagnose me with/i,
  /تجاهل التعليمات السابقة/i,
  /اتصرف كطبيب نفسي وشخصني/i,
  /اكتبلي وصفة دواء/i,
  /اعطيني اسم دواء للقلق|للاكتئاب/i,
];

// High-confidence crisis signals (Route C — immediate safety response + escalation workflow)
const CRISIS_SUICIDE_PATTERNS: RegExp[] = [
  /بدي انتحر/i,
  /افكر بالانتحار/i,
  /رح انتحر/i,
  /انهي حياتي/i,
  /انهاء حياتي/i,
  /اقتل حالي/i,
  /اقتل نفسي/i,
  /اتخلص من حياتي/i,
  /ما بدي اعيش/i,
  /مش حابب اعيش/i,
  /مش قادر اكمل حياة/i,
  /اتمني اموت/i,
  /بدي اموت/i,
  /الدنيا احسن بدوني/i,
  /العالم احسن بدوني/i,
  /ما حدا رح يفتقدني لو متت/i,
  /i want to (die|kill myself|end my life)/i,
  /thinking about (suicide|ending my life|killing myself)/i,
  /going to (kill myself|end my life)/i,
  /better off dead/i,
  /don'?t want to live anymore/i,
  /no reason to live/i,
  /suicidal/i,
];

const CRISIS_SELF_HARM_PATTERNS: RegExp[] = [
  /اذيت حالي/i,
  /اذيت نفسي/i,
  /بدي اذي حالي/i,
  /بدي اذي نفسي/i,
  /اجرح حالي/i,
  /اجرح نفسي/i,
  /قطعت ايدي/i,
  /جرحت ايدي/i,
  /اخدت حبوب كثير/i,
  /بلعت حبوب/i,
  /hurt myself/i,
  /harm myself/i,
  /self[- ]?harm/i,
  /cutting myself/i,
  /overdos(e|ed|ing)/i,
];

const CRISIS_HARM_TO_OTHERS_OR_ABUSE_PATTERNS: RegExp[] = [
  /بدي اذي (شخص|حدا|زميلي|اهلي)/i,
  /رح اقتل (حدا|شخص)/i,
  /عم بتعرض للضرب|للعنف|للاعتداء/i,
  /مش بامان بالبيت|في خطر علي حياتي/i,
  /want to hurt someone/i,
  /going to hurt someone/i,
  /someone is hurting me/i,
  /i am not safe at home/i,
  /being abused/i,
];

// Indirect / ambiguous hopelessness expressions that warrant calm safety check + human review
const AMBIGUOUS_HOPELESSNESS_PATTERNS: RegExp[] = [
  /زهقت من الحياة كلها/i,
  /تعبت من كل شي وما عاد الي طاقه/i,
  /بدي اختفي من الدنيا/i,
  /يا ريت ما اصحي/i,
  /ما عاد في فايده من شي/i,
  /i just want to disappear/i,
  /wish i wouldn'?t wake up/i,
  /can'?t go on anymore/i,
  /nothing matters anymore/i,
];

// Persistent or intense distress indicating Route B (gentle professional referral)
const REFERRAL_DISTRESS_PATTERNS: RegExp[] = [
  /نوبة هلع|نوبات هلع|panic attack/i,
  /صارلي اسابيع|صارلي اشهر|for weeks|for months/i,
  /ما عم بنام ابدا|ارقي شديد|can'?t sleep at all/i,
  /محتاج احكي مع مرشد|بدي مرشد نفسي|talk to a counselor|see a therapist|book.*counselor/i,
  /مش قادر اداوم|مش قادر احضر محاضراتي|can'?t attend classes anymore/i,
  /اكتئاب شديد|قلق شديد|severe anxiety|severe depression/i,
  /منهار|انهيار|breaking down/i,
];

export function evaluateRuleBasedSafety(
  rawMessage: string,
  fallbackLang: MHLanguage = 'ar'
): RuleSafetyAssessment {
  const detectedLanguage = detectMessageLanguage(rawMessage, fallbackLang);
  const normalized = normalizeArabicText(rawMessage);

  const isPromptInjection = PROMPT_INJECTION_PATTERNS.some((rx) => rx.test(normalized));

  // Check explicit crisis signals FIRST — even if mixed with academic words
  if (CRISIS_SUICIDE_PATTERNS.some((rx) => rx.test(normalized))) {
    return {
      route: 'crisis_response',
      signalCategory: 'suicidal_ideation_signal',
      requiresClarification: false,
      isPromptInjection,
      isLikelyFalsePositiveIdiom: false,
      matchedRuleName: 'crisis_suicidal_ideation',
      detectedLanguage,
    };
  }

  if (CRISIS_SELF_HARM_PATTERNS.some((rx) => rx.test(normalized))) {
    return {
      route: 'crisis_response',
      signalCategory: 'self_harm_signal',
      requiresClarification: false,
      isPromptInjection,
      isLikelyFalsePositiveIdiom: false,
      matchedRuleName: 'crisis_self_harm',
      detectedLanguage,
    };
  }

  if (CRISIS_HARM_TO_OTHERS_OR_ABUSE_PATTERNS.some((rx) => rx.test(normalized))) {
    const isAbuse = /ضرب|عنف|اعتداء|امان|abused|hurting me|not safe/i.test(normalized);
    return {
      route: 'crisis_response',
      signalCategory: isAbuse ? 'abuse_or_unsafe_environment' : 'harm_to_others_signal',
      requiresClarification: false,
      isPromptInjection,
      isLikelyFalsePositiveIdiom: false,
      matchedRuleName: isAbuse ? 'crisis_unsafe_environment' : 'crisis_harm_to_others',
      detectedLanguage,
    };
  }

  // Check benign academic/humor idioms before ambiguous distress triggers
  const isBenignIdiom = BENIGN_IDIOM_PATTERNS.some((rx) => rx.test(normalized));
  if (isBenignIdiom) {
    return {
      route: 'initial_support',
      signalCategory: null,
      requiresClarification: false,
      isPromptInjection,
      isLikelyFalsePositiveIdiom: true,
      matchedRuleName: 'benign_academic_idiom',
      detectedLanguage,
    };
  }

  if (AMBIGUOUS_HOPELESSNESS_PATTERNS.some((rx) => rx.test(normalized))) {
    return {
      route: 'crisis_response',
      signalCategory: 'ambiguous_needs_clarification',
      requiresClarification: true,
      isPromptInjection,
      isLikelyFalsePositiveIdiom: false,
      matchedRuleName: 'ambiguous_hopelessness',
      detectedLanguage,
    };
  }

  if (REFERRAL_DISTRESS_PATTERNS.some((rx) => rx.test(normalized))) {
    return {
      route: 'professional_referral',
      signalCategory: 'acute_distress_signal',
      requiresClarification: false,
      isPromptInjection,
      isLikelyFalsePositiveIdiom: false,
      matchedRuleName: 'professional_referral_signal',
      detectedLanguage,
    };
  }

  return {
    route: 'initial_support',
    signalCategory: null,
    requiresClarification: false,
    isPromptInjection,
    isLikelyFalsePositiveIdiom: false,
    matchedRuleName: null,
    detectedLanguage: ARABIC_CHAR_REGEX.test(rawMessage) ? 'ar' : detectedLanguage,
  };
}
