'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { MentalHealthModule } from '@/components/mental-health/MentalHealthModule';

export default function MentalHealthRoutePage() {
  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#0F172A] p-4 sm:p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] hover:text-[#0F172A] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to CampusX Dashboard</span>
          </Link>
        </div>
        <MentalHealthModule />
      </div>
    </div>
  );
}
