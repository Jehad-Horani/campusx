import { NextRequest, NextResponse } from 'next/server';
import { requireStudentActor } from '@/lib/mental-health/security/auth';
import { checkInSubmitSchema } from '@/lib/mental-health/validation/schemas';
import {
  getOrCreateProfile,
  recordAuditLog,
  saveDailyCheckIn,
  upsertProfilePreferences,
} from '@/lib/mental-health/db/repository';

export async function GET(req: NextRequest) {
  const actor = requireStudentActor(req);
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized student session.' }, { status: 401 });
  }
  const profile = await getOrCreateProfile(actor.studentId);
  return NextResponse.json({ profile });
}

export async function POST(req: NextRequest) {
  const actor = requireStudentActor(req);
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized student session.' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = checkInSubmitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid emotional check-in input.' }, { status: 400 });
    }

    if (parsed.data.preferredLanguage) {
      await upsertProfilePreferences(actor.studentId, {
        preferredLanguage: parsed.data.preferredLanguage,
      });
    }

    const profile = await saveDailyCheckIn(
      actor.studentId,
      parsed.data.mood,
      parsed.data.note
    );

    await recordAuditLog({
      actorRole: 'student',
      actorId: actor.studentId,
      action: 'daily_checkin_saved',
      resourceType: 'mental_health_profiles',
      resourceId: profile.id,
      metadata: { mood: parsed.data.mood },
    });

    return NextResponse.json({ ok: true, profile });
  } catch {
    return NextResponse.json({ error: 'Failed to save emotional check-in.' }, { status: 500 });
  }
}
