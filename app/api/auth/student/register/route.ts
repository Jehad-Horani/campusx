import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit } from '@/lib/mental-health/security/rate-limit';
import {
  hashPasswordScrypt,
  issuePlatformToken,
  registerStudentAccount,
  stripStudentSecret,
  validatePasswordStrength,
} from '@/lib/security/student-admin-auth';
import { Student } from '@/types/campusx';

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  universityId: z.string().trim().min(4).max(32),
  email: z.string().trim().email().max(160),
  phoneNumber: z.string().trim().min(6).max(32),
  faculty: z.string().trim().min(2).max(140),
  major: z.string().trim().min(2).max(120),
  academicYear: z.number().int().min(1).max(6),
  password: z.string().min(8).max(128),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const rl = checkRateLimit(`student_register:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many registration attempts. Please try again shortly.' },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = registerSchema.safeParse({
      ...body,
      academicYear: Number(body?.academicYear || 1),
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please complete all required fields with valid information.' },
        { status: 400 }
      );
    }

    const pwdCheck = validatePasswordStrength(parsed.data.password);
    if (!pwdCheck.valid) {
      return NextResponse.json({ error: pwdCheck.error }, { status: 400 });
    }

    const nowId = `std_${Date.now()}`;
    const newStudent: Student = {
      userId: nowId,
      studentId: nowId,
      universityId: parsed.data.universityId,
      fullName: parsed.data.fullName,
      email: parsed.data.email.toLowerCase(),
      phoneNumber: parsed.data.phoneNumber,
      role: 'student',
      faculty: parsed.data.faculty,
      major: parsed.data.major,
      academicYear: parsed.data.academicYear,
      onboardingCompleted: false,
      status: 'active',
      passwordHash: hashPasswordScrypt(parsed.data.password),
      createdAt: new Date().toISOString().split('T')[0],
    };

    const saved = await registerStudentAccount(newStudent);
    if (!saved.ok) {
      return NextResponse.json(
        { error: saved.error || 'Could not create student account.' },
        { status: 409 }
      );
    }

    const { token, expiresAt } = issuePlatformToken({
      role: 'student',
      studentId: newStudent.studentId,
      universityId: newStudent.universityId,
      email: newStudent.email,
      fullName: newStudent.fullName,
    });

    return NextResponse.json({
      token,
      expiresAt,
      student: stripStudentSecret(newStudent),
    });
  } catch {
    return NextResponse.json(
      { error: 'Unable to create student account right now.' },
      { status: 500 }
    );
  }
}
