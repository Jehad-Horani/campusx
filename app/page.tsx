'use client';

import React, { useEffect } from 'react';
import { useStore } from '@/lib/store';
import { Navbar } from '@/components/Navbar';
import { Sidebar } from '@/components/Sidebar';
import { MobileBottomNav } from '@/components/MobileBottomNav';
import { NotificationDrawer } from '@/components/NotificationDrawer';
import { ToastNotification } from '@/components/ToastNotification';
import { OfflineBanner } from '@/components/OfflineBanner';
import { StudentDashboardView } from '@/components/views/StudentDashboardView';
import { CampusModeView } from '@/components/views/CampusModeView';
import { CourseManagerView } from '@/components/views/CourseManagerView';
import { ScheduleView } from '@/components/views/ScheduleView';
import { CommunityHubView } from '@/components/views/CommunityHubView';
import CampusVisionView from '@/components/views/CampusVisionView';
import { RecommendedCoursesView } from '@/components/views/RecommendedCoursesView';
import { MentalHealthView } from '@/components/views/MentalHealthView';
import { StudentProfileView } from '@/components/views/StudentProfileView';
import { SettingsView } from '@/components/views/SettingsView';
import { StudentAuthView } from '@/components/views/StudentAuthView';
import { ScheduleOnboardingView } from '@/components/views/ScheduleOnboardingView';
import { OfflineCachedView } from '@/components/views/OfflineCachedView';

export default function CampusXApp() {
  const {
    activeView,
    isOffline,
    isAuthenticated,
    isAuthReady,
    student,
  } = useStore();

  useEffect(() => {
    document.documentElement.dir = 'ltr';
    document.documentElement.lang = 'en';
  }, []);

  if (!isAuthReady) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] text-[#0F172A] flex items-center justify-center">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-[#0284C7] border-t-transparent rounded-full animate-spin mx-auto" />
          <div className="text-xs font-medium text-[#64748B] tracking-wide">
            Loading CampusX...
          </div>
        </div>
      </div>
    );
  }

  if (isOffline && isAuthenticated) {
    return <OfflineCachedView />;
  }

  if (!isAuthenticated) {
    return <StudentAuthView />;
  }

  if (!student.onboardingCompleted) {
    return <ScheduleOnboardingView />;
  }

  const renderView = () => {
    switch (activeView) {
      case 'dashboard':
        return <StudentDashboardView />;
      case 'campus-mode':
        return <CampusModeView />;
      case 'recommended-courses':
        return <RecommendedCoursesView />;
      case 'courses':
        return <CourseManagerView />;
      case 'schedule':
        return <ScheduleView />;
      case 'community':
        return <CommunityHubView />;
      case 'campus-vision':
        return <CampusVisionView />;
      case 'mental-health':
        return <MentalHealthView />;
      case 'profile':
        return <StudentProfileView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <StudentDashboardView />;
    }
  };

  return (
    <div
      dir="ltr"
      className="min-h-screen bg-[#F4F6F9] text-[#0F172A] flex selection:bg-[#0284C7]/15 selection:text-[#0F172A]"
    >
      {/* Signature CampusX Midnight Left Brand Rail (Desktop) */}
      <Sidebar />

      {/* Calm Alabaster Workspace Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <OfflineBanner />
        <Navbar />

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10 pt-6 sm:pt-8 pb-24 lg:pb-14">
          <div className="max-w-5xl mx-auto w-full">{renderView()}</div>
        </main>

        <footer className="hidden lg:block border-t border-[#E5EAF1] px-10 py-4">
          <div className="max-w-5xl mx-auto flex items-center justify-between text-xs text-[#64748B]">
            <span>CampusX · Applied Science Private University</span>
            <span className="font-mono tabular-nums text-[#94A3B8]">
              {student.universityId}
            </span>
          </div>
        </footer>
      </div>

      <MobileBottomNav />
      <NotificationDrawer />
      <ToastNotification />
    </div>
  );
}
