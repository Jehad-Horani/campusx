import { NextRequest, NextResponse } from 'next/server';
import { requireCounselorActor } from '@/lib/mental-health/security/auth';
import { updateAppointmentSchema } from '@/lib/mental-health/validation/schemas';
import {
  hasCounselorOverlap,
  recordAuditLog,
  updateAppointment,
} from '@/lib/mental-health/db/repository';

export const dynamic = 'force-dynamic';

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
    const parsed = updateAppointmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid appointment update.' }, { status: 400 });
    }

    if (parsed.data.scheduledStart && parsed.data.scheduledEnd) {
      const startMs = new Date(parsed.data.scheduledStart).getTime();
      const endMs = new Date(parsed.data.scheduledEnd).getTime();
      if (endMs <= startMs) {
        return NextResponse.json(
          { error: 'Appointment end time must be after start time.' },
          { status: 400 }
        );
      }
      const overlap = await hasCounselorOverlap(
        actor.counselorId,
        parsed.data.scheduledStart,
        parsed.data.scheduledEnd,
        id
      );
      if (overlap) {
        return NextResponse.json(
          { error: 'This rescheduled slot overlaps with another active appointment.' },
          { status: 409 }
        );
      }
    }

    const updated = await updateAppointment(id, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: 'Appointment not found.' }, { status: 404 });
    }

    await recordAuditLog({
      actorRole: actor.role,
      actorId: actor.counselorId,
      action: 'counselor_updated_appointment',
      resourceType: 'appointments',
      resourceId: id,
      metadata: { status: updated.status },
    });

    return NextResponse.json({ appointment: updated });
  } catch {
    return NextResponse.json({ error: 'Failed to update appointment.' }, { status: 500 });
  }
}
