import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { counselorAuthSchema } from '@/lib/mental-health/validation/schemas';
import {
  hashCounselorPassword,
  issueSignedToken,
  verifyCounselorPassword,
} from '@/lib/mental-health/security/auth';
import { checkRateLimit } from '@/lib/mental-health/security/rate-limit';
import {
  countCounselors,
  createCounselorAccount,
  findCounselorByEmail,
  getStorageMode,
  recordAuditLog,
} from '@/lib/mental-health/db/repository';

function getConfiguredSetupCode(): string | null {
  const code = process.env.COUNSELOR_SETUP_CODE?.trim();
  if (!code || code.includes('REPLACE_WITH_')) return null;
  return code;
}

export async function GET() {
  const total = await countCounselors();
  const setupCodeRequired = Boolean(getConfiguredSetupCode());
  return NextResponse.json({
    needsFirstRunSetup: total === 0,
    setupCodeRequired,
    storageMode: getStorageMode(),
  });
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for') || 'local';
  const rl = checkRateLimit(`counselor_auth:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many login attempts. Please wait a minute and try again.' },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = counselorAuthSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please enter valid counselor credentials (password min 8–10 characters).' },
        { status: 400 }
      );
    }

    if (parsed.data.mode === 'register_first') {
      const existingCount = await countCounselors();
      if (existingCount > 0) {
        return NextResponse.json(
          { error: 'Counselor portal is already initialized. Please sign in instead.' },
          { status: 403 }
        );
      }

      const requiredCode = getConfiguredSetupCode();
      if (requiredCode) {
        const provided = parsed.data.setupCode || '';
        const a = Buffer.from(provided, 'utf8');
        const b = Buffer.from(requiredCode, 'utf8');
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          return NextResponse.json(
            { error: 'Invalid university counselor setup code.' },
            { status: 403 }
          );
        }
      }

      const passwordHash = hashCounselorPassword(parsed.data.password);
      const created = await createCounselorAccount({
        email: parsed.data.email,
        passwordHash,
        fullName: parsed.data.fullName,
        displayTitle: parsed.data.displayTitle,
        specialization: parsed.data.specialization,
        role: 'supervisor',
        officeLocation: parsed.data.officeLocation,
      });

      const issued = issueSignedToken({
        role: created.role,
        counselorId: created.id,
        email: created.email,
        fullName: created.fullName,
      });

      await recordAuditLog({
        actorRole: created.role,
        actorId: created.id,
        action: 'counselor_first_run_registered',
        resourceType: 'counselors',
        resourceId: created.id,
      });

      return NextResponse.json(
        {
          token: issued.token,
          expiresAt: issued.expiresAt,
          counselor: created,
          storageMode: getStorageMode(),
        },
        { status: 201 }
      );
    }

    // Standard counselor login
    const account = await findCounselorByEmail(parsed.data.email);
    if (!account || !account.isActive) {
      return NextResponse.json(
        { error: 'Invalid counselor email or password.' },
        { status: 401 }
      );
    }

    const ok = verifyCounselorPassword(parsed.data.password, account.passwordHash);
    if (!ok) {
      return NextResponse.json(
        { error: 'Invalid counselor email or password.' },
        { status: 401 }
      );
    }

    const issued = issueSignedToken({
      role: account.role,
      counselorId: account.id,
      email: account.email,
      fullName: account.fullName,
    });

    await recordAuditLog({
      actorRole: account.role,
      actorId: account.id,
      action: 'counselor_signed_in',
      resourceType: 'auth_session',
    });

    const { passwordHash: _omit, ...publicCounselor } = account;
    void _omit;

    return NextResponse.json({
      token: issued.token,
      expiresAt: issued.expiresAt,
      counselor: publicCounselor,
      storageMode: getStorageMode(),
    });
  } catch {
    return NextResponse.json(
      { error: 'Counselor authentication failed.' },
      { status: 500 }
    );
  }
}
