import { NextRequest, NextResponse } from 'next/server';
import { counselorAuthSchema } from '@/lib/mental-health/validation/schemas';
import {
  issueSignedToken,
  verifyCounselorPassword,
} from '@/lib/mental-health/security/auth';
import { checkRateLimit } from '@/lib/mental-health/security/rate-limit';
import {
  findCounselorByEmail,
  getStorageMode,
  recordAuditLog,
} from '@/lib/mental-health/db/repository';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

export async function GET() {
  return NextResponse.json(
    {
      loginOnly: true,
      storageMode: getStorageMode(),
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for') || 'local';
  const rl = checkRateLimit(`counselor_auth:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: 'Too many sign-in attempts. Please wait a minute and try again.',
        errorAr: 'محاولات تسجيل دخول كثيرة. يرجى الانتظار دقيقة ثم المحاولة مجدداً.',
      },
      { status: 429, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body = await req.json();

    // Counselor self-registration is strictly disabled; accounts are managed exclusively in /admin.
    if (body && typeof body.mode === 'string' && body.mode !== 'login') {
      return NextResponse.json(
        {
          error:
            'Counselor self-registration is disabled. Accounts are created and managed by CampusX Administration.',
          errorAr:
            'تم تعطيل إنشاء الحسابات من بوابة المرشدين. يتم إنشاء وإدارة حسابات المرشدين من لوحة الإدارة فقط.',
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const parsed = counselorAuthSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: 'Please enter a valid counselor email and password.',
          errorAr: 'يرجى إدخال بريد إلكتروني وكلمة مرور صحيحة.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const account = await findCounselorByEmail(parsed.data.email);
    if (!account) {
      return NextResponse.json(
        {
          error: 'Invalid counselor email or password.',
          errorAr: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const ok = verifyCounselorPassword(parsed.data.password, account.passwordHash);
    if (!ok) {
      return NextResponse.json(
        {
          error: 'Invalid counselor email or password.',
          errorAr: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    if (!account.isActive) {
      return NextResponse.json(
        {
          error:
            'This counselor account is currently deactivated. Please contact CampusX Administration.',
          errorAr:
            'هذا الحساب معطّل حالياً. يرجى التواصل مع إدارة CampusX لإعادة تفعيله.',
        },
        { status: 403, headers: NO_STORE_HEADERS }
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

    return NextResponse.json(
      {
        token: issued.token,
        expiresAt: issued.expiresAt,
        counselor: publicCounselor,
        storageMode: getStorageMode(),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      {
        error: 'Counselor sign-in failed. Please try again.',
        errorAr: 'تعذر تسجيل الدخول حالياً. يرجى المحاولة مجدداً.',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
