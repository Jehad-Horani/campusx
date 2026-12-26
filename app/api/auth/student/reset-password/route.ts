import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit } from '@/lib/mental-health/security/rate-limit';
import {
  hashPasswordScrypt,
  markResetTokenUsed,
  updateStudentPasswordHash,
  validatePasswordStrength,
  verifyPasswordResetToken,
} from '@/lib/security/student-admin-auth';

const resetSchema = z.object({
  token: z.string().trim().min(32).max(256),
  newPassword: z.string().min(8).max(128),
  confirmPassword: z.string().min(8).max(128),
});

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token')?.trim() || '';
  const check = await verifyPasswordResetToken(token);
  if (!check.valid) {
    return NextResponse.json(
      {
        valid: false,
        reason: check.reason || 'invalid',
        error:
          check.reason === 'expired'
            ? 'This password reset link has expired. Please request a new reset link.'
            : check.reason === 'used'
            ? 'This password reset link has already been used. Please request a new one if needed.'
            : 'This password reset link is invalid.',
      },
      { status: 400 }
    );
  }

  return NextResponse.json({ valid: true });
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const rl = checkRateLimit(`student_reset:${ip}`, 10, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many reset attempts. Please wait a few minutes and try again.' },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = resetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please provide a valid reset link token and matching new passwords.' },
        { status: 400 }
      );
    }

    const { token, newPassword, confirmPassword } = parsed.data;
    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: 'New password and confirmation password do not match.' },
        { status: 400 }
      );
    }

    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      return NextResponse.json({ error: strength.error }, { status: 400 });
    }

    const verification = await verifyPasswordResetToken(token);
    if (!verification.valid || !verification.record) {
      return NextResponse.json(
        {
          error:
            verification.reason === 'expired'
              ? 'This password reset link has expired. Please request a new reset link.'
              : verification.reason === 'used'
              ? 'This password reset link has already been used.'
              : 'This password reset link is invalid.',
          reason: verification.reason || 'invalid',
        },
        { status: 400 }
      );
    }

    const updated = await updateStudentPasswordHash(
      verification.record.studentId,
      hashPasswordScrypt(newPassword)
    );
    if (!updated.ok) {
      return NextResponse.json(
        { error: 'Could not update your password right now. Please try again.' },
        { status: 500 }
      );
    }

    await markResetTokenUsed(verification.record.tokenHash, verification.record.source);

    return NextResponse.json({
      ok: true,
      message: 'Your password has been reset successfully. You can now sign in with your new password.',
    });
  } catch {
    return NextResponse.json(
      { error: 'Unable to reset password right now. Please try again.' },
      { status: 500 }
    );
  }
}
