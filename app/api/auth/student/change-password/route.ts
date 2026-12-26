import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit } from '@/lib/mental-health/security/rate-limit';
import {
  findStudentById,
  findStudentByIdentifier,
  hashPasswordScrypt,
  requirePlatformStudent,
  updateStudentPasswordHash,
  validatePasswordStrength,
  verifyPasswordCompat,
} from '@/lib/security/student-admin-auth';

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
  confirmPassword: z.string().min(8).max(128),
  identifier: z.string().trim().optional(),
});

export async function POST(req: NextRequest) {
  const actor = requirePlatformStudent(req);
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const rlKey = actor ? `change_pwd:${actor.studentId}` : `change_pwd:${ip}`;
  const rl = checkRateLimit(rlKey, 8, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many password change attempts. Please try again shortly.' },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please complete your current password, new password, and confirmation.' },
        { status: 400 }
      );
    }

    const { currentPassword, newPassword, confirmPassword, identifier } = parsed.data;

    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: 'New password and confirmation do not match.' },
        { status: 400 }
      );
    }

    if (currentPassword === newPassword) {
      return NextResponse.json(
        { error: 'Your new password must be different from your current password.' },
        { status: 400 }
      );
    }

    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      return NextResponse.json({ error: strength.error }, { status: 400 });
    }

    // Must authenticate via signed student session token OR verified current password + identifier for hydrated sessions
    if (!actor && !identifier) {
      return NextResponse.json(
        { error: 'Authentication required. Please sign in again to change your password.' },
        { status: 401 }
      );
    }

    const student = actor
      ? await findStudentById(actor.studentId)
      : identifier
      ? await findStudentByIdentifier(identifier)
      : null;

    if (!student) {
      return NextResponse.json(
        { error: 'Student account could not be verified.' },
        { status: 401 }
      );
    }

    const check = verifyPasswordCompat(currentPassword, student.passwordHash);
    const isSeedDemoFallback =
      student.studentId === 'std_demo_202110482' &&
      !student.passwordHash &&
      currentPassword === 'demo123';

    if (!check.valid && !isSeedDemoFallback) {
      return NextResponse.json(
        { error: 'Your current password is incorrect.' },
        { status: 401 }
      );
    }

    const updated = await updateStudentPasswordHash(
      student.studentId,
      hashPasswordScrypt(newPassword)
    );
    if (!updated.ok) {
      return NextResponse.json(
        { error: 'Could not save your new password. Please try again.' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: 'Your password has been updated securely.',
    });
  } catch {
    return NextResponse.json(
      { error: 'Unable to change password right now. Please try again.' },
      { status: 500 }
    );
  }
}
