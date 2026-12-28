import { NextRequest, NextResponse } from 'next/server';
import { requireCounselorActor } from '@/lib/mental-health/security/auth';
import {
  createFollowUpSchema,
  updateSafetyEventSchema,
} from '@/lib/mental-health/validation/schemas';
import {
  createFollowUp,
  listFollowUps,
  listSafetyEvents,
  recordAuditLog,
  updateSafetyEventStatus,
} from '@/lib/mental-health/db/repository';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

export async function GET(req: NextRequest) {
  const actor = requireCounselorActor(req);
  if (!actor) {
    return NextResponse.json(
      { error: 'Counselor authorization required.' },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const [followUps, safetyEvents] = await Promise.all([
      listFollowUps(),
      listSafetyEvents(),
    ]);

    return NextResponse.json({ followUps, safetyEvents }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load safety alerts.';
    return NextResponse.json({ error: message }, { status: 503, headers: NO_STORE_HEADERS });
  }
}

export async function POST(req: NextRequest) {
  const actor = requireCounselorActor(req);
  if (!actor) {
    return NextResponse.json(
      { error: 'Counselor authorization required.' },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const parsed = createFollowUpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid follow-up record fields.' }, { status: 400 });
    }

    const created = await createFollowUp({
      supportRequestId: parsed.data.supportRequestId ?? null,
      safetyEventId: parsed.data.safetyEventId ?? null,
      studentId: parsed.data.studentId,
      counselorId: actor.counselorId,
      followUpDate: parsed.data.followUpDate,
      status: parsed.data.status,
      outcomeSummary: parsed.data.outcomeSummary,
      nextAction: parsed.data.nextAction ?? null,
    });

    await recordAuditLog({
      actorRole: actor.role,
      actorId: actor.counselorId,
      action: 'counselor_created_followup',
      resourceType: 'follow_up_records',
      resourceId: created.id,
      metadata: { status: created.status },
    });

    return NextResponse.json({ followUp: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Could not save follow-up record.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const actor = requireCounselorActor(req);
  if (!actor) {
    return NextResponse.json(
      { error: 'Counselor authorization required.' },
      { status: 401 }
    );
  }

  try {
    const body = await req.json();
    const parsed = updateSafetyEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid safety event update.' }, { status: 400 });
    }

    const updated = await updateSafetyEventStatus({
      id: parsed.data.safetyEventId,
      workflowStatus: parsed.data.workflowStatus,
      counselorId: actor.counselorId,
      reviewNotes: parsed.data.reviewNotes,
    });
    if (!updated) {
      return NextResponse.json({ error: 'Safety event not found.' }, { status: 404 });
    }

    await recordAuditLog({
      actorRole: actor.role,
      actorId: actor.counselorId,
      action: 'counselor_updated_safety_event',
      resourceType: 'safety_events',
      resourceId: updated.id,
      metadata: { workflowStatus: updated.workflowStatus },
    });

    return NextResponse.json({ safetyEvent: updated });
  } catch {
    return NextResponse.json({ error: 'Failed to update safety event.' }, { status: 500 });
  }
}
