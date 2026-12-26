import crypto from 'node:crypto';

export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
  tag: string;
}

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

let ephemeralDevKey: Buffer | null = null;

function resolveEncryptionKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY?.trim();

  if (raw && !raw.includes('REPLACE_WITH_')) {
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      return Buffer.from(raw, 'hex');
    }
    return crypto.createHash('sha256').update(raw).digest();
  }

  const isProd = process.env.NODE_ENV === 'production' && process.env.APP_ENV === 'production';
  if (isProd) {
    throw new Error('ENCRYPTION_KEY environment variable is required in production.');
  }

  // Deterministic preview/dev derivation scoped only to local/sandbox process so reloads stay readable
  const seed = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.GEMINI_API_KEY || 'campusx-mh-dev-only-key';
  if (!ephemeralDevKey) {
    ephemeralDevKey = crypto.createHash('sha256').update(`campusx-mh-aes256:${seed}`).digest();
  }
  return ephemeralDevKey;
}

export function isEncryptionKeyConfigured(): boolean {
  const raw = process.env.ENCRYPTION_KEY?.trim();
  return Boolean(raw && !raw.includes('REPLACE_WITH_') && raw.length >= 32);
}

export function encryptSensitiveText(plaintext: string): EncryptedPayload {
  const key = resolveEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
  };
}

export function decryptSensitiveText(payload: EncryptedPayload): string {
  const key = resolveEncryptionKey();
  const iv = Buffer.from(payload.iv, 'base64');
  const tag = Buffer.from(payload.tag, 'base64');
  const ciphertext = Buffer.from(payload.ciphertext, 'base64');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}
