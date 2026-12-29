'use client';

import React from 'react';
import Image from 'next/image';
import { useStore, ActiveView } from '@/lib/store';
import {
  LayoutDashboard,
  Navigation,
  Sparkles,
  BookOpen,
  Calendar,
  Users,
  Camera,
  HeartHandshake,
  Settings,
  LogOut,
} from 'lucide-react';

export function Sidebar() {
  const { activeView, setActiveView, t, student, logoutStudent } = useStore();

  const navSection = (
    label: string,
    items: Array<{
      id: ActiveView;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
    }>
  ) => (
    <div className="mb-6">
      <div className="px-3 mb-2 text-xs font-medium text-[#7C8EA6]">
        {label}
      </div>
      <div className="space-y-1">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;

          return (
            <button
              key={item.id}
              onClick={() => setActiveView(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] transition-colors cursor-pointer ${
                isActive
                  ? 'bg-white/10 text-white font-semibold'
                  : 'text-[#A8B8CC] hover:text-white hover:bg-white/[0.05] font-medium'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? 'text-[#38BDF8]' : 'text-[#7C8EA6]'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <aside className="hidden lg:flex flex-col w-64 shrink-0 bg-[#0F1F38] text-white px-4 py-6 sticky top-0 h-screen justify-between select-none">
      <div className="flex flex-col min-h-0 flex-1">
        <button
          onClick={() => setActiveView('dashboard')}
          className="px-2 pb-5 mb-6 border-b border-white/10 flex items-center gap-3 text-start cursor-pointer focus-visible:outline-none group"
        >
          <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 ring-1 ring-white/15 shadow-sm">
            <Image
              src="/assets/aistudio/CampusX_Logo_8K_7deff48f.png"
              alt="CampusX Logo"
              width={88}
              height={88}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              priority
            />
          </div>
          <div className="min-w-0">
            <div className="text-[15px] font-bold text-white tracking-tight leading-tight">
              CampusX
            </div>
            <div className="text-[11px] text-[#7C8EA6] font-medium leading-tight mt-0.5 truncate">
              Applied Science Private Univ.
            </div>
          </div>
        </button>

        <div className="overflow-y-auto flex-1 pr-1">
          {navSection('Main', [
            { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
            { id: 'campus-mode', label: t.nav.campusMode, icon: Navigation },
            { id: 'courses', label: t.nav.courses, icon: BookOpen },
            { id: 'schedule', label: t.nav.schedule, icon: Calendar },
            {
              id: 'recommended-courses',
              label: t.nav.recommendedCourses,
              icon: Sparkles,
            },
          ])}

          {navSection('Campus', [
            {
              id: 'mental-health',
              label: t.nav.mentalHealth,
              icon: HeartHandshake,
            },
            { id: 'community', label: t.nav.communityHub, icon: Users },
            { id: 'campus-vision', label: t.nav.problemReport, icon: Camera },
          ])}
        </div>
      </div>

      {/* Footer Account Block (Strictly student-only — zero Admin/Counselor links) */}
      <div className="pt-4 border-t border-white/10 space-y-2">
        <button
          onClick={() => setActiveView('profile')}
          className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-white/[0.06] text-start transition-colors cursor-pointer"
        >
          <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-xs font-semibold text-[#38BDF8] shrink-0">
            {student.fullName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white truncate">
              {student.fullName}
            </div>
            <div className="text-[11px] text-[#7C8EA6] font-mono tabular-nums truncate">
              {student.universityId}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setActiveView('settings')}
            className={`flex-1 h-8 px-2.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              activeView === 'settings'
                ? 'bg-white/10 text-white font-semibold'
                : 'text-[#A8B8CC] hover:bg-white/[0.06] hover:text-white'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Settings</span>
          </button>
          <button
            onClick={logoutStudent}
            className="flex-1 h-8 px-2.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 text-[#A8B8CC] hover:text-[#FDA4AF] hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
