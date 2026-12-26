import type { Metadata } from 'next';
import { CounselorPortal } from '@/components/counselor/CounselorPortal';

export const metadata: Metadata = {
  title: 'Counselor Portal — CampusX Mental Health Support',
  description: 'Isolated operations dashboard for authorized CampusX university counselors.',
};

export default function CounselorPage() {
  return <CounselorPortal />;
}
