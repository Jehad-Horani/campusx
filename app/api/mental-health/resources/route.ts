import { NextResponse } from 'next/server';
import {
  getStorageMode,
  listActiveCounselorsPublic,
  listResources,
} from '@/lib/mental-health/db/repository';
import { JORDAN_CRISIS_RESOURCES } from '@/lib/mental-health/safety/crisis-resources';

export async function GET() {
  const [resources, counselors] = await Promise.all([
    listResources(false),
    listActiveCounselorsPublic(),
  ]);

  return NextResponse.json({
    resources,
    counselors,
    crisisResources: JORDAN_CRISIS_RESOURCES,
    storageMode: getStorageMode(),
  });
}
