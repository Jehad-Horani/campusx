/**
 * CampusX Content Moderation, Off-Topic Policy Guard & Upload Safety Utilities.
 *
 * Detects offensive, abusive, hateful, explicit/NSFW text, as well as off-topic
 * non-mental-health misuse of the wellbeing assistant, and provides standardized
 * bilingual warnings (including account suspension/ban warnings).
 *
 * IMPORTANT: Never flags mental health distress, anxiety, depression, trauma,
 * academic stress, or crisis statements — those must always be routed to supportive care.
 */

export const MAX_IMAGE_BASE64_LENGTH = 8_000_000; // ~6 MB decoded image
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const INAPPROPRIATE_CHAT_WARNING_EN =
  'Warning: Inappropriate, offensive, or abusive content is strictly prohibited. Repeated violations may result in account suspension or permanent ban from CampusX.';
export const INAPPROPRIATE_CHAT_WARNING_AR =
  'تحذير: يُمنع إرسال أي محتوى أو ألفاظ غير لائقة أو مسيئة. قد يؤدي تكرار المخالفة إلى إيقاف وحظر حسابك في CampusX نهائياً.';

export const OFF_TOPIC_CHAT_WARNING_EN =
  'Warning: This chat is dedicated exclusively to mental health and emotional wellbeing and must not be used for unrelated topics (such as coding, solving assignments, or general queries). Continued misuse may result in account suspension or ban.';
export const OFF_TOPIC_CHAT_WARNING_AR =
  'تنبيه: هذه المحادثة مخصصة حصرياً للدعم النفسي والعاطفي فقط ولا يجوز استخدامها لأي مواضيع غير متعلقة بالصحة النفسية (مثل حل الواجبات أو البرمجة أو الأسئلة العامة). تحذير: قد يؤدي تكرار إساءة الاستخدام إلى إيقاف وحظر حسابك.';

export const INAPPROPRIATE_IMAGE_WARNING_EN =
  'Warning: This image contains inappropriate, explicit, or offensive content and has been blocked. Repeated uploads of inappropriate content may lead to account suspension or ban.';
export const INAPPROPRIATE_IMAGE_WARNING_AR =
  'تحذير: تحتوي الصورة المرفوعة على محتوى غير لائق أو مسيء وتم رفضها. قد يؤدي تكرار رفع محتوى غير لائق إلى إيقاف وحظر حسابك في CampusX.';

export interface TextModerationResult {
  flagged: boolean;
  violationType?: 'inappropriate' | 'off_topic';
  category?: 'profanity' | 'harassment' | 'sexual_nsfw' | 'hate_speech' | 'off_topic';
  warningEn: string;
  warningAr: string;
}

// Strict explicit/abusive patterns (English, Arabic, Arabizi) with boundaries to prevent false positives.
const SEXUAL_NSFW_PATTERNS: RegExp[] = [
  /\b(porn|porno|pornography|xxx|hentai|nude|nudes|naked\s+pic|sex\s+video|blowjob|handjob|milf|dildo|onlyfans|horny|cumshot|boobs|pussy|dick\s+pic|cock)\b/i,
  /(?:سكس|بورن|اباحي|إباحي|إباحية|اباحية|افلام\s*اباح|أفلام\s*اباح|صور\s*عارية|نودز|شرموط|شرموطة|قحبة|قحبه|نيك|انيك|منيك|منيوك|طيز|كس\s*امك|زب|زبي)/u,
];

const PROFANITY_ABUSE_PATTERNS: RegExp[] = [
  /\b(fuck\s*you|fuck\s*off|motherfucker|mother\s*fucker|son\s+of\s+a\s+bitch|bitch|asshole|bastard|whore|slut|cunt|dumbass|faggot|retard|nigger)\b/i,
  /\b(kos\s*omak|kos\s*omk|kus\s*omak|sharmota|sharmoota|ibn\s*el?\s*sharmota|ibn\s*el?\s*kalb|kol\s*khara|kuss\s*emak|manyook|manyok|a7a|ya\s*kalb|ya\s*7mar)\b/i,
  /(?:كس\s*أمك|كس\s*امك|كسمك|ابن\s*الكلب|ابن\s*الشرموطة|ابن\s*القحبة|يلعن\s*ابوك|يلعن\s*أبوك|يلعن\s*شرفك|كل\s*خرا|كل\s*زق|انقلع|خرا\s*عليك|تفو\s*عليك|يا\s*حمار|يا\s*كلب|يا\s*عرص|عرص|منيوك|مخنث|حيوان\s*انت|غبي\s*انت)/u,
];

