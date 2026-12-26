'use client';

import React, { useState } from 'react';
import { useStore, ActiveView } from '@/lib/store';
import {
  LayoutDashboard,
  Navigation,
  Sparkles,
  BookOpen,
  Calendar,
  Grid,
  X,
  Users,
  Camera,
  HeartHandshake,
  Settings,
  User,
  LogOut,
  ChevronRight,
} from 'lucide-react';

export function MobileBottomNav() {
  const { activeView, setActiveView, t, logoutStudent } = useStore();
  const [isMoreDrawerOpen, setIsMoreDrawerOpen] = useState(false);

  const drawerItems: Array<{
    id: ActiveView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'courses', label: t.nav.courses, icon: BookOpen },
    { id: 'recommended-courses', label: t.nav.recommendedCourses, icon: Sparkles },
    { id: 'community', label: t.nav.communityHub, icon: Users },
    { id: 'campus-vision', label: t.nav.problemReport, icon: Camera },
  ];

  const primaryTabs: Array<{
    id: ActiveView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
    { id: 'campus-mode', label: 'Campus', icon: Navigation },
    { id: 'mental-health', label: 'Wellbeing', icon: HeartHandshake },
    { id: 'schedule', label: 'Tasks', icon: Calendar },
  ];

  return (
    <>
      <nav
        aria-label="Mobile Bottom Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-white border-t border-[#E5EAF1] px-2 py-1.5"
      >
        <div className="grid grid-cols-5 items-center h-14 max-w-md mx-auto">
          {primaryTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveView(tab.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] rounded-xl transition-colors cursor-pointer ${
                  active ? 'text-[#0284C7] font-semibold' : 'text-[#64748B] font-medium'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] mt-1 w-full px-0.5 text-center leading-tight">
                  {tab.label}
                </span>
              </button>
            );
          })}

          <button
            onClick={() => setIsMoreDrawerOpen(true)}
            className={`flex flex-col items-center justify-center min-h-[44px] rounded-xl transition-colors cursor-pointer ${
              isMoreDrawerOpen ? 'text-[#0284C7] font-semibold' : 'text-[#64748B] font-medium'
            }`}
          >
            <Grid className="w-5 h-5" />
            <span className="text-[10px] mt-1 w-full px-0.5 text-center leading-tight">More</span>
          </button>
        </div>
      </nav>

      {/* Mobile More Drawer */}
      {isMoreDrawerOpen && (
        <div
          onClick={() => setIsMoreDrawerOpen(false)}
          className="fixed inset-0 z-50 flex flex-col justify-end bg-[#0F172A]/35 backdrop-blur-xs lg:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border-t border-[#E5EAF1] rounded-t-3xl max-h-[85vh] overflow-y-auto p-5 space-y-4 shadow-xl"
          >
            <div className="w-10 h-1 bg-[#CBD5E1] rounded-full mx-auto" />
            <div className="flex items-center justify-between pb-3 border-b border-[#EEF2F6]">
              <h3 className="text-base font-semibold text-[#0F172A]">More</h3>
              <button
                onClick={() => setIsMoreDrawerOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A] p-2 rounded-lg hover:bg-[#F1F5F9] cursor-pointer"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="divide-y divide-[#EEF2F6]">
              {drawerItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveView(item.id);
                      setIsMoreDrawerOpen(false);
                    }}
                    className={`w-full py-3.5 px-2.5 text-start flex items-center justify-between gap-3 transition-colors cursor-pointer min-h-[52px] rounded-xl ${
                      isActive ? 'bg-[#F0F9FF] text-[#0284C7]' : 'hover:bg-[#F8FAFC] text-[#0F172A]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon className={`w-5 h-5 shrink-0 ${isActive ? 'text-[#0284C7]' : 'text-[#475569]'}`} />
                      <span className="text-sm font-medium leading-snug break-words">
                        {item.label}
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[#EEF2F6] grid grid-cols-3 gap-2 text-xs">
              <button
                onClick={() => {
                  setActiveView('profile');
                  setIsMoreDrawerOpen(false);
                }}
                className="min-h-[44px] rounded-xl bg-[#F4F6F9] text-[#0F172A] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <User className="w-4 h-4 text-[#475569]" />
                <span>Profile</span>
              </button>
              <button
                onClick={() => {
                  setActiveView('settings');
                  setIsMoreDrawerOpen(false);
                }}
                className="min-h-[44px] rounded-xl bg-[#F4F6F9] text-[#0F172A] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Settings className="w-4 h-4 text-[#475569]" />
                <span>Settings</span>
              </button>
              <button
                onClick={() => {
                  setIsMoreDrawerOpen(false);
                  logoutStudent();
                }}
                className="min-h-[44px] rounded-xl bg-[#FFF1F2] text-[#BE123C] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
