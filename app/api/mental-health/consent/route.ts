import { NextRequest, NextResponse } from 'next/server';
import { requireStudentActor } from '@/lib/mental-health/security/auth';
import {
  consentSubmitSchema,
  CURRENT_CONSENT_VERSION,
} from '@/lib/mental-health/validation/schemas';
import {
  deleteAllStudentSessions,
  getActiveConsent,
  getOrCreateProfile,
  getStorageMode,
  recordAuditLog,
  saveConsent,
  withdrawConsent,
} from '@/lib/mental-health/db/repository';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const actor = requireStudentActor(req);
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized student session.' }, { status: 401 });
  }

  try {
    const [consent, profile] = await Promise.all([
      getActiveConsent(actor.studentId),
      getOrCreateProfile(actor.studentId),
    ]);

    return NextResponse.json(
      {
        hasActiveConsent: Boolean(
          consent &&
            consent.acceptedSupportScope &&
            consent.acceptedPrivacyNotice &&
            consent.consentVersion === CURRENT_CONSENT_VERSION &&
            !consent.withdrawnAt
        ),
        currentVersion: CURRENT_CONSENT_VERSION,
        consent,
        profile,
        storageMode: getStorageMode(),
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: 'Unable to verify consent status right now. Please retry shortly.' },
      {
        status: 503,
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
        },
      }
    );
  }
}

export async function POST(req: NextRequest) {
  const actor = requireStudentActor(req);
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized student session.' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = consentSubmitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please accept the support scope and privacy notice before continuing.' },
        { status: 400 }
      );
    }

    const saved = await saveConsent({
      studentId: actor.studentId,
      acceptedSupportScope: parsed.data.acceptedSupportScope,
      acceptedPrivacyNotice: parsed.data.acceptedPrivacyNotice,
      allowLongTermSummary: parsed.data.allowLongTermSummary,
      preferredLanguage: parsed.data.preferredLanguage,
    });

    await recordAuditLog({
      actorRole: 'student',
      actorId: actor.studentId,
      action: 'consent_accepted',
      resourceType: 'mental_health_consents',
      resourceId: saved.id,
      metadata: {
        consentVersion: saved.consentVersion,
        allowLongTermSummary: saved.allowLongTermSummary,
      },
    });

    return NextResponse.json({ ok: true, consent: saved });
  } catch {
    return NextResponse.json({ error: 'Could not save consent record.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const actor = requireStudentActor(req);
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized student session.' }, { status: 401 });
  }

  const deleteHistory = req.nextUrl.searchParams.get('deleteHistory') === 'true';
  await withdrawConsent(actor.studentId);
  let deletedSessions = 0;
  if (deleteHistory) {
    deletedSessions = await deleteAllStudentSessions(actor.studentId);
  }

  await recordAuditLog({
    actorRole: 'student',
    actorId: actor.studentId,
    action: 'consent_withdrawn',
    resourceType: 'mental_health_consents',
    metadata: { deleteHistory, deletedSessions },
  });

  return NextResponse.json({ ok: true, deletedSessions });
}
