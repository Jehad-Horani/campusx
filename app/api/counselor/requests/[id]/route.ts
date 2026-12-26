import { NextRequest, NextResponse } from 'next/server';
import { requireCounselorActor } from '@/lib/mental-health/security/auth';
import { counselorUpdateRequestSchema } from '@/lib/mental-health/validation/schemas';
import {
  recordAuditLog,
  updateSupportRequestByCounselor,
} from '@/lib/mental-health/db/repository';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = requireCounselorActor(req);
  if (!actor) {
    return NextResponse.json(
      { error: 'Counselor authorization required.' },
      { status: 401 }
    );
  }

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = counselorUpdateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request update payload.' }, { status: 400 });
    }

    const updated = await updateSupportRequestByCounselor(
      id,
      actor.counselorId,
      parsed.data
    );
    if (!updated) {
      return NextResponse.json({ error: 'Support request not found.' }, { status: 404 });
    }

    await recordAuditLog({
      actorRole: actor.role,
      actorId: actor.counselorId,
      action: 'counselor_updated_support_request',
      resourceType: 'support_requests',
      resourceId: id,
      metadata: {
        status: updated.status,
        urgencyLevel: updated.urgencyLevel,
      },
    });

    return NextResponse.json({ request: updated });
  } catch {
    return NextResponse.json({ error: 'Failed to update support request.' }, { status: 500 });
  }
}