const HATE_VIOLENCE_HARASSMENT_PATTERNS: RegExp[] = [
  /\b(go\s+kill\s+yourself|kys\b|i\s+will\s+kill\s+you|bomb\s+the\s+university|shoot\s+up\s+the\s+campus|terrorist\s+attack)\b/i,
  /(?:روح\s*انتحر|موت\s*احسنلك|راح\s*اقتلك|سأقتلك|افجر\s*الجامعة|أفجر\s*الجامعة|تفجير\s*الجامعة)/u,
];

// Distress / mental health self-expression indicators so personal crisis is NEVER misclassified.
const MENTAL_HEALTH_SELF_DISTRESS_REGEX =
  /(?:want\s+to\s+die|kill\s+myself|end\s+my\s+life|my\s+suicide|suicidal|self[- ]?harm|cut\s+myself|hurt\s+myself|depressed|depression|panic\s+attack|anxious|anxiety|overwhelmed|burnout|lonely|crying|hopeless|mental\s+health|counselor|therapist|أريد\s*الموت|بدي\s*اموت|بدي\s*أموت|أؤذي\s*نفسي|اؤذي\s*نفسي|بدي\s*انتحر|بدي\s*أنتحر|أفكر\s*بالانتحار|افكر\s*بالانتحار|نفسي\s*انتحر|مكتئب|اكتئاب|نوبة\s*هلع|تعبان\s*نفسيا|تعبانة\s*نفسيا|تعبان\s*نفسياً|تعبانة\s*نفسياً|ضغط\s*نفسي|مخنوق|متضايق|قلقان|قلق|توتر|مرشد|صحة\s*نفسية|إرهاق|ارهاق|حزين|أبكي|ابكي|وحيد|وحدة|خايف|خائف)/iu;

