import { NextRequest, NextResponse } from 'next/server';
import { requireStudentActor } from '@/lib/mental-health/security/auth';
import { supportRequestCreateSchema } from '@/lib/mental-health/validation/schemas';
import {
  createSupportRequest,
  listAppointments,
  listStudentSupportRequests,
  recordAuditLog,
} from '@/lib/mental-health/db/repository';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const actor = requireStudentActor(req);
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized student session.' }, { status: 401 });
  }

  const [requests, appointments] = await Promise.all([
    listStudentSupportRequests(actor.studentId),
    listAppointments({ studentId: actor.studentId }),
  ]);

  return NextResponse.json({ requests, appointments });
}

export async function POST(req: NextRequest) {
  const actor = requireStudentActor(req);
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized student session.' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = supportRequestCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please complete all required fields and confirm your sharing consent.' },
        { status: 400 }
      );
    }

    const created = await createSupportRequest({
      studentId: actor.studentId,
      sessionId: parsed.data.sessionId ?? null,
      topicCategory: parsed.data.topicCategory,
      urgencyLevel: parsed.data.urgencyLevel,
      preferredContactMethod: parsed.data.preferredContactMethod,
      preferredTimeWindow: parsed.data.preferredTimeWindow,
      studentMessage: parsed.data.studentMessage,
      sharedSummary: parsed.data.consentShareSummary ? parsed.data.sharedSummary ?? null : null,
      consentShareContact: parsed.data.consentShareContact,
      consentShareSummary: parsed.data.consentShareSummary,
    });

    await recordAuditLog({
      actorRole: 'student',
      actorId: actor.studentId,
      action: 'support_request_submitted',
      resourceType: 'support_requests',
      resourceId: created.id,
      metadata: {
        topicCategory: created.topicCategory,
        urgencyLevel: created.urgencyLevel,
        consentShareSummary: created.consentShareSummary,
      },
    });

    return NextResponse.json({ request: created }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Could not submit support request. Please try again.' },
      { status: 500 }
    );
  }
}
