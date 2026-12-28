import { NextRequest, NextResponse } from 'next/server';
import { requireCounselorActor } from '@/lib/mental-health/security/auth';
import {
  listCounselorSupportRequests,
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
    const statusFilter = req.nextUrl.searchParams.get('status') || 'all';
    const urgencyFilter = req.nextUrl.searchParams.get('urgency') || 'all';
    const search = (req.nextUrl.searchParams.get('q') || '').trim().toLowerCase();
    const page = Math.max(1, Number(req.nextUrl.searchParams.get('page') || 1));
    const pageSize = Math.min(50, Math.max(5, Number(req.nextUrl.searchParams.get('pageSize') || 15)));

    let items = await listCounselorSupportRequests();

    if (statusFilter !== 'all') {
      items = items.filter((r) => r.status === statusFilter);
    }
    if (urgencyFilter !== 'all') {
      items = items.filter((r) => r.urgencyLevel === urgencyFilter);
    }
    if (search) {
      items = items.filter((r) => {
        const haystack = [
          r.topicCategory,
          r.studentMessage,
          r.studentContact?.fullName || '',
          r.studentContact?.universityId || '',
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(search);
      });
    }

    const total = items.length;
    const start = (page - 1) * pageSize;
    const paged = items.slice(start, start + pageSize);

    await recordAuditLog({
      actorRole: actor.role,
      actorId: actor.counselorId,
      action: 'counselor_viewed_support_requests',
      resourceType: 'support_requests',
      metadata: { count: paged.length, statusFilter, urgencyFilter },
    });

    return NextResponse.json(
      {
        requests: paged,
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / pageSize)),
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to load support requests.';
    return NextResponse.json({ error: message }, { status: 503, headers: NO_STORE_HEADERS });
  }
}