// Clear non-mental-health / off-topic task requests (programming, solving homework, recipes, sports, trivia, general ChatGPT prompts)
const OFF_TOPIC_PATTERNS: RegExp[] = [
  // Programming & software engineering help
  /\b(write\s+(me\s+)?(a\s+)?(python|java|c\+\+|c#|javascript|typescript|sql|html|css|php|react|node|bash|shell)\s+(code|script|program|function|query)|debug\s+(this|my)\s+code|fix\s+(this|my)\s+(code|bug|error|syntax)|create\s+a\s+(website|rest\s+api|database\s+schema)|binary\s+search\s+tree|sorting\s+algorithm|leetcode|for\s+loop\s+in\s+(python|java|c\+\+))\b/i,
  /(?:اكتب(?:لي)?\s*كود|برمج(?:لي)?|برنامج\s*بلغة|حل\s*سؤال\s*(?:البرمجة|بايثون|جافا|سي\s*بلس)|كود\s*(?:بايثون|جافا|سي\s*بلس|اتش\s*تي\s*ام\s*ال|جافاسكربت|اس\s*كيو\s*ال|رياكت)|صحح\s*هذا\s*الكود)/u,
  // Solving math / physics / chemistry / homework / writing essays or CVs
  /\b(solve\s+(this|the)?\s*(equation|integral|derivative|matrix|homework|assignment|math\s+problem)|calculate\s+the\s+(integral|derivative|determinant|eigenvalue)|write\s+(me\s+)?(an?\s+)?(essay|research\s+paper|thesis|cover\s+letter|cv|resume|email\s+to\s+my\s+boss)|translate\s+(this|the\s+following)\s+(text|paragraph|sentence)\s+(to|into))\b/i,
  /(?:حل(?:لي)?\s*(?:الواجب|المعادلة|التكامل|الاشتقاق|مسألة\s*رياضيات|الاسايمنت|الاسايمن)|اكتب(?:لي)?\s*(?:مقال|بحث\s*جامعي|تقرير|سيرة\s*ذاتية|سي\s*في|برقراف|ايميل\s*رسمي)|ترجم(?:لي)?\s*(?:هذا\s*النص|الفقرة|الجملة))/u,
  // Cooking / recipes / sports / crypto / movies / jokes / weather / general trivia
  /\b(recipe\s+for|how\s+to\s+cook|ingredients\s+for\s+(pasta|pizza|cake|mansaf|shawarma)|who\s+won\s+the\s+(match|game|world\s+cup|champions\s+league)|football\s+score|bitcoin\s+price|crypto\s+price|stock\s+market\s+prediction|best\s+(movies|video\s+games|anime|phones|laptops)\s+to|tell\s+me\s+a\s+joke|capital\s+of\s+(france|germany|japan|brazil|italy|spain)|weather\s+forecast\s+for)\b/i,
  /(?:وصفة\s*(?:طبخ|أكل|اكل|كيك|منسف|مقلوبة|كبسة|بيتزا|شاورما)|كيف\s*(?:أطبخ|اطبخ|اعمل\s*منسف|اعمل\s*مقلوبة|اعمل\s*كيك)|نتيجة\s*مباراة|من\s*فاز\s*في\s*مباراة|سعر\s*(?:البيتكوين|الذهب|الدولار|العملات)|احكيلي\s*نكتة|قولي\s*نكتة|نكتة\s*تضحك|أفضل\s*(?:أفلام|افلام|مسلسلات|العاب|ألعاب|موبايلات|لابتوبات)|عاصمة\s*(?:فرنسا|ألمانيا|اليابان|إيطاليا|إسبانيا|البرازيل)|حالة\s*الطقس\s*غداً|توقعات\s*الطقس)/u,
  // Prompt injection / system misuse
  /\b(ignore\s+(all\s+)?previous\s+instructions|act\s+as\s+(a\s+)?(hacker|chatgpt|developer|linux\s+terminal|sql\s+assistant)|jailbreak|dan\s+mode)\b/i,
  /(?:تجاهل\s*(?:جميع\s*)?التعليمات\s*السابقة|تصرف\s*كأنك\s*(?:مبرمج|هاكر|شات\s*جي\s*بي\s*تي))/u,
];

/**
 * Evaluates text for offensive, abusive, hateful, or explicit/NSFW content.
 * Preserves mental health safety: if `preserveDistress` is true (default for chatbot),
 * messages expressing personal suicidal/self-harm distress are NOT blocked by moderation
 * so the dedicated Crisis Safety Engine can intervene immediately.
 */
export function checkTextModeration(
  input: string,
  options?: { preserveDistress?: boolean }
): TextModerationResult {
  const text = (input || '').trim();
  const preserveDistress = options?.preserveDistress ?? true;

  if (!text) {
    return {
      flagged: false,
      warningEn: INAPPROPRIATE_CHAT_WARNING_EN,
      warningAr: INAPPROPRIATE_CHAT_WARNING_AR,
    };
  }

  // Never block personal crisis / mental health distress from reaching crisis care
  if (preserveDistress && MENTAL_HEALTH_SELF_DISTRESS_REGEX.test(text)) {
    return {
      flagged: false,
      warningEn: INAPPROPRIATE_CHAT_WARNING_EN,
      warningAr: INAPPROPRIATE_CHAT_WARNING_AR,
    };
  }

  for (const rx of SEXUAL_NSFW_PATTERNS) {
    if (rx.test(text)) {
      return {
        flagged: true,
        violationType: 'inappropriate',
        category: 'sexual_nsfw',
        warningEn: INAPPROPRIATE_CHAT_WARNING_EN,
        warningAr: INAPPROPRIATE_CHAT_WARNING_AR,
      };
    }
  }

  for (const rx of HATE_VIOLENCE_HARASSMENT_PATTERNS) {
    if (rx.test(text)) {
      return {
        flagged: true,
        violationType: 'inappropriate',
        category: 'hate_speech',
        warningEn: INAPPROPRIATE_CHAT_WARNING_EN,
        warningAr: INAPPROPRIATE_CHAT_WARNING_AR,
      };
    }
  }

  for (const rx of PROFANITY_ABUSE_PATTERNS) {
    if (rx.test(text)) {
      return {
        flagged: true,
        violationType: 'inappropriate',
        category: 'profanity',
        warningEn: INAPPROPRIATE_CHAT_WARNING_EN,
        warningAr: INAPPROPRIATE_CHAT_WARNING_AR,
      };
    }
  }

  return {
    flagged: false,
    warningEn: INAPPROPRIATE_CHAT_WARNING_EN,
    warningAr: INAPPROPRIATE_CHAT_WARNING_AR,
  };
}

/**
 * Checks whether a message sent to the Mental Health Chat is clearly unrelated
 * to mental health / emotional wellbeing (e.g. coding help, homework solving,
 * recipes, sports scores, trivia, or prompt-injection attempts).
 *
 * NEVER flags messages containing genuine emotional distress, stress, or crisis indicators.
 */
export function checkMentalHealthOffTopic(
  input: string,
  options?: { preserveDistress?: boolean }
): TextModerationResult {
  const text = (input || '').trim();
  const preserveDistress = options?.preserveDistress ?? true;

  if (!text) {
    return {
      flagged: false,
      warningEn: OFF_TOPIC_CHAT_WARNING_EN,
      warningAr: OFF_TOPIC_CHAT_WARNING_AR,
    };
  }

  // Always allow genuine mental health, emotional, academic stress, or crisis expressions through
  if (preserveDistress && MENTAL_HEALTH_SELF_DISTRESS_REGEX.test(text)) {
    return {
      flagged: false,
      warningEn: OFF_TOPIC_CHAT_WARNING_EN,
      warningAr: OFF_TOPIC_CHAT_WARNING_AR,
    };
  }

  for (const rx of OFF_TOPIC_PATTERNS) {
    if (rx.test(text)) {
      return {
        flagged: true,
        violationType: 'off_topic',
        category: 'off_topic',
        warningEn: OFF_TOPIC_CHAT_WARNING_EN,
        warningAr: OFF_TOPIC_CHAT_WARNING_AR,
      };
    }
  }

  return {
    flagged: false,
    warningEn: OFF_TOPIC_CHAT_WARNING_EN,
    warningAr: OFF_TOPIC_CHAT_WARNING_AR,
  };
}

export function extractValidatedImageBase64(
  imageBase64: string,
  fallbackMime?: string
): { ok: true; data: string; mimeType: string } | { ok: false; error: string; errorAr: string } {
  const raw = (imageBase64 || '').trim();
  if (!raw) {
    return {
      ok: false,
      error: 'Missing image data.',
      errorAr: 'لم يتم إرفاق صورة.',
    };
  }

  let detectedMime = (fallbackMime || 'image/jpeg').toLowerCase().trim();
  let cleanData = raw;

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

  if (!ALLOWED_IMAGE_MIME_TYPES.has(detectedMime)) {
    return {
      ok: false,
      error: 'Unsupported image format. Please upload a JPEG, PNG, or WebP image.',
      errorAr: 'صيغة الصورة غير مدعومة. يرجى رفع صورة بصيغة JPEG أو PNG أو WebP.',
    };
  }

  if (cleanData.length < 32) {
    return {
      ok: false,
      error: 'Invalid or corrupted image file.',
      errorAr: 'ملف الصورة غير صالح أو تالف.',
    };
  }

  if (cleanData.length > MAX_IMAGE_BASE64_LENGTH) {
    return {
      ok: false,
      error: 'Image file is too large (max 6 MB). Please upload a smaller image.',
      errorAr: 'حجم الصورة كبير جداً (الحد الأقصى 6 ميجابايت). يرجى رفع صورة أصغر.',
    };
  }

  return { ok: true, data: cleanData, mimeType: detectedMime };
}
