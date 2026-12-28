import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { checkRateLimit } from '@/lib/mental-health/security/rate-limit';
import {
  findAdminByUsername,
  hashPasswordScrypt,
  issuePlatformToken,
  requirePlatformAdmin,
  updateAdminPasswordHash,
  verifyPasswordCompat,
} from '@/lib/security/student-admin-auth';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

const adminLoginSchema = z.object({
  username: z.string().trim().min(2).max(80),
  password: z.string().min(1).max(128),
});

export async function GET(req: NextRequest) {
  const admin = requirePlatformAdmin(req);
  if (!admin) {
    return NextResponse.json({ authenticated: false }, { status: 401, headers: NO_STORE_HEADERS });
  }
  return NextResponse.json(
    {
      authenticated: true,
      admin: {
        adminId: admin.adminId,
        username: admin.username,
        fullName: admin.fullName,
        department: admin.department,
        role: 'admin',
      },
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const rl = checkRateLimit(`admin_login:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many sign-in attempts. Please wait a minute and try again.' },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = adminLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Username and password are required.' },
        { status: 400 }
      );
    }

    const { username, password } = parsed.data;
    const admin = await findAdminByUsername(username);
    if (!admin) {
      return NextResponse.json(
        { error: 'Invalid administrator credentials.' },
        { status: 401 }
      );
    }

    const envAccessCode = process.env.ADMIN_ACCESS_CODE?.trim();
    const envCodeMatches =
      Boolean(envAccessCode) &&
      !envAccessCode!.includes('REPLACE_WITH_') &&
      password === envAccessCode;

    const verification = verifyPasswordCompat(password, admin.passwordHash);
    if (!verification.valid && !envCodeMatches) {
      return NextResponse.json(
        { error: 'Invalid administrator credentials.' },
        { status: 401 }
      );
    }

    if (verification.needsUpgrade) {
      await updateAdminPasswordHash(admin.id, hashPasswordScrypt(password));
    }

    const { token, expiresAt } = issuePlatformToken({
      role: 'admin',
      adminId: admin.id,
      username: admin.username,
      fullName: admin.fullName,
      department: admin.department,
    });

    return NextResponse.json({
      token,
      expiresAt,
      admin: {
        userId: admin.id,
        adminId: admin.id,
        username: admin.username,
        fullName: admin.fullName,
        email: `${admin.username}@asu.edu.jo`,
        phoneNumber: '+962 6 560 9999',
        role: 'admin',
        department: admin.department,
        roleLevel: 'super_admin',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'Unable to authenticate administrator right now.' },
      { status: 500 }
    );
  }
}
