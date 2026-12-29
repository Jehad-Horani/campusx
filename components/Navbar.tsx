'use client';

import React from 'react';
import Image from 'next/image';
import { useStore, ActiveView } from '@/lib/store';
import { NotificationItem } from '@/types/campusx';
import { Bell, WifiOff } from 'lucide-react';

const VIEW_LABELS: Record<ActiveView, string> = {
  dashboard: 'Home',
  'campus-mode': 'Campus Map',
  'recommended-courses': 'Recommended Courses',
  courses: 'My Courses',
  schedule: 'Tasks & Quizzes',
  community: 'Community Hub',
  'campus-vision': 'Report a Problem',
  'mental-health': 'Wellbeing',
  profile: 'Profile',
  settings: 'Settings',
};

export function Navbar() {
  const {
    activeView,
    setActiveView,
    student,
    isOffline,
    setIsNotificationDrawerOpen,
    notifications,
  } = useStore();

  const unreadCount = notifications.filter((n: NotificationItem) => !n.isRead).length;

  return (
    <header className="sticky top-0 z-30 w-full h-14 sm:h-16 border-b border-[#E5EAF1] bg-white px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-3">
      {/* Left: Mobile Logo + Clean Page Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={() => setActiveView('dashboard')}
          className="lg:hidden flex items-center gap-2 shrink-0 focus-visible:outline-none cursor-pointer"
          aria-label="CampusX Home"
        >
          <div className="w-9 h-9 rounded-xl overflow-hidden ring-1 ring-[#0F172A]/10 shadow-xs shrink-0">
            <Image
              src="/assets/aistudio/CampusX_Logo_8K_7deff48f.png"
              alt="CampusX Logo"
              width={72}
              height={72}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              priority
            />
          </div>
        </button>

        <h1 className="text-sm sm:text-[15px] font-semibold text-[#0F172A] truncate">
          {VIEW_LABELS[activeView] || 'Home'}
        </h1>
      </div>

      {/* Right: Clean Notifications + Profile */}
      <div className="flex items-center gap-2 shrink-0">
        {isOffline && (
          <div className="h-8 px-2.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-xs font-medium flex items-center gap-1.5">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Offline</span>
          </div>
        )}

        <button
          onClick={() => setIsNotificationDrawerOpen(true)}
          className="relative h-9 w-9 rounded-full hover:bg-[#F1F5F9] flex items-center justify-center text-[#475569] hover:text-[#0F172A] transition-colors cursor-pointer"
          aria-label="Notifications"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute top-0.5 right-0.5 min-w-[16px] h-[16px] px-1 bg-[#0284C7] text-white text-[10px] font-semibold rounded-full flex items-center justify-center tabular-nums">
              {unreadCount}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveView('profile')}
          className="h-9 flex items-center gap-2 pl-1.5 pr-2.5 rounded-full hover:bg-[#F1F5F9] transition-colors cursor-pointer"
          aria-label="Student profile"
        >
          <div className="w-7 h-7 rounded-full bg-[#0F1F38] text-white flex items-center justify-center text-[11px] font-semibold shrink-0">
            {student.fullName.charAt(0).toUpperCase()}
          </div>
          <span className="text-xs font-medium text-[#0F172A] hidden sm:inline max-w-[180px] truncate">
            {student.fullName.split(' ')[0]}
          </span>
        </button>
      </div>
    </header>
  );
}
