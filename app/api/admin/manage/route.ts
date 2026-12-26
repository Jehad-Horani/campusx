import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  createServerAdmin,
  deleteServerAdmin,
  getServerPublicSupabase,
  listServerAdmins,
  requirePlatformAdmin,
  validatePasswordStrength,
} from '@/lib/security/student-admin-auth';

export async function GET(req: NextRequest) {
  const admin = requirePlatformAdmin(req);
  if (!admin) {
    return NextResponse.json(
      { error: 'Forbidden: administrator authentication is required.' },
      { status: 403 }
    );
  }

  const admins = await listServerAdmins();
  return NextResponse.json({ admins });
}

const manageActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('update_student'),
    studentId: z.string().min(1),
    updates: z.object({
      fullName: z.string().min(2).max(120).optional(),
      universityId: z.string().min(4).max(32).optional(),
      email: z.string().email().max(160).optional(),
      phoneNumber: z.string().max(32).optional(),
      faculty: z.string().max(140).optional(),
      major: z.string().max(120).optional(),
      academicYear: z.number().int().min(1).max(6).optional(),
      status: z.enum(['active', 'suspended']).optional(),
    }),
  }),
  z.object({
    action: z.literal('delete_student'),
    studentId: z.string().min(1),
  }),
  z.object({
    action: z.literal('create_admin'),
    username: z.string().trim().min(3).max(60),
    password: z.string().min(8).max(128),
    fullName: z.string().trim().max(120).default(''),
    department: z.string().trim().max(120).default(''),
  }),
  z.object({
    action: z.literal('delete_admin'),
    adminId: z.string().min(1),
  }),
  z.object({
    action: z.literal('update_event_status'),
    eventId: z.string().min(1),
    status: z.enum(['approved', 'rejected', 'pending']),
  }),
  z.object({
    action: z.literal('delete_event'),
    eventId: z.string().min(1),
  }),
  z.object({
    action: z.literal('update_incident_status'),
    incidentId: z.string().min(1),
    status: z.enum(['Submitted', 'Under Review', 'In Progress', 'Resolved']),
  }),
  z.object({
    action: z.literal('delete_incident'),
    incidentId: z.string().min(1),
  }),
  z.object({
    action: z.literal('create_announcement'),
    id: z.string().min(1),
    title: z.string().trim().min(2).max(180),
    content: z.string().trim().min(2).max(2000),
    category: z.enum(['Academic', 'Registration', 'Campus', 'Important']),
    publishDate: z.string().min(4),
    author: z.string().trim().min(2).max(120),
  }),
  z.object({
    action: z.literal('delete_announcement'),
    announcementId: z.string().min(1),
  }),
]);

export async function POST(req: NextRequest) {
  const admin = requirePlatformAdmin(req);
  if (!admin) {
    return NextResponse.json(
      { error: 'Forbidden: administrator authentication is required.' },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const parsed = manageActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid administrative request payload.' }, { status: 400 });
    }

    const payload = parsed.data;
    const supabase = getServerPublicSupabase();

    switch (payload.action) {
      case 'update_student': {
        if (supabase) {
          const { error } = await supabase
            .from('students')
            .update({
              full_name: payload.updates.fullName,
              university_id: payload.updates.universityId,
              email: payload.updates.email,
              phone_number: payload.updates.phoneNumber,
              faculty: payload.updates.faculty,
              major: payload.updates.major,
              academic_year: payload.updates.academicYear,
              status: payload.updates.status,
            })
            .eq('id', payload.studentId);
          if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        }
        return NextResponse.json({ ok: true });
      }
      case 'delete_student': {
        if (supabase) {
          const { error } = await supabase.from('students').delete().eq('id', payload.studentId);
          if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        }
        return NextResponse.json({ ok: true });
      }
      case 'create_admin': {
        const strength = validatePasswordStrength(payload.password);
        if (!strength.valid) {
          return NextResponse.json({ error: strength.error }, { status: 400 });
        }
        const created = await createServerAdmin(payload);
        if (!created.ok) {
          return NextResponse.json({ error: created.error }, { status: 409 });
        }
        return NextResponse.json({ ok: true, admin: created.admin });
      }
      case 'delete_admin': {
        const deleted = await deleteServerAdmin(payload.adminId);
        if (!deleted.ok) {
          return NextResponse.json({ error: deleted.error }, { status: 400 });
        }
        return NextResponse.json({ ok: true });
      }
      case 'update_event_status': {
        if (supabase) {
          await supabase
            .from('community_events')
            .update({ status: payload.status })
            .eq('id', payload.eventId);
        }
        return NextResponse.json({ ok: true });
      }
      case 'delete_event': {
        if (supabase) {
          await supabase.from('community_events').delete().eq('id', payload.eventId);
        }
        return NextResponse.json({ ok: true });
      }
      case 'update_incident_status': {
        if (supabase) {
          await supabase
            .from('problem_reports')
            .update({ status: payload.status })
            .eq('id', payload.incidentId);
        }
        return NextResponse.json({ ok: true });
      }
      case 'delete_incident': {
        if (supabase) {
          await supabase.from('problem_reports').delete().eq('id', payload.incidentId);
        }
        return NextResponse.json({ ok: true });
      }
      case 'create_announcement': {
        if (supabase) {
          await supabase.from('announcements').insert({
            id: payload.id,
            title: payload.title,
            content: payload.content,
            category: payload.category,
            publish_date: payload.publishDate,
            author: payload.author,
          });
        }
        return NextResponse.json({ ok: true });
      }
      case 'delete_announcement': {
        if (supabase) {
          await supabase.from('announcements').delete().eq('id', payload.announcementId);
        }
        return NextResponse.json({ ok: true });
      }
    }
  } catch {
    return NextResponse.json({ error: 'Administrative action failed.' }, { status: 500 });
  }
}
