import { NextRequest, NextResponse } from 'next/server';
import { requireStudentActor } from '@/lib/mental-health/security/auth';
import { createSessionSchema } from '@/lib/mental-health/validation/schemas';
import {
  createChatSession,
  deleteAllStudentSessions,
  listStudentSessions,
  recordAuditLog,
} from '@/lib/mental-health/db/repository';

export async function GET(req: NextRequest) {
  const actor = requireStudentActor(req);
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized student session.' }, { status: 401 });
  }

  const sessions = await listStudentSessions(actor.studentId);
  return NextResponse.json({ sessions });
}

export async function POST(req: NextRequest) {
  const actor = requireStudentActor(req);
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized student session.' }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const parsed = createSessionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid session parameters.' }, { status: 400 });
    }

    const session = await createChatSession({
      studentId: actor.studentId,
      language: parsed.data.language,
      neutralTitle: parsed.data.neutralTitle,
    });

    await recordAuditLog({
      actorRole: 'student',
      actorId: actor.studentId,
      action: 'chat_session_created',
      resourceType: 'chat_sessions',
      resourceId: session.id,
    });

    return NextResponse.json({ session }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Could not create chat session.' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const actor = requireStudentActor(req);
  if (!actor) {
    return NextResponse.json({ error: 'Unauthorized student session.' }, { status: 401 });
  }

  const deletedCount = await deleteAllStudentSessions(actor.studentId);
  await recordAuditLog({
    actorRole: 'student',
    actorId: actor.studentId,
    action: 'all_chat_sessions_deleted',
    resourceType: 'chat_sessions',
    metadata: { deletedCount },
  });

  return NextResponse.json({ ok: true, deletedCount });
}
