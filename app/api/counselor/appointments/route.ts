import { NextRequest, NextResponse } from 'next/server';
import { requireCounselorActor } from '@/lib/mental-health/security/auth';
import { createAppointmentSchema } from '@/lib/mental-health/validation/schemas';
import {
  createAppointment,
  hasCounselorOverlap,
  listAppointments,
  recordAuditLog,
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
    const appointments = await listAppointments();
    return NextResponse.json({ appointments }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load appointments.';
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
    const parsed = createAppointmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please provide valid appointment dates, modality, and location.' },
        { status: 400 }
      );
    }

    const startMs = new Date(parsed.data.scheduledStart).getTime();
    const endMs = new Date(parsed.data.scheduledEnd).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      return NextResponse.json(
        { error: 'Appointment end time must be after start time.' },
        { status: 400 }
      );
    }

    const overlap = await hasCounselorOverlap(
      actor.counselorId,
      parsed.data.scheduledStart,
      parsed.data.scheduledEnd
    );
    if (overlap) {
      return NextResponse.json(
        {
          error:
            'Scheduling conflict: you already have another active appointment overlapping this time slot (Asia/Amman).',
        },
        { status: 409 }
      );
    }

    const created = await createAppointment({
      supportRequestId: parsed.data.supportRequestId ?? null,
      studentId: parsed.data.studentId,
      counselorId: actor.counselorId,
      scheduledStart: parsed.data.scheduledStart,
      scheduledEnd: parsed.data.scheduledEnd,
      timezone: parsed.data.timezone || 'Asia/Amman',
      modality: parsed.data.modality,
      locationOrLink: parsed.data.locationOrLink,
      studentVisibleNotes: parsed.data.studentVisibleNotes ?? null,
      counselorPrivateNotes: parsed.data.counselorPrivateNotes ?? null,
    });

    await recordAuditLog({
      actorRole: actor.role,
      actorId: actor.counselorId,
      action: 'counselor_scheduled_appointment',
      resourceType: 'appointments',
      resourceId: created.id,
      metadata: {
        modality: created.modality,
        timezone: created.timezone,
      },
    });

    return NextResponse.json({ appointment: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Could not schedule appointment.' }, { status: 500 });
  }
}
