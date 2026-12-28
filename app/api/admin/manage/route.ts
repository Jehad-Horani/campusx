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
import {
  createCounselorAccount,
  deleteCounselorAccount,
  getStorageMode,
  listAllCounselorsForAdmin,
  recordAuditLog,
  updateCounselorAccount,
} from '@/lib/mental-health/db/repository';
import { hashCounselorPassword } from '@/lib/mental-health/security/auth';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

export async function GET(req: NextRequest) {
  const admin = requirePlatformAdmin(req);
  if (!admin) {
    return NextResponse.json(
      { error: 'Forbidden: administrator authentication is required.' },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const [admins, counselors] = await Promise.all([
      listServerAdmins(),
      listAllCounselorsForAdmin(),
    ]);
    return NextResponse.json(
      { admins, counselors, storageMode: getStorageMode() },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to load administrator and counselor accounts.';
    return NextResponse.json(
      { error: message, storageMode: getStorageMode() },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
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
    action: z.literal('create_counselor'),
    email: z.string().trim().email().max(180),
    password: z.string().min(8).max(128),
    fullName: z.string().trim().min(2).max(140),
    displayTitle: z.string().trim().min(2).max(120).default('University Counselor'),
    specialization: z
      .string()
      .trim()
      .min(2)
      .max(180)
      .default('Student Wellness & Academic Support'),
    role: z.enum(['counselor', 'supervisor']).default('counselor'),
    officeLocation: z.string().trim().max(200).optional(),
  }),
  z.object({
    action: z.literal('update_counselor'),
    counselorId: z.string().min(1),
    updates: z.object({
      email: z.string().trim().email().max(180).optional(),
      fullName: z.string().trim().min(2).max(140).optional(),
      displayTitle: z.string().trim().min(2).max(120).optional(),
      specialization: z.string().trim().min(2).max(180).optional(),
      role: z.enum(['counselor', 'supervisor']).optional(),
      officeLocation: z.string().trim().max(200).optional(),
      isActive: z.boolean().optional(),
      newPassword: z.string().max(128).optional(),
    }),
  }),
  z.object({
    action: z.literal('delete_counselor'),
    counselorId: z.string().min(1),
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
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const body = await req.json();
    const parsed = manageActionSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const fieldName = firstIssue?.path?.join('.') || '';
      const detail = firstIssue?.message
        ? fieldName
          ? `${fieldName}: ${firstIssue.message}`
          : firstIssue.message
        : 'Invalid administrative request payload.';
      return NextResponse.json(
        { error: detail },
        { status: 400, headers: NO_STORE_HEADERS }
      );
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
          if (error) {
            return NextResponse.json(
              { error: error.message },
              { status: 500, headers: NO_STORE_HEADERS }
            );
          }
        }
        return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
      }
      case 'delete_student': {
        if (supabase) {
          const { error } = await supabase.from('students').delete().eq('id', payload.studentId);
          if (error) {
            return NextResponse.json(
              { error: error.message },
              { status: 500, headers: NO_STORE_HEADERS }
            );
          }
        }
        return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
      }
      case 'create_admin': {
        const strength = validatePasswordStrength(payload.password);
        if (!strength.valid) {
          return NextResponse.json(
            { error: strength.error },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }
        const created = await createServerAdmin(payload);
        if (!created.ok) {
          return NextResponse.json(
            { error: created.error },
            { status: 409, headers: NO_STORE_HEADERS }
          );
        }
        return NextResponse.json({ ok: true, admin: created.admin }, { headers: NO_STORE_HEADERS });
      }
      case 'delete_admin': {
        const deleted = await deleteServerAdmin(payload.adminId);
        if (!deleted.ok) {
          return NextResponse.json(
            { error: deleted.error },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }
        return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
      }
      case 'create_counselor': {
        const strength = validatePasswordStrength(payload.password);
        if (!strength.valid) {
          return NextResponse.json(
            { error: strength.error },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }
        const passwordHash = hashCounselorPassword(payload.password);
        const created = await createCounselorAccount({
          email: payload.email,
          passwordHash,
          fullName: payload.fullName,
          displayTitle: payload.displayTitle,
          specialization: payload.specialization,
          role: payload.role,
          officeLocation: payload.officeLocation,
        });
        if (!created.ok) {
          return NextResponse.json(
            { error: created.error },
            { status: created.status, headers: NO_STORE_HEADERS }
          );
        }

        await recordAuditLog({
          actorRole: 'system',
          actorId: admin.adminId,
          action: 'admin_created_counselor',
          resourceType: 'counselors',
          resourceId: created.counselor.id,
          metadata: {
            managedByAdminUsername: admin.username,
            counselorRole: created.counselor.role,
          },
        });

        return NextResponse.json(
          { ok: true, counselor: created.counselor, storageMode: getStorageMode() },
          { status: 201, headers: NO_STORE_HEADERS }
        );
      }
      case 'update_counselor': {
        let passwordHash: string | undefined;
        const trimmedNewPassword = payload.updates.newPassword?.trim();
        if (trimmedNewPassword) {
          const strength = validatePasswordStrength(trimmedNewPassword);
          if (!strength.valid) {
            return NextResponse.json(
              { error: strength.error },
              { status: 400, headers: NO_STORE_HEADERS }
            );
          }
          passwordHash = hashCounselorPassword(trimmedNewPassword);
        }

        const updated = await updateCounselorAccount(payload.counselorId, {
          email: payload.updates.email,
          fullName: payload.updates.fullName,
          displayTitle: payload.updates.displayTitle,
          specialization: payload.updates.specialization,
          role: payload.updates.role,
          officeLocation: payload.updates.officeLocation,
          isActive: payload.updates.isActive,
          passwordHash,
        });

        if (!updated.ok) {
          return NextResponse.json(
            { error: updated.error },
            { status: updated.status, headers: NO_STORE_HEADERS }
          );
        }

        await recordAuditLog({
          actorRole: 'system',
          actorId: admin.adminId,
          action: 'admin_updated_counselor',
          resourceType: 'counselors',
          resourceId: updated.counselor.id,
          metadata: {
            managedByAdminUsername: admin.username,
            passwordReset: Boolean(passwordHash),
            isActive: updated.counselor.isActive,
          },
        });

        return NextResponse.json(
          { ok: true, counselor: updated.counselor, storageMode: getStorageMode() },
          { headers: NO_STORE_HEADERS }
        );
      }
      case 'delete_counselor': {
        const deleted = await deleteCounselorAccount(payload.counselorId);
        if (!deleted.ok) {
          return NextResponse.json(
            { error: deleted.error },
            { status: deleted.status, headers: NO_STORE_HEADERS }
          );
        }

        await recordAuditLog({
          actorRole: 'system',
          actorId: admin.adminId,
          action: 'admin_deleted_counselor',
          resourceType: 'counselors',
          resourceId: payload.counselorId,
          metadata: {
            managedByAdminUsername: admin.username,
          },
        });

        return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
      }
      case 'update_event_status': {
        if (supabase) {
          await supabase
            .from('community_events')
            .update({ status: payload.status })
            .eq('id', payload.eventId);
        }
        return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
      }
      case 'delete_event': {
        if (supabase) {
          await supabase.from('community_events').delete().eq('id', payload.eventId);
        }
        return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
      }
      case 'update_incident_status': {
        if (supabase) {
          await supabase
            .from('problem_reports')
            .update({ status: payload.status })
            .eq('id', payload.incidentId);
        }
        return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
      }
      case 'delete_incident': {
        if (supabase) {
          await supabase.from('problem_reports').delete().eq('id', payload.incidentId);
        }
        return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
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
        return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
      }
      case 'delete_announcement': {
        if (supabase) {
          await supabase.from('announcements').delete().eq('id', payload.announcementId);
        }
        return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
      }
    }
  } catch {
    return NextResponse.json(
      { error: 'Administrative action failed.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
