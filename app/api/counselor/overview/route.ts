import { NextRequest, NextResponse } from 'next/server';
import { requireCounselorActor } from '@/lib/mental-health/security/auth';
import {
  findCounselorById,
  getStorageMode,
  listAppointments,
  listCounselorSupportRequests,
  listFollowUps,
  listResources,
  listSafetyEvents,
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
    const account = await findCounselorById(actor.counselorId);
    if (!account) {
      return NextResponse.json(
        {
          error: 'Counselor account no longer exists. Please contact CampusX Administration.',
          errorAr: 'حساب المرشد غير موجود. يرجى التواصل مع إدارة CampusX.',
        },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }
    if (!account.isActive) {
      return NextResponse.json(
        {
          error: 'This counselor account is currently deactivated.',
          errorAr: 'هذا الحساب معطّل حالياً. يرجى التواصل مع إدارة CampusX.',
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const [requests, safetyEvents, appointments, followUps, resources] = await Promise.all([
      listCounselorSupportRequests(),
      listSafetyEvents(),
      listAppointments(),
      listFollowUps(),
      listResources(true),
    ]);

    const now = Date.now();
    const pendingRequests = requests.filter((r) => r.status === 'pending_review').length;
    const urgentRequests = requests.filter(
      (r) =>
        r.urgencyLevel === 'urgent_safety_review' &&
        r.status !== 'closed' &&
        r.status !== 'cancelled_by_student'
    ).length;
    const openSafetyEvents = safetyEvents.filter(
      (e) =>
        e.workflowStatus !== 'resolved' &&
        e.workflowStatus !== 'false_positive_after_review'
    ).length;
    const upcomingAppointments = appointments.filter(
      (a) =>
        (a.status === 'scheduled' || a.status === 'rescheduled') &&
        new Date(a.scheduledStart).getTime() >= now - 60 * 60 * 1000
    ).length;
    const activeFollowUps = followUps.filter((f) => f.status === 'planned').length;

    const { passwordHash: _omit, ...publicCounselor } = account;
    void _omit;

    return NextResponse.json(
      {
        counselor: publicCounselor,
        metrics: {
          pendingRequests,
          urgentRequests,
          openSafetyEvents,
          upcomingAppointments,
          activeFollowUps,
          totalResources: resources.length,
        },
        recentSafetyEvents: safetyEvents.slice(0, 12),
        storageMode: getStorageMode(),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to load counselor dashboard data.';
    return NextResponse.json(
      { error: message },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
