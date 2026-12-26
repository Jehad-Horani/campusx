import { NextRequest, NextResponse } from 'next/server';
import { requireCounselorActor } from '@/lib/mental-health/security/auth';
import { createResourceSchema } from '@/lib/mental-health/validation/schemas';
import {
  createResource,
  listResources,
  recordAuditLog,
} from '@/lib/mental-health/db/repository';

export async function GET(req: NextRequest) {
  const actor = requireCounselorActor(req);
  if (!actor) {
    return NextResponse.json(
      { error: 'Counselor authorization required.' },
      { status: 401 }
    );
  }

  const resources = await listResources(true);
  return NextResponse.json({ resources });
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
    const parsed = createResourceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please fill in all bilingual wellness resource fields correctly.' },
        { status: 400 }
      );
    }

    const created = await createResource(actor.counselorId, parsed.data);

    await recordAuditLog({
      actorRole: actor.role,
      actorId: actor.counselorId,
      action: 'counselor_created_resource',
      resourceType: 'mental_health_resources',
      resourceId: created.id,
      metadata: { slug: created.slug, reviewStatus: created.reviewStatus },
    });

    return NextResponse.json({ resource: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Could not create wellness resource.' }, { status: 500 });
  }
}
