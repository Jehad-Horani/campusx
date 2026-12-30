'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Bell } from 'lucide-react';
import { useStore } from '@/lib/store';
import { NotificationItem } from '@/types/campusx';
import { MentalHealthModule } from '@/components/mental-health/MentalHealthModule';

export default function MentalHealthRoutePage() {
  const { notifications, setIsNotificationDrawerOpen } = useStore();
  const unreadCount = notifications.filter((n: NotificationItem) => !n.isRead).length;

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

          <button
            type="button"
            onClick={() => setIsNotificationDrawerOpen(true)}
            className="relative h-9 px-3 rounded-xl bg-white border border-[#E5EAF1] hover:bg-[#F1F5F9] inline-flex items-center gap-1.5 text-xs font-medium text-[#334155] transition-colors cursor-pointer"
            aria-label="Open Notifications"
          >
            <Bell className="w-4 h-4 text-[#0284C7]" />
            <span>Notifications</span>
            {unreadCount > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 bg-[#0284C7] text-white text-[10px] font-semibold rounded-full inline-flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>
        </div>
        <MentalHealthModule />
      </div>
    </div>
  );
}
