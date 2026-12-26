import crypto from 'node:crypto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';
import { INITIAL_ADMIN_ACCOUNTS, INITIAL_STUDENTS_DIRECTORY } from '@/lib/mock-data';
import { AdminAccount, Student } from '@/types/campusx';

const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes

export type PlatformRoleActor =
  | {
      role: 'student';
      studentId: string;
      universityId: string;
      email: string;
      fullName: string;
      exp: number;
    }
  | {
      role: 'admin';
      adminId: string;
      username: string;
      fullName: string;
      department: string;
      exp: number;
    };

export interface PasswordValidationResult {
  valid: boolean;
  error?: string;
}

export function validatePasswordStrength(password: string): PasswordValidationResult {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  if (password.length > 128) {
    return { valid: false, error: 'Password must not exceed 128 characters.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, error: 'Password must include at least one uppercase letter.' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, error: 'Password must include at least one lowercase letter.' };
  }
  if (!/\d/.test(password)) {
    return { valid: false, error: 'Password must include at least one number.' };
  }
  return { valid: true };
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function hashPasswordLegacySha256(password: string): string {
  return crypto.createHash('sha256').update(password).digest('hex');
}

export function verifyPasswordCompat(
  password: string,
  storedHash: string | null | undefined
): { valid: boolean; needsUpgrade: boolean } {
  if (!storedHash || typeof storedHash !== 'string' || !password) {
    return { valid: false, needsUpgrade: false };
  }

  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return { valid: false, needsUpgrade: false };
    const [, salt, storedHex] = parts;
    if (!salt || !storedHex) return { valid: false, needsUpgrade: false };
    try {
      const derived = crypto.scryptSync(password, salt, 64);
      const storedBuf = Buffer.from(storedHex, 'hex');
      if (derived.length !== storedBuf.length) {
        return { valid: false, needsUpgrade: false };
      }
      return { valid: crypto.timingSafeEqual(derived, storedBuf), needsUpgrade: false };
    } catch {
      return { valid: false, needsUpgrade: false };
    }
  }

  // Backward compatibility with existing SHA-256 hex hashes in Supabase
  if (/^[a-f0-9]{64}$/i.test(storedHash)) {
    const legacy = Buffer.from(hashPasswordLegacySha256(password), 'hex');
    const stored = Buffer.from(storedHash, 'hex');
    if (legacy.length === stored.length && crypto.timingSafeEqual(legacy, stored)) {
      return { valid: true, needsUpgrade: true };
    }
  }

  return { valid: false, needsUpgrade: false };
}

function resolvePlatformSigningSecret(): string {
  const raw = process.env.MH_SESSION_SECRET?.trim();
  if (raw && !raw.includes('REPLACE_WITH_') && raw.length >= 24) {
    return `campusx-platform:${raw}`;
  }
  const fallback =
    process.env.ENCRYPTION_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.GEMINI_API_KEY ||
    'campusx-platform-dev-signing-secret';
  return crypto.createHash('sha256').update(`campusx-platform-token:${fallback}`).digest('hex');
}

function signSegment(encodedPayload: string): string {
  return crypto
    .createHmac('sha256', resolvePlatformSigningSecret())
    .update(encodedPayload)
    .digest('base64url');
}

export function issuePlatformToken(
  payload:
    | Omit<Extract<PlatformRoleActor, { role: 'student' }>, 'exp'>
    | Omit<Extract<PlatformRoleActor, { role: 'admin' }>, 'exp'>
): { token: string; expiresAt: string } {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const fullPayload = { ...payload, exp };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = signSegment(encoded);
  return {
    token: `${encoded}.${sig}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function verifyPlatformToken(token: string | null | undefined): PlatformRoleActor | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = signSegment(encoded);
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as PlatformRoleActor;
    if (!parsed || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    if (parsed.role === 'student' && typeof parsed.studentId === 'string') return parsed;
    if (parsed.role === 'admin' && typeof parsed.adminId === 'string') return parsed;
    return null;
  } catch {
    return null;
  }
}

export function extractBearerFromRequest(req: NextRequest): string | null {
  const header = req.headers.get('authorization');
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export function requirePlatformStudent(
  req: NextRequest
): Extract<PlatformRoleActor, { role: 'student' }> | null {
  const actor = verifyPlatformToken(extractBearerFromRequest(req));
  if (!actor || actor.role !== 'student') return null;
  return actor;
}

export function requirePlatformAdmin(
  req: NextRequest
): Extract<PlatformRoleActor, { role: 'admin' }> | null {
  const actor = verifyPlatformToken(extractBearerFromRequest(req));
  if (!actor || actor.role !== 'admin') return null;
  return actor;
}

// --- Server-Side Supabase Clients ---

let cachedServiceClient: SupabaseClient | null = null;
let cachedAnonServerClient: SupabaseClient | null = null;

export function getServerServiceSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (
    !url ||
    !serviceKey ||
    url.includes('YOUR_PROJECT_ID') ||
    serviceKey.includes('YOUR_SUPABASE_')
  ) {
    return null;
  }
  if (!cachedServiceClient) {
    cachedServiceClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cachedServiceClient;
}

export function getServerPublicSupabase(): SupabaseClient | null {
  const service = getServerServiceSupabase();
  if (service) return service;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey || url.includes('YOUR_PROJECT_ID') || anonKey.includes('YOUR_SUPABASE_')) {
    return null;
  }
  if (!cachedAnonServerClient) {
    cachedAnonServerClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cachedAnonServerClient;
}

// --- Server In-Memory Preview Fallback Store (used only when Supabase isn't configured) ---

interface MemoryResetTokenRecord {
  id: string;
  studentId: string;
  email: string;
  tokenHash: string;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

interface PlatformMemoryState {
  students: Map<string, Student>;
  admins: Map<string, AdminAccount>;
  resetTokens: Map<string, MemoryResetTokenRecord>;
}

const globalForPlatformAuth = globalThis as typeof globalThis & {
  __campusxPlatformAuthMem?: PlatformMemoryState;
};

function getPlatformMemory(): PlatformMemoryState {
  if (!globalForPlatformAuth.__campusxPlatformAuthMem) {
    const students = new Map<string, Student>();
    for (const s of INITIAL_STUDENTS_DIRECTORY) {
      students.set(s.studentId, {
        ...s,
        passwordHash: s.passwordHash || hashPasswordScrypt('DemoPass123'),
      });
    }

    const admins = new Map<string, AdminAccount>();
    for (const a of INITIAL_ADMIN_ACCOUNTS) {
      const accessOverride = process.env.ADMIN_ACCESS_CODE?.trim();
      admins.set(a.id, {
        ...a,
        passwordHash:
          accessOverride && !accessOverride.includes('REPLACE_WITH_')
            ? hashPasswordScrypt(accessOverride)
            : a.passwordHash,
      });
    }

    globalForPlatformAuth.__campusxPlatformAuthMem = {
      students,
      admins,
      resetTokens: new Map<string, MemoryResetTokenRecord>(),
    };
  }
  return globalForPlatformAuth.__campusxPlatformAuthMem;
}

export function mapSupabaseStudentRow(row: Record<string, unknown>): Student {
  return {
    userId: String(row.id),
    studentId: String(row.id),
    universityId: String(row.university_id || ''),
    fullName: String(row.full_name || ''),
    email: String(row.email || ''),
    phoneNumber: String(row.phone_number || ''),
    role: 'student',
    faculty: String(row.faculty || ''),
    major: String(row.major || ''),
    academicYear: Number(row.academic_year || 1),
    onboardingCompleted: Boolean(row.onboarding_completed),
    status: (row.status === 'suspended' ? 'suspended' : 'active') as 'active' | 'suspended',
    passwordHash: typeof row.password_hash === 'string' ? row.password_hash : undefined,
    createdAt: typeof row.created_at === 'string' ? row.created_at : undefined,
  };
}

export function stripStudentSecret(student: Student): Student {
  const copy = { ...student };
  delete copy.passwordHash;
  return copy;
}

export async function findStudentByIdentifier(identifier: string): Promise<Student | null> {
  const cleanEmail = identifier.trim().toLowerCase();
  const cleanId = identifier.trim();

  const supabase = getServerPublicSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from('students')
      .select('*')
      .or(`email.eq.${cleanEmail},university_id.eq.${cleanId}`)
      .limit(1);

    if (!error && data && data.length > 0) {
      return mapSupabaseStudentRow(data[0] as Record<string, unknown>);
    }
  }

  const mem = getPlatformMemory();
  for (const s of mem.students.values()) {
    if (s.email.toLowerCase() === cleanEmail || s.universityId === cleanId) {
      return { ...s };
    }
  }
  return null;
}

export async function findStudentById(studentId: string): Promise<Student | null> {
  const supabase = getServerPublicSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from('students')
      .select('*')
      .eq('id', studentId)
      .limit(1);

    if (!error && data && data.length > 0) {
      return mapSupabaseStudentRow(data[0] as Record<string, unknown>);
    }
  }

  const mem = getPlatformMemory();
  const found = mem.students.get(studentId);
  return found ? { ...found } : null;
}

export async function findStudentByEmail(email: string): Promise<Student | null> {
  const cleanEmail = email.trim().toLowerCase();
  const supabase = getServerPublicSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from('students')
      .select('*')
      .ilike('email', cleanEmail)
      .limit(1);
    if (!error && data && data.length > 0) {
      return mapSupabaseStudentRow(data[0] as Record<string, unknown>);
    }
  }

  const mem = getPlatformMemory();
  for (const s of mem.students.values()) {
    if (s.email.toLowerCase() === cleanEmail) {
      return { ...s };
    }
  }
  return null;
}

export async function updateStudentPasswordHash(
  studentId: string,
  newScryptHash: string
): Promise<{ ok: boolean; error?: string }> {
  const supabase = getServerPublicSupabase();
  if (supabase) {
    const { error } = await supabase
      .from('students')
      .update({ password_hash: newScryptHash })
      .eq('id', studentId);

    if (error) {
      return { ok: false, error: error.message };
    }
  }

  const mem = getPlatformMemory();
  const existing = mem.students.get(studentId);
  if (existing) {
    mem.students.set(studentId, { ...existing, passwordHash: newScryptHash });
  }
  return { ok: true };
}

export async function registerStudentAccount(student: Student): Promise<{ ok: boolean; error?: string }> {
  const supabase = getServerPublicSupabase();
  if (supabase) {
    const { data: existing } = await supabase
      .from('students')
      .select('id')
      .or(`email.eq.${student.email},university_id.eq.${student.universityId}`)
      .limit(1);

    if (existing && existing.length > 0) {
      return { ok: false, error: 'Email or University ID is already registered.' };
    }

    const { error } = await supabase.from('students').insert({
      id: student.studentId,
      university_id: student.universityId,
      full_name: student.fullName,
      email: student.email,
      phone_number: student.phoneNumber,
      faculty: student.faculty,
      major: student.major,
      academic_year: student.academicYear,
      password_hash: student.passwordHash,
      onboarding_completed: false,
      status: 'active',
    });

    if (error) {
      return { ok: false, error: error.message };
    }
  } else {
    const mem = getPlatformMemory();
    for (const s of mem.students.values()) {
      if (s.email.toLowerCase() === student.email || s.universityId === student.universityId) {
        return { ok: false, error: 'Email or University ID is already registered.' };
      }
    }
    mem.students.set(student.studentId, student);
  }

  return { ok: true };
}

// --- Password Reset Token Repository ---

export function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function createPasswordResetToken(params: {
  studentId: string;
  email: string;
  ttlMs?: number;
}): Promise<{ rawToken: string; expiresAt: string }> {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = new Date(Date.now() + (params.ttlMs ?? RESET_TOKEN_TTL_MS)).toISOString();
  const createdAt = new Date().toISOString();

  const serviceSb = getServerServiceSupabase();
  if (serviceSb) {
    const { error } = await serviceSb.from('student_password_resets').insert({
      student_id: params.studentId,
      email: params.email.toLowerCase(),
      token_hash: tokenHash,
      expires_at: expiresAt,
    });
    if (!error) {
      return { rawToken, expiresAt };
    }
  }

  // Fallback to server memory when service-role or reset table is not yet provisioned
  const mem = getPlatformMemory();
  mem.resetTokens.set(tokenHash, {
    id: crypto.randomUUID(),
    studentId: params.studentId,
    email: params.email.toLowerCase(),
    tokenHash,
    expiresAt,
    usedAt: null,
    createdAt,
  });

  return { rawToken, expiresAt };
}

export async function verifyPasswordResetToken(rawToken: string): Promise<{
  valid: boolean;
  reason?: 'invalid' | 'expired' | 'used';
  record?: { id: string; studentId: string; email: string; tokenHash: string; source: 'supabase' | 'memory' };
}> {
  if (!rawToken || rawToken.length < 32) {
    return { valid: false, reason: 'invalid' };
  }
  const tokenHash = hashResetToken(rawToken);

  const serviceSb = getServerServiceSupabase();
  if (serviceSb) {
    const { data, error } = await serviceSb
      .from('student_password_resets')
      .select('id, student_id, email, token_hash, expires_at, used_at')
      .eq('token_hash', tokenHash)
      .limit(1);

    if (!error && data && data.length > 0) {
      const row = data[0];
      if (row.used_at) return { valid: false, reason: 'used' };
      if (new Date(row.expires_at).getTime() <= Date.now()) {
        return { valid: false, reason: 'expired' };
      }
      return {
        valid: true,
        record: {
          id: String(row.id),
          studentId: String(row.student_id),
          email: String(row.email),
          tokenHash: String(row.token_hash),
          source: 'supabase',
        },
      };
    }
  }

  const mem = getPlatformMemory();
  const memRec = mem.resetTokens.get(tokenHash);
  if (!memRec) return { valid: false, reason: 'invalid' };
  if (memRec.usedAt) return { valid: false, reason: 'used' };
  if (new Date(memRec.expiresAt).getTime() <= Date.now()) {
    return { valid: false, reason: 'expired' };
  }
  return {
    valid: true,
    record: {
      id: memRec.id,
      studentId: memRec.studentId,
      email: memRec.email,
      tokenHash: memRec.tokenHash,
      source: 'memory',
    },
  };
}

export async function markResetTokenUsed(tokenHash: string, source: 'supabase' | 'memory'): Promise<void> {
  const nowIso = new Date().toISOString();
  if (source === 'supabase') {
    const serviceSb = getServerServiceSupabase();
    if (serviceSb) {
      await serviceSb
        .from('student_password_resets')
        .update({ used_at: nowIso })
        .eq('token_hash', tokenHash);
    }
  }
  const mem = getPlatformMemory();
  const existing = mem.resetTokens.get(tokenHash);
  if (existing) {
    mem.resetTokens.set(tokenHash, { ...existing, usedAt: nowIso });
  }
}

// --- Direct Identity Verification for Email-Free Password Reset ---

export function normalizePhoneForCompare(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  // Normalize Jordan local (079xxxxxxx) and international (+96279xxxxxxx) formats to last 9 digits
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

export async function verifyStudentIdentityForReset(params: {
  universityId: string;
  email: string;
  phoneNumber: string;
}): Promise<Student | null> {
  const cleanUniversityId = params.universityId.trim();
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanPhone = normalizePhoneForCompare(params.phoneNumber);

  if (!cleanUniversityId || !cleanEmail || cleanPhone.length < 7) {
    return null;
  }

  const student = await findStudentByEmail(cleanEmail);
  if (!student || student.status === 'suspended') {
    return null;
  }

  const idMatches = student.universityId.trim().toLowerCase() === cleanUniversityId.toLowerCase();
  const storedPhone = normalizePhoneForCompare(student.phoneNumber || '');
  const phoneMatches = storedPhone.length >= 7 && storedPhone === cleanPhone;

  if (!idMatches || !phoneMatches) {
    return null;
  }

  return student;
}

// --- Admin Accounts Server Repository ---

export async function findAdminByUsername(username: string): Promise<AdminAccount | null> {
  const cleanUser = username.trim();
  const supabase = getServerPublicSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from('admin_accounts')
      .select('*')
      .eq('username', cleanUser)
      .limit(1);

    if (!error && data && data.length > 0) {
      const row = data[0];
      return {
        id: String(row.id),
        username: String(row.username),
        passwordHash: String(row.password_hash || ''),
        fullName: String(row.full_name || row.username),
        department: String(row.department || 'Administration'),
        createdAt: String(row.created_at || ''),
      };
    }
  }

  const mem = getPlatformMemory();
  for (const a of mem.admins.values()) {
    if (a.username.toLowerCase() === cleanUser.toLowerCase()) {
      return { ...a };
    }
  }
  return null;
}

export async function updateAdminPasswordHash(adminId: string, newScryptHash: string): Promise<void> {
  const supabase = getServerPublicSupabase();
  if (supabase) {
    await supabase.from('admin_accounts').update({ password_hash: newScryptHash }).eq('id', adminId);
  }
  const mem = getPlatformMemory();
  const existing = mem.admins.get(adminId);
  if (existing) {
    mem.admins.set(adminId, { ...existing, passwordHash: newScryptHash });
  }
}

export async function listServerAdmins(): Promise<Omit<AdminAccount, 'passwordHash'>[]> {
  const supabase = getServerPublicSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from('admin_accounts')
      .select('id, username, full_name, department, created_at')
      .order('created_at', { ascending: true });
    if (!error && data) {
      return data.map((row) => ({
        id: String(row.id),
        username: String(row.username),
        fullName: String(row.full_name || row.username),
        department: String(row.department || 'Administration'),
        createdAt: String(row.created_at || ''),
      }));
    }
  }

  const mem = getPlatformMemory();
  return Array.from(mem.admins.values()).map(({ passwordHash: _h, ...rest }) => rest);
}

export async function createServerAdmin(data: {
  username: string;
  password: string;
  fullName: string;
  department: string;
}): Promise<{ ok: boolean; admin?: Omit<AdminAccount, 'passwordHash'>; error?: string }> {
  const cleanUser = data.username.trim();
  const existing = await findAdminByUsername(cleanUser);
  if (existing) {
    return { ok: false, error: 'Username already exists.' };
  }

  const newAdm: AdminAccount = {
    id: `adm_${Date.now()}`,
    username: cleanUser,
    passwordHash: hashPasswordScrypt(data.password),
    fullName: data.fullName.trim() || cleanUser,
    department: data.department.trim() || 'System Administration',
    createdAt: new Date().toISOString().split('T')[0],
  };

  const supabase = getServerPublicSupabase();
  if (supabase) {
    const { error } = await supabase.from('admin_accounts').insert({
      id: newAdm.id,
      username: newAdm.username,
      password_hash: newAdm.passwordHash,
      full_name: newAdm.fullName,
      department: newAdm.department,
    });
    if (error) return { ok: false, error: error.message };
  }

  const mem = getPlatformMemory();
  mem.admins.set(newAdm.id, newAdm);
  const { passwordHash: _h, ...safeAdmin } = newAdm;
  return { ok: true, admin: safeAdmin };
}

export async function deleteServerAdmin(adminId: string): Promise<{ ok: boolean; error?: string }> {
  const all = await listServerAdmins();
  if (all.length <= 1) {
    return { ok: false, error: 'Cannot remove the last admin account in the system.' };
  }
  const supabase = getServerPublicSupabase();
  if (supabase) {
    const { error } = await supabase.from('admin_accounts').delete().eq('id', adminId);
    if (error) return { ok: false, error: error.message };
  }
  const mem = getPlatformMemory();
  mem.admins.delete(adminId);
  return { ok: true };
}
