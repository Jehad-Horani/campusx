import { NextRequest, NextResponse } from 'next/server';
import { studentSessionAuthSchema } from '@/lib/mental-health/validation/schemas';
import { issueSignedToken } from '@/lib/mental-health/security/auth';
import { checkRateLimit } from '@/lib/mental-health/security/rate-limit';
import {
  cacheStudentContactMeta,
  getStorageMode,
  recordAuditLog,
  verifyStudentIdentityInDb,
} from '@/lib/mental-health/db/repository';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for') || 'local';
    const rl = checkRateLimit(`mh_student_auth:${ip}`, 30, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many authentication attempts. Please wait a moment.' },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = studentSessionAuthSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid student session credentials.' },
        { status: 400 }
      );
    }

    const { studentId, universityId, email, fullName, faculty, phoneNumber } = parsed.data;
    const verification = await verifyStudentIdentityInDb(studentId, universityId, email);
    if (!verification.verified) {
      return NextResponse.json(
        { error: 'Student identity could not be verified.' },
        { status: 401 }
      );
    }

    const resolvedName = verification.fullName || fullName || 'CampusX Student';
    cacheStudentContactMeta(studentId, {
      fullName: resolvedName,
      universityId,
      email,
      phoneNumber: verification.phoneNumber || phoneNumber || '',
      faculty: verification.faculty || faculty || '',
    });

    const issued = issueSignedToken({
      role: 'student',
      studentId,
      universityId,
      email,
      fullName: resolvedName,
    });

    await recordAuditLog({
      actorRole: 'student',
      actorId: studentId,
      action: 'mental_health_session_token_issued',
      resourceType: 'auth_session',
      metadata: { storageMode: getStorageMode() },
    });

    return NextResponse.json({
      token: issued.token,
      expiresAt: issued.expiresAt,
      storageMode: getStorageMode(),
    });
  } catch {
    return NextResponse.json(
      { error: 'Failed to establish secure mental health session.' },
      { status: 500 }
    );
  }
}
