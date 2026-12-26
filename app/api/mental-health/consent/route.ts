import { NextRequest, NextResponse } from 'next/server';
import { issueSignedToken, requireStudentActor } from '@/lib/mental-health/security/auth';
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

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
};

export async function GET(req: NextRequest) {
  const actor = requireStudentActor(req);
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized student session.' }, { status: 401 });
  }

  const hasTokenConsent = actor.consentVersion === CURRENT_CONSENT_VERSION;

  try {
    const [consent, profile] = await Promise.all([
      getActiveConsent(actor.studentId).catch((err) => {
        if (hasTokenConsent) return null;
        throw err;
      }),
      getOrCreateProfile(actor.studentId),
    ]);

    const hasDbConsent = Boolean(
      consent &&
        consent.acceptedSupportScope &&
        consent.acceptedPrivacyNotice &&
        consent.consentVersion === CURRENT_CONSENT_VERSION &&
        !consent.withdrawnAt
    );

    const effectiveConsent = hasDbConsent || hasTokenConsent;
    const refreshedToken = effectiveConsent
      ? issueSignedToken({
          role: 'student',
          studentId: actor.studentId,
          universityId: actor.universityId,
          email: actor.email,
          fullName: actor.fullName,
          consentVersion: CURRENT_CONSENT_VERSION,
          consentAcceptedAt:
            consent?.acceptedAt || actor.consentAcceptedAt || new Date().toISOString(),
          allowLongTermSummary:
            consent?.allowLongTermSummary ?? actor.allowLongTermSummary ?? false,
        }).token
      : undefined;

    return NextResponse.json(
      {
        hasActiveConsent: effectiveConsent,
        currentVersion: CURRENT_CONSENT_VERSION,
        consent,
        profile,
        ...(refreshedToken ? { token: refreshedToken } : {}),
        storageMode: getStorageMode(),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Unable to verify consent status right now. Please retry shortly.' },
      { status: 503, headers: NO_STORE_HEADERS }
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

    const refreshed = issueSignedToken({
      role: 'student',
      studentId: actor.studentId,
      universityId: actor.universityId,
      email: actor.email,
      fullName: actor.fullName,
      consentVersion: saved.consentVersion,
      consentAcceptedAt: saved.acceptedAt,
      allowLongTermSummary: saved.allowLongTermSummary,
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

    return NextResponse.json(
      { ok: true, consent: saved, token: refreshed.token },
      { headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: 'Could not save consent record.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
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

  const cleared = issueSignedToken({
    role: 'student',
    studentId: actor.studentId,
    universityId: actor.universityId,
    email: actor.email,
    fullName: actor.fullName,
  });

  await recordAuditLog({
    actorRole: 'student',
    actorId: actor.studentId,
    action: 'consent_withdrawn',
    resourceType: 'mental_health_consents',
    metadata: { deleteHistory, deletedSessions },
  });

  return NextResponse.json(
    { ok: true, deletedSessions, token: cleared.token },
    { headers: NO_STORE_HEADERS }
  );
}
