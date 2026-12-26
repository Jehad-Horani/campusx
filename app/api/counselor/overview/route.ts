import { NextRequest, NextResponse } from 'next/server';
import { requireCounselorActor } from '@/lib/mental-health/security/auth';
import {
  getStorageMode,
  listAppointments,
  listCounselorSupportRequests,
  listFollowUps,
  listResources,
  listSafetyEvents,
} from '@/lib/mental-health/db/repository';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const actor = requireCounselorActor(req);
  if (!actor) {
    return NextResponse.json(
      { error: 'Counselor authorization required.' },
      { status: 401 }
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

  return NextResponse.json({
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
  });
}
