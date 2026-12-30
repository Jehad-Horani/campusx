import { describe, expect, test } from 'bun:test';
import {
  checkTextModeration,
  extractValidatedImageBase64,
  MAX_IMAGE_BASE64_LENGTH,
} from '../lib/security/content-moderation';

describe('CampusX Content Moderation & Image Validation', () => {
  test('flags abusive English, Arabic, and Arabizi profanity', () => {
    expect(checkTextModeration('fuck you idiot').flagged).toBe(true);
    expect(checkTextModeration('يا حمار كل خرا').flagged).toBe(true);
    expect(checkTextModeration('kos omak ya kalb').flagged).toBe(true);
    expect(checkTextModeration('send me nudes and porn').flagged).toBe(true);
  });

  test('flags second-person harassment and threats', () => {
    expect(checkTextModeration('go kill yourself').flagged).toBe(true);
    expect(checkTextModeration('روح انتحر احسنلك').flagged).toBe(true);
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
  });

  test('allows normal student questions and university conversation', () => {
    expect(checkTextModeration('مضغوط من الامتحانات ومش عارف أنظم وقتي').flagged).toBe(false);
    expect(checkTextModeration('Where is classroom 7106 in IT faculty?').flagged).toBe(false);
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
