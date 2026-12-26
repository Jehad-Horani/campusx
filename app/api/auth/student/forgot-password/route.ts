import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit } from '@/lib/mental-health/security/rate-limit';
import {
  createPasswordResetToken,
  verifyStudentIdentityForReset,
} from '@/lib/security/student-admin-auth';

const verifyIdentitySchema = z.object({
  universityId: z.string().trim().min(3).max(40),
  email: z.string().trim().email().max(160),
  phoneNumber: z.string().trim().min(7).max(32),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const rl = checkRateLimit(`student_forgot:${ip}`, 6, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: 'Too many verification attempts. Please wait a few minutes before trying again.',
      },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = verifyIdentitySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            'Please enter your University ID, registered email address, and registered phone number.',
        },
        { status: 400 }
      );
    }

    const student = await verifyStudentIdentityForReset(parsed.data);
    if (!student) {
      return NextResponse.json(
        {
          error:
            'Account details could not be verified. Please check your University ID, email, and phone number.',
        },
        { status: 400 }
      );
    }

    // Issue a real single-use 15-minute cryptographic reset token (no external email needed)
    const { rawToken, expiresAt } = await createPasswordResetToken({
      studentId: student.studentId,
      email: student.email,
      ttlMs: 15 * 60 * 1000,
    });

    return NextResponse.json({
      ok: true,
      resetToken: rawToken,
      expiresAt,
      message: 'Account verified. Choose your new password below.',
    });
  } catch {
    return NextResponse.json(
      { error: 'Unable to verify your account right now. Please try again.' },
      { status: 500 }
    );
  }
}
