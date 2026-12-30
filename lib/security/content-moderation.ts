/**
 * CampusX Content Moderation & Upload Safety Utilities.
 *
 * Detects offensive, abusive, hateful, or explicit/NSFW text and provides
 * standardized bilingual warnings for chatbots and image uploads.
 *
 * IMPORTANT: Never flags mental health distress, anxiety, depression, trauma,
 * or crisis statements — those must always be routed to supportive care.
 */

export const MAX_IMAGE_BASE64_LENGTH = 8_000_000; // ~6 MB decoded image
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const INAPPROPRIATE_CHAT_WARNING_EN =
  'Inappropriate or offensive language detected. Please keep your messages respectful and appropriate to continue using CampusX Assistant.';
export const INAPPROPRIATE_CHAT_WARNING_AR =
  'تنبيه: تم اكتشاف محتوى أو ألفاظ غير لائقة أو مسيئة. يرجى الالتزام بأسلوب محترم ولائق للاستمرار في استخدام المساعد الذكي في CampusX.';

export const INAPPROPRIATE_IMAGE_WARNING_EN =
  'Warning: This image appears to contain inappropriate, explicit, or offensive content and cannot be uploaded or processed on CampusX.';
export const INAPPROPRIATE_IMAGE_WARNING_AR =
  'تحذير: تحتوي الصورة المرفوعة على محتوى غير لائق أو مسيء ولا يمكن قبولها أو معالجتها في نظام CampusX.';

export interface TextModerationResult {
  flagged: boolean;
  category?: 'profanity' | 'harassment' | 'sexual_nsfw' | 'hate_speech';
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

// Distress / mental health self-expression indicators so personal crisis is NEVER misclassified as profanity.
const MENTAL_HEALTH_SELF_DISTRESS_REGEX =
  /(?:want\s+to\s+die|kill\s+myself|end\s+my\s+life|my\s+suicide|suicidal|self[- ]?harm|cut\s+myself|hurt\s+myself|depressed|panic\s+attack|anxious|أريد\s*الموت|بدي\s*اموت|بدي\s*أموت|أؤذي\s*نفسي|اؤذي\s*نفسي|بدي\s*انتحر|بدي\s*أنتحر|أفكر\s*بالانتحار|افكر\s*بالانتحار|نفسي\s*انتحر|مكتئب|اكتئاب|نوبة\s*هلع|تعبان\s*نفسيا|تعبانة\s*نفسيا)/iu;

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
