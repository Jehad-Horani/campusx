'use client';

import React, { useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useStore } from '@/lib/store';

function ViewLoadingFallback() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center">
      <div className="w-7 h-7 border-2 border-[#0284C7] border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function FullScreenFallback() {
  return (
    <div className="min-h-screen bg-[#F4F6F9] text-[#0F172A] flex items-center justify-center">
      <div className="text-center space-y-3">
        <div className="w-8 h-8 border-2 border-[#0284C7] border-t-transparent rounded-full animate-spin mx-auto" />
        <div className="text-xs font-medium text-[#64748B] tracking-wide">
          Opening CampusX...
        </div>
      </div>
    </div>
  );
}

const Navbar = dynamic(() => import('@/components/Navbar').then((m) => m.Navbar), {
  ssr: false,
});
const Sidebar = dynamic(() => import('@/components/Sidebar').then((m) => m.Sidebar), {
  ssr: false,
});
const MobileBottomNav = dynamic(
  () => import('@/components/MobileBottomNav').then((m) => m.MobileBottomNav),
  { ssr: false }
);
const OfflineBanner = dynamic(
  () => import('@/components/OfflineBanner').then((m) => m.OfflineBanner),
  { ssr: false }
);
const StudentDashboardView = dynamic(
  () => import('@/components/views/StudentDashboardView').then((m) => m.StudentDashboardView),
  { ssr: false, loading: () => <ViewLoadingFallback /> }
);
const CampusModeView = dynamic(
  () => import('@/components/views/CampusModeView').then((m) => m.CampusModeView),
  { ssr: false, loading: () => <ViewLoadingFallback /> }
);
const CourseManagerView = dynamic(
  () => import('@/components/views/CourseManagerView').then((m) => m.CourseManagerView),
  { ssr: false, loading: () => <ViewLoadingFallback /> }
);
const ScheduleView = dynamic(
  () => import('@/components/views/ScheduleView').then((m) => m.ScheduleView),
  { ssr: false, loading: () => <ViewLoadingFallback /> }
);
const CommunityHubView = dynamic(
  () => import('@/components/views/CommunityHubView').then((m) => m.CommunityHubView),
  { ssr: false, loading: () => <ViewLoadingFallback /> }
);
const CampusVisionView = dynamic(() => import('@/components/views/CampusVisionView'), {
  ssr: false,
  loading: () => <ViewLoadingFallback />,
});
const RecommendedCoursesView = dynamic(
  () =>
    import('@/components/views/RecommendedCoursesView').then((m) => m.RecommendedCoursesView),
  { ssr: false, loading: () => <ViewLoadingFallback /> }
);
const MentalHealthView = dynamic(
  () => import('@/components/views/MentalHealthView').then((m) => m.MentalHealthView),
  { ssr: false, loading: () => <ViewLoadingFallback /> }
);
const StudentProfileView = dynamic(
  () => import('@/components/views/StudentProfileView').then((m) => m.StudentProfileView),
  { ssr: false, loading: () => <ViewLoadingFallback /> }
);
const SettingsView = dynamic(
  () => import('@/components/views/SettingsView').then((m) => m.SettingsView),
  { ssr: false, loading: () => <ViewLoadingFallback /> }
);
const StudentAuthView = dynamic(
  () => import('@/components/views/StudentAuthView').then((m) => m.StudentAuthView),
  { ssr: false, loading: () => <FullScreenFallback /> }
);
const ScheduleOnboardingView = dynamic(
  () => import('@/components/views/ScheduleOnboardingView').then((m) => m.ScheduleOnboardingView),
  { ssr: false, loading: () => <FullScreenFallback /> }
);
const OfflineCachedView = dynamic(
  () => import('@/components/views/OfflineCachedView').then((m) => m.OfflineCachedView),
  { ssr: false, loading: () => <FullScreenFallback /> }
);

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
      <div
        data-campusx-loading="true"
        className="min-h-screen bg-[#F4F6F9] text-[#0F172A] flex items-center justify-center"
      >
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
    </div>
  );
}
