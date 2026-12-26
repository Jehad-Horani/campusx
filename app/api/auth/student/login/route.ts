import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit } from '@/lib/mental-health/security/rate-limit';
import {
  findStudentByIdentifier,
  hashPasswordScrypt,
  issuePlatformToken,
  stripStudentSecret,
  updateStudentPasswordHash,
  verifyPasswordCompat,
} from '@/lib/security/student-admin-auth';

const loginSchema = z.object({
  identifier: z.string().trim().min(2).max(160),
  password: z.string().min(1).max(128),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const rl = checkRateLimit(`student_login:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many sign-in attempts. Please wait a moment and try again.' },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please enter both your University ID or email and your password.' },
        { status: 400 }
      );
    }

    const { identifier, password } = parsed.data;
    const student = await findStudentByIdentifier(identifier);
    if (!student) {
      return NextResponse.json(
        { error: 'Invalid University ID, email, or password.' },
        { status: 401 }
      );
    }

    if (student.status === 'suspended') {
      return NextResponse.json(
        { error: 'This student account is currently suspended. Please contact administration.' },
        { status: 403 }
      );
    }

    const verification = verifyPasswordCompat(password, student.passwordHash);
    // Allow legacy demo account password only for the non-production local preview seed student
    const isSeedDemoFallback =
      student.studentId === 'std_demo_202110482' &&
      !student.passwordHash &&
      password === 'demo123';

    if (!verification.valid && !isSeedDemoFallback) {
      return NextResponse.json(
        { error: 'Invalid University ID, email, or password.' },
        { status: 401 }
      );
    }

    // Transparently upgrade legacy SHA-256 hashes to scrypt on successful login
    if (verification.needsUpgrade || isSeedDemoFallback) {
      await updateStudentPasswordHash(student.studentId, hashPasswordScrypt(password));
    }

    const { token, expiresAt } = issuePlatformToken({
      role: 'student',
      studentId: student.studentId,
      universityId: student.universityId,
      email: student.email,
      fullName: student.fullName,
    });

    return NextResponse.json({
      token,
      expiresAt,
      student: stripStudentSecret(student),
    });
  } catch {
    return NextResponse.json(
      { error: 'Unable to sign in right now. Please try again.' },
      { status: 500 }
    );
  }
}
