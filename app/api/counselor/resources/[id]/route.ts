import { NextRequest, NextResponse } from 'next/server';
import { requireCounselorActor } from '@/lib/mental-health/security/auth';
import { updateResourceSchema } from '@/lib/mental-health/validation/schemas';
import {
  recordAuditLog,
  updateResource,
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
    const parsed = updateResourceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid resource update.' }, { status: 400 });
    }

    const updated = await updateResource(id, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: 'Resource not found.' }, { status: 404 });
    }

    await recordAuditLog({
      actorRole: actor.role,
      actorId: actor.counselorId,
      action: 'counselor_updated_resource',
      resourceType: 'mental_health_resources',
      resourceId: id,
      metadata: { reviewStatus: updated.reviewStatus, isPublished: updated.isPublished },
    });

    return NextResponse.json({ resource: updated });
  } catch {
    return NextResponse.json({ error: 'Could not update wellness resource.' }, { status: 500 });
  }
}
