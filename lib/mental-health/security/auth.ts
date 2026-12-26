import crypto from 'node:crypto';
import { NextRequest } from 'next/server';

export type VerifiedActor =
  | {
      role: 'student';
      studentId: string;
      universityId: string;
      email: string;
      fullName: string;
      consentVersion?: string;
      consentAcceptedAt?: string;
      allowLongTermSummary?: boolean;
      exp: number;
    }
  | {
      role: 'counselor' | 'supervisor';
      counselorId: string;
      email: string;
      fullName: string;
      exp: number;
    };

const TOKEN_TTL_SECONDS = 60 * 60 * 12; // 12 hours

function resolveSigningSecret(): string {
  const raw = process.env.MH_SESSION_SECRET?.trim();
  if (raw && !raw.includes('REPLACE_WITH_') && raw.length >= 24) {
    return raw;
  }
  const fallback =
    process.env.ENCRYPTION_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.GEMINI_API_KEY ||
    'campusx-mh-dev-session-signing-secret';
  return crypto.createHash('sha256').update(`campusx-mh-token:${fallback}`).digest('hex');
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac('sha256', resolveSigningSecret())
    .update(encodedPayload)
    .digest('base64url');
}

export function issueSignedToken(
  payload:
    | Omit<Extract<VerifiedActor, { role: 'student' }>, 'exp'>
    | Omit<Extract<VerifiedActor, { role: 'counselor' | 'supervisor' }>, 'exp'>
): { token: string; expiresAt: string } {
  const exp = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
  const fullPayload = { ...payload, exp };
  const encoded = base64UrlEncode(JSON.stringify(fullPayload));
  const sig = signPayload(encoded);
  return {
    token: `${encoded}.${sig}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function verifySignedToken(token: string | null | undefined): VerifiedActor | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = signPayload(encoded);
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encoded)) as VerifiedActor;
    if (!parsed || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (parsed.role === 'student' && typeof parsed.studentId === 'string') {
      return parsed;
    }
    if (
      (parsed.role === 'counselor' || parsed.role === 'supervisor') &&
      typeof parsed.counselorId === 'string'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function extractBearerToken(req: NextRequest): string | null {
  const header = req.headers.get('authorization');
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export function requireStudentActor(
  req: NextRequest
): Extract<VerifiedActor, { role: 'student' }> | null {
  const token = extractBearerToken(req);
  const actor = verifySignedToken(token);
  if (!actor || actor.role !== 'student') return null;
  return actor;
}

export function requireCounselorActor(
  req: NextRequest
): Extract<VerifiedActor, { role: 'counselor' | 'supervisor' }> | null {
  const token = extractBearerToken(req);
  const actor = verifySignedToken(token);
  if (!actor || (actor.role !== 'counselor' && actor.role !== 'supervisor')) {
    return null;
  }
  return actor;
}

export function hashCounselorPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyCounselorPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, storedHex] = parts;
  if (!salt || !storedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}
