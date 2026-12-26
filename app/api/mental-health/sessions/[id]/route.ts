import { NextRequest, NextResponse } from 'next/server';
import { requireStudentActor } from '@/lib/mental-health/security/auth';
import { updateSessionSchema } from '@/lib/mental-health/validation/schemas';
import {
  deleteStudentSession,
  getStudentSessionById,
  listSessionMessages,
  recordAuditLog,
  updateSessionMeta,
} from '@/lib/mental-health/db/repository';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = requireStudentActor(req);
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized student session.' }, { status: 401 });
  }

  const { id } = await context.params;
  const session = await getStudentSessionById(id, actor.studentId);
  if (!session) {
    return NextResponse.json({ error: 'Session not found.' }, { status: 404 });
  }

  const messages = await listSessionMessages(id, actor.studentId);
  return NextResponse.json({ session, messages });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = requireStudentActor(req);
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized student session.' }, { status: 401 });
  }

  const { id } = await context.params;
  const body = await req.json();
  const parsed = updateSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid session title.' }, { status: 400 });
  }

  const updated = await updateSessionMeta(id, actor.studentId, {
    neutralTitle: parsed.data.neutralTitle,
  });
  if (!updated) {
    return NextResponse.json({ error: 'Session not found.' }, { status: 404 });
  }

  return NextResponse.json({ session: updated });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const actor = requireStudentActor(req);
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized student session.' }, { status: 401 });
  }

  const { id } = await context.params;
  const deleted = await deleteStudentSession(id, actor.studentId);
  if (!deleted) {
    return NextResponse.json({ error: 'Session not found.' }, { status: 404 });
  }

  await recordAuditLog({
    actorRole: 'student',
    actorId: actor.studentId,
    action: 'chat_session_deleted',
    resourceType: 'chat_sessions',
    resourceId: id,
  });

  return NextResponse.json({ ok: true });
}
